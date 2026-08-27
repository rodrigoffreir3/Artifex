# Guia de Comissionamento e Setup do ESP32 (SPEC-019)

O **Maker Lab PaaS** fecha o ciclo entre a simulação virtual e o hardware físico. Este guia ensina como preparar o seu microcontrolador **ESP32** para receber códigos diretamente do Maker Lab Studio através do cabo USB Serial com um único clique.

---

## 🔌 1. Requisitos no seu Notebook/Computador

Instale a ferramenta oficial de comunicação serial MicroPython:

```bash
pip install mpremote esptool
```

---

## ⚡ 2. Gravação Única do Firmware MicroPython no ESP32

> **Nota**: Esse procedimento é feito **apenas 1 vez por placa**. Depois disso, a placa fica pronta para comissionamentos ilimitados.

1. Baixe o firmware oficial MicroPython para ESP32 (.bin):
   - [Download Firmware Oficial MicroPython ESP32](https://micropython.org/download/esp32/)
2. Conecte o ESP32 na porta USB do seu computador.
3. Apague a memória flash da placa:
   ```bash
   esptool.py --chip esp32 erase_flash
   ```
4. Grave o firmware baixado:
   ```bash
   esptool.py --chip esp32 --port COM3 write_flash -z 0x1000 ESP32_GENERIC-*.bin
   ```
   *(No Linux/macOS, substitua `COM3` por `/dev/ttyUSB0` ou `/dev/ttyACM0`).*

---

## 🚀 3. Como Comissionar um Projeto do Maker Lab para o ESP32

1. No **Maker Lab Studio**, monte o seu circuito (ou use a Folha de Eventos / Editor Monaco).
2. Clique no botão azul **"🚀 COMISSIONAR"** na barra superior.
3. Escolha o alvo **ESP32 (MicroPython)**.
4. O sistema irá:
   - Validar a segurança do código via AST Guard.
   - Transpilar o código para a API nativa do ESP32 com normalização de ADC.
   - Gerar o hash criptográfico **SHA-256**.
5. Clique em **"COPIAR COMANDO"** e execute no terminal do seu computador:
   ```bash
   python scripts/flash_esp32.py --uuid <UUID_GERADO> --sha256 <SHA256_GERADO>
   ```
6. O script validará o SHA-256, gravará o código no ESP32 como `:main.py` e reiniciará a placa automaticamente.

**Pronto! O seu circuito físico estará funcionando na mesma hora.**

---

## 🛡️ Tabela de Pinos Seguros do ESP32

| Tipo | Pinos Seguros (Recomendados) | Pinos Proibidos (Reservados Flash SPI) |
| :--- | :--- | :--- |
| **Digitais / LED / Relé** | GPIO 2, 4, 5, 12, 13, 14, 15, 16, 17, 18, 19, 21, 22, 23 | ⚠️ **GPIO 6 a 11** (Travam o ESP32) |
| **Analógicos / Sensores (ADC)**| GPIO 32, 33, 34, 35, 36, 39 | - |
| **PWM / Motores / Servos** | GPIO 2, 4, 5, 12, 13, 14, 15, 18, 19, 21, 22, 23 | - |
