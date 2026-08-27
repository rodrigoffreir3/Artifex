from flask_sqlalchemy import SQLAlchemy
from datetime import datetime

db = SQLAlchemy()

class User(db.Model):
    __tablename__ = 'users'
    id = db.Column(db.Integer, primary_key=True)
    username = db.Column(db.String(80), unique=True, nullable=False)
    password = db.Column(db.String(120), nullable=False)
    email = db.Column(db.String(255), unique=True, nullable=False)
    projects = db.relationship('Project', backref='author', lazy=True)

    # Construtor explícito para o VS Code parar de chorar
    def __init__(self, username, password, email=None):
        self.username = username
        self.password = password
        self.email = email or f"{username}@makerlab.local"

class Project(db.Model):
    __tablename__ = 'projects'
    id = db.Column(db.Integer, primary_key=True)
    name = db.Column(db.String(100), nullable=False)
    description = db.Column(db.Text)
    created_at = db.Column(db.DateTime, default=datetime.utcnow)
    user_id = db.Column(db.Integer, db.ForeignKey('users.id'), nullable=False)
    board_type = db.Column(db.String(50), default="Raspberry Pi 4")
    circuit_data = db.Column(db.JSON) 
    code_content = db.Column(db.Text)

    # Construtor explícito
    def __init__(self, name, description, user_id, board_type, circuit_data, code_content):
        self.name = name
        self.description = description
        self.user_id = user_id
        self.board_type = board_type
        self.circuit_data = circuit_data
        self.code_content = code_content

class Component(db.Model):
    """ Catálogo oficial de peças do seu Lab """
    __tablename__ = 'components'
    id = db.Column(db.Integer, primary_key=True)
    name = db.Column(db.String(100), nullable=False)
    category = db.Column(db.String(50), nullable=False)
    image_url = db.Column(db.String(255), nullable=True)
    spec_sheet = db.Column(db.JSON) 
    footprint = db.Column(db.JSON, nullable=True)

    # Construtor explícito
    def __init__(self, name, category, spec_sheet, image_url=None, footprint=None):
        self.name = name
        self.category = category
        self.spec_sheet = spec_sheet
        self.image_url = image_url
        self.footprint = footprint

class CommissionedScript(db.Model):
    """ Scripts comissionados para gravação em hardware físico (SPEC-019) """
    __tablename__ = 'commissioned_scripts'
    id = db.Column(db.Integer, primary_key=True)
    uuid = db.Column(db.String(36), unique=True, nullable=False)
    project_id = db.Column(db.Integer, db.ForeignKey('projects.id'), nullable=False)
    user_id = db.Column(db.Integer, db.ForeignKey('users.id'), nullable=False)
    target = db.Column(db.String(20), nullable=False, default='esp32')
    device_code = db.Column(db.Text, nullable=False)
    sha256 = db.Column(db.String(64), nullable=False)
    expires_at = db.Column(db.DateTime, nullable=False)
    active = db.Column(db.Boolean, default=True)
    created_at = db.Column(db.DateTime, default=datetime.utcnow)

    # Construtor explícito
    def __init__(self, uuid, project_id, user_id, target, device_code, sha256, expires_at, active=True):
        self.uuid = uuid
        self.project_id = project_id
        self.user_id = user_id
        self.target = target
        self.device_code = device_code
        self.sha256 = sha256
        self.expires_at = expires_at
        self.active = active