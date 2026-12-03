import os
import tempfile
import uuid

_tmp = tempfile.mkdtemp(prefix="relais-test-")
os.environ["DATABASE_URL"] = f"sqlite:///{_tmp}/test.db"  # _tmp is absolute → sqlite:////…
os.environ["RATE_LIMIT_ENABLED"] = "0"
os.environ["SEED_DEMO"] = "1"
os.environ["COOKIE_SECURE"] = "0"
os.environ["SECRET_KEY"] = "test-secret-0123456789abcdef0123456789abcdef"
os.environ["STATIC_DIR"] = f"{_tmp}/static"

import pytest  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402

from app.main import app  # noqa: E402

HEADERS = {"X-Requested-With": "relais"}


@pytest.fixture(scope="session")
def _lifespan():
    with TestClient(app, headers=HEADERS):
        yield


def new_client() -> TestClient:
    return TestClient(app, headers=HEADERS)


def register(client: TestClient, name: str = "user", password: str = "bonne-route-42") -> dict:
    ident = f"{name}-{uuid.uuid4().hex[:8]}@example.org"
    r = client.post("/api/auth/register", json={"identifier": ident, "display_name": name.title(), "password": password})
    assert r.status_code == 200, r.text
    return {**r.json(), "password": password}


@pytest.fixture
def client(_lifespan) -> TestClient:
    return new_client()


@pytest.fixture
def make_client(_lifespan):
    return new_client
