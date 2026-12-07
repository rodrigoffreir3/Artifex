import hashlib
import pytest
from scripts.flash_esp32 import resolve_api_url
from scripts.flash_arduino import verify_sha256, flash_arduino_uno


def test_resolve_api_url_default():
    assert resolve_api_url(None, env={}) == "http://localhost:5000"


def test_resolve_api_url_respects_port_env():
    assert resolve_api_url(None, env={"PORT": "5001"}) == "http://localhost:5001"


def test_resolve_api_url_prefers_artifex_api_url_over_port():
    env = {"ARTIFEX_API_URL": "http://localhost:5050/", "PORT": "5001"}
    assert resolve_api_url(None, env=env) == "http://localhost:5050"


def test_resolve_api_url_prefers_cli_over_env():
    env = {"ARTIFEX_API_URL": "http://localhost:5050", "PORT": "5001"}
    assert resolve_api_url("https://api.artifex.dev/", env=env) == "https://api.artifex.dev"


def test_resolve_api_url_rejects_invalid_port():
    with pytest.raises(ValueError, match="PORT inválida"):
        resolve_api_url(None, env={"PORT": "abc"})
    with pytest.raises(ValueError, match="faixa válida"):
        resolve_api_url(None, env={"PORT": "70000"})


def test_resolve_api_url_rejects_invalid_scheme():
    with pytest.raises(ValueError, match="URL do backend inválida"):
        resolve_api_url("ftp://localhost:5001", env={})


def test_flash_arduino_verify_sha_and_output_file(tmp_path):
    sketch = "#include <Arduino.h>\nvoid setup() {}\nvoid loop() {}\n"
    sha = hashlib.sha256(sketch.encode("utf-8")).hexdigest()
    assert verify_sha256(sketch, sha) == sha

    with pytest.raises(ValueError, match="FALHA DE INTEGRIDADE"):
        verify_sha256(sketch, "0" * 64)

    out_file = tmp_path / "artifex_uno.ino"
    flash_arduino_uno(sketch, sha, output_path=str(out_file))
    assert out_file.read_text(encoding="utf-8") == sketch
