# SPEC-012 — Sandbox → Pyodide (Python no browser via WASM)

> **Status**: ✅ CONCLUÍDA
> **Evidência**: Implementado em `workers/pyodide.worker.js` (Pyodide WASM com execução cooperativa assíncrona, mocks de hardware e injeção de sinais), `hooks/usePyodide.js` e `commissioning/ast_guard.py`.
> **Prioridade**: P1
> **Branch**: `spec/012-pyodide`
> **ADR obrigatório**: `docs/adr/002-pyodide-vs-docker.md` (aprovado antes de iniciar)
> **Princípios em foco**: P-4, P-6, P-7, P-8

## Contexto

Hoje o sandbox roda Docker no servidor (`--memory=64m --cpus=0.5
--pids-limit=32 --network=none --read-only`, timeout de 30s via
`context.WithTimeout`). Funciona e é seguro (P-4 cumprido), mas exige um
servidor rodando 24/7 — incompatível com D-012 (custo zero) para uso pessoal.

Pyodide roda CPython compilado para WebAssembly, 100% no browser. Zero
servidor no caminho de simulação. O comissionamento (SPEC-011, quando
existir) continua precisando de execução real fora do browser — isso é
outro caso de uso e fica de fora desta SPEC.

## Não-objetivos

- Não remove o AST guard — ele continua validando o código **antes** da
  execução (D-003, fail closed). Pyodide não substitui essa camada, adiciona
  a segunda.
- Não usa Docker para nada nesta SPEC — mas não deleta `Dockerfile.sandbox`
  nem `ast_guard.py`, só move o path de execução ativo. Docker permanece
  disponível para uma futura SPEC de comissionamento.
- Não implementa suporte a `pip install` arbitrário dentro da simulação —
  pacotes disponíveis são os pré-carregados pelo Pyodide (NumPy incluso).

## Requisitos funcionais

### RF-1 — Pyodide em Web Worker

```js
// frontend/src/workers/pyodide.worker.js
import { loadPyodide } from 'pyodide';

let pyodide = null;

async function init() {
    pyodide = await loadPyodide({
        indexURL: 'https://cdn.jsdelivr.net/pyodide/v0.27.0/full/'
    });
    self.postMessage({ type: 'ready' });
}

self.onmessage = async (e) => {
    const { type, payload } = e.data;
    if (type === 'init') { await init(); return; }

    if (type === 'run') {
        try {
            const fullCode = buildSandboxedCode(payload.code, payload.pinState);
            pyodide.globals.set('_pin_state', pyodide.toPy(payload.pinState));
            pyodide.globals.set('_output_buffer', []);
            pyodide.globals.set('_gpio_actions', []);
            pyodide.globals.set('_stop_requested', false);

            await pyodide.runPythonAsync(fullCode);

            self.postMessage({
                type: 'result',
                output: pyodide.globals.get('_output_buffer').toJs(),
                actions: pyodide.globals.get('_gpio_actions').toJs(),
            });
        } catch (err) {
            // P-7: erro sempre visível, nunca engolido
            self.postMessage({ type: 'error', message: err.message });
        }
    }

    if (type === 'inject_signal') {
        pyodide.globals.get('_pin_state').set(String(payload.pin), payload.value);
    }

    if (type === 'stop') {
        pyodide.globals.set('_stop_requested', true);
    }
};
```

### RF-2 — matrixMock traduzido para Python injetado

Mesmo contrato de sempre (D-005: `digitalRead`, `analogRead`, `digitalWrite`,
`analogWrite`, `pwmWrite`, `GPIO.*`), agora gerado como prefixo de código
antes do código do usuário:

```python
# Prefixo — gerado por buildSandboxedCode() no worker
import time as _time

def analogRead(pin):
    return float(_pin_state.get(str(pin), 0))

def digitalRead(pin):
    return int(_pin_state.get(str(pin), 0))

def digitalWrite(pin, value):
    _gpio_actions.append({'type': 'D', 'pin': pin, 'value': int(value)})

def analogWrite(pin, value):
    _gpio_actions.append({'type': 'A', 'pin': pin, 'value': float(value)})

def pwmWrite(pin, value, duty=50):
    _gpio_actions.append({'type': 'PWM', 'pin': pin, 'value': value, 'duty': duty})

class _GPIO:
    BCM = 11; OUT = 0; IN = 1; HIGH = 1; LOW = 0
    def setmode(self, *a): pass
    def setup(self, *a): pass
    def setwarnings(self, *a): pass
    def output(self, pin, val): digitalWrite(pin, val)
    def input(self, pin): return digitalRead(pin)
    def cleanup(self, *a): pass

GPIO = _GPIO()

class _print:
    def __call__(self, *args, **kwargs):
        if len(_output_buffer) >= 1000:  # P-4: limite de recurso
            return
        _output_buffer.append(' '.join(str(a) for a in args))

print = _print()

_MAX_SLEEP_ITER = 6000  # ~60s em passos de 10ms — P-4, limite duro

def _sleep_impl(seconds):
    deadline = _time.monotonic() + seconds
    iterations = 0
    while _time.monotonic() < deadline:
        if _stop_requested:
            raise SystemExit("Simulação interrompida pelo usuário")
        iterations += 1
        if iterations > _MAX_SLEEP_ITER:
            raise TimeoutError("Limite de execução excedido (60s)")
        _time.sleep(0.01)

time.sleep = _sleep_impl

# --- código do usuário abaixo ---
{USER_CODE}
```

### RF-3 — Limite de iterações do loop principal (P-4)

Além do timeout via `time.sleep`, código sem sleep (`while True: x = 1`)
precisa de proteção. O AST guard (RF-6) detecta `while True` sem `time.sleep`
no corpo e **bloqueia antes de rodar** — fail closed, não tenta consertar
em runtime.

### RF-4 — Comunicação Worker ↔ App

```js
// frontend/src/hooks/usePyodide.js
export function usePyodide() {
    const workerRef = useRef(null);
    const [status, setStatus] = useState('loading'); // loading | ready | running | error

    useEffect(() => {
        const worker = new Worker(new URL('../workers/pyodide.worker.js', import.meta.url), { type: 'module' });
        worker.postMessage({ type: 'init' });
        worker.onmessage = (e) => {
            if (e.data.type === 'ready') setStatus('ready');
            if (e.data.type === 'error') setStatus('error');  // P-7
        };
        workerRef.current = worker;
        return () => worker.terminate();
    }, []);

    const run = (code, pinState) => {
        setStatus('running');
        workerRef.current.postMessage({ type: 'run', payload: { code, pinState } });
    };
    const stop = () => { workerRef.current.postMessage({ type: 'stop' }); setStatus('ready'); };
    const injectSignal = (pin, value) => workerRef.current.postMessage({ type: 'inject_signal', payload: { pin, value } });

    return { status, run, stop, injectSignal };
}
```

### RF-5 — Erros do Pyodide aparecem no Terminal (P-7)

Toda mensagem `{ type: 'error' }` do worker é adicionada ao array de `logs`
do Terminal com prefixo visível (`🔴 ERRO:`), igual ao padrão já usado hoje
para erros do sandbox Docker. Nunca só `console.error` no browser — o
usuário (você) precisa ver no Terminal do Estúdio.

### RF-6 — AST guard roda antes de enviar ao Worker

O `ast_guard.py` atual (regras de import/builtin proibido) é portado para
JavaScript **ou** continua em Python rodando via um segundo carregamento
leve do Pyodide, chamado antes do código do usuário. Decisão de
implementação:

- **Preferência (P-1, simplicidade)**: reimplementar as regras do AST guard
  em JS usando um parser leve (ex: função de regex estrutural + fallback
  de bloqueio se ambíguo — fail closed). É menos preciso que um AST real,
  mas evita duas fontes de verdade (Python E JS) para a mesma coisa.
- **Alternativa mais robusta**: usar `pyodide.runPythonAsync` para rodar
  o próprio `ast_guard.py` (ele já usa o módulo `ast`, disponível em
  CPython/Pyodide) contra o código do usuário **antes** de liberar a
  execução real. Mantém uma única fonte de verdade (P-3).

**Decisão**: usar a alternativa (rodar `ast_guard.py` real via Pyodide).
Justificativa por escrito (P-6): reescrever o AST guard em JS duplicaria
lógica de segurança em duas linguagens — risco de divergência é maior que
o custo de carregar o guard duas vezes no Pyodide.

### RF-7 — Loading state visível

```
⟳ Carregando ambiente Python... (primeira vez pode levar alguns segundos)
```

Pyodide (~10MB) é cacheado pelo browser após o primeiro load — carregamentos
seguintes são quase instantâneos. Sem Service Worker nesta SPEC (P-6: cache
HTTP padrão já resolve; SW é complexidade sem problema comprovado ainda).

### RF-8 — Remoção do path Docker da simulação ativa

- `maker-orchestrator/hub/client.go`: handler de `simulation_start` para
  de spawnar Docker. Vira handler mínimo (ou é removido, se o Digital Twin
  ainda não existir — decisão fica para quando SPEC-010 for retomada).
- `Dockerfile.sandbox` e `brain/ast_guard.py` **não são deletados** — ficam
  disponíveis para reaproveitamento futuro (comissionamento). Movidos para
  `commissioning/` para deixar claro que não fazem parte do path ativo (P-3).

## Critérios de aceitação

### CA-1 — Python básico roda 100% no browser

```gherkin
Given Pyodide carregado (status "ready")
When código "for i in range(5): print(i)" é executado
Then Terminal mostra 5 linhas
And nenhum request de rede é feito para o servidor durante a execução
```

### CA-2 — GPIO mock funciona

```gherkin
Given LED no pino 13 na bancada
And código "digitalWrite(13, 1)"
When executado
Then LED na bancada acende
And nenhuma chamada ao Go orchestrator ocorre
```

### CA-3 — AST guard bloqueia antes de rodar (fail closed — P-4)

```gherkin
Given código "import os"
When usuário clica Simular
Then a execução é bloqueada com mensagem clara no Terminal
And nenhum código do usuário chega a rodar no Pyodide
```

### CA-4 — Loop sem sleep é bloqueado preventivamente

```gherkin
Given código "while True: x = 1" (sem time.sleep)
When usuário clica Simular
Then AST guard bloqueia antes da execução
And Terminal explica o motivo do bloqueio
```

### CA-5 — Stop interrompe em tempo hábil

```gherkin
Given simulação rodando com time.sleep em loop
When usuário clica "Parar"
Then a execução encerra em até 500ms
And o Worker permanece pronto para nova execução (status volta a "ready")
```

### CA-6 — Erro do Pyodide é visível, nunca silencioso (P-7)

```gherkin
Given código com erro de sintaxe Python
When executado
Then Terminal mostra "🔴 ERRO:" com a mensagem original do Python
And a UI não trava nem finge que rodou com sucesso
```

## Tasks

1. `docs(adr): cria docs/adr/002-pyodide-vs-docker.md — aprovar antes de prosseguir`
2. `feat(frontend): cria workers/pyodide.worker.js com init e run`
3. `feat(frontend): matrixMock em Python injetado (RF-2), com limites de P-4`
4. `feat(frontend): AST guard real (ast_guard.py) rodado via Pyodide antes da execução`
5. `feat(frontend): cria hooks/usePyodide.js`
6. `refactor(frontend): App.jsx usa usePyodide no lugar do WebSocket para simulação`
7. `feat(frontend): erros do worker aparecem no Terminal com prefixo visível`
8. `feat(frontend): loading state durante carregamento do Pyodide`
9. `refactor(go): simulation_start deixa de spawnar Docker`
10. `chore(infra): move Dockerfile.sandbox e ast_guard.py para commissioning/`
11. `test(frontend): worker testado com mocks (sem depender do CDN em CI)`
12. `test(frontend): AST guard bloqueia import proibido e while-sem-sleep`

## Validação

```bash
cd frontend && npm test && npm run lint && npm run build

# E2E manual
# 1. Abre Estúdio — vê "Carregando ambiente Python..." por alguns segundos
# 2. Status muda para pronto
# 3. Código simples com print — roda, aparece no Terminal
# 4. LED no pino 13 + digitalWrite(13,1) — acende na bancada, sem rede
# 5. "import os" — bloqueado antes de rodar, mensagem clara
# 6. "while True: x=1" sem sleep — bloqueado preventivamente
# 7. Loop com sleep rodando — clica Parar — encerra rápido
# 8. Erro de sintaxe proposital — aparece no Terminal com 🔴
```

## Definição de Pronto

- [ ] Python roda no browser sem tocar o servidor
- [ ] GPIO mock completo funcional (D, A, PWM, GPIO.*)
- [ ] AST guard real bloqueia antes da execução (fail closed)
- [ ] Loop sem sleep é bloqueado preventivamente
- [ ] Stop interrompe em < 500ms
- [ ] Todo erro aparece no Terminal, nunca só no console do browser (P-7)
- [ ] Go não spawna mais Docker no path de simulação
- [ ] Dockerfile.sandbox e ast_guard.py preservados em `commissioning/` (não deletados)
- [ ] ADR aprovado antes desta SPEC ser mesclada
- [ ] `npm test`, `npm run lint`, `npm run build` passam
- [ ] PR linkado a esta SPEC

## Riscos

- **R-1**: CDN do Pyodide pode estar bloqueado em alguma rede. Mitigação
  futura (fora desta SPEC, registrar em backlog): auto-hospedar os arquivos.
- **R-2**: NumPy no Pyodide tem pequenas divergências de precisão float vs
  CPython nativo. Aceito e documentado — não afeta simulação de GPIO.
- **R-3**: Rodar `ast_guard.py` via Pyodide antes do código do usuário
  adiciona latência (~carregamento extra). Medir; se perceptível, cachear
  o guard já compilado em memória do Worker entre execuções (não recarregar
  o módulo a cada Simular).
