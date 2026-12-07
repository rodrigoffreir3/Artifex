import os
import pytest
import bcrypt

# Configura ambiente de teste
os.environ["TESTING"] = "True"
os.environ["FLASK_ENV"] = "test"
os.environ["JWT_SECRET"] = "test-secret-key-for-pytest-verification-32b"

from brain.auth import get_secret, create_token
from brain.seed_lab import seed_database
from brain.seed_fritzing import sync_curated_catalog, CURATED_ITEMS
from brain.simulation_gateway import app, db, User, Project, Component

def test_auth_secret_enforced():
    secret = get_secret()
    assert secret is not None
    assert len(secret) > 10

def test_pytest_database_is_isolated_from_dev_db():
    """Garante que o banco de testes nunca aponta para instance/hardware.db."""
    uri = app.config["SQLALCHEMY_DATABASE_URI"]
    dev_db_path = os.path.abspath(
        os.path.join(os.path.dirname(__file__), "..", "instance", "hardware.db")
    )
    assert uri.startswith("sqlite:///")
    active_db_path = os.path.abspath(uri.replace("sqlite:///", "", 1))
    assert active_db_path != dev_db_path
    assert "artifex-pytest-db-" in active_db_path


def test_seed_admin_bcrypt_password_validity():
    with app.app_context():
        seed_database()
        admin = db.session.query(User).filter_by(username="admin").first()
        assert admin is not None
        assert admin.password != "password123" # Must be hashed!
        # Must verify with bcrypt
        is_valid = bcrypt.checkpw("password123".encode('utf-8'), admin.password.encode('utf-8'))
        assert is_valid is True


def test_sync_curated_catalog_preserves_users_and_projects():
    """Restaura os 54 componentes sem apagar usuários/projetos e sem duplicar na 2a execução."""
    with app.app_context():
        seed_database()
        custom_user = User(
            username="professor_teste",
            password="hashed_password",
            email="prof@escola.local",
        )
        db.session.add(custom_user)
        db.session.flush()
        custom_proj = Project(
            name="Robô de Aula",
            description="Projeto preservado",
            user_id=custom_user.id,
            board_type="Arduino Uno R3",
            circuit_data={"nodes": [{"id": "1"}], "edges": []},
            code_content="print('preservado')",
        )
        db.session.add(custom_proj)
        db.session.commit()

        result_first = sync_curated_catalog()
        assert result_first["total"] == len(CURATED_ITEMS) == 54
        assert result_first["inserted"] == 44

        # Usuários e projetos existentes devem permanecer intactos
        assert db.session.query(User).filter_by(username="professor_teste").first() is not None
        preserved = db.session.query(Project).filter_by(name="Robô de Aula").first()
        assert preserved is not None
        assert preserved.code_content == "print('preservado')"

        # Todos os 54 componentes devem possuir image_url preenchida
        missing_img = db.session.query(Component).filter(Component.image_url.is_(None)).count()
        assert missing_img == 0

        # Idempotência na segunda execução
        result_second = sync_curated_catalog()
        assert result_second["inserted"] == 0
        assert result_second["updated"] == 0
        assert result_second["total"] == 54
