import sys
import os
import bcrypt
from dotenv import load_dotenv

BASE_DIR = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
sys.path.append(BASE_DIR)

# Carrega variáveis de ambiente do .env local
load_dotenv()

from flask import Flask, request, jsonify, g
from flask_cors import CORS
from models import db, Component, Project, User
from brain.auth import require_auth, create_token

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
            code_content="# Maker Labs PaaS - Escreva seu código aqui\nimport time\nprint('Simulação iniciada!')"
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

if __name__ == '__main__':
    app.run(host='0.0.0.0', port=5000)