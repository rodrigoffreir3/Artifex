import os
import pytest
import bcrypt

# Configura ambiente de teste
os.environ["TESTING"] = "True"
os.environ["FLASK_ENV"] = "test"
os.environ["JWT_SECRET"] = "test-secret-key-for-pytest-verification-32b"

from brain.auth import get_secret, create_token
from brain.seed_lab import seed_database
from brain.simulation_gateway import app, db, User

def test_auth_secret_enforced():
    secret = get_secret()
    assert secret is not None
    assert len(secret) > 10

def test_seed_admin_bcrypt_password_validity():
    with app.app_context():
        seed_database()
        admin = db.session.query(User).filter_by(username="admin").first()
        assert admin is not None
        assert admin.password != "password123" # Must be hashed!
        # Must verify with bcrypt
        is_valid = bcrypt.checkpw("password123".encode('utf-8'), admin.password.encode('utf-8'))
        assert is_valid is True
