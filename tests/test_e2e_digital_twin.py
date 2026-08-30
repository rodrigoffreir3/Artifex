import json
import asyncio
import pytest
from unittest.mock import MagicMock, patch

try:
    import websockets
except ImportError:
    websockets = None

from scripts.bridge_esp32 import handle_websocket_client, broadcast_to_clients

@pytest.mark.skipif(websockets is None, reason="websockets library not installed")
def test_e2e_digital_twin_websocket_protocol():
    """
    E2E Test:
    1. Sobe servidor WebSocket local do Digital Twin em porta aleatória
    2. Conecta cliente WebSocket simulando o estúdio React
    3. Recebe mensagem inicial twin:status
    4. Envia ping e recebe twin:pong
    5. Dispara broadcast de sensor_report (pino 11, dist 24.5cm)
    6. Envia comando de atuador (motor PWM pino 9, 200) e verifica chamada em ESP32_SERIAL.write
    """
    async def run_test():
        async def mock_handler(ws):
            await handle_websocket_client(ws)

        # Sobe servidor em porta efêmera (0)
        server = await websockets.serve(mock_handler, "127.0.0.1", 0)
        host, port = server.sockets[0].getsockname()
        ws_uri = f"ws://{host}:{port}"

        try:
            async with websockets.connect(ws_uri) as client_ws:
                # 1. Recebe status inicial
                msg_status_raw = await asyncio.wait_for(client_ws.recv(), timeout=2.0)
                msg_status = json.loads(msg_status_raw)
                assert msg_status["type"] == "twin:status"
                assert msg_status["status"] == "connected"
                assert msg_status["device"] == "ESP32"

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
                    await asyncio.sleep(0.05)
                    mock_serial.write.assert_called_once()
                    written = json.loads(mock_serial.write.call_args[0][0].decode('utf-8').strip())
                    assert written['pin'] == 9
                    assert written['value'] == 200

        finally:
            server.close()
            await server.wait_closed()

    asyncio.run(run_test())
