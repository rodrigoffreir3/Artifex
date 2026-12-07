import atexit
import os
import shutil
import sys
import tempfile

ROOT_DIR = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
if ROOT_DIR not in sys.path:
    sys.path.insert(0, ROOT_DIR)

# Isolamento fail-closed do banco de dados de testes (P-4 / P-8):
# Define DATABASE_URL antes de qualquer import de brain.simulation_gateway
# para que pytest nunca leia ou sobrescreva instance/hardware.db.
_TEST_DB_DIR = tempfile.mkdtemp(prefix="artifex-pytest-db-")
_TEST_DB_PATH = os.path.join(_TEST_DB_DIR, "test_hardware.db")
os.environ["DATABASE_URL"] = f"sqlite:///{_TEST_DB_PATH}"
os.environ["TESTING"] = "True"
os.environ["FLASK_ENV"] = "test"
os.environ.setdefault("JWT_SECRET", "test-secret-key-for-pytest-verification-32b")


def _cleanup_test_db_dir():
    gateway = sys.modules.get("brain.simulation_gateway")
    if gateway is not None:
        with gateway.app.app_context():
            gateway.db.session.remove()
            gateway.db.engine.dispose()
    shutil.rmtree(_TEST_DB_DIR, ignore_errors=True)


atexit.register(_cleanup_test_db_dir)


def pytest_sessionfinish(session, exitstatus):
    _cleanup_test_db_dir()
