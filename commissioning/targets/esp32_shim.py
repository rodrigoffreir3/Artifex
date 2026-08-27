# Shim de compatibilidade Maker Lab -> ESP32 (MicroPython)
# SPEC-019: Contrato imutavel de compatibilidade de hardware

from machine import Pin as _Pin, PWM as _PWM, ADC as _ADC
import time

_pins_out = {}
_pins_in = {}
_pwms = {}
_adcs = {}

# Mapeamento transparente de pinos padrao do simulador Maker Lab para pinos seguros do ESP32
# Permite que projetos criados na bancada virtual funcionem no ESP32 fisico sem alteracao
_PIN_ALIASES = {
    9: 18,   # Motor Esquerdo (RPi 9 -> ESP32 GPIO 18 PWM)
    10: 19,  # Motor Direito  (RPi 10 -> ESP32 GPIO 19 PWM)
    11: 34,  # Sensor Ultrassonico ADC (RPi 11 -> ESP32 GPIO 34 ADC1_CH6)
}

# Pinos proibidos no ESP32 WROOM (conectados a memoria flash interna SPI)
# Usar esses pinos trava a placa imediatamente (R-1)
_RESERVED_PINS = {6, 7, 8, 9, 10, 11}

def _validate_safe_pin(pin):
    p = int(pin)
    # Se for um pino padrao do simulador com alias seguro, utiliza o alias
    if p in _PIN_ALIASES:
        return _PIN_ALIASES[p]

    if p in _RESERVED_PINS:
        raise ValueError(
            f"PINO_RESERVADO: O pino GPIO {p} e reservado para a memoria flash interna do ESP32 "
            "e nao pode ser utilizado para sensores/atuadores. Utilize pinos seguros como GPIO 2, 4, 5, 12-19, 21-23, 25-27, 32-35."
        )
    return p

def _get_out(pin):
    p = _validate_safe_pin(pin)
    if p not in _pins_out:
        _pins_out[p] = _Pin(p, _Pin.OUT)
    return _pins_out[p]

def _get_in(pin):
    p = _validate_safe_pin(pin)
    if p not in _pins_in:
        _pins_in[p] = _Pin(p, _Pin.IN)
    return _pins_in[p]

def digitalWrite(pin, value):
    _get_out(int(pin)).value(1 if int(value) else 0)

def digitalRead(pin):
    return int(_get_in(int(pin)).value())

def analogRead(pin):
    p = _validate_safe_pin(pin)
    if p not in _adcs:
        adc = _ADC(_Pin(p))
        adc.atten(_ADC.ATTN_11DB)   # Faixa completa ~0-3.3V
        _adcs[p] = adc
    # Normalizacao de escala (RF-1 Decisao A): Converte o ADC nativo de 12-bits do ESP32 (0..4095)
    # para a faixa padrao de 10-bits do simulador Maker Lab (0..1023)
    raw_val = _adcs[p].read()
    return float(raw_val) / 4095.0 * 1023.0

def analogWrite(pin, value):
    pwmWrite(pin, value, 50)

def pwmWrite(pin, value, duty=50):
    p = _validate_safe_pin(pin)
    if p not in _pwms:
        _pwms[p] = _PWM(_Pin(p), freq=50)
    # duty_u16 no MicroPython aceita 0..65535 (mapeado a partir de valor 0..255)
    duty_cycle = int(max(0.0, min(65535.0, float(value) / 255.0 * 65535.0)))
    _pwms[p].duty_u16(duty_cycle)

class _GPIO:
    BCM = 11; BOARD = 10; OUT = 0; IN = 1; HIGH = 1; LOW = 0
    def setmode(self, *a): pass
    def setup(self, *a): pass
    def setwarnings(self, *a): pass
    def output(self, pin, val): digitalWrite(pin, val)
    def input(self, pin): return digitalRead(pin)
    def cleanup(self, *a):
        for p in _pwms.values():
            try:
                p.deinit()
            except Exception:
                pass

GPIO = _GPIO()
