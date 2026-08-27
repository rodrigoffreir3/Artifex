# Shim de compatibilidade Maker Lab -> Raspberry Pi (CPython / RPi.GPIO)
# SPEC-019: Contrato imutavel de compatibilidade de hardware

import RPi.GPIO as _RPi
import time

_RPi.setmode(_RPi.BCM)
_RPi.setwarnings(False)

_configured_out = set()
_configured_in = set()
_pwms = {}

def digitalWrite(pin, value):
    p = int(pin)
    if p not in _configured_out:
        _RPi.setup(p, _RPi.OUT)
        _configured_out.add(p)
    _RPi.output(p, 1 if int(value) else 0)

def digitalRead(pin):
    p = int(pin)
    if p not in _configured_in:
        _RPi.setup(p, _RPi.IN)
        _configured_in.add(p)
    return int(_RPi.input(p))

def analogRead(pin):
    # Raspberry Pi nao possui conversor ADC nativo.
    # Sem um chip conversor ADC externo (ex: MCP3008 via SPI), falhar alto e visivelmente (P-7)
    raise NotImplementedError(
        "Raspberry Pi nao possui conversor ADC nativo. "
        "Use ESP32 para leitura analogica direta, ou conecte um chip ADC externo como MCP3008 via SPI."
    )

def pwmWrite(pin, value, duty=50):
    p = int(pin)
    if p not in _pwms:
        _RPi.setup(p, _RPi.OUT)
        _pwms[p] = _RPi.PWM(p, 50)
        _pwms[p].start(0)
    # DutyCycle no RPi.GPIO aceita porcentagem 0..100%
    duty_cycle = max(0.0, min(100.0, float(value) / 255.0 * 100.0))
    _pwms[p].ChangeDutyCycle(duty_cycle)

def analogWrite(pin, value):
    pwmWrite(pin, value, 50)

class _GPIO:
    BCM = _RPi.BCM; BOARD = _RPi.BOARD; OUT = _RPi.OUT; IN = _RPi.IN; HIGH = _RPi.HIGH; LOW = _RPi.LOW
    def setmode(self, mode): _RPi.setmode(mode)
    def setup(self, pin, mode): _RPi.setup(pin, mode)
    def setwarnings(self, state): _RPi.setwarnings(state)
    def output(self, pin, val): digitalWrite(pin, val)
    def input(self, pin): return digitalRead(pin)
    def cleanup(self, *a):
        for p in _pwms.values():
            try:
                p.stop()
            except Exception:
                pass
        _RPi.cleanup()

GPIO = _GPIO()
