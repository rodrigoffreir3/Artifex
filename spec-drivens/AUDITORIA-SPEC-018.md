# Auditoria adversarial — SPEC-018 (Digital Twin Bidirecional)

**Veredito: a SPEC-018 está marcada como ✅ CONCLUÍDA e não está.** Metade
da funcionalidade que ela promete não existe em produção. A suíte de teste
citada como prova ("passando 100%") não testa a parte que falta — ela
testa objetos literais contra eles mesmos. Isso é exatamente o padrão que
você pediu para caçar sem piedade, e é o mais grave encontrado.

Não fui atrás de outras specs porque esta sozinha já é grave o bastante
para travar o lançamento se passar despercebida. Reproduzo cada achado com
o trecho de código que prova, não por leitura de título.

---

## Achado 1 (crítico) — A metade "Simulação → Atuador Físico" não existe

A SPEC-018, seção 1, promete duas direções:
> "Simulação Virtual → Atuador Físico: quando a lógica do robô aciona os
> motores PWM ou acende o LED, os atuadores físicos reais na bancada se
> movem e acendem simultaneamente."

**Isso não acontece.** Rastreei a cadeia inteira, ponta a ponta:

- `useDigitalTwin.js` define `sendActuatorCommand`, retorna a função.
- `grep -rn "sendActuatorCommand" frontend/src/` retorna **duas linhas
  só, ambas dentro do próprio arquivo do hook** (a definição e o `return`).
  **Nenhum componente do frontend chama essa função.** A Arena 2D nunca
  aciona o atuador físico, porque nada no código pede pra ela fazer isso.
- Mesmo se algo chamasse, o firmware do ESP32
  (`commissioning/targets/esp32_twin_firmware.py`) define
  `process_command()` para receber e aplicar o comando, mas o `main()` do
  firmware **nunca chama `process_command()`**. O loop principal só
  executa a metade de **relatar sensor**, o comentário no código até
  admite isso:

```python
# 1. Leitura de comandos vindos do Estúdio (não-bloqueante simples)
# No MicroPython, usamos sys.stdin
# 2. Relatório de sensores a cada 50ms (20 Hz)
```

O comentário "1." descreve o que deveria acontecer. **Não tem nenhuma
linha de código embaixo dele fazendo isso.** É intenção documentada, não
implementação.

**Conclusão:** a via sensor físico → simulação (a primeira metade) é real
e funciona (`onSensorReport` → `handleDigitalTwinSensorReport` →
`localSendAnalogSignal`, que usa a validação de range já auditada antes).
A via simulação → atuador físico, que é a outra metade do que a spec
chama de "bidirecional", **não existe em nenhum ponto da cadeia**: nem
chamada no frontend, nem leitura no firmware.

**Isso invalida diretamente o item 5 da Definição de Pronto:**
`[x] Integração bidirecional com a Arena 2D e Pyodide` está marcado como
feito e é falso pela metade.

---

## Achado 2 (crítico) — Os testes não testam nada, testam a si mesmos

`frontend/src/tests/digitalTwin.test.js` tem três testes. Nenhum deles
exercita o comportamento real do hook.

```js
it('validates sensor report payload structure', () => {
  const validReport = { type: 'twin:sensor_report', pin: 11, value: 34.5, timestamp: Date.now() };
  expect(validReport.type).toBe('twin:sensor_report');
  // ...
});
```

Esse teste cria um objeto na mão dentro do próprio teste e depois checa se
o objeto tem as propriedades que ele mesmo acabou de escrever. **Isso
passa mesmo que o arquivo `useDigitalTwin.js` inteiro seja apagado.** Não
chama `connect()`, não abre WebSocket, não usa `renderHook`, não simula
mensagem chegando. O terceiro teste (`validates actuator command
structure`) tem o mesmo problema: monta o payload manualmente, nunca
chama `sendActuatorCommand`.

**O que a Definição de Pronto afirma e não é verdade:**
`[x] Suíte de testes passando 100%` — passar 100% não significa nada
quando o teste não testa comportamento, testa sintaxe de objeto
JavaScript.

**O que também não tem cobertura nenhuma, apesar de reivindicado no
item 3 da Definição de Pronto** (`[x] Hook React useDigitalTwin.js com
detecção de perda de sinal < 3s`): o mecanismo de fail-safe de 3 segundos
existe no código (o `setInterval` comparando `Date.now() -
lastHeartbeatRef.current`), mas **nenhum teste dispara esse relógio** para
confirmar que a desconexão automática realmente acontece. Está implementado,
mas não está provado.

O `tests/test_e2e_digital_twin.py` é mais sério (sobe servidor
WebSocket de verdade, testa ping/pong e broadcast de sensor de verdade),
mas no passo do comando de atuador ele só manda a mensagem e dorme:

```python
await client_ws.send(json.dumps(actuator_cmd))
await asyncio.sleep(0.05)
# fim da função — nenhum assert depois disso
```

Nenhum `assert` depois de enviar o comando de atuador. Não verifica se
`ESP32_SERIAL.write()` foi chamado, não verifica payload nenhum. O teste
que deveria pegar o Achado 1 foi escrito de um jeito que não consegue
pegá-lo.

---

## Achado 3 (alto, viola P-4 diretamente) — Validação de borda que a spec afirma existir, não existe

A SPEC-018, "Decisões Técnicas Resolvidas", item 4, afirma:
> "Todo payload JSON é validado na borda com checagem de tipos numéricos
> e clamping de faixas (analogRead: 0..1023, PWM: 0..255, digital: 0..1)."

Conferido nos três pontos onde isso deveria acontecer:

- **`useDigitalTwin.js`, `sendActuatorCommand`**: `Number(pin)`,
  `Number(value)`, sem nenhum `Math.min`/`Math.max`, sem checagem de
  `NaN`. Se `value` vier de um controle que retorna string vazia,
  `Number('')` é `0`, mas se vier `undefined`, `Number(undefined)` é
  `NaN`, e `JSON.stringify({value: NaN})` silenciosamente vira
  `{"value":null}`. Nada disso é validado ou logado.
- **`scripts/bridge_esp32.py`, no handler de `twin:actuator_command`**:
```python
elif msg_type == "twin:actuator_command":
    if ESP32_SERIAL and ESP32_SERIAL.is_open:
        payload = json.dumps(data) + "\n"
        ESP32_SERIAL.write(payload.encode('utf-8'))
```
  Repassa `data` inteiro pro serial sem checar `pin`, sem checar `value`,
  sem clamping nenhum. Isso é o meio de campo entre navegador e hardware,
  e é passagem cega.
- **Firmware (`process_command`)**: clampa o valor de PWM
  (`max(0.0, min(65535.0, ...))`), isso está certo. Mas o `pin` **não é
  validado contra `_PIN_MAP`**:
```python
def get_pwm(pin_num):
    hw_pin = _PIN_MAP.get(pin_num, pin_num)  # <- se pin_num não está no mapa, usa ele cru
```
  Se chegar `pin: 99` (por bug, por payload malformado, por qualquer
  motivo), o firmware tenta acionar PWM no **GPIO 99 literal**, sem
  bloquear, sem avisar. Isso contraria diretamente D-007 ("pinos
  centralizados") e P-4 ("nada é confiável por padrão").

**Conclusão:** dos três pontos da cadeia, só um (parte do firmware)
valida alguma coisa, e mesmo esse deixa o `pin` passar sem checagem. A
frase "todo payload é validado na borda" na spec é falsa como está escrita
hoje.

---

## Achado 4 (viola P-7 diretamente, é o oposto do que a constituição manda) — Erro engolido no firmware

A constituição, P-7, é explícita:
> "Proibido: except: pass ... Todo erro vira uma de três coisas:
> corrigido, propagado ou logado + visível ao usuário. Nunca a quarta
> opção (sumir)."

No firmware novo:

```python
def read_sensor_normalized(pin_num):
    try:
        adc = get_adc(pin_num)
        raw = adc.read()
        return float(raw) / 4095.0 * 1023.0
    except Exception:
        return 0.0          # <- P-7 violado: erro vira valor falso, não vira aviso
```

```python
def process_command(cmd_line):
    try:
        ...
    except Exception as e:
        pass                 # <- P-7 violado literalmente, é o exemplo citado como proibido
```

O segundo trecho é, palavra por palavra, o padrão que a própria
constituição cita como proibido por nome. E o primeiro é pior na prática:
se o ADC do sensor falhar (fio solto, sensor com defeito), o firmware
**relata `0.0` como se fosse uma leitura real**, e como a SPEC-018 diz que
"quando o Digital Twin está conectado, o hardware tem autoridade sobre os
sliders virtuais", esse zero falso vira a verdade da simulação. Sensor
quebrado é reportado como "obstáculo a 0 cm de distância", com
autoridade, em silêncio.

---

## Resumo executivo

| # | Achado | Contradiz |
|---|---|---|
| 1 | Direção simulação→atuador físico não existe (nem chamada no front, nem leitura no firmware) | Objetivo central da spec (seção 1) e item 5 da Definição de Pronto |
| 2 | Testes JS são tautologia (objeto testado contra si mesmo); teste E2E Python não afirma nada sobre o comando de atuador | Item "Suíte de testes passando 100%" e P-5 |
| 3 | Zero clamping/validação em 2 dos 3 pontos da cadeia; `pin` nunca validado no firmware | Item 4 das decisões técnicas e P-4 (zero trust) e D-007 |
| 4 | Dois `except` silenciosos no firmware, um deles retorna dado falso com autoridade | P-7, citado quase literalmente como exemplo proibido |

**O que isso significa na prática:** se você mostrar essa demo hoje para
uma escola com um sensor de verdade conectado, a leitura do sensor vai
aparecer na tela (isso funciona). Se você tentar mostrar o robô virtual
acionando o motor físico da bancada, **nada vai se mover**, porque essa
metade nunca foi ligada. Isso é exatamente o tipo de coisa que quebra a
credibilidade na frente de quem você mais precisa impressionar.

## O que eu faria antes de aceitar essa SPEC como concluída

1. Reverter o cabeçalho da SPEC-018 para `🟡 PARCIAL`, com nota explícita
   do que falta.
2. Implementar de fato a leitura de comando no `main()` do firmware,
   chamando `process_command()`.
3. Chamar `sendActuatorCommand` de algum ponto real da Arena 2D (quando o
   código do aluno escreve num pino de saída, isso precisa disparar o
   comando).
4. Reescrever os testes para exercitar comportamento real (WebSocket
   fake, `renderHook`, avanço de relógio fake para o fail-safe de 3s),
   não objeto contra si mesmo.
5. Fechar a validação de borda nos três pontos, com `pin` restrito ao
   `_PIN_MAP` no firmware (fail closed, não fallback pro valor cru).
6. Trocar os dois `except` silenciosos por log + valor de erro explícito
   (não `0.0` mascarado de leitura válida).

Isso é retrabalho real, não é polimento. Vale tratar como continuação da
Fase B da spec mestra, não como item novo.
