import json
from pathlib import Path

CARE_FIELDS = {
    "sunlight": "Full sun",
    "soil": "Well-drained loam",
    "water": "Low to moderate",
    "growing_conditions": "Space 18-24 in apart in a sunny pollinator border.",
}


def test_admin_plant_care_fields_crud_and_sync(client, admin_headers, user_headers):
    created = client.post(
        "/api/v1/admin/plants",
        json={
            "common_name": "Care Test Coneflower",
            "scientific_name": "Echinacea care-test",
            **CARE_FIELDS,
        },
        headers=admin_headers,
    )
    assert created.status_code == 201, created.text
    body = created.json()
    for key, value in CARE_FIELDS.items():
        assert body[key] == value
    pid = body["id"]

    fetched = client.get(f"/api/v1/plants/{pid}", headers=user_headers)
    assert fetched.status_code == 200
    for key, value in CARE_FIELDS.items():
        assert fetched.json()[key] == value

    updated = client.put(
        f"/api/v1/admin/plants/{pid}",
        json={"sunlight": "Partial sun", "water": "Moderate"},
        headers=admin_headers,
    )
    assert updated.status_code == 200
    assert updated.json()["sunlight"] == "Partial sun"
    assert updated.json()["water"] == "Moderate"
    assert updated.json()["soil"] == CARE_FIELDS["soil"]

    # Regular users cannot write plant care fields (admin-only catalog).
    forbidden = client.put(
        f"/api/v1/admin/plants/{pid}",
        json={"sunlight": "Full shade"},
        headers=user_headers,
    )
    assert forbidden.status_code == 403

    # Plants flow through sync pull (online/admin-managed catalog channel).
    pulled = client.post(
        "/api/v1/sync/pull",
        json={"device_id": "test-device", "cursors": {}, "limit": 100},
        headers=user_headers,
    )
    assert pulled.status_code == 200
    matched = [p for p in pulled.json()["plants"] if p["id"] == pid]
    assert len(matched) == 1
    assert matched[0]["soil"] == CARE_FIELDS["soil"]
    assert matched[0]["growing_conditions"] == CARE_FIELDS["growing_conditions"]


def test_curated_dataset_has_at_least_50_species_with_complete_care():
    dataset_path = (
        Path(__file__).resolve().parents[3]
        / "Source-Code"
        / "src"
        / "data"
        / "curated-plants.json"
    )
    items = json.loads(dataset_path.read_text(encoding="utf-8"))
    assert len(items) >= 50
    ids = [item["id"] for item in items]
    scientific = [item["scientificName"] for item in items]
    assert len(set(ids)) == len(items)
    assert len(set(scientific)) == len(items)

    required = [
        "commonName",
        "scientificName",
        "description",
        "sunlight",
        "soil",
        "water",
        "growingConditions",
        "nativeRegion",
        "bloomSeason",
    ]
    for item in items:
        for field in required:
            assert item.get(field), f"Missing {field} on {item.get('scientificName')}"
        assert item["sunlight"] in {"Full sun", "Partial sun", "Full shade"}
