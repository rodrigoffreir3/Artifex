import sys
import os
import bcrypt
from dotenv import load_dotenv

BASE_DIR = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
sys.path.append(BASE_DIR)

# Carrega variáveis de ambiente do .env local
load_dotenv()

import uuid
import hashlib
from datetime import datetime, timedelta

from flask import Flask, request, jsonify, g, Response
from flask_cors import CORS
from models import db, Component, Project, User, CommissionedScript
from brain.auth import require_auth, create_token
from commissioning.ast_guard import validate_code
from commissioning.transpiler import transpile, TARGETS

app = Flask(__name__)

# Configura CORS dinâmico com lockdown (SPEC-007)
ALLOWED_ORIGINS = os.environ.get(
    "CORS_ORIGINS", "http://localhost:5173"
).split(",")
CORS(app, origins=ALLOWED_ORIGINS)

from sqlalchemy.pool import NullPool

db_uri = os.getenv("DATABASE_URL")
if not db_uri:
    DB_PATH = os.path.join(BASE_DIR, 'instance', 'hardware.db')
    db_uri = f'sqlite:///{DB_PATH}'
elif db_uri.startswith("sqlite:///"):
    rel_path = db_uri.replace("sqlite:///", "")
    if not os.path.isabs(rel_path):
        db_uri = f"sqlite:///{os.path.abspath(os.path.join(BASE_DIR, rel_path))}"

# Clone novo não tem a pasta do SQLite (instance/ é ignorada pelo git): cria antes de abrir o banco.
if db_uri.startswith("sqlite:///"):
    os.makedirs(os.path.dirname(db_uri.replace("sqlite:///", "")), exist_ok=True)

app.config['SQLALCHEMY_DATABASE_URI'] = db_uri
app.config['SQLALCHEMY_TRACK_MODIFICATIONS'] = False

if db_uri and ":6543" in db_uri:
    app.config["SQLALCHEMY_ENGINE_OPTIONS"] = {
        "poolclass": NullPool,
        "connect_args": {"prepare_threshold": None},
    }

db.init_app(app)

# ==========================================
# 🔑 ROTAS DE AUTENTICAÇÃO (SPEC-006)
# ==========================================

@app.route('/auth/register', methods=['POST'])
def register():
    data = request.json or {}
    username = data.get('username')
    email = data.get('email')
    password = data.get('password')

    if not username or not email or not password:
        return jsonify({"error": "Todos os campos são obrigatórios"}), 400

    existing_user = db.session.query(User).filter((User.username == username) | (User.email == email)).first()
    if existing_user:
        return jsonify({"error": "Usuário ou email já cadastrado"}), 400

    # Hash seguro da senha com bcrypt (SPEC-006)
    hashed_pw = bcrypt.hashpw(password.encode('utf-8'), bcrypt.gensalt(12)).decode('utf-8')
    new_user = User(username=username, password=hashed_pw, email=email)

    try:
        db.session.add(new_user)
        db.session.commit()

        # Cria projeto padrão para o novo usuário recém-registrado
        default_proj = Project(
            name="Meu Primeiro Circuito",
            description="Bancada inicial criada automaticamente.",
            user_id=new_user.id,
            board_type="Raspberry Pi 4",
            circuit_data={"nodes": [], "edges": []},
            code_content="# Artifex - Escreva seu código aqui\nimport time\nprint('Simulação iniciada!')"
        )
        db.session.add(default_proj)
        db.session.commit()

        token = create_token(new_user.id)
        return jsonify({
            "status": "success",
            "message": "Usuário registrado com sucesso!",
            "token": token,
            "username": username
        }), 201
    except Exception as e:
        db.session.rollback()
        return jsonify({"error": str(e)}), 500

@app.route('/auth/login', methods=['POST'])
def auth_login():
    data = request.json or {}
    username = data.get('username')
    password = data.get('password')

    if not username or not password:
        return jsonify({"error": "Usuário e senha são obrigatórios"}), 400

    user = db.session.query(User).filter(User.username == username).first()
    if not user or not bcrypt.checkpw(password.encode('utf-8'), user.password.encode('utf-8')):
        return jsonify({"error": "Credenciais inválidas"}), 401

    token = create_token(user.id)
    return jsonify({
        "status": "success",
        "token": token,
        "username": username
    })

# ==========================================
# 📂 ROTAS DE PROJETOS E SIMULAÇÃO PROTEGIDAS
# ==========================================

@app.route('/components', methods=['GET'])
def get_components():
    try:
        components = db.session.query(Component).all()
        catalogo = [{
            "id": c.id, 
            "name": c.name, 
            "category": c.category, 
            "spec_sheet": c.spec_sheet, 
            "image_url": c.image_url,
            "footprint": c.footprint
        } for c in components]
        return jsonify(catalogo)
    except Exception as e:
        return jsonify({"status": "error", "message": str(e)}), 500

@app.route('/projects/mine', methods=['GET'])
@require_auth
def get_my_projects():
    projects = db.session.query(Project).filter(Project.user_id == g.user_id).all()
    res = [{"id": p.id, "name": p.name, "description": p.description, "board_type": p.board_type} for p in projects]
    return jsonify(res)

@app.route('/project/<int:project_id>', methods=['GET'])
@require_auth
def get_project(project_id):
    project = db.session.get(Project, project_id)
    if not project:
        return jsonify({"status": "error", "message": "Projeto não encontrado"}), 404

    # Regra multi-tenant: o projeto deve pertencer ao usuário logado (SPEC-006)
    if project.user_id != g.user_id:
        return jsonify({"status": "error", "message": "Acesso não autorizado"}), 403

    return jsonify({
        "status": "success",
        "circuit_data": project.circuit_data or {"nodes": [], "edges": []},
        "code_content": project.code_content or ""
    })

@app.route('/save', methods=['POST'])
@require_auth
def save_project():
    data = request.json or {}
    project_id = data.get('project_id')
    
    project = db.session.get(Project, project_id)
    if not project:
        return jsonify({"status": "error", "message": "Projeto não encontrado"}), 404

    if project.user_id != g.user_id:
        return jsonify({"status": "error", "message": "Acesso não autorizado"}), 403

    project.circuit_data = {
        "nodes": data.get('nodes', []),
        "edges": data.get('edges', [])
    }
    project.code_content = data.get('code', '')
    
    try:
        db.session.commit()
        return jsonify({"status": "success", "message": "Projeto salvo com sucesso!"})
    except Exception as e:
        db.session.rollback()
        return jsonify({"status": "error", "message": str(e)}), 500

@app.route('/simulate', methods=['POST'])
@require_auth
def simulate():
    data = request.json or {}
    project_id = data.get('project_id')
    command = data.get('command')

    try:
        project_id = int(project_id)
    except (TypeError, ValueError):
        return jsonify({"status": "error", "message": "ID do projeto inválido"}), 400

    project = db.session.get(Project, project_id)
    if not project:
        return jsonify({"status": "error", "message": "Projeto não encontrado"}), 404

    if project.user_id != g.user_id:
        return jsonify({"status": "error", "message": "Acesso não autorizado"}), 403

    print(f"🤖 Simulando projeto [{project.name}] para o usuário [{g.user_id}]: {command}")
    
    return jsonify({
        "status": "success",
        "result": f"Comando '{command}' executado com sucesso.",
        "logic_level": project.board_type
    })

# ==========================================
# 🚀 ROTAS DE COMISSIONAMENTO FÍSICO (SPEC-019)
# ==========================================

@app.route('/commission/<int:project_id>', methods=['POST'])
@require_auth
def commission_project(project_id):
    project = db.session.get(Project, project_id)
    if not project:
        return jsonify({"status": "error", "message": "Projeto não encontrado"}), 404
    if project.user_id != g.user_id:
        return jsonify({"status": "error", "message": "Acesso não autorizado"}), 403

    data = request.json or {}
    target = data.get('target', 'esp32')
    user_code = data.get('code', project.code_content or '')

    # 1. Validação com AST Guard (Fail-Closed - P-4)
    try:
        is_safe, message = validate_code(user_code)
    except Exception as e:
        return jsonify({"status": "error", "message": f"Erro interno ao validar código: {e}"}), 400

    if not is_safe:
        return jsonify({"status": "error", "message": f"🚫 BLOQUEADO_PELO_SANDBOX: {message}"}), 400

    # 2. Transpilação para o alvo
    try:
        device_code = transpile(user_code, target)
    except (ValueError, FileNotFoundError) as e:
        return jsonify({"status": "error", "message": str(e)}), 400

    # 3. Hash SHA-256 e criação do registro
    sha256 = hashlib.sha256(device_code.encode('utf-8')).hexdigest()
    script_uuid = str(uuid.uuid4())
    expires_at = datetime.utcnow() + timedelta(hours=24)

    record = CommissionedScript(
        uuid=script_uuid,
        project_id=project_id,
        user_id=g.user_id,
        target=target,
        device_code=device_code,
        sha256=sha256,
        expires_at=expires_at,
        active=True
    )

    try:
        db.session.add(record)
        db.session.commit()
    except Exception as e:
        db.session.rollback()
        return jsonify({"status": "error", "message": f"Erro ao registrar comissionamento: {e}"}), 500

    base_url = request.host_url.rstrip('/')
    if target == 'esp32':
        flash_command = (
            f"python scripts/flash_esp32.py --uuid {script_uuid} --sha256 {sha256} --url {base_url}"
        )
    elif target == 'arduino_uno':
        flash_command = (
            f"python scripts/flash_arduino.py --uuid {script_uuid} --sha256 {sha256} --url {base_url}"
        )
    else:
        flash_command = f"curl -sSL {base_url}/commission/install/{script_uuid} | bash"

    return jsonify({
        "status": "success",
        "uuid": script_uuid,
        "sha256": sha256,
        "target": target,
        "device_code": device_code,
        "flash_command": flash_command,
        "expires_at": expires_at.isoformat()
    }), 201

@app.route('/commission/script/<script_uuid>', methods=['GET'])
def get_commissioned_script(script_uuid):
    record = db.session.query(CommissionedScript).filter(CommissionedScript.uuid == script_uuid).first()
    if not record:
        return jsonify({"status": "error", "message": "Script não encontrado"}), 404
    if not record.active or datetime.utcnow() > record.expires_at:
        return jsonify({"status": "error", "message": "Script expirado ou inativo"}), 410

    mimetype = 'text/x-c++src' if record.target == 'arduino_uno' else 'text/x-python'
    return Response(record.device_code, mimetype=mimetype)

@app.route('/commission/install/<script_uuid>', methods=['GET'])
def get_commissioned_installer(script_uuid):
    record = db.session.query(CommissionedScript).filter(CommissionedScript.uuid == script_uuid).first()
    if not record:
        return Response("#!/bin/bash\necho 'Erro: Script de comissionamento não encontrado'\nexit 1\n", status=404, mimetype='text/x-shellscript')
    if not record.active or datetime.utcnow() > record.expires_at:
        return Response("#!/bin/bash\necho 'Erro: Script expirado (validade de 24h excedida)'\nexit 1\n", status=410, mimetype='text/x-shellscript')

    base_url = request.host_url.rstrip('/')
    script_url = f"{base_url}/commission/script/{record.uuid}"

    installer_bash = f"""#!/bin/bash
set -euo pipefail
echo "🚀 Artifex — Comissionamento Físico ({record.target.upper()})"
echo "=========================================================="
TMP_FILE=$(mktemp /tmp/maker_script_XXXXXX.py)
trap 'rm -f "$TMP_FILE"' EXIT

echo "📥 Baixando código comissionado..."
curl -sSL "{script_url}" -o "$TMP_FILE"

EXPECTED_SHA="{record.sha256}"
ACTUAL_SHA=$(sha256sum "$TMP_FILE" | awk '{{print $1}}')

if [ "$ACTUAL_SHA" != "$EXPECTED_SHA" ]; then
    echo "❌ FALHA DE INTEGRIDADE: O hash SHA-256 do arquivo baixado ($ACTUAL_SHA) não confere com o esperado ($EXPECTED_SHA)!"
    exit 1
fi

echo "✅ Integridade verificada com sucesso (SHA-256: $ACTUAL_SHA)"
echo "▶️ Executando código no hardware..."
python3 "$TMP_FILE"
"""
    return Response(installer_bash, mimetype='text/x-shellscript')

if __name__ == '__main__':
    with app.app_context():
        db.create_all()
    # PORT permite mudar a porta quando a 5000 já está em uso (o frontend aponta para ela via VITE_API_URL)
    app.run(host='0.0.0.0', port=int(os.environ.get("PORT", "5000")))