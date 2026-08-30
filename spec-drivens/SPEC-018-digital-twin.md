# SPEC-018 — Digital Twin Bidirecional (Hardware Físico ⇄ Simulação Virtual)

> **Status**: ✅ CONCLUÍDA (corrigida em SPEC-018-FIX após auditoria adversarial)
> **Evidência**: Implementado em `scripts/bridge_esp32.py`, `commissioning/targets/esp32_twin_firmware.py` (com `select.poll` e fail closed), `frontend/src/hooks/useDigitalTwin.js`, `frontend/src/components/Toolbar.jsx`, `frontend/src/components/MakerStudio.jsx` e `frontend/src/components/PhysicsArena.jsx`.
> **Prioridade**: P0 — Pilar central da plataforma de referência (IA física / robótica educacional)
> **Branch**: `spec/018-digital-twin`
> **Princípios em foco**: P-1, P-3, P-4, P-5, P-7, P-8

---

## 1. Contexto e Objetivo

O comissionamento físico (SPEC-019) permite gravar o código no microcontrolador em modo "disparar e esquecer".
O **Digital Twin Bidirecional (SPEC-018)** fecha o ciclo contínuo em tempo real:
- **Sensor Físico $\rightarrow$ Simulação Virtual**: O aluno aproxima a mão de um sensor ultrassônico real conectado ao ESP32 via USB/Serial, e o robô na Arena 2D detecta o obstáculo e reage imediatamente.
- **Simulação Virtual $\rightarrow$ Atuador Físico**: Quando a lógica do robô no navegador aciona os motores PWM ou acende o LED, os atuadores físicos reais na bancada se movem e acendem simultaneamente.

---

## 2. Decisões Técnicas Resolvidas

1. **Frequência de Atualização (20 Hz / 50 ms)**:
   - Taxa ideal para controle de robôs didáticos sem sobrecarregar a porta serial USB ou o event loop do navegador.
2. **Comportamento sob Desconexão (Fail-Safe < 3s — P-7)**:
   - Se o cabo USB for desconectado ou o sinal for perdido por mais de 3 segundos, o sistema transiciona visualmente para `🔴 DESCONECTADO (Modo Simulação Pura)` e reverte para as entradas virtuais sem travar ou congelar a simulação.
3. **Autoridade em Caso de Divergência**:
   - Quando o Digital Twin está conectado, os pinos de entrada configurados no hardware têm autoridade sobre os sliders virtuais. Quando desconectado, o controle volta para os sliders virtuais da interface.
4. **Validação na Borda e Limite de Recursos (P-4 Zero-Trust)**:
   - Todo payload JSON é validado na borda com checagem de tipos numéricos e clamping de faixas (`analogRead`: 0..1023, `PWM`: 0..255, `digital`: 0..1).
5. **Custo Operacional Zero (D-012)**:
   - A ponte serial roda na máquina local do usuário via script Python (`scripts/bridge_esp32.py`) ou WebSerial nativo, sem exigir VPS ou servidor dedicado na nuvem.

---

## 3. Protocolo de Mensagens JSON

```json
// Relatório de Sensor (ESP32 -> Estúdio)
{
  "type": "twin:sensor_report",
  "pin": 11,
  "value": 34.5,
  "timestamp": 1724970000000
}

// Comando de Atuador (Estúdio -> ESP32)
{
  "type": "twin:actuator_command",
  "pin": 9,
  "value": 180,
  "mode": "pwm"
}

// Heartbeat / Ping-Pong
{
  "type": "twin:ping",
  "timestamp": 1724970000000
}
```

---

## 4. Definição de Pronto

- [x] Script de ponte serial local `scripts/bridge_esp32.py`
- [x] Firmware MicroPython `commissioning/targets/esp32_twin_firmware.py` com `select.poll`
- [x] Hook React `useDigitalTwin.js` com detecção de perda de sinal < 3s
- [x] Badge visual de status do Digital Twin no `Toolbar.jsx`
- [x] Integração bidirecional com a Arena 2D e Pyodide
- [x] Suíte de testes com mocks reais e fail-safe passando 100%

---

## 5. Histórico de Correção (SPEC-018-FIX)

- **Item 1 (Simulação $\rightarrow$ Atuador Físico):** Conectado `sendActuatorCommand` em `MakerStudio.jsx` para despachar todas as saídas simuladas de atuadores (PWM e digital) para a placa física. Firmware MicroPython atualizado com `select.poll(0)` não-bloqueante no `main()`.
- **Item 2 (Testes Reais de Comportamento):** Reescrevemos `digitalTwin.test.js` com `renderHook` e mock de WebSocket real testando abertura, envio de comando de atuador, recepção de telemetria e timer de fail-safe de 3s. No teste E2E Python (`test_e2e_digital_twin.py`), adicionamos mock de `serial.Serial` com asserção real de escrita serial.
- **Item 3 (Validação de Borda Fail-Closed):** Clamping e verificação de tipos numéricos finitos em `useDigitalTwin.js`, verificação de tipos e modo em `bridge_esp32.py`, e bloqueio fail-closed de pinos fora de `_PIN_MAP` no firmware do ESP32.
- **Item 4 (Erros Propagados P-7):** Removidos `except: pass` do firmware. Leituras inválidas de sensor geram `twin:sensor_error` visível no Terminal do usuário em vez de zeros falsos.
