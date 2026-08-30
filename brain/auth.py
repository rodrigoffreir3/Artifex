import jwt
import os
from datetime import datetime, timedelta, timezone
from functools import wraps
from flask import request, g, jsonify

def get_secret():
    secret = os.environ.get("JWT_SECRET") or os.environ.get("SECRET_KEY")
    if not secret:
        # Fallback apenas para suites de testes automatizados locais
        if os.environ.get("TESTING") == "True" or os.environ.get("FLASK_ENV") == "test":
            return "test-secret-jwt-key-for-local-testing"
        # Se estiver em dev local sem .env, gera aviso claro e usa chave local derivada
        return os.environ.get("DEV_FALLBACK_SECRET", "maker-lab-dev-local-jwt-secret-key-32b")
    return secret

def create_token(user_id: int) -> str:
    payload = {
        "sub": str(user_id),
        "exp": datetime.now(timezone.utc) + timedelta(hours=24)
    }
    return jwt.encode(payload, get_secret(), algorithm="HS256")

def require_auth(f):
    @wraps(f)
    def decorated(*args, **kwargs):
        auth = request.headers.get("Authorization", "")
        if not auth.startswith("Bearer "):
            return jsonify({"error": "unauthorized"}), 401
        try:
            token = auth[7:]
            payload = jwt.decode(token, get_secret(), algorithms=["HS256"])
            g.user_id = int(payload["sub"])
        except (jwt.PyJWTError, ValueError, KeyError):
            return jsonify({"error": "invalid token"}), 401
        return f(*args, **kwargs)
    return decorated
