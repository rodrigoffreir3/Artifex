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
import time
digitalWrite(13, 1)
"""
    cleaned = _strip_mock_imports(code)
    assert "import RPi.GPIO" not in cleaned
    assert "from RPi import" not in cleaned
    assert "import time" in cleaned
    assert "digitalWrite(13, 1)" in cleaned
