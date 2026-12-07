# 🤖 Artifex

> **Plataforma Educacional de Referência em Simulação de Robótica, IA Física e Hardware Físico**  
> *Do primeiro circuito virtual até a placa física real em segundos.*
>
> Nome anterior do projeto: Maker Lab / CreareLabs. O nome oficial agora é **Artifex**.

[![License: MPL 2.0](https://img.shields.io/badge/License-MPL_2.0-brightgreen.svg)](https://opensource.org/licenses/MPL-2.0)
[![Python: 3.11+](https://img.shields.io/badge/Python-3.11+-blue.svg)](https://www.python.org/)
[![React: 19](https://img.shields.io/badge/React-19-61dafb.svg)](https://react.dev/)
[![WASM: Pyodide](https://img.shields.io/badge/Pyodide-WASM-yellowgreen.svg)](https://pyodide.org/)

---

## 🌟 O que é o Artifex?

O **Artifex** é a primeira plataforma educacional que **fecha o ciclo completo da simulação ao hardware real**:
1. **Bancada Interativa**: Conecte sensores (LDR, PIR, DHT11, Ultrassônico) e atuadores (LED, Motores DC, Servos, Buzzer) em uma bancada estilo nó visual (React Flow).
2. **Programação Dupla**:
   - **Folha de Eventos Visual**: Lógica estilo Construct 3 (SE tal sensor ler X $\rightarrow$ ENTÃO execute Y) para iniciantes.
   - **Editor Monaco (Python Puro)**: Código Python limpo com `RPi.GPIO`, `analogRead`, `digitalWrite` e `pwmWrite`.
3. **Simulação 100% no Navegador (Pyodide WASM)**:
   - Execução cooperativa assíncrona com sliders reativos e injeção de sinais em tempo real.
   - Proteção de segurança **AST Guard (Zero-Trust)**: bloqueia chamadas perigosas (`import os`, `subprocess`) antes de qualquer execução.
4. **Arena 2D (Física com Matter.js)**:
   - Cinemática de robô de duas rodas e raycasting de sonar HC-SR04 com detecção de obstáculos e colisão.
5. **Arena 3D (Three.js)**:
   - Validação dimensional: importe o arquivo `.stl` do seu chassi 3D, sobreponha footprints de componentes reais e exporte gabaritos de furação em `.svg`.
6. **🚀 Comissionamento Físico (ESP32 / Arduino Uno / Raspberry Pi)**:
   - Valida o código no **AST Guard**, calcula o hash criptográfico **SHA-256**, transpila para MicroPython (ESP32), C++ `.ino` (Arduino Uno) ou CPython (Raspberry Pi) e gera o comando de gravação (`flash_esp32.py`, `flash_arduino.py` ou `curl | bash`).
7. **🟢 Digital Twin Bidirecional (Tempo Real @ 20Hz)**:
   - Sensores físicos reais conectados à placa ESP32 alimentam o robô simulado na tela.
   - Motores comandados no simulador acionam atuadores reais na bancada.
   - Fail-safe automático: detecção de desconexão física em menos de 3 segundos sem congelar o navegador.

---

## 🚀 Como Iniciar em 5 Minutos

### 1. Pré-requisitos
- Node.js 20+
- Python 3.11+

### 2. Instalação e Execução

```bash
# Clone o repositório
git clone https://github.com/rodrigoffreir3/Artifex.git
cd Artifex

# 1. Inicie o Frontend
cd frontend
npm install
npm run dev
# O estúdio estará disponível em http://localhost:5173

# 2. Inicie o Backend (Gateway & Banco de Dados)
# Em outro terminal na raiz do projeto:
pip install -r requirements.txt
python brain/simulation_gateway.py
# Backend ativo em http://localhost:5000 (ou defina PORT=5001 e VITE_API_URL=http://localhost:5001)
```

---

## 🔌 Digital Twin e Hardware Físico

Para conectar o simulador a uma placa física **ESP32**:

1. Instale as ferramentas de comunicação:
   ```bash
   pip install mpremote pyserial websockets
   ```
2. Inicie a ponte local do Digital Twin:
   ```bash
   # Com placa conectada via USB:
   python scripts/bridge_esp32.py

   # Ou em modo SIMULADOR (sem necessidade de placa física):
   python scripts/bridge_esp32.py --simulate
   ```
3. No topo do Estúdio, clique no botão **⚪ TWIN OFFLINE** para sincronizar. O indicador mudará para **🟢 TWIN ONLINE** e os dados começarão a fluir em tempo real!

---

## 📁 Arquitetura do Projeto

```
Artifex/
├── brain/                   # API Gateway Flask, Autenticação JWT e Rotas de Projetos
├── commissioning/           # Shims de Hardware (ESP32, RPi), Transpilador Arduino Uno (.ino) e AST Guard
│   ├── targets/             # esp32_shim.py, rpi_shim.py, arduino_uno_codegen.py, esp32_twin_firmware.py
│   ├── ast_guard.py         # Sandbox e validador de segurança estática
│   └── transpiler.py        # Roteamento de alvos, injeção de shims e geração .ino
├── frontend/                # Interface React 19 + Vite + TailwindCSS
│   ├── src/components/      # MakerStudio, Arena3D, PhysicsArena, EventSheet, CommissionModal
│   ├── src/hooks/           # usePyodide.js (WASM), useDigitalTwin.js (WebSocket 20Hz)
│   └── src/workers/         # pyodide.worker.js (Worker com loop cooperativo assíncrono)
├── scripts/                 # Utilitários de gravação e ponte serial
│   ├── flash_esp32.py       # Gravador USB ESP32 com validação SHA-256 (suporta ARTIFEX_API_URL / PORT)
│   ├── flash_arduino.py     # Gravador USB Arduino Uno via arduino-cli com validação SHA-256
│   └── bridge_esp32.py      # Ponte Serial/WebSocket bidirecional
├── spec-drivens/            # Especificações formais e Constituição do sistema (v4)
└── tests/                   # Bateria completa de testes automatizados (Pytest & Vitest)
```

---

## 🛡️ Licença

Este projeto é software livre distribuído sob os termos da **[Mozilla Public License 2.0 (MPL 2.0)](./LICENSE)**.
