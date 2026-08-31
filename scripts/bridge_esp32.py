#!/usr/bin/env python3
"""
Maker Lab / CreareLabs — Ponte Serial/WebSocket para Digital Twin (SPEC-018 & SPEC-022)
Conecta a porta USB Serial do ESP32 ao navegador via WebSocket local e classifica o estado físico do robô.
"""

import sys
import os
import json
import time
import asyncio
import argparse
from pathlib import Path

# Adiciona a raiz do projeto ao path para importar commissioning.state_classifier
ROOT_DIR = Path(__file__).resolve().parent.parent
if str(ROOT_DIR) not in sys.path:
    sys.path.insert(0, str(ROOT_DIR))

from commissioning.state_classifier import StateClassifier

try:
    import websockets
except ImportError:
    websockets = None

try:
    import serial
    import serial.tools.list_ports
except ImportError:
    serial = None

CONNECTED_CLIENTS = set()
ESP32_SERIAL = None
STATE_CLASSIFIER = StateClassifier()

async def handle_websocket_client(websocket):
    CONNECTED_CLIENTS.add(websocket)
    print(f"🔌 [TWIN-BRIDGE]: Cliente Web conectado ({len(CONNECTED_CLIENTS)} ativos)")
    
    # Envia status inicial com estado físico atual
    await websocket.send(json.dumps({
        "type": "twin:status",
        "status": "connected",
        "device": "ESP32",
        "physical_state": STATE_CLASSIFIER.current_state,
        "timestamp": int(time.time() * 1000)
    }))

    try:
        async for message in websocket:
            try:
                data = json.loads(message)
                msg_type = data.get("type")

                if msg_type == "twin:ping":
                    await websocket.send(json.dumps({"type": "twin:pong", "timestamp": int(time.time() * 1000)}))

                elif msg_type == "twin:actuator_command":
                    pin = data.get("pin")
                    value = data.get("value")
                    mode = data.get("mode")
                    if not isinstance(pin, (int, float)) or not isinstance(value, (int, float)) or mode not in ("pwm", "digital"):
                        print(f"⚠️ [TWIN-BRIDGE]: comando rejeitado (fail closed) — payload inválido: {data}")
                        continue

                    # Atualiza o classificador de estado físico (SPEC-022 RF-1/RF-2)
                    ev = STATE_CLASSIFIER.on_actuator_command()
                    if ev:
                        await broadcast_to_clients(ev)

                    # Envia comando de atuador validado para a porta serial do ESP32
                    if ESP32_SERIAL and ESP32_SERIAL.is_open:
                        payload = json.dumps(data) + "\n"
                        ESP32_SERIAL.write(payload.encode('utf-8'))
                        ESP32_SERIAL.flush()

            except Exception as e:
                print(f"⚠️ [TWIN-BRIDGE]: Erro ao processar mensagem do cliente: {e}")

    except Exception:
        pass
    finally:
        CONNECTED_CLIENTS.discard(websocket)
        print(f"🔌 [TWIN-BRIDGE]: Cliente Web desconectado ({len(CONNECTED_CLIENTS)} restantes)")

async def broadcast_to_clients(data_dict):
    if not CONNECTED_CLIENTS:
        return
    msg = json.dumps(data_dict)
    disconnected = set()
    for ws in list(CONNECTED_CLIENTS):
        try:
            await ws.send(msg)
        except Exception:
            disconnected.add(ws)
    CONNECTED_CLIENTS.difference_update(disconnected)

async def state_monitor_loop():
    """Monitora periodicamente transições de estado por inatividade (moving -> idle) (SPEC-022 RF-1/RF-2)."""
    while True:
        try:
            ev = STATE_CLASSIFIER.update()
            if ev:
                await broadcast_to_clients(ev)
        except Exception as e:
            print(f"⚠️ [TWIN-BRIDGE]: Erro no loop do classificador de estado: {e}")
        await asyncio.sleep(0.02)

async def serial_reader_loop(port_name, baudrate=115200, simulate=False):
    global ESP32_SERIAL
    sim_dist = 60.0
    sim_dir = -1.0

    while True:
        if simulate:
            # Modo simulado: gera leituras de sensor periódicas a 20Hz (50ms)
            await asyncio.sleep(0.05)
            sim_dist += sim_dir * 1.5
            if sim_dist <= 15.0:
                sim_dir = 1.0
            elif sim_dist >= 80.0:
                sim_dir = -1.0

            report = {
                "type": "twin:sensor_report",
                "pin": 11,
                "value": round(sim_dist, 1),
                "timestamp": int(time.time() * 1000)
            }
            await broadcast_to_clients(report)
            continue

        if serial is None:
            print("❌ 'pyserial' não está instalado. Instale com: pip install pyserial")
            await asyncio.sleep(2)
            continue

        try:
            if not ESP32_SERIAL or not ESP32_SERIAL.is_open:
                print(f"🔄 Conectando à porta serial {port_name} ({baudrate} bps)...")
                ESP32_SERIAL = serial.Serial(port_name, baudrate=baudrate, timeout=0.1)
                print(f"✅ Conectado ao ESP32 na porta {port_name}!")
                ev = STATE_CLASSIFIER.on_connect()
                if ev:
                    await broadcast_to_clients(ev)

            line = ESP32_SERIAL.readline().decode('utf-8', errors='ignore').strip()
            if line:
                if line.startswith('{') and line.endswith('}'):
                    try:
                        data = json.loads(line)
                        await broadcast_to_clients(data)
                    except json.JSONDecodeError:
                        pass
                else:
                    print(f"[ESP32 LOG]: {line}")

            await asyncio.sleep(0.005)

        except Exception as e:
            print(f"⚠️ Porta serial desconectada ou indisponível: {e}")
            if ESP32_SERIAL:
                try:
                    ESP32_SERIAL.close()
                except Exception:
                    pass
                ESP32_SERIAL = None
            
            # Notifica desconexão para o classificador de estado (RF-3 - P-7)
            ev = STATE_CLASSIFIER.on_disconnect()
            if ev:
                await broadcast_to_clients(ev)

            await asyncio.sleep(2)

def autodetect_port():
    if serial is None:
        return None
    ports = list(serial.tools.list_ports.comports())
    for p in ports:
        desc = (p.description or "").lower()
        if "usb" in desc or "ch340" in desc or "cp210" in desc or "uart" in desc:
            return p.device
    if ports:
        return ports[0].device
    return "COM3" if os.name == 'nt' else "/dev/ttyUSB0"

async def main_async(port, ws_port, simulate):
    print("=" * 65)
    print("🤖 CreareLabs / Maker Lab — Ponte Digital Twin ESP32 (SPEC-018 & SPEC-022)")
    print("=" * 65)
    print(f"🌐 Servidor WebSocket escutando em ws://localhost:{ws_port}")
    if simulate:
        print("🎮 MODO SIMULADOR ATIVO: Gerando telemetria virtual de sensor")
    else:
        print(f"🔌 Porta Serial Alvo: {port}")
    print("=" * 65)

    if websockets is None:
        print("❌ 'websockets' não está instalado. Instale com: pip install websockets")
        sys.exit(1)

    # Inicia servidor WebSocket
    ws_server = await websockets.serve(handle_websocket_client, "localhost", ws_port)

    # Inicia loop de leitura serial / simulador e loop do classificador de estado
    serial_task = asyncio.create_task(serial_reader_loop(port, simulate=simulate))
    state_task = asyncio.create_task(state_monitor_loop())

    await asyncio.gather(ws_server.wait_closed(), serial_task, state_task)

def main():
    parser = argparse.ArgumentParser(description="Ponte Serial/WebSocket para Digital Twin ESP32")
    parser.add_argument('--port', default=None, help="Porta serial do ESP32 (ex: COM3, /dev/ttyUSB0)")
    parser.add_argument('--ws-port', type=int, default=8765, help="Porta para o servidor WebSocket (default: 8765)")
    parser.add_argument('--simulate', action='store_true', help="Ativar gerador virtual de sinais para testes sem placa física")

    args = parser.parse_args()
    port = args.port or autodetect_port()

    try:
        asyncio.run(main_async(port, args.ws_port, args.simulate))
    except KeyboardInterrupt:
        print("\n🛑 Ponte Digital Twin encerrada pelo usuário.")

if __name__ == '__main__':
    main()
