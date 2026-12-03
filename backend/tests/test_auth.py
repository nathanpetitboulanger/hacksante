from app.config import get_settings
from app.security import limiter

from .conftest import register


def test_health(client):
    r = client.get("/api/health")
    assert r.status_code == 200
    assert r.json()["status"] == "ok" and r.json()["db"] == "ok"


def test_register_login_logout_me(client, make_client):
    u = register(client, "karim")
    assert client.get("/api/auth/me").json()["identifier"] == u["identifier"]

    assert client.post("/api/auth/logout").status_code == 200
    r = client.get("/api/auth/me")
    assert r.status_code == 401 and r.json()["code"] == "auth_required"

    bad = client.post("/api/auth/login", json={"identifier": u["identifier"], "password": "wrong-password"})
    assert bad.status_code == 401
    ok = client.post("/api/auth/login", json={"identifier": u["identifier"].upper(), "password": u["password"]})
    assert ok.status_code == 200
    assert client.get("/api/auth/me").status_code == 200

    # duplicate identifier
    other = make_client()
    r = other.post("/api/auth/register", json={"identifier": u["identifier"], "display_name": "X", "password": "autre-mdp-99"})
    assert r.status_code == 409


def test_register_validation_and_csrf(client, make_client):
    r = client.post("/api/auth/register", json={"identifier": "weak@example.org", "display_name": "W", "password": "short"})
    assert r.status_code == 422
    r = client.post("/api/auth/register", json={"identifier": "weak@example.org", "display_name": "W", "password": "password123"})
    assert r.status_code == 422 and r.json()["code"] == "weak_password"

    from fastapi.testclient import TestClient

    from app.main import app

    raw = TestClient(app)  # no X-Requested-With header
    r = raw.post("/api/auth/register", json={"identifier": "nocsrf@example.org", "display_name": "N", "password": "bonne-route-42"})
    assert r.status_code == 403 and r.json()["code"] == "csrf"


def test_delete_account(client):
    u = register(client, "todelete")
    assert client.delete("/api/auth/me").status_code == 200
    assert client.get("/api/auth/me").status_code == 401
    r = client.post("/api/auth/login", json={"identifier": u["identifier"], "password": u["password"]})
    assert r.status_code == 401


def test_register_rate_limit(make_client):
    s = get_settings()
    s.rate_limit_enabled = True
    limiter.reset()
    try:
        c = make_client()
        codes = [
            c.post("/api/auth/register", json={"identifier": f"rl{i}@example.org", "display_name": "R", "password": "bonne-route-42"}).status_code
            for i in range(6)
        ]
        assert codes[:5] == [200] * 5 and codes[5] == 429
    finally:
        s.rate_limit_enabled = False
        limiter.reset()
