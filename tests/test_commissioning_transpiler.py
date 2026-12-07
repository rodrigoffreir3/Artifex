import pytest
from commissioning.transpiler import transpile, _strip_mock_imports, TARGETS
from pathlib import Path

def test_targets_exist():
    assert 'esp32' in TARGETS
    assert 'raspberrypi' in TARGETS
    assert 'arduino_uno' in TARGETS
    for target, filename in TARGETS.items():
        shim_path = Path(__file__).parent.parent / 'commissioning' / 'targets' / filename
        assert shim_path.exists(), f"Shim {filename} deve existir para {target}"

def test_transpile_esp32_success():
    user_code = """
import RPi.GPIO as GPIO
import time

while True:
    digitalWrite(2, 1)
    time.sleep(0.5)
    digitalWrite(2, 0)
    time.sleep(0.5)
"""
    result = transpile(user_code, 'esp32')
    assert "from machine import Pin as _Pin" in result
    assert "digitalWrite" in result
    assert "digitalRead" in result
    assert "analogRead" in result
    assert "pwmWrite" in result
    assert "import RPi.GPIO" not in result
    assert "digitalWrite(2, 1)" in result

def test_esp32_shim_pin_safety_and_aliases():
    """Valida a lógica de pinos seguros e aliases transparentes do ESP32."""
    shim_path = Path(__file__).parent.parent / 'commissioning' / 'targets' / 'esp32_shim.py'
    shim_code = shim_path.read_text(encoding='utf-8')

    # Cria namespace local simulado para testar as funções puras de validação de pinos
    namespace = {
        '__name__': '__main__',
        '_Pin': type('Pin', (), {'OUT': 0, 'IN': 1}),
        '_PWM': type('PWM', (), {}),
        '_ADC': type('ADC', (), {'ATTN_11DB': 3}),
        'time': type('time', (), {})
    }
    # Mock dos módulos machine para poder executar a lógica pura do shim no ambiente CPython de teste
    import sys
    machine_mock = type('machine', (), {'Pin': namespace['_Pin'], 'PWM': namespace['_PWM'], 'ADC': namespace['_ADC']})
    sys.modules['machine'] = machine_mock

    try:
        exec(shim_code, namespace)
        _validate_safe_pin = namespace['_validate_safe_pin']

        # 1. Testa pinos seguros permitidos
        assert _validate_safe_pin(2) == 2
        assert _validate_safe_pin(4) == 4
        assert _validate_safe_pin(18) == 18
        assert _validate_safe_pin(34) == 34

        # 2. Testa aliases automáticos do Artifex (9, 10, 11 mapeiam para pinos seguros)
        assert _validate_safe_pin(9) == 18   # Motor Esq mapeia para GPIO 18
        assert _validate_safe_pin(10) == 19  # Motor Dir mapeia para GPIO 19
        assert _validate_safe_pin(11) == 34  # Sensor mapeia para GPIO 34 (ADC)

        # 3. Testa pinos reservados não mapeados (6, 7, 8) que devem ser bloqueados
        for reserved in (6, 7, 8):
            with pytest.raises(ValueError) as exc:
                _validate_safe_pin(reserved)
            assert "PINO_RESERVADO" in str(exc.value)

    finally:
        sys.modules.pop('machine', None)

def test_transpile_raspberrypi_success():
    user_code = """
import time

while True:
    digitalWrite(13, 1)
    time.sleep(1)
"""
    result = transpile(user_code, 'raspberrypi')
    assert "import RPi.GPIO as _RPi" in result
    assert "digitalWrite" in result
    assert "NotImplementedError" in result
    assert "digitalWrite(13, 1)" in result

def test_transpile_invalid_target():
    with pytest.raises(ValueError) as exc:
        transpile("print(1)", "placa_invalida")
    assert "Alvo desconhecido: 'placa_invalida'" in str(exc.value)


def test_transpile_arduino_uno_event_sheet_pattern():
    """Valida transpilação real do código gerado pela Folha de Eventos para sketch .ino."""
    user_code = """
import RPi.GPIO as GPIO
import time

_t0 = time.time()
print("Iniciando controle por Folha de Eventos...")

while True:
    try:
        if analogRead(11) < 20:
            analogWrite(9, 0)
            analogWrite(10, 0)
            digitalWrite(13, 1)
            print("Obstáculo detectado")
        else:
            analogWrite(9, 180)
            analogWrite(10, 180)
            digitalWrite(13, 0)
        if (time.time() - _t0) * 1000 >= 500:
            _t0 = time.time()
        time.sleep(0.05)
    except KeyboardInterrupt:
        break
"""
    ino = transpile(user_code, 'arduino_uno')
    assert "#include <Arduino.h>" in ino
    assert "void setup()" in ino
    assert "void loop()" in ino
    assert "Serial.begin(9600);" in ino
    assert "double _t0 = 0;" in ino
    assert "artifexAnalogRead((int)(11))" in ino
    assert "artifexAnalogWrite((int)(9), 0);" in ino
    assert "artifexDigitalWrite((int)(13), (int)(1));" in ino
    assert 'Serial.println("Obstáculo detectado");' in ino
    assert "artifexDelaySeconds(0.05);" in ino


def test_transpile_arduino_uno_for_range_and_fail_closed():
    loop_code = """
import time
for i in range(0, 255, 51):
    analogWrite(9, i)
    time.sleep(0.1)
"""
    ino = transpile(loop_code, 'arduino_uno')
    assert "for (int i = (int)(0); i < (int)(255); i += (int)(51))" in ino

    # Construção Python não suportada deve falhar alto (fail-closed, P-4 / P-7)
    with pytest.raises(ValueError, match="não suportada"):
        transpile("class Robot:\n    pass\n", "arduino_uno")

def test_strip_mock_imports():
    code = """import RPi.GPIO as GPIO
from RPi import GPIO
import RPi
import time
digitalWrite(13, 1)
"""
    cleaned = _strip_mock_imports(code)
    assert "import RPi.GPIO" not in cleaned
    assert "from RPi import" not in cleaned
    assert "import RPi" not in cleaned
    assert "import time" in cleaned
    assert "digitalWrite(13, 1)" in cleaned
