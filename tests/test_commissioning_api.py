import pytest
import hashlib
from datetime import datetime, timedelta
from brain.simulation_gateway import app, db
from models import User, Project, CommissionedScript
from brain.auth import create_token

@pytest.fixture
def client():
    app.config['TESTING'] = True
    with app.app_context():
        db.create_all()
        # Busca ou cria usuario de teste
        user = db.session.query(User).filter_by(username='testmaker').first()
        if not user:
            user = User(username='testmaker', password='hashed_password', email='testmaker@example.com')
            db.session.add(user)
            db.session.commit()
        
        # Busca ou cria outro usuario para testar isolamento multi-tenant
        other_user = db.session.query(User).filter_by(username='othermaker').first()
        if not other_user:
            other_user = User(username='othermaker', password='hashed_password', email='othermaker@example.com')
            db.session.add(other_user)
            db.session.commit()

        # Busca ou cria projeto do testmaker
        proj = db.session.query(Project).filter_by(user_id=user.id, name="Projeto ESP32 Teste").first()
        if not proj:
            proj = Project(
                name="Projeto ESP32 Teste",
                description="Teste de comissionamento",
                user_id=user.id,
                board_type="ESP32",
                circuit_data={"nodes": [], "edges": []},
                code_content="import time\nwhile True:\n    digitalWrite(2, 1)\n    time.sleep(1)"
            )
            db.session.add(proj)
            db.session.commit()

        # IDs e Tokens
        user_id = user.id
        proj_id = proj.id
        token = create_token(user.id)
        other_token = create_token(other_user.id)

    with app.test_client() as client:
        client.user_id = user_id
        client.proj_id = proj_id
        client.token = token
        client.other_token = other_token
        yield client

def test_commission_unauthenticated(client):
    res = client.post(f'/commission/{client.proj_id}', json={'target': 'esp32'})
    assert res.status_code == 401

def test_commission_other_user_project(client):
    res = client.post(
        f'/commission/{client.proj_id}',
        headers={'Authorization': f'Bearer {client.other_token}'},
        json={'target': 'esp32'}
    )
    assert res.status_code == 403

def test_commission_blocked_by_ast_guard(client):
    res = client.post(
        f'/commission/{client.proj_id}',
        headers={'Authorization': f'Bearer {client.token}'},
        json={
            'target': 'esp32',
            'code': 'import os\nos.system("rm -rf /")'
        }
    )
    assert res.status_code == 400
    data = res.get_json()
    assert "BLOQUEADO_PELO_SANDBOX" in data['message']

def test_commission_invalid_target(client):
    res = client.post(
        f'/commission/{client.proj_id}',
        headers={'Authorization': f'Bearer {client.token}'},
        json={'target': 'placa_desconhecida'}
    )
    assert res.status_code == 400
    data = res.get_json()
    assert "Alvo desconhecido" in data['message']


def test_commission_arduino_uno_success(client):
    res = client.post(
        f'/commission/{client.proj_id}',
        headers={'Authorization': f'Bearer {client.token}'},
        json={'target': 'arduino_uno'}
    )
    assert res.status_code == 201
    data = res.get_json()
    assert data['status'] == 'success'
    assert data['target'] == 'arduino_uno'
    assert '#include <Arduino.h>' in data['device_code']
    assert 'artifexDigitalWrite((int)(2), (int)(1))' in data['device_code']
    assert 'scripts/flash_arduino.py' in data['flash_command']
    assert '--url ' in data['flash_command']

    expected_sha = hashlib.sha256(data['device_code'].encode('utf-8')).hexdigest()
    assert data['sha256'] == expected_sha

    script_res = client.get(f"/commission/script/{data['uuid']}")
    assert script_res.status_code == 200
    assert 'text/x-c++src' in script_res.content_type
    assert script_res.data.decode('utf-8') == data['device_code']

def test_commission_esp32_success(client):
    res = client.post(
        f'/commission/{client.proj_id}',
        headers={'Authorization': f'Bearer {client.token}'},
        json={'target': 'esp32'}
    )
    assert res.status_code == 201
    data = res.get_json()
    assert data['status'] == 'success'
    assert 'uuid' in data
    assert 'sha256' in data
    assert data['target'] == 'esp32'
    assert 'from machine import Pin as _Pin' in data['device_code']
    assert 'digitalWrite(2, 1)' in data['device_code']

    # Verifica se o SHA-256 esta correto
    expected_sha = hashlib.sha256(data['device_code'].encode('utf-8')).hexdigest()
    assert data['sha256'] == expected_sha

    # Testa busca do script publico
    script_res = client.get(f"/commission/script/{data['uuid']}")
    assert script_res.status_code == 200
    assert script_res.data.decode('utf-8') == data['device_code']

def test_commission_raspberrypi_and_installer(client):
    res = client.post(
        f'/commission/{client.proj_id}',
        headers={'Authorization': f'Bearer {client.token}'},
        json={'target': 'raspberrypi'}
    )
    assert res.status_code == 201
    data = res.get_json()
    assert data['target'] == 'raspberrypi'
    assert 'import RPi.GPIO as _RPi' in data['device_code']

    # Testa instalador bash
    install_res = client.get(f"/commission/install/{data['uuid']}")
    assert install_res.status_code == 200
    bash_script = install_res.data.decode('utf-8')
    assert "#!/bin/bash" in bash_script
    assert data['sha256'] in bash_script
    assert f"/commission/script/{data['uuid']}" in bash_script

def test_commission_script_expired(client):
    import uuid
    exp_uuid = str(uuid.uuid4())
    # Cria script expirado manualmente
    with app.app_context():
        expired_script = CommissionedScript(
            uuid=exp_uuid,
            project_id=client.proj_id,
            user_id=client.user_id,
            target="esp32",
            device_code="print('expired')",
            sha256="fake-sha",
            expires_at=datetime.utcnow() - timedelta(hours=1)
        )
        db.session.add(expired_script)
        db.session.commit()

    res = client.get(f"/commission/script/{exp_uuid}")
    assert res.status_code == 410
