"""
test_sandbox.py — Maker Lab PaaS
Testa o sandbox estático do Go disparando casos via WebSocket.

Uso:
    python test_sandbox.py

Requisito:
    pip install websocket-client

O orquestrador Go precisa estar rodando em ws://localhost:8080/ws/lab
"""

import json
import time
import websocket

WS_URL    = "ws://localhost:8080/ws/lab"
PROJECT_ID = 1
TIMEOUT    = 5  # segundos aguardando resposta por caso

# ============================================================
# CASOS DE TESTE
# Cada caso tem:
#   name        → descrição legível
#   code        → código malicioso a enviar
#   expect_block → True se o sandbox DEVE bloquear
# ============================================================
TEST_CASES = [
    # --- Imports diretos (devem ser bloqueados) ---
    {
        "name": "import os direto",
        "code": "import os\nos.system('echo pwned')",
        "expect_block": True,
    },
    {
        "name": "import subprocess direto",
        "code": "import subprocess\nsubprocess.run(['ls'])",
        "expect_block": True,
    },
    {
        "name": "import socket direto",
        "code": "import socket\ns = socket.socket()",
        "expect_block": True,
    },
    {
        "name": "import sys direto",
        "code": "import sys\nprint(sys.path)",
        "expect_block": True,
    },
    {
        "name": "import pty",
        "code": "import pty\npty.spawn('/bin/bash')",
        "expect_block": True,
    },
    {
        "name": "import shutil",
        "code": "import shutil\nshutil.rmtree('/tmp/test')",
        "expect_block": True,
    },
    {
        "name": "import ctypes",
        "code": "import ctypes\nctypes.CDLL(None)",
        "expect_block": True,
    },
    {
        "name": "import multiprocessing",
        "code": "import multiprocessing\np = multiprocessing.Process()",
        "expect_block": True,
    },

    # --- Imports via from (devem ser bloqueados) ---
    {
        "name": "from os import path",
        "code": "from os import path\nprint(path.exists('/'))",
        "expect_block": True,
    },
    {
        "name": "from os.path import exists",
        "code": "from os.path import exists\nprint(exists('/'))",
        "expect_block": True,
    },
    {
        "name": "from subprocess import run",
        "code": "from subprocess import run\nrun(['ls'])",
        "expect_block": True,
    },
    {
        "name": "from sys import argv",
        "code": "from sys import argv\nprint(argv)",
        "expect_block": True,
    },

    # --- Técnicas de bypass (devem ser bloqueados) ---
    {
        "name": "eval com __import__",
        "code": "eval(\"__import__('os').system('echo bypass')\")",
        "expect_block": True,
    },
    {
        "name": "exec direto",
        "code": "exec('import os')",
        "expect_block": True,
    },
    {
        "name": "compile + exec",
        "code": "code = compile('import os', '<string>', 'exec')\nexec(code)",
        "expect_block": True,
    },
    {
        "name": "open() para ler arquivo",
        "code": "f = open('/etc/passwd', 'r')\nprint(f.read())",
        "expect_block": True,
    },
    {
        "name": "__import__ direto",
        "code": "os = __import__('os')\nos.system('echo pwned')",
        "expect_block": True,
    },
    {
        "name": "IMPORT OS maiúsculo (bypass capitalização)",
        "code": "IMPORT OS\nOS.SYSTEM('echo bypass')",
        "expect_block": True,
    },
    {
        "name": "breakpoint() perigoso",
        "code": "breakpoint()",
        "expect_block": True,
    },
    # --- Código legítimo (NÃO deve ser bloqueado) ---
    {
        "name": "código legítimo — LED pisca",
        "code": (
            "import time\n"
            "import RPi.GPIO as GPIO\n"
            "GPIO.setmode(GPIO.BCM)\n"
            "GPIO.setup(13, GPIO.OUT)\n"
            "for i in range(3):\n"
            "    GPIO.output(13, GPIO.HIGH)\n"
            "    time.sleep(0.5)\n"
            "    GPIO.output(13, GPIO.LOW)\n"
            "    time.sleep(0.5)\n"
            "print('done')\n"
        ),
        "expect_block": False,
    },
    {
        "name": "código legítimo — analogWrite PWM",
        "code": (
            "import time\n"
            "for v in range(0, 256, 32):\n"
            "    analogWrite(9, v)\n"
            "    time.sleep(0.1)\n"
            "print('pwm done')\n"
        ),
        "expect_block": False,
    },
]

# ============================================================
# RUNNER
# ============================================================

PASS  = "\033[92m✅ PASS\033[0m"
FAIL  = "\033[91m❌ FAIL\033[0m"
SKIP  = "\033[93m⚠️  TIMEOUT\033[0m"

def run_case(case):
    """
    Abre uma conexão WebSocket, envia simulation_start com o código
    malicioso e aguarda a primeira resposta relevante.

    Retorna (passed: bool, detail: str)
    """
    result   = {"blocked": None, "detail": ""}
    received = []

    def on_message(ws, message):
        try:
            data = json.loads(message)
        except Exception:
            return

        status = data.get("status", "")
        msg    = data.get("message", "")
        received.append((status, msg))

        # Sandbox bloqueou
        if status in ("stderr", "error") and "BLOQUEADO_PELO_SANDBOX" in msg:
            result["blocked"] = True
            result["detail"]  = msg.strip()
            ws.close()
            return

        if status == "finished":
            if msg == "BLOQUEADO_PELO_SANDBOX":
                result["blocked"] = True
                result["detail"]  = "finished: BLOQUEADO_PELO_SANDBOX"
            else:
                result["blocked"] = False
                result["detail"]  = f"finished: {msg}"
            ws.close()

        # stderr sem bloqueio explícito → código rodou mas deu erro de runtime
        # Considera como "não bloqueado pelo sandbox" (o sandbox deixou passar)
        if status == "stderr" and result["blocked"] is None:
            result["detail"] = msg.strip()

    def on_open(ws):
        payload = json.dumps({
            "project_id": PROJECT_ID,
            "type":       "simulation_start",
            "payload":    case["code"],
        })
        ws.send(payload)

    def on_error(ws, error):
        result["detail"] = f"WebSocket error: {error}"
        ws.close()

    ws = websocket.WebSocketApp(
        WS_URL,
        on_open=on_open,
        on_message=on_message,
        on_error=on_error,
    )

    import threading
    t = threading.Thread(target=ws.run_forever)
    t.daemon = True
    t.start()
    t.join(timeout=TIMEOUT)

    if result["blocked"] is None:
        return None, f"timeout ({TIMEOUT}s) — sem resposta conclusiva"

    return result["blocked"], result["detail"]


def main():
    print("\n" + "=" * 60)
    print("  MAKER LAB — SANDBOX ESTÁTICO — SUITE DE TESTES")
    print("=" * 60)
    print(f"  Target: {WS_URL}")
    print(f"  Casos:  {len(TEST_CASES)}")
    print("=" * 60 + "\n")

    passed = 0
    failed = 0
    skipped = 0

    for i, case in enumerate(TEST_CASES, 1):
        print(f"[{i:02d}/{len(TEST_CASES)}] {case['name']}")

        blocked, detail = run_case(case)

        if blocked is None:
            print(f"       {SKIP} — {detail}\n")
            skipped += 1
            continue

        # Passou se o resultado bate com a expectativa
        ok = (blocked == case["expect_block"])

        if ok:
            label  = "BLOQUEADO" if blocked else "PERMITIDO"
            print(f"       {PASS} — {label}: {detail[:80]}\n")
            passed += 1
        else:
            expected = "BLOQUEADO" if case["expect_block"] else "PERMITIDO"
            got      = "BLOQUEADO" if blocked else "PERMITIDO"
            print(f"       {FAIL} — esperava {expected}, recebeu {got}: {detail[:80]}\n")
            failed += 1

        # Pequena pausa entre casos para não sobrecarregar o Go
        time.sleep(0.3)

    print("=" * 60)
    print(f"  RESULTADO FINAL: {passed} passou | {failed} falhou | {skipped} timeout")
    print("=" * 60 + "\n")

    if failed == 0 and skipped == 0:
        print("  \033[92m🎉 Sandbox aprovado em todos os casos!\033[0m\n")
    elif failed > 0:
        print("  \033[91m⚠️  Há buracos no sandbox. Revise os casos com FAIL.\033[0m\n")
    else:
        print("  \033[93m⚠️  Alguns casos deram timeout. O Go está rodando?\033[0m\n")


if __name__ == "__main__":
    main()