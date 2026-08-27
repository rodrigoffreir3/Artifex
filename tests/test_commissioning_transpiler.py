import pytest
from commissioning.transpiler import transpile, _strip_mock_imports, TARGETS
from pathlib import Path

def test_targets_exist():
    assert 'esp32' in TARGETS
    assert 'raspberrypi' in TARGETS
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

        # 2. Testa aliases automáticos do Maker Lab (9, 10, 11 mapeiam para pinos seguros)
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
        transpile("print(1)", "arduino")
    assert "Alvo desconhecido: 'arduino'" in str(exc.value)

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
