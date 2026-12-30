import pytest
from fastapi.testclient import TestClient

from app.core.config import Settings
from app.main import create_app


@pytest.fixture()
def app():
    settings = Settings(
        auth_mode="dev",
        database_url="",
        supabase_url="https://test.supabase.co",
        auto_apply_migrations=False,
    )
    return create_app(settings)


@pytest.fixture()
def client(app):
    with TestClient(app) as c:
        yield c


@pytest.fixture()
def admin_headers(client):
    headers = {
        "X-Dev-User-Id": "00000000-0000-0000-0000-00000000ad01",
        "X-Dev-Email": "admin@example.com",
        "X-Dev-Role": "admin",
    }
    # Create the profile and ensure admin role is persisted.
    client.get("/api/v1/me", headers=headers)
    client.app.state.repo.update_role(headers["X-Dev-User-Id"], "admin")
    return {"X-Dev-User-Id": headers["X-Dev-User-Id"]}


@pytest.fixture()
def user_headers():
    return {"X-Dev-User-Id": "00000000-0000-0000-0000-000000000001"}


@pytest.fixture()
def other_user_headers():
    return {"X-Dev-User-Id": "00000000-0000-0000-0000-000000000002"}


@pytest.fixture()
def sample_plant(client, admin_headers) -> dict:
    response = client.post(
        "/api/v1/admin/plants",
        json={
            "common_name": "Purple Coneflower",
            "scientific_name": "Echinacea purpurea",
            "family": "Asteraceae",
            "native_region": "North America",
            "habitat": "Prairies and open woods",
            "bloom_season": "Summer",
        },
        headers=admin_headers,
    )
    assert response.status_code == 201, response.text
    return response.json()
