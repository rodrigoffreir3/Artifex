import json
import asyncio
import pytest
from unittest.mock import MagicMock, patch

try:
    import websockets
except ImportError:
    websockets = None

from scripts.bridge_esp32 import handle_websocket_client, broadcast_to_clients, STATE_CLASSIFIER

@pytest.mark.skipif(websockets is None, reason="websockets library not installed")
def test_e2e_digital_twin_websocket_protocol():
    """
    E2E Test:
    1. Sobe servidor WebSocket local do Digital Twin em porta aleatória
    2. Conecta cliente WebSocket simulando o estúdio React
    3. Recebe mensagem inicial twin:status com physical_state
    4. Envia ping e recebe twin:pong
    5. Dispara broadcast de sensor_report (pino 11, dist 24.5cm)
    6. Envia comando de atuador (motor PWM pino 9, 200) e verifica chamada em ESP32_SERIAL.write
    7. Valida emissão de twin:physical_state (idle -> moving) (SPEC-022 Teste 4)
    8. Valida transição por inatividade (moving -> idle) (SPEC-022 Teste 4)
    9. Valida desconexão gerando physical_state 'unknown' (SPEC-022 Teste 5)
    """
    async def run_test():
        async def mock_handler(ws):
            await handle_websocket_client(ws)

        # Reseta o classificador para estado inicial conhecido
        STATE_CLASSIFIER.current_state = "idle"
        STATE_CLASSIFIER.previous_state = None
        STATE_CLASSIFIER.last_actuator_command_ts = None
        STATE_CLASSIFIER.is_connected = True

        # Sobe servidor em porta efêmera (0)
        server = await websockets.serve(mock_handler, "127.0.0.1", 0)
        host, port = server.sockets[0].getsockname()
        ws_uri = f"ws://{host}:{port}"

        try:
            import inspect
            connect_kwargs = {}
            if "proxy" in inspect.signature(websockets.connect).parameters:
                connect_kwargs["proxy"] = None
            async with websockets.connect(ws_uri, **connect_kwargs) as client_ws:
                # 1. Recebe status inicial com physical_state (SPEC-022)
                msg_status_raw = await asyncio.wait_for(client_ws.recv(), timeout=2.0)
                msg_status = json.loads(msg_status_raw)
                assert msg_status["type"] == "twin:status"
                assert msg_status["status"] == "connected"
                assert msg_status["device"] == "ESP32"
                assert "physical_state" in msg_status

                # 2. Envia Ping
                await client_ws.send(json.dumps({"type": "twin:ping", "timestamp": 12345}))
                msg_pong_raw = await asyncio.wait_for(client_ws.recv(), timeout=2.0)
                msg_pong = json.loads(msg_pong_raw)
                assert msg_pong["type"] == "twin:pong"

                # 3. Simula broadcast de leitura do sensor vinda do ESP32
                sensor_payload = {
                    "type": "twin:sensor_report",
                    "pin": 11,
                    "value": 24.5,
                    "timestamp": 123456
                }
                await broadcast_to_clients(sensor_payload)
                msg_sensor_raw = await asyncio.wait_for(client_ws.recv(), timeout=2.0)
                msg_sensor = json.loads(msg_sensor_raw)
                assert msg_sensor["type"] == "twin:sensor_report"
                assert msg_sensor["pin"] == 11
                assert msg_sensor["value"] == 24.5

                # 4. Envia comando de atuador do estúdio para o hardware com mock de serial e asserção real
                actuator_cmd = {
                    "type": "twin:actuator_command",
                    "pin": 9,
                    "value": 200,
                    "mode": "pwm"
                }

                with patch('scripts.bridge_esp32.ESP32_SERIAL') as mock_serial:
                    mock_serial.is_open = True
                    await client_ws.send(json.dumps(actuator_cmd))
                    
                    # 5. Recebe evento de transição de estado físico (idle -> moving) (SPEC-022 Teste 4)
                    msg_state_raw = await asyncio.wait_for(client_ws.recv(), timeout=2.0)
                    msg_state = json.loads(msg_state_raw)
                    assert msg_state["type"] == "twin:physical_state"
                    assert msg_state["state"] == "moving"
                    assert msg_state["previous_state"] == "idle"

                    await asyncio.sleep(0.05)
                    mock_serial.write.assert_called_once()
                    written = json.loads(mock_serial.write.call_args[0][0].decode('utf-8').strip())
                    assert written['pin'] == 9
                    assert written['value'] == 200

                # 6. Força expiração do threshold de inatividade (moving -> idle)
                now_future = int(time.time() * 1000) + 1000
                ev_idle = STATE_CLASSIFIER.update(now_ts_ms=now_future)
                assert ev_idle is not None
                await broadcast_to_clients(ev_idle)

                msg_idle_raw = await asyncio.wait_for(client_ws.recv(), timeout=2.0)
                msg_idle = json.loads(msg_idle_raw)
                assert msg_idle["type"] == "twin:physical_state"
                assert msg_idle["state"] == "idle"
                assert msg_idle["previous_state"] == "moving"

                # 7. Simula desconexão do hardware (idle -> unknown) (SPEC-022 Teste 5)
                ev_disc = STATE_CLASSIFIER.on_disconnect()
                assert ev_disc is not None
                await broadcast_to_clients(ev_disc)

                msg_disc_raw = await asyncio.wait_for(client_ws.recv(), timeout=2.0)
                msg_disc = json.loads(msg_disc_raw)
                assert msg_disc["type"] == "twin:physical_state"
                assert msg_disc["state"] == "unknown"
                assert msg_disc["previous_state"] == "idle"

        finally:
            server.close()
            await server.wait_closed()

    import time
    asyncio.run(run_test())
