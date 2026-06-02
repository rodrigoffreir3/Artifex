import jwt
import os
from datetime import datetime, timedelta, timezone
from functools import wraps
from flask import request, g, jsonify

SECRET = os.environ.get("JWT_SECRET")

def create_token(user_id: int) -> str:
    # Se JWT_SECRET não estiver definido na env, usamos o secret_key do app Flask
    # mas em produção deve obrigatoriamente estar na env.
    secret_key = SECRET or "super-secret-dev-key"
    payload = {
        "sub": user_id,
        "exp": datetime.now(timezone.utc) + timedelta(hours=24)
    }
    return jwt.encode(payload, secret_key, algorithm="HS256")

def require_auth(f):
    @wraps(f)
    def decorated(*args, **kwargs):
        auth = request.headers.get("Authorization", "")
        if not auth.startswith("Bearer "):
            return jsonify({"error": "unauthorized"}), 401
        try:
            token = auth[7:]
            secret_key = SECRET or "super-secret-dev-key"
            payload = jwt.decode(token, secret_key, algorithms=["HS256"])
            g.user_id = payload["sub"]
        except jwt.PyJWTError:
            return jsonify({"error": "invalid token"}), 401
        return f(*args, **kwargs)
    return decorated
