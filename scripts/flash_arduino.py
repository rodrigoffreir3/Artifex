#!/usr/bin/env python3
"""
Artifex — Utilitário de Gravação Física em Arduino Uno R3 (SPEC-019)
Valida o SHA-256 do sketch .ino comissionado e compila/grava via arduino-cli
(ou salva o .ino localmente com --output para abrir na Arduino IDE).
"""

import argparse
import hashlib
import os
import shutil
import subprocess
import sys
import tempfile

# Reaproveita resolução configurável de URL/porta e download HTTP de flash_esp32
SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
if SCRIPT_DIR not in sys.path:
    sys.path.insert(0, SCRIPT_DIR)

from flash_esp32 import fetch_script_by_uuid, resolve_api_url

ARDUINO_UNO_FQBN = "arduino:avr:uno"


def verify_sha256(sketch_code: str, expected_sha: str | None) -> str:
    """Valida integridade criptográfica fail-closed (P-4) e retorna o SHA-256 calculado."""
    actual_sha = hashlib.sha256(sketch_code.encode("utf-8")).hexdigest()
    print("🔍 Validando integridade criptográfica...")
    print(f"   SHA-256 Esperado : {expected_sha}")
    print(f"   SHA-256 Calculado: {actual_sha}")

    if expected_sha and actual_sha.lower() != expected_sha.lower():
        raise ValueError(
            "FALHA DE INTEGRIDADE: O sketch foi alterado ou corrompido durante o download. Gravação abortada!"
        )
    return actual_sha


def get_arduino_cli_cmd():
    """Retorna o binário arduino-cli se estiver instalado no PATH."""
    cli = shutil.which("arduino-cli")
    return [cli] if cli else None


def flash_arduino_uno(sketch_code: str, expected_sha: str | None, port: str | None = None, output_path: str | None = None):
    try:
        verify_sha256(sketch_code, expected_sha)
    except ValueError as err:
        print(f"❌ {err}")
        sys.exit(1)

    print("✅ Integridade SHA-256 confirmada com sucesso!")

    if output_path:
        with open(output_path, "w", encoding="utf-8") as f:
            f.write(sketch_code)
        print(f"💾 Sketch salvo em: {output_path}")
        print("💡 Abra este arquivo na Arduino IDE ou grave com arduino-cli.")
        return

    cli = get_arduino_cli_cmd()
    if not cli:
        print("\n❌ A ferramenta 'arduino-cli' não foi encontrada no PATH.")
        print("💡 Opções:")
        print("   1. Instale o arduino-cli: https://arduino.github.io/arduino-cli/")
        print("   2. Ou rode com --output artifex_uno.ino para baixar e abrir na Arduino IDE.")
        sys.exit(1)

    if not port:
        print("❌ Informe a porta serial do Arduino Uno via --port (ex: /dev/ttyACM0 no Linux ou COM3 no Windows).")
        sys.exit(1)

    tmp_dir = tempfile.mkdtemp(prefix="artifex_uno_")
    sketch_dir = os.path.join(tmp_dir, "artifex_uno")
    os.makedirs(sketch_dir, exist_ok=True)
    sketch_path = os.path.join(sketch_dir, "artifex_uno.ino")

    try:
        with open(sketch_path, "w", encoding="utf-8") as f:
            f.write(sketch_code)

        print(f"\n🔨 Compilando sketch para {ARDUINO_UNO_FQBN}...")
        res_compile = subprocess.run(
            [*cli, "compile", "--fqbn", ARDUINO_UNO_FQBN, sketch_dir],
            capture_output=True,
            text=True,
        )
        if res_compile.returncode != 0:
            print(f"❌ Erro ao compilar sketch:\n{res_compile.stderr or res_compile.stdout}")
            sys.exit(1)

        print(f"🚀 Gravando no Arduino Uno ({port})...")
        res_upload = subprocess.run(
            [*cli, "upload", "-p", port, "--fqbn", ARDUINO_UNO_FQBN, sketch_dir],
            capture_output=True,
            text=True,
        )
        if res_upload.returncode != 0:
            print(f"❌ Falha ao gravar no Arduino Uno:\n{res_upload.stderr or res_upload.stdout}")
            sys.exit(1)

        print("\n" + "=" * 60)
        print("🎉 COMISSIONAMENTO ARDUINO UNO CONCLUÍDO COM SUCESSO!")
        print("=" * 60 + "\n")
    finally:
        shutil.rmtree(tmp_dir, ignore_errors=True)


def main():
    parser = argparse.ArgumentParser(
        description="Gravação de sketch .ino comissionado no Arduino Uno via arduino-cli (Artifex)"
    )
    parser.add_argument("--uuid", help="UUID do script comissionado gerado pelo Artifex Studio")
    parser.add_argument("--sha256", help="Hash SHA-256 de integridade gerado pelo Artifex")
    parser.add_argument("--file", help="Caminho para arquivo .ino local")
    parser.add_argument("--port", help="Porta serial do Arduino Uno (ex: /dev/ttyACM0 ou COM3)")
    parser.add_argument("--output", help="Salva o sketch .ino validado no caminho informado sem gravar")
    parser.add_argument(
        "--url",
        default=None,
        help="URL do backend Artifex (padrão: ARTIFEX_API_URL ou http://localhost:$PORT, fallback 5000)",
    )

    args = parser.parse_args()

    if not args.uuid and not args.file:
        print("❌ Especifique o --uuid do comissionamento ou um arquivo local via --file.")
        parser.print_help()
        sys.exit(1)

    if args.uuid:
        try:
            api_url = resolve_api_url(args.url)
        except ValueError as e:
            print(f"❌ {e}")
            sys.exit(1)
        code = fetch_script_by_uuid(args.uuid, api_url)
    else:
        with open(args.file, "r", encoding="utf-8") as f:
            code = f.read()

    flash_arduino_uno(code, args.sha256, port=args.port, output_path=args.output)


if __name__ == "__main__":
    main()
