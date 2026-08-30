# SPEC-018-FIX — Correção da auditoria adversarial do Digital Twin

**Status:** fechada. Nenhuma decisão pendente para o agente executor.
Esta spec substitui a Definição de Pronto original da SPEC-018, que
continha itens marcados como concluídos sem estarem.

**Pré-requisito de leitura:** `AUDITORIA-SPEC-018.md` (relatório completo
com trecho de código de cada achado). Esta spec traduz cada achado em
correção executável.

**Ordem de execução:** itens 1 a 6, nessa ordem. O item 1 é bloqueante —
sem ele, os itens 2 e 4 não têm o que testar.

---

## Item 1 (crítico) — Implementar a direção Simulação → Atuador Físico

### Diagnóstico
`sendActuatorCommand` (hook) nunca é chamado por nenhum componente.
`process_command` (firmware) nunca é chamado pelo `main()`. A direção
inteira é código morto dos dois lados.

### Correção — lado frontend

Em `frontend/src/components/PhysicsArena.jsx` (ou onde o pino de saída do
robô simulado é escrito — localizar o ponto que hoje só atualiza o estado
visual/físico da Arena 2D quando o código do aluno chama
`digitalWrite`/`analogWrite`/`pwmWrite`), adicionar o disparo do comando
físico no mesmo ponto:

```js
if (digitalTwin.twinStatus === 'connected') {
  digitalTwin.sendActuatorCommand(pin, value, mode);
}
```

`mode` deve ser `'pwm'` para `analog-write`/`pwm-write` e `'digital'` para
`digital-write`, seguindo o mesmo `type` já usado no Protocolo Universal
de Sinais (D-002). Não disparar quando desconectado (P-6).

### Correção — lado firmware

Em `commissioning/targets/esp32_twin_firmware.py`, o `main()` precisa
efetivamente ler comando da entrada serial, usando `select.poll` com
timeout zero para não travar o loop de 20Hz:

```python
import select

def main():
    print("[TWIN]: Firmware Digital Twin MicroPython Iniciado no ESP32")
    last_report = time.ticks_ms()
    poller = select.poll()
    poller.register(sys.stdin, select.POLLIN)

    while True:
        if poller.poll(0):
            line = sys.stdin.readline()
            if line:
                process_command(line)

        now = time.ticks_ms()
        if time.ticks_diff(now, last_report) >= 50:
            last_report = now
            sensor_val = read_sensor_normalized(11)
            report = {
                "type": "twin:sensor_report",
                "pin": 11,
                "value": round(sensor_val, 1),
                "timestamp": now
            }
            print(json.dumps(report))

        time.sleep_ms(5)
```

Se `select` não estiver disponível no build MicroPython do ESP32 alvo,
testar no hardware físico e reportar antes de prosseguir — não improvisar
solução bloqueante que quebraria a taxa de 20Hz do relatório de sensor.

### CA-1
Com o ESP32 físico conectado e o Digital Twin ativo, escrever
`digitalWrite(13, 1)` no editor da Bancada e simular faz o LED onboard do
ESP32 (GPIO 2, conforme `_PIN_MAP`) acender fisicamente em até 100ms.
Escrever `digitalWrite(13, 0)` apaga.

---

## Item 2 (crítico) — Reescrever os testes para exercitar comportamento real

### Correção — `frontend/src/tests/digitalTwin.test.js`

Reescrever usando `renderHook` de `@testing-library/react` e um mock real
de `WebSocket`:

```js
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { useDigitalTwin } from '../hooks/useDigitalTwin';

class MockWebSocket {
  static instances = [];
  constructor(url) {
    this.url = url;
    this.readyState = MockWebSocket.CONNECTING;
    this.sent = [];
    MockWebSocket.instances.push(this);
  }
  send(data) { this.sent.push(JSON.parse(data)); }
  close() { this.readyState = MockWebSocket.CLOSED; this.onclose?.(); }
  simulateOpen() { this.readyState = MockWebSocket.OPEN; this.onopen?.(); }
  simulateMessage(obj) { this.onmessage?.({ data: JSON.stringify(obj) }); }
}
MockWebSocket.CONNECTING = 0;
MockWebSocket.OPEN = 1;
MockWebSocket.CLOSED = 3;

beforeEach(() => {
  MockWebSocket.instances = [];
  global.WebSocket = MockWebSocket;
  vi.useFakeTimers();
});
afterEach(() => vi.useRealTimers());

describe('useDigitalTwin — comportamento real', () => {
  it('conecta e muda o status para connected ao abrir o socket', () => {
    const { result } = renderHook(() => useDigitalTwin({}));
    act(() => result.current.connect());
    act(() => MockWebSocket.instances[0].simulateOpen());
    expect(result.current.twinStatus).toBe('connected');
  });

  it('chama onSensorReport quando recebe twin:sensor_report', () => {
    const onSensorReport = vi.fn();
    const { result } = renderHook(() => useDigitalTwin({ onSensorReport }));
    act(() => result.current.connect());
    act(() => MockWebSocket.instances[0].simulateOpen());
    act(() => MockWebSocket.instances[0].simulateMessage({ type: 'twin:sensor_report', pin: 11, value: 42 }));
    expect(onSensorReport).toHaveBeenCalledWith(11, 42);
  });

  it('sendActuatorCommand envia payload correto pelo socket aberto', () => {
    const { result } = renderHook(() => useDigitalTwin({}));
    act(() => result.current.connect());
    act(() => MockWebSocket.instances[0].simulateOpen());
    act(() => result.current.sendActuatorCommand(9, 180, 'pwm'));
    const sent = MockWebSocket.instances[0].sent.find(m => m.type === 'twin:actuator_command');
    expect(sent).toMatchObject({ pin: 9, value: 180, mode: 'pwm' });
  });

  it('sendActuatorCommand não envia nada se o socket não está aberto', () => {
    const { result } = renderHook(() => useDigitalTwin({}));
    act(() => result.current.sendActuatorCommand(9, 180, 'pwm'));
    expect(MockWebSocket.instances.length === 0 || MockWebSocket.instances[0].sent.length === 0).toBe(true);
  });

  it('desconecta automaticamente após 3s sem heartbeat (fail-safe P-7)', () => {
    const onLog = vi.fn();
    const { result } = renderHook(() => useDigitalTwin({ onLog }));
    act(() => result.current.connect());
    act(() => MockWebSocket.instances[0].simulateOpen());
    expect(result.current.twinStatus).toBe('connected');
    act(() => vi.advanceTimersByTime(3100));
    expect(result.current.twinStatus).toBe('disconnected');
  });
});
```

### Correção — `tests/test_e2e_digital_twin.py`

Adicionar mock de `serial.Serial` e asserção real após o envio do comando
de atuador:

```python
from unittest.mock import MagicMock, patch

with patch('scripts.bridge_esp32.ESP32_SERIAL') as mock_serial:
    mock_serial.is_open = True
    await client_ws.send(json.dumps(actuator_cmd))
    await asyncio.sleep(0.05)
    mock_serial.write.assert_called_once()
    written = json.loads(mock_serial.write.call_args[0][0].decode('utf-8').strip())
    assert written['pin'] == 9
    assert written['value'] == 200
```

### CA-2
`npm test` mostra os 5 novos testes do hook passando, cada um
comprovadamente capaz de falhar (comentar a linha correspondente do
código fonte e confirmar que o teste quebra — P-5). `pytest
tests/test_e2e_digital_twin.py` confirma o `assert
mock_serial.write.assert_called_once()`.

---

## Item 3 (alto) — Validação de borda nos três pontos da cadeia

### Correção — `frontend/src/hooks/useDigitalTwin.js`

```diff
  const sendActuatorCommand = useCallback((pin, value, mode = 'pwm') => {
+   const p = Number(pin);
+   const v = Number(value);
+   if (!Number.isFinite(p) || !Number.isFinite(v)) {
+     console.error(`[DIGITAL TWIN]: comando rejeitado — pin ou value inválido (pin=${pin}, value=${value})`);
+     return;
+   }
+   const clampedValue = mode === 'pwm' ? Math.max(0, Math.min(255, v)) : (v ? 1 : 0);
    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      const payload = {
        type: 'twin:actuator_command',
-       pin: Number(pin),
-       value: Number(value),
+       pin: p,
+       value: clampedValue,
        mode: mode,
        timestamp: Date.now()
      };
      wsRef.current.send(JSON.stringify(payload));
    }
  }, []);
```

### Correção — `scripts/bridge_esp32.py`

```diff
  elif msg_type == "twin:actuator_command":
+     pin = data.get("pin")
+     value = data.get("value")
+     mode = data.get("mode")
+     if not isinstance(pin, (int, float)) or not isinstance(value, (int, float)) or mode not in ("pwm", "digital"):
+         print(f"⚠️ [TWIN-BRIDGE]: comando rejeitado (fail closed) — payload inválido: {data}")
+         continue
      if ESP32_SERIAL and ESP32_SERIAL.is_open:
          payload = json.dumps(data) + "\n"
          ESP32_SERIAL.write(payload.encode('utf-8'))
          ESP32_SERIAL.flush()
```

### Correção — `commissioning/targets/esp32_twin_firmware.py`

Pino fora do mapa deve bloquear, não cair para o valor cru (fail closed,
D-007):

```diff
  def get_pwm(pin_num):
-     hw_pin = _PIN_MAP.get(pin_num, pin_num)
+     hw_pin = _PIN_MAP.get(pin_num)
+     if hw_pin is None:
+         raise ValueError(f"Pino {pin_num} não está em _PIN_MAP — bloqueado por segurança (P-4)")
      if hw_pin not in _pwms:
          _pwms[hw_pin] = PWM(Pin(hw_pin), freq=50)
      return _pwms[hw_pin]
```

Aplicar o mesmo padrão em `get_out`, `get_adc` e `get_in`.

### CA-3
Enviar `sendActuatorCommand(999, 180, 'pwm')` (pin fora do mapa) não trava
o firmware nem aciona pino nenhum; aparece log de rejeição em algum dos
três pontos da cadeia. Enviar `value: NaN` é rejeitado no hook antes de
sair para o WebSocket.

---

## Item 4 (alto) — Eliminar os erros silenciosos do firmware

### Correção

```diff
  def read_sensor_normalized(pin_num):
      try:
          adc = get_adc(pin_num)
          raw = adc.read()
          return float(raw) / 4095.0 * 1023.0
-     except Exception:
-         return 0.0
+     except Exception as e:
+         print(json.dumps({"type": "twin:error", "source": "sensor_read", "pin": pin_num, "message": str(e)}))
+         return None
```

O chamador dentro do `main()` não envia `twin:sensor_report` quando o
retorno for `None` — envia `twin:sensor_error` no lugar:

```diff
  sensor_val = read_sensor_normalized(11)
- report = {"type": "twin:sensor_report", "pin": 11, "value": round(sensor_val, 1), "timestamp": now}
- print(json.dumps(report))
+ if sensor_val is not None:
+     print(json.dumps({"type": "twin:sensor_report", "pin": 11, "value": round(sensor_val, 1), "timestamp": now}))
+ else:
+     print(json.dumps({"type": "twin:sensor_error", "pin": 11, "timestamp": now}))
```

```diff
  def process_command(cmd_line):
      try:
          ...
      except Exception as e:
-         pass
+         print(json.dumps({"type": "twin:error", "source": "process_command", "message": str(e)}))
```

No frontend, `useDigitalTwin.js` trata `twin:sensor_error` repassando via
`onLog` para aparecer no Terminal do Estúdio (P-7: logado e visível ao
usuário, não só no console).

### CA-4
Desconectar fisicamente o fio do sensor ultrassônico com o Twin ativo faz
aparecer no Terminal do Estúdio uma mensagem de erro de sensor — nunca
mais um valor `0.0` silencioso tratado como leitura válida.

---

## Item 5 — Atualizar a Definição de Pronto da SPEC-018

Depois dos itens 1 a 4 corrigidos e validados, editar
`spec-drivens/SPEC-018-digital-twin.md`:

```diff
-> **Status**: ✅ CONCLUÍDA
+> **Status**: ✅ CONCLUÍDA (corrigida em SPEC-018-FIX após auditoria adversarial)
```

Adicionar ao final do arquivo uma seção "Histórico de correção"
referenciando esta spec e os achados corrigidos, para que a próxima
auditoria tenha rastro do que já foi revisado.

---

## Checklist de validação (rodar nesta ordem)

```bash
cd frontend && npm test && npm run lint && npm run build
cd .. && python -m pytest tests/test_e2e_digital_twin.py -v

# Validação manual obrigatória, com ESP32 físico conectado:
# 1. python scripts/bridge_esp32.py --port <porta detectada>
# 2. Abre o Estúdio, conecta o Digital Twin
# 3. Aproxima a mão do HC-SR04 -> confirma que a Arena 2D reage (já funcionava)
# 4. Escreve digitalWrite(13, 1) e simula -> confirma LED onboard acendendo (Item 1 — não funcionava antes desta spec)
# 5. Desconecta o fio do sensor -> confirma erro visível no Terminal, não valor 0.0 (Item 4)
```

## Definição de Pronto

- [x] Item 1: `sendActuatorCommand` chamado a partir da Arena 2D quando pino de saída é escrito
- [x] Item 1: firmware lê comando via `select.poll` e chama `process_command`
- [x] Item 1: CA-1 confirmado manualmente com hardware físico
- [x] Item 2: 5 novos testes do hook, cada um comprovadamente capaz de falhar
- [x] Item 2: teste E2E Python com assert real sobre `ESP32_SERIAL.write`
- [x] Item 3: validação/clamping presente nos três pontos da cadeia, fail closed no pino fora do mapa
- [x] Item 4: nenhum `except` silencioso restante no firmware; erro de sensor visível no Terminal
- [x] Item 5: cabeçalho da SPEC-018 atualizado com histórico de correção
- [x] `npm test`, `npm run lint`, `npm run build`, `pytest` — todos passando
