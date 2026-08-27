from pathlib import Path

TARGETS = {
    'esp32': 'esp32_shim.py',
    'raspberrypi': 'rpi_shim.py'
}

def _strip_mock_imports(code: str) -> str:
    """Remove imports do ambiente simulado ou desktop que nao existem no device real."""
    out = []
    for line in code.splitlines():
        s = line.strip()
        if s.startswith('import RPi') or s.startswith('from RPi'):
            continue
        out.append(line)
    return '\n'.join(out)

def transpile(user_code: str, target: str) -> str:
    """
    Transpila o codigo do usuario para o dispositivo alvo (ESP32 ou Raspberry Pi).
    Injeta o shim de hardware correspondente e limpa imports conflitantes.
    """
    if target not in TARGETS:
        valid_targets = ", ".join(TARGETS.keys())
        raise ValueError(f"Alvo desconhecido: '{target}'. Alvos suportados: {valid_targets}")

    shim_path = Path(__file__).parent / 'targets' / TARGETS[target]
    if not shim_path.exists():
        raise FileNotFoundError(f"Shim ausente para o alvo '{target}': {shim_path}")

    shim = shim_path.read_text(encoding='utf-8')
    cleaned = _strip_mock_imports(user_code)
    
    return f"{shim}\n\n# --- CODIGO DO USUARIO (MAKER LAB) ---\n{cleaned}\n"
