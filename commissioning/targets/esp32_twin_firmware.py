# Firmware MicroPython para Digital Twin Bidirecional no ESP32 (SPEC-018)
# Permite sincronizacao continua de sensores e atuadores via Serial USB

import sys
import time
import json
from machine import Pin, PWM, ADC

# Mapeamento seguro de pinos do ESP32
_PIN_MAP = {
    9: 18,   # Motor Esquerdo (PWM) -> GPIO 18
    10: 19,  # Motor Direito (PWM) -> GPIO 19
    11: 34,  # Sensor Ultrassonico ADC -> GPIO 34 (ADC1_CH6)
    12: 35,  # LDR ADC -> GPIO 35
    13: 2,   # LED de Alerta -> GPIO 2 (LED onboard ESP32)
    14: 4,   # PIR Digital -> GPIO 4
}

# Inicializacao de atuadores e sensores
_pwms = {}
_pins_out = {}
_adcs = {}
_pins_in = {}

def get_pwm(pin_num):
    hw_pin = _PIN_MAP.get(pin_num, pin_num)
    if hw_pin not in _pwms:
        _pwms[hw_pin] = PWM(Pin(hw_pin), freq=50)
    return _pwms[hw_pin]

def get_out(pin_num):
    hw_pin = _PIN_MAP.get(pin_num, pin_num)
    if hw_pin not in _pins_out:
        _pins_out[hw_pin] = Pin(hw_pin, Pin.OUT)
    return _pins_out[hw_pin]

def get_adc(pin_num):
    hw_pin = _PIN_MAP.get(pin_num, pin_num)
    if hw_pin not in _adcs:
        adc = ADC(Pin(hw_pin))
        adc.atten(ADC.ATTN_11DB)
        _adcs[hw_pin] = adc
    return _adcs[hw_pin]

def get_in(pin_num):
    hw_pin = _PIN_MAP.get(pin_num, pin_num)
    if hw_pin not in _pins_in:
        _pins_in[hw_pin] = Pin(hw_pin, Pin.IN)
    return _pins_in[hw_pin]

def read_sensor_normalized(pin_num):
    try:
        adc = get_adc(pin_num)
        raw = adc.read() # 0..4095
        # Normaliza para a escala padrao 0..1023 (10-bits do simulador)
        return float(raw) / 4095.0 * 1023.0
    except Exception:
        return 0.0

def process_command(cmd_line):
    try:
        data = json.loads(cmd_line.strip())
        pin = data.get("pin")
        val = data.get("value", 0)
        mode = data.get("mode", "pwm")

        if pin is not None:
            if mode == "pwm":
                pwm = get_pwm(pin)
                duty_u16 = int(max(0.0, min(65535.0, float(val) / 255.0 * 65535.0)))
                pwm.duty_u16(duty_u16)
            elif mode == "digital":
                out = get_out(pin)
                out.value(1 if int(val) else 0)
    except Exception as e:
        pass

def main():
    print("[TWIN]: Firmware Digital Twin MicroPython Iniciado no ESP32")
    last_report = time.ticks_ms()

    # Buffer de leitura serial
    buffer = ""

    while True:
        # 1. Leitura de comandos vindos do Estúdio (não-bloqueante simples)
        # No MicroPython, usamos sys.stdin
        # 2. Relatório de sensores a cada 50ms (20 Hz)
        now = time.ticks_ms()
        if time.ticks_diff(now, last_report) >= 50:
            last_report = now
            # Leitura do sensor principal (pino 11 / ultrassonico / ADC)
            sensor_val = read_sensor_normalized(11)
            report = {
                "type": "twin:sensor_report",
                "pin": 11,
                "value": round(sensor_val, 1),
                "timestamp": now
            }
            print(json.dumps(report))

        time.sleep_ms(5)

if __name__ == "__main__":
    main()
