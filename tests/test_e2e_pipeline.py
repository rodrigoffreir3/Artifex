import os
import json
import hashlib
import pytest

os.environ["TESTING"] = "True"
os.environ["FLASK_ENV"] = "test"
os.environ["JWT_SECRET"] = "test-secret-key-for-e2e-pipeline-32b"

from brain.simulation_gateway import app, db, User, Project, CommissionedScript
from brain.auth import create_token

@pytest.fixture
def client():
    app.config['TESTING'] = True
    with app.app_context():
        db.create_all()
        yield app.test_client()

def test_e2e_full_commissioning_lifecycle(client):
    """
    E2E Test:
    1. Registra novo usuário
    2. Cria novo projeto com circuito e código Python
    3. Solicita comissionamento para ESP32 (MicroPython)
    4. Verifica persistência e SHA-256 do script comissionado
    5. Baixa o script via endpoint público /commission/script/<uuid>
    6. Valida que o hash SHA-256 do download corresponde exatamente ao registrado
    7. Solicita comissionamento para Raspberry Pi e baixa o instalador bash com curl inline
    """
    # 1. Registro de usuário
    reg_res = client.post('/auth/register', json={
        "username": "e2e_maker",
        "email": "e2e_maker@crearelabs.io",
        "password": "strongpassword123"
    })
    assert reg_res.status_code == 201
    auth_data = reg_res.get_json()
    token = auth_data["token"]
    headers = {"Authorization": f"Bearer {token}"}

    # 2. Busca o projeto padrão criado no registro e atualiza via /save
    mine_res = client.get('/projects/mine', headers=headers)
    assert mine_res.status_code == 200
    projects = mine_res.get_json()
    assert len(projects) > 0
    project_id = projects[0]["id"]

    save_res = client.post('/save', headers=headers, json={
        "project_id": project_id,
        "nodes": [
            {"id": "1", "data": {"label": "Sensor HC-SR04", "pin": 11}},
            {"id": "2", "data": {"label": "Motor DC", "pin": 9}}
        ],
        "edges": [],
        "code_content": (
            "import RPi.GPIO as GPIO\n"
            "import time\n"
            "pin_sensor = 11\n"
            "pin_motor = 9\n"
            "while True:\n"
            "    dist = analogRead(pin_sensor)\n"
            "    if dist < 20:\n"
            "        analogWrite(pin_motor, 0)\n"
            "    else:\n"
            "        analogWrite(pin_motor, 180)\n"
            "    time.sleep(0.05)\n"
        )
    })
    assert save_res.status_code == 200

    # 3. Solicitação de Comissionamento para ESP32
    comm_res = client.post(f'/commission/{project_id}', headers=headers, json={
        "target": "esp32",
        "code": (
            "import RPi.GPIO as GPIO\n"
            "import time\n"
            "while True:\n"
            "    val = analogRead(11)\n"
            "    if val < 20:\n"
            "        analogWrite(9, 0)\n"
            "    time.sleep(0.05)\n"
        )
    })
    assert comm_res.status_code == 201
    comm_data = comm_res.get_json()
    assert comm_data["target"] == "esp32"
    assert "uuid" in comm_data
    assert "sha256" in comm_data
    script_uuid = comm_data["uuid"]
    expected_sha256 = comm_data["sha256"]

    # 4. Download do script comissionado (endpoint público)
    dl_res = client.get(f'/commission/script/{script_uuid}')
    assert dl_res.status_code == 200
    script_content = dl_res.data.decode('utf-8')
    assert "digitalWrite" in script_content
    assert "analogRead" in script_content

    # 5. Validação matemática de integridade do SHA-256
    computed_sha256 = hashlib.sha256(script_content.encode('utf-8')).hexdigest()
    assert computed_sha256 == expected_sha256

    # 6. Comissionamento para Raspberry Pi
    rpi_res = client.post(f'/commission/{project_id}', headers=headers, json={
        "target": "raspberrypi"
    })
    assert rpi_res.status_code == 201
    rpi_data = rpi_res.get_json()
    rpi_script_uuid = rpi_data["uuid"]

    # 7. Download do instalador Bash
    install_res = client.get(f'/commission/install/{rpi_script_uuid}')
    assert install_res.status_code == 200
    installer_text = install_res.data.decode('utf-8')
    assert "#!/bin/bash" in installer_text
    assert rpi_data["sha256"] in installer_text
