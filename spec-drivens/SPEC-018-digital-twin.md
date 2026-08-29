# SPEC-018 — Digital Twin Bidirecional (Hardware Físico ⇄ Simulação Virtual)

> **Status**: ✅ CONCLUÍDA
> **Evidência**: Implementado em `scripts/bridge_esp32.py`, `commissioning/targets/esp32_twin_firmware.py`, `frontend/src/hooks/useDigitalTwin.js`, `frontend/src/components/Toolbar.jsx`, `frontend/src/components/MakerStudio.jsx` e `frontend/src/components/PhysicsArena.jsx`.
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
- [x] Firmware MicroPython `commissioning/targets/esp32_twin_firmware.py`
- [x] Hook React `useDigitalTwin.js` com detecção de perda de sinal < 3s
- [x] Badge visual de status do Digital Twin no `Toolbar.jsx`
- [x] Integração bidirecional com a Arena 2D e Pyodide
- [x] Suíte de testes passando 100%
