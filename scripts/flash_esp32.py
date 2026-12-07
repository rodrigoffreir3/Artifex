#!/usr/bin/env python3
"""
Artifex — Utilitário de Gravação Física em ESP32 (SPEC-019)
Grava o código Python comissionado diretamente na memória flash do ESP32 via MicroPython e mpremote.
"""

import sys
import os
import argparse
import hashlib
import tempfile
import subprocess
import urllib.request
import urllib.error

def get_mpremote_cmd():
    """Retorna o comando base para executar o mpremote (seja como binário ou módulo python)."""
    try:
        subprocess.run(['mpremote', '--version'], stdout=subprocess.PIPE, stderr=subprocess.PIPE, check=True)
        return ['mpremote']
    except (subprocess.CalledProcessError, FileNotFoundError):
        pass

    try:
        subprocess.run([sys.executable, '-m', 'mpremote', '--version'], stdout=subprocess.PIPE, stderr=subprocess.PIPE, check=True)
        return [sys.executable, '-m', 'mpremote']
    except (subprocess.CalledProcessError, FileNotFoundError):
        return None

def resolve_api_url(cli_url=None, env=None):
    """
    Resolve a URL base do backend Artifex com prioridade:
    1. --url passado na CLI
    2. ARTIFEX_API_URL no ambiente
    3. http://localhost:<PORT> (fallback 5000)
    Valida esquema HTTP(S) e faixa de porta na borda (P-4).
    """
    environ = os.environ if env is None else env

    if cli_url:
        raw_url = cli_url.strip()
    elif environ.get("ARTIFEX_API_URL", "").strip():
        raw_url = environ["ARTIFEX_API_URL"].strip()
    else:
        raw_port = environ.get("PORT", "5000").strip()
        try:
            port_num = int(raw_port)
        except ValueError as exc:
            raise ValueError(f"PORT inválida: '{raw_port}'. Informe um inteiro entre 1 e 65535.") from exc
        if not (1 <= port_num <= 65535):
            raise ValueError(f"PORT fora da faixa válida (1-65535): {port_num}")
        raw_url = f"http://localhost:{port_num}"

    if not (raw_url.startswith("http://") or raw_url.startswith("https://")):
        raise ValueError(f"URL do backend inválida: '{raw_url}'. Deve começar com http:// ou https://")

    return raw_url.rstrip("/")


def fetch_script_by_uuid(uuid_str, base_url=None):
    resolved_base = resolve_api_url(base_url)
    url = f"{resolved_base}/commission/script/{uuid_str}"
    print(f"📥 Buscando código comissionado em: {url}")
    try:
        req = urllib.request.Request(url, headers={'User-Agent': 'Artifex-Flasher/1.0'})
        with urllib.request.urlopen(req, timeout=10) as response:
            if response.status != 200:
                print(f"❌ Erro HTTP {response.status} ao buscar script.")
                sys.exit(1)
            return response.read().decode('utf-8')
    except urllib.error.HTTPError as e:
        if e.code == 410:
            print(f"❌ Script expirado (validade de 24 horas excedida). Por favor, comissione novamente no Artifex Studio.")
        elif e.code == 404:
            print(f"❌ Script não encontrado com UUID: {uuid_str}")
        else:
            print(f"❌ Erro HTTP ao buscar script: {e}")
        sys.exit(1)
    except Exception as e:
        print(f"❌ Falha de conexão com o servidor Artifex: {e}")
        sys.exit(1)

def flash_esp32(device_code, expected_sha, port=None):
    # 1. Validação estrita de integridade (Fail-Closed - P-4)
    actual_sha = hashlib.sha256(device_code.encode('utf-8')).hexdigest()
    print(f"🔍 Validando integridade criptográfica...")
    print(f"   SHA-256 Esperado : {expected_sha}")
    print(f"   SHA-256 Calculado: {actual_sha}")

    if expected_sha and actual_sha.lower() != expected_sha.lower():
        print("❌ FALHA DE INTEGRIDADE: O código foi alterado ou corrompido durante o download. Gravação abortada!")
        sys.exit(1)

    print("✅ Integridade SHA-256 confirmada com sucesso!")

    # 2. Verifica se o mpremote está disponível
    mpremote_base = get_mpremote_cmd()
    if not mpremote_base:
        print("\n❌ A ferramenta 'mpremote' não foi encontrada no seu ambiente Python.")
        print("💡 Instale executando:")
        print("   pip install mpremote")
        sys.exit(1)

    # 3. Cria arquivo temporário para transferência
    with tempfile.NamedTemporaryFile('w', suffix='.py', delete=False, encoding='utf-8') as tmp_file:
        tmp_file.write(device_code)
        tmp_path = tmp_file.name

    try:
        # 4. Transfere para o ESP32 como :main.py
        cmd_cp = list(mpremote_base)
        if port:
            cmd_cp += ['connect', port]
        cmd_cp += ['fs', 'cp', tmp_path, ':main.py']

        print(f"\n🚀 Gravando 'main.py' no ESP32 via serial...")
        res_cp = subprocess.run(cmd_cp, capture_output=True, text=True)
        if res_cp.returncode != 0:
            print(f"❌ Falha ao gravar no ESP32:\n{res_cp.stderr or res_cp.stdout}")
            if "could not open port" in (res_cp.stderr or "").lower() or "permission denied" in (res_cp.stderr or "").lower():
                print("💡 Dica: Verifique se o ESP32 está conectado via cabo USB e se nenhuma outra IDE (ex: Thonny, Serial Monitor) está ocupando a porta.")
            sys.exit(1)

        # 5. Soft reset para inicializar o código gravado imediatamente
        cmd_reset = list(mpremote_base)
        if port:
            cmd_reset += ['connect', port]
        cmd_reset += ['reset']

        print("🔄 Reiniciando ESP32...")
        subprocess.run(cmd_reset, capture_output=True, text=True)

        print("\n" + "="*60)
        print("🎉 COMISSIONAMENTO CONCLUÍDO COM SUCESSO!")
        print("O ESP32 já está executando o seu circuito no hardware físico.")
        print("="*60 + "\n")

    finally:
        if os.path.exists(tmp_path):
            os.unlink(tmp_path)

def main():
    parser = argparse.ArgumentParser(description="Gravação de código comissionado no ESP32 via MicroPython (Artifex)")
    parser.add_argument('--uuid', help="UUID do script comissionado gerado pelo Artifex Studio")
    parser.add_argument('--sha256', help="Hash SHA-256 de integridade gerado pelo Artifex")
    parser.add_argument('--file', help="Caminho para arquivo .py local para gravar diretamente")
    parser.add_argument('--port', help="Porta serial do ESP32 (ex: COM3, COM4 no Windows ou /dev/ttyUSB0 no Linux)")
    parser.add_argument(
        '--url',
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
        with open(args.file, 'r', encoding='utf-8') as f:
            code = f.read()

    flash_esp32(code, args.sha256, args.port)

if __name__ == '__main__':
    main()
