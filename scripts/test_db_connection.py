import os
import sys
sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), '..')))

from brain.simulation_gateway import app, db
from sqlalchemy import text

with app.app_context():
    try:
        db.session.execute(text('SELECT 1'))
        print(f"[OK] Banco conectado com sucesso!")
    except Exception as e:
        print(f"[ERRO] Falha de conexao com o banco de dados: {e}")
        sys.exit(1)
