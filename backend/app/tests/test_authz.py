from datetime import datetime, timedelta, timezone

import jwt
from fastapi.testclient import TestClient

from app.core.config import Settings
from app.main import create_app


def test_health_public(client):
    res = client.get("/api/v1/health")
    assert res.status_code == 200
    assert res.json() == {"status": "ok"}


def test_unauthenticated_rejected_in_jwt_mode():
    secret = "test-secret-key-32-bytes-minimum!!"
    settings = Settings(auth_mode="jwt", database_url="", supabase_jwt_secret=secret)
    app = create_app(settings)
    with TestClient(app) as client:
        assert client.get("/api/v1/me").status_code == 401
        assert client.get("/api/v1/plants").status_code == 401

        now = datetime.now(timezone.utc)
        token = jwt.encode(
            {
                "sub": "11111111-1111-1111-1111-111111111111",
                "email": "person@example.com",
                "aud": "authenticated",
                "exp": now + timedelta(minutes=5),
                "iat": now,
            },
            secret,
            algorithm="HS256",
        )
        res = client.get("/api/v1/me", headers={"Authorization": f"Bearer {token}"})
        assert res.status_code == 200
        body = res.json()
        assert body["id"] == "11111111-1111-1111-1111-111111111111"
        assert body["role"] == "user"

        bad = client.get("/api/v1/me", headers={"Authorization": "Bearer invalid.token.here"})
        assert bad.status_code == 401


def test_admin_plant_permissions(client, user_headers, admin_headers):
    forbidden = client.post(
        "/api/v1/admin/plants",
        json={"common_name": "Oak", "scientific_name": "Quercus"},
        headers=user_headers,
    )
    assert forbidden.status_code == 403
    assert forbidden.json()["error"]["code"] == "http_403"

    created = client.post(
        "/api/v1/admin/plants",
        json={"common_name": "Red Maple", "scientific_name": "Acer rubrum"},
        headers=admin_headers,
    )
    assert created.status_code == 201
    plant_id = created.json()["id"]

    updated = client.put(
        f"/api/v1/admin/plants/{plant_id}",
        json={"native_region": "Eastern North America"},
        headers=admin_headers,
    )
    assert updated.status_code == 200
    assert updated.json()["native_region"] == "Eastern North America"

    deleted = client.delete(f"/api/v1/admin/plants/{plant_id}", headers=admin_headers)
    assert deleted.status_code == 200

    # Soft-deleted plant no longer returned to normal users.
    detail = client.get(f"/api/v1/plants/{plant_id}", headers=user_headers)
    assert detail.status_code == 404


def test_note_ownership_enforced(client, sample_plant, user_headers, other_user_headers):
    created = client.post(
        "/api/v1/notes",
        json={"plant_id": sample_plant["id"], "body": "Saw bees visiting."},
        headers=user_headers,
    )
    assert created.status_code == 201
    note_id = created.json()["id"]

    assert client.get(f"/api/v1/notes/{note_id}", headers=other_user_headers).status_code == 403
    assert (
        client.put(
            f"/api/v1/notes/{note_id}",
            json={"body": "Hijack"},
            headers=other_user_headers,
        ).status_code
        == 403
    )
    assert client.delete(f"/api/v1/notes/{note_id}", headers=other_user_headers).status_code == 403

    # Notes list is scoped to the current user.
    assert client.get("/api/v1/notes", headers=other_user_headers).json() == []


def test_admin_users_endpoints_guarded(client, user_headers, admin_headers):
    assert client.get("/api/v1/admin/users", headers=user_headers).status_code == 403

    res = client.get("/api/v1/admin/users", headers=admin_headers)
    assert res.status_code == 200

    # Cannot demote the last admin.
    last_admin = client.patch(
        f"/api/v1/admin/users/{admin_headers['X-Dev-User-Id']}/role",
        json={"role": "user"},
        headers=admin_headers,
    )
    assert last_admin.status_code == 400

    # Promote another user, then demotion is allowed (more than 1 admin check applies).
    uid = "00000000-0000-0000-0000-00000000b002"
    client.get("/api/v1/me", headers={"X-Dev-User-Id": uid})
    promoted = client.patch(
        f"/api/v1/admin/users/{uid}/role",
        json={"role": "admin"},
        headers=admin_headers,
    )
    assert promoted.status_code == 200
    assert promoted.json()["role"] == "admin"
