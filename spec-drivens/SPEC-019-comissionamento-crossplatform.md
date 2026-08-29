# SPEC-019 — Comissionamento físico cross-platform (ESP32 → Raspberry Pi)

> **Status**: 🔴 P0 — Auditado e testado em 28/08/2026 — Fases 1 e 2 completas, 13 testes de comissionamento passando.
> **Evidência**: Implementado em `commissioning/targets/esp32_shim.py`, `commissioning/targets/rpi_shim.py`, `commissioning/transpiler.py`, `brain/simulation_gateway.py` (`/commission`), `models.py` (`CommissionedScript`), `scripts/flash_esp32.py` e `components/CommissionModal.jsx`.
> **Prazo**: antes da mudança para Porto Velho (~1 mês)
> **Branch**: `spec/019-comissionamento`
> **Princípios em foco**: P-1, P-4, P-5, P-6, P-7, P-8

---

## Contexto e objetivo de negócio

Toda escola-alvo em Porto Velho já usa Tinkercad. Sem diferencial, o Maker Lab
não vende — na melhor hipótese rende um emprego, nunca a licença.

O diferencial é **fechar o ciclo até o hardware físico**: simular → validar →
**comissionar**. Nenhum concorrente analisado (Tinkercad, Wokwi, BrowserBotics,
Robotbenchmark, MakeCode) faz isso.

Argumento de venda que esta SPEC habilita: *"o aluno aprende, erra e queima
componente virtualmente sem custo; só quando o circuito está validado é que
toca hardware real — e a turma inteira pode compartilhar uma placa só, porque
cada aluno só a usa no momento de comissionar."*

Isso ataca a dor real do cursinho pequeno: **custo de kit por aluno**.

## Estratégia de duas fases (P-6: escopo proporcional ao prazo)

| | Fase 1 — ESP32 | Fase 2 — Raspberry Pi |
|---|---|---|
| Prioridade | **Bloqueante para a demo** | Extensão, não bloqueante |
| Runtime no device | MicroPython | CPython 3 |
| Shim GPIO | `machine.Pin` / `machine.PWM` | `RPi.GPIO` |
| Entrega do código | USB serial (`mpremote`) | `curl \| bash` via rede |
| Depende de rede | **Não** (só cabo USB) | Sim |
| Custo de teste | ~R$30–45/placa | ~R$400–700 |

**Fase 1 primeiro, sozinha, até funcionar 100% validada na mão.** Fase 2 só
se sobrar tempo. Na demo, mesmo sem a Fase 2 pronta, o discurso honesto é:
*"hoje demonstro no ESP32; a arquitetura já é cross-platform e o Raspberry Pi
é a próxima placa a entrar."*

## Não-objetivos

- Não implementar Digital Twin (controle contínuo bidirecional) — isso é
  SPEC-018, outro caso de uso.
- Não exigir Supabase, deploy público ou domínio — comissionamento roda
  **local**, notebook + cabo USB (D-012: custo operacional zero).
- Não suportar Arduino clássico (C++/sketch) — MicroPython e CPython cobrem
  o alvo sem reescrever a camada de transpilação (P-6).
- Não gerar `.uf2`, firmware customizado ou bootloader.

---

## Arquitetura: alvo plugável

O núcleo desta SPEC é **um transpilador com alvos intercambiáveis**. O código
que o usuário escreve/gera no Estúdio é o mesmo; o que muda é o *prefixo* de
compatibilidade injetado e o *mecanismo de entrega*.

```
código do usuário (mock GPIO)
        │
        ▼
  ┌─────────────────┐
  │  Transpilador   │  ← escolhe o alvo
  └────────┬────────┘
           │
     ┌─────┴─────┐
     ▼           ▼
  ESP32        Raspberry Pi
 (shim         (shim
  machine.*)    RPi.GPIO)
     │             │
     ▼             ▼
 mpremote      curl | bash
  (USB)          (rede)
```

### Contrato de mock a preservar (P-8 — imutável)

O shim de cada alvo **precisa** implementar exatamente estas assinaturas,
que já existem em `frontend/src/workers/pyodide.worker.js`:

```python
analogRead(pin)              -> float
digitalRead(pin)             -> int
digitalWrite(pin, value)     -> None
analogWrite(pin, value)      -> None
pwmWrite(pin, value, duty=50) -> None

# Mais o objeto GPIO com: BCM, BOARD, OUT, IN, HIGH, LOW,
# setmode, setup, setwarnings, output, input, cleanup
# E registro em sys.modules de 'RPi' e 'RPi.GPIO'
```

Quebrar qualquer uma dessas assinaturas é breaking change (D-005).

---

## Requisitos funcionais — Fase 1 (ESP32)

### RF-1 — Shim MicroPython para ESP32

Novo arquivo `commissioning/targets/esp32_shim.py`, injetado como prefixo
antes do código do usuário:

```python
# Shim de compatibilidade Maker Lab → ESP32 (MicroPython)
from machine import Pin as _Pin, PWM as _PWM, ADC as _ADC
import time

_pins_out = {}
_pins_in = {}
_pwms = {}
_adcs = {}

def _get_out(pin):
    if pin not in _pins_out:
        _pins_out[pin] = _Pin(pin, _Pin.OUT)
    return _pins_out[pin]

def _get_in(pin):
    if pin not in _pins_in:
        _pins_in[pin] = _Pin(pin, _Pin.IN)
    return _pins_in[pin]

def digitalWrite(pin, value):
    _get_out(int(pin)).value(1 if int(value) else 0)

def digitalRead(pin):
    return int(_get_in(int(pin)).value())

def analogRead(pin):
    p = int(pin)
    if p not in _adcs:
        adc = _ADC(_Pin(p))
        adc.atten(_ADC.ATTN_11DB)   # faixa completa ~0-3.3V
        _adcs[p] = adc
    return float(_adcs[p].read())    # 0..4095 no ESP32

def analogWrite(pin, value):
    pwmWrite(pin, value, 50)

def pwmWrite(pin, value, duty=50):
    p = int(pin)
    if p not in _pwms:
        _pwms[p] = _PWM(_Pin(p), freq=50)
    # duty_u16: 0..65535
    _pwms[p].duty_u16(int(max(0, min(65535, float(value) / 255.0 * 65535))))

class _GPIO:
    BCM = 11; BOARD = 10; OUT = 0; IN = 1; HIGH = 1; LOW = 0
    def setmode(self, *a): pass
    def setup(self, *a): pass
    def setwarnings(self, *a): pass
    def output(self, pin, val): digitalWrite(pin, val)
    def input(self, pin): return digitalRead(pin)
    def cleanup(self, *a):
        for p in _pwms.values():
            p.deinit()

GPIO = _GPIO()
```

**Nota sobre divergência de escala (documentar, não esconder — P-7)**:
`analogRead` no ESP32 retorna 0–4095 (ADC de 12 bits), enquanto o simulador
usa 0–1023 para LDR. Divergência real entre simulado e físico. Duas opções:

- **(A)** Normalizar no shim: `return float(_adcs[p].read()) / 4095.0 * 1023.0`
- **(B)** Deixar cru e documentar

**Decisão: (A)**, normalizar. Motivo: a promessa central da demo é "o que
você simulou é o que roda" — divergência de escala quebra exatamente essa
promessa na frente do cliente. Registrar em comentário no shim.

### RF-2 — Transpilador com seletor de alvo

`commissioning/transpiler.py`:

```python
from pathlib import Path

TARGETS = {'esp32': 'esp32_shim.py', 'raspberrypi': 'rpi_shim.py'}

def transpile(user_code: str, target: str) -> str:
    if target not in TARGETS:
        raise ValueError(f"Alvo desconhecido: {target}")   # P-7: falha alto
    shim_path = Path(__file__).parent / 'targets' / TARGETS[target]
    if not shim_path.exists():
        raise FileNotFoundError(f"Shim ausente para alvo {target}: {shim_path}")
    shim = shim_path.read_text(encoding='utf-8')
    cleaned = _strip_mock_imports(user_code)
    return f"{shim}\n\n# --- código do usuário ---\n{cleaned}\n"

def _strip_mock_imports(code: str) -> str:
    """Remove imports do ambiente simulado que não existem no device."""
    out = []
    for line in code.splitlines():
        s = line.strip()
        if s.startswith('import RPi') or s.startswith('from RPi'):
            continue
        out.append(line)
    return '\n'.join(out)
```

### RF-3 — Validação de segurança antes de gravar (P-4, fail closed)

O código passa pelo **mesmo `ast_guard.py`** já usado na simulação, antes de
ser transpilado. Se o guard não puder rodar, **bloqueia** — nunca grava
código não validado numa placa física.

Nota de escopo: o guard atual bloqueia `import os`, `socket` etc. porque o
sandbox de simulação não deve tocar o sistema. No device físico algumas
dessas restrições fazem menos sentido, mas **manter o mesmo guard nesta SPEC**
(P-1, P-8): uma fonte de verdade, comportamento previsível. Relaxar regras
por alvo é decisão futura, exige justificativa própria.

### RF-4 — Endpoint de comissionamento

```python
@app.route('/commission/<int:project_id>', methods=['POST'])
@require_auth
def commission(project_id):
    project = Project.query.filter_by(id=project_id, user_id=g.user_id).first_or_404()
    target = request.json.get('target', 'esp32')

    guard_result = run_ast_guard(project.code_content)
    if not guard_result.ok:                       # P-4: fail closed
        return jsonify({'error': 'blocked', 'details': guard_result.errors}), 400

    try:
        device_code = transpile(project.code_content, target)
    except (ValueError, FileNotFoundError) as e:  # P-7: erro visível
        return jsonify({'error': str(e)}), 400

    sha256 = hashlib.sha256(device_code.encode()).hexdigest()
    record = CommissionedScript(
        uuid=str(uuid.uuid4()), project_id=project_id, user_id=g.user_id,
        target=target, device_code=device_code, sha256=sha256,
        expires_at=datetime.utcnow() + timedelta(hours=24),
    )
    db.session.add(record); db.session.commit()
    return jsonify({'uuid': record.uuid, 'sha256': sha256, 'target': target})
```

### RF-5 — Gravação no ESP32 via serial

`scripts/flash_esp32.py` — roda no **notebook**, não no device:

```python
#!/usr/bin/env python3
"""Grava o código comissionado no ESP32 via USB serial."""
import subprocess, sys, hashlib, tempfile, os

def flash(device_code: str, expected_sha: str, port: str = None):
    actual = hashlib.sha256(device_code.encode()).hexdigest()
    if actual != expected_sha:                     # P-4: integridade
        print(f"❌ SHA-256 não confere. Abortando.")
        sys.exit(1)

    with tempfile.NamedTemporaryFile('w', suffix='.py', delete=False) as f:
        f.write(device_code); tmp = f.name

    try:
        cmd = ['mpremote']
        if port:
            cmd += ['connect', port]
        cmd += ['fs', 'cp', tmp, ':main.py']
        subprocess.run(cmd, check=True)            # P-7: check=True propaga erro
        subprocess.run(
            (['mpremote'] + (['connect', port] if port else []) + ['reset']),
            check=True
        )
        print("✅ Gravado. O ESP32 reiniciou executando main.py")
    except subprocess.CalledProcessError as e:
        print(f"❌ Falha ao gravar: {e}")
        sys.exit(1)
    finally:
        os.unlink(tmp)
```

Requisito no notebook: `pip install mpremote` e MicroPython já gravado no
ESP32 uma vez (procedimento manual documentado no README — é setup único
da placa, não do fluxo diário).

### RF-6 — UI: botão Comissionar + modal

Botão "🚀 Comissionar" na Toolbar, ao lado de Simular. Abre modal com:

- **Seletor de alvo**: `ESP32 (USB)` | `Raspberry Pi (rede)` — o segundo
  aparece desabilitado com nota "em breve" enquanto a Fase 2 não existir
  (P-7: nunca oferecer o que não funciona)
- Bloco copiável com o comando de gravação
- SHA-256 exibido
- Aviso: *"Confira o SHA-256 antes de executar"*
- Status/erro visível no próprio modal, não só no console

### RF-7 — Modelo de dados

```python
class CommissionedScript(db.Model):
    __tablename__ = 'commissioned_scripts'
    id = db.Column(db.Integer, primary_key=True)
    uuid = db.Column(db.String(36), unique=True, nullable=False)
    project_id = db.Column(db.Integer, db.ForeignKey('projects.id'), nullable=False)
    user_id = db.Column(db.Integer, db.ForeignKey('users.id'), nullable=False)
    target = db.Column(db.String(20), nullable=False, default='esp32')
    device_code = db.Column(db.Text, nullable=False)
    sha256 = db.Column(db.String(64), nullable=False)
    expires_at = db.Column(db.DateTime, nullable=False)
    active = db.Column(db.Boolean, default=True)
    created_at = db.Column(db.DateTime, default=datetime.utcnow)

    def __init__(self, uuid, project_id, user_id, target, device_code, sha256, expires_at):
        self.uuid = uuid; self.project_id = project_id; self.user_id = user_id
        self.target = target; self.device_code = device_code
        self.sha256 = sha256; self.expires_at = expires_at
```

Segue o padrão de construtor explícito já usado em `models.py` (P-8).

---

## Requisitos funcionais — Fase 2 (Raspberry Pi, não bloqueante)

### RF-8 — Shim `RPi.GPIO`

`commissioning/targets/rpi_shim.py` — mesma interface, implementação real:

```python
import RPi.GPIO as _RPi
import time

_RPi.setmode(_RPi.BCM)
_RPi.setwarnings(False)

_configured_out, _configured_in, _pwms = set(), set(), {}

def digitalWrite(pin, value):
    p = int(pin)
    if p not in _configured_out:
        _RPi.setup(p, _RPi.OUT); _configured_out.add(p)
    _RPi.output(p, 1 if int(value) else 0)

def digitalRead(pin):
    p = int(pin)
    if p not in _configured_in:
        _RPi.setup(p, _RPi.IN); _configured_in.add(p)
    return int(_RPi.input(p))

def analogRead(pin):
    # Pi não tem ADC nativo. Sem MCP3008 conectado, falhar alto (P-7)
    raise NotImplementedError(
        "Raspberry Pi não possui ADC nativo. "
        "Use ESP32 para leitura analógica, ou conecte um MCP3008."
    )

def pwmWrite(pin, value, duty=50):
    p = int(pin)
    if p not in _pwms:
        _RPi.setup(p, _RPi.OUT)
        _pwms[p] = _RPi.PWM(p, 50); _pwms[p].start(0)
    _pwms[p].ChangeDutyCycle(max(0.0, min(100.0, float(value) / 255.0 * 100.0)))

def analogWrite(pin, value):
    pwmWrite(pin, value, 50)
```

**Limitação honesta e importante**: o Pi não tem ADC. `analogRead` — usado
pelo HC-SR04 na simulação — **não funciona** no Pi sem hardware extra. Isso
significa que o projeto de exemplo do sensor ultrassônico roda no ESP32 mas
não no Pi. Falhar alto com mensagem clara é melhor que retornar zero
silenciosamente (P-7). Reforça a escolha do ESP32 como alvo principal.

### RF-9 — Entrega via `curl | bash`

Endpoints `/install/<uuid>` (script bash) e `/script/<uuid>` (Python), com
verificação de SHA-256 dentro do próprio script e checagem de expiração
retornando 410.

---

## Critérios de aceitação

### CA-1 — Ciclo completo no ESP32 (o critério que importa)

```gherkin
Given LED físico no pino 2 do ESP32, conectado por USB
And projeto no Estúdio com LED no pino 2 e código que o faz piscar a 1Hz
When simulo no Estúdio
Then o LED virtual pisca a 1Hz

When clico Comissionar, escolho ESP32 e executo o comando de gravação
Then o LED FÍSICO pisca a 1Hz, igual ao virtual
```

### CA-2 — Sensor real fecha o loop

```gherkin
Given HC-SR04 ligado ao ESP32 e código que imprime analogRead
When comissionado e rodando
Then aproximar a mão do sensor muda o valor lido de verdade
```

### CA-3 — Guard bloqueia antes de gravar (P-4)

```gherkin
Given código com "import os"
When clico Comissionar
Then recebo erro claro no modal
And nada é gravado na placa física
```

### CA-4 — SHA-256 corrompido aborta

```gherkin
Given device_code alterado após gerar o SHA
When o script de gravação roda
Then aborta com mensagem de integridade
And exit code != 0
```

### CA-5 — Alvo inválido falha alto (P-7)

```gherkin
When POST /commission com target "arduino"
Then resposta 400 com mensagem explicando alvos suportados
And nenhum registro é criado no banco
```

### CA-6 — Sem regressão (P-8)

```gherkin
Given SPECs 001–021 implementadas
When comissionamento é adicionado
Then simular, salvar, Folha de Eventos e Arena continuam funcionando
And os 34 testes existentes seguem passando
```

---

## Tasks

**Fase 1 — ESP32 (bloqueante)**

1. `feat(commissioning): cria targets/esp32_shim.py com contrato completo do mock`
2. `test(commissioning): valida que o shim implementa todas as assinaturas do contrato`
3. `feat(commissioning): cria transpiler.py com seletor de alvo e falha alta`
4. `test(commissioning): transpiler — alvo válido, inválido, shim ausente, strip de imports`
5. `feat(backend): modelo CommissionedScript`
6. `feat(backend): POST /commission com ast_guard fail-closed e SHA-256`
7. `test(backend): endpoint — sucesso, código bloqueado, alvo inválido, projeto de outro usuário`
8. `feat(scripts): flash_esp32.py com verificação de SHA e erro propagado`
9. `feat(frontend): botão Comissionar + modal com seletor de alvo e SHA visível`
10. `docs: README de setup do ESP32 (gravar MicroPython, instalar mpremote)`

**Fase 2 — Raspberry Pi (não bloqueante)**

11. `feat(commissioning): targets/rpi_shim.py com analogRead falhando alto`
12. `feat(backend): endpoints /install/<uuid> e /script/<uuid>`
13. `feat(frontend): habilita alvo Raspberry Pi no modal`
14. `test(commissioning): rpi_shim — assinaturas e NotImplementedError do analogRead`

---

## Validação

```bash
# Automatizado
cd frontend && npm test && npm run lint && npm run build
python3 -m pytest tests/ -v

# MANUAL — insubstituível, é o que prova a SPEC
# 1. Grava MicroPython no ESP32 (setup único)
# 2. Liga LED no pino 2 + resistor 220R
# 3. Monta o circuito no Estúdio, escreve o pisca-pisca
# 4. Simula → LED virtual pisca
# 5. Comissiona → executa o comando
# 6. CONFIRMA: LED FÍSICO piscando igual ao virtual
# 7. Liga HC-SR04, comissiona, aproxima a mão, confirma leitura mudando
# 8. Testa "import os" → confirma bloqueio antes de gravar
```

## Definição de Pronto

- [ ] Shim ESP32 implementa todo o contrato do mock (P-8)
- [ ] Transpilador com alvo plugável, falhando alto em alvo inválido (P-7)
- [ ] `ast_guard` roda antes de gravar, fail closed (P-4)
- [ ] SHA-256 verificado antes da gravação
- [ ] Modal com seletor de alvo; Pi desabilitado até a Fase 2 existir
- [ ] Testes de shim, transpilador e endpoint (P-5)
- [ ] Sem regressão dos 34 testes atuais (P-8)
- [ ] **LED físico piscando confirmado por mim, na mão** — sem isso a SPEC não fecha

## Riscos

- **R-1**: Numeração de pinos do ESP32 ≠ Raspberry Pi. Pinos como GPIO 6-11
  são reservados para flash no ESP32 e travam a placa. Mitigação: validar
  no shim contra lista de pinos seguros, erro claro se usar pino reservado.
- **R-2**: Divergência ADC 0-4095 vs 0-1023 — resolvida por normalização (RF-1).
- **R-3**: `mpremote` pode não achar a porta serial automaticamente no Linux
  (permissão de `dialout`). Documentar no README, é o erro de setup mais comum.
- **R-4**: Prazo. Se a Fase 1 atrasar, **a demo ainda acontece** com simulação
  + validação e comissionamento apresentado como roadmap. Não travar a viagem
  por causa desta SPEC.
