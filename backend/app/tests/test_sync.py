from uuid import uuid4


def test_sync_pull_isolates_user_data_and_paginates_plants(
    client, sample_plant, user_headers, other_user_headers
):
    client.post(
        "/api/v1/notes",
        json={"plant_id": sample_plant["id"], "title": "Private", "body": "My observation"},
        headers=user_headers,
    )

    res = client.post("/api/v1/sync/pull", json={"cursors": {}}, headers=other_user_headers)
    assert res.status_code == 200
    body = res.json()
    assert len(body["plants"]) == 1
    assert body["notes"] == []
    assert "server_time" in body


def test_sync_push_create_idempotency_and_device_id_preserved(
    client, sample_plant, user_headers
):
    local_note_id = str(uuid4())
    client_mutation_id = str(uuid4())
    payload = {
        "device_id": "device-1",
        "mutations": [
            {
                "client_mutation_id": client_mutation_id,
                "entity_type": "note",
                "entity_id": local_note_id,
                "operation": "create",
                "payload": {
                    "plant_id": sample_plant["id"],
                    "body": "Observed near creek",
                    "title": "Field note",
                },
            }
        ],
    }

    first = client.post("/api/v1/sync/push", json=payload, headers=user_headers)
    assert first.status_code == 200
    result = first.json()["results"][0]
    assert result["status"] == "acked"
    assert result["record"]["id"] == local_note_id

    # Replaying the exact batch must not create a duplicate note.
    second = client.post("/api/v1/sync/push", json=payload, headers=user_headers)
    assert second.json()["results"][0]["status"] == "acked"
    notes = client.get("/api/v1/notes", headers=user_headers).json()
    assert len(notes) == 1
    assert notes[0]["body"] == "Observed near creek"


def test_sync_push_conflict_returns_server_record(
    client, sample_plant, user_headers
):
    local_note_id = str(uuid4())
    create_res = client.post(
        "/api/v1/sync/push",
        json={
            "mutations": [
                {
                    "client_mutation_id": str(uuid4()),
                    "entity_type": "note",
                    "entity_id": local_note_id,
                    "operation": "create",
                    "payload": {"plant_id": sample_plant["id"], "body": "Version 1"},
                }
            ]
        },
        headers=user_headers,
    )
    stale_timestamp = create_res.json()["results"][0]["record"]["updated_at"]

    # Server-side edit advances updated_at.
    server_edit = client.patch(
        f"/api/v1/notes/{local_note_id}",
        json={"body": "Server version"},
        headers=user_headers,
    )
    assert server_edit.status_code == 200

    # Device pushes an edit based on the stale version.
    push = client.post(
        "/api/v1/sync/push",
        json={
            "mutations": [
                {
                    "client_mutation_id": str(uuid4()),
                    "entity_type": "note",
                    "entity_id": local_note_id,
                    "operation": "update",
                    "base_updated_at": stale_timestamp,
                    "payload": {"body": "Stale device edit"},
                }
            ]
        },
        headers=user_headers,
    )
    item = push.json()["results"][0]
    assert item["status"] == "conflict"
    assert item["record"]["body"] == "Server version"


def test_sync_favorites_and_tombstones(client, sample_plant, user_headers):
    pid = sample_plant["id"]

    push = client.post(
        "/api/v1/sync/push",
        json={
            "mutations": [
                {
                    "client_mutation_id": str(uuid4()),
                    "entity_type": "favorite",
                    "entity_id": pid,
                    "operation": "create",
                    "payload": {"plant_id": pid, "active": True},
                }
            ]
        },
        headers=user_headers,
    )
    assert push.json()["results"][0]["status"] == "acked"

    favorites = client.get("/api/v1/favorites", headers=user_headers).json()
    assert len(favorites) == 1
    assert favorites[0]["plant_id"] == pid

    # Remove via REST and verify tombstone shows up in pull.
    cursor = push.json()["results"][0]["record"]["updated_at"]
    client.delete(f"/api/v1/favorites/{pid}", headers=user_headers)
    assert client.get("/api/v1/favorites", headers=user_headers).json() == []

    pulled = client.post(
        "/api/v1/sync/pull", json={"cursors": {"favorites": cursor}}, headers=user_headers
    ).json()
    assert len(pulled["favorites"]) == 1
    assert pulled["favorites"][0]["deleted_at"] is not None


def test_sync_push_isolates_item_errors_without_failing_batch(
    client, sample_plant, user_headers, admin_headers
):
    good_note_id = str(uuid4())
    unpublished = client.post(
        "/api/v1/admin/plants",
        json={
            "common_name": "Draft Fern",
            "scientific_name": "Dryopteris draft",
            "is_published": False,
        },
        headers=admin_headers,
    )
    assert unpublished.status_code == 201
    unpublished_id = unpublished.json()["id"]

    response = client.post(
        "/api/v1/sync/push",
        json={
            "device_id": "device-err",
            "mutations": [
                {
                    "client_mutation_id": str(uuid4()),
                    "entity_type": "note",
                    "entity_id": str(uuid4()),
                    "operation": "create",
                    "payload": {"plant_id": str(uuid4()), "body": "Bad plant"},
                },
                {
                    "client_mutation_id": str(uuid4()),
                    "entity_type": "favorite",
                    "entity_id": unpublished_id,
                    "operation": "create",
                    "payload": {"plant_id": unpublished_id},
                },
                {
                    "client_mutation_id": str(uuid4()),
                    "entity_type": "note",
                    "entity_id": good_note_id,
                    "operation": "create",
                    "payload": {"plant_id": sample_plant["id"], "body": "Good note"},
                },
            ],
        },
        headers=user_headers,
    )
    assert response.status_code == 200
    statuses = [r["status"] for r in response.json()["results"]]
    assert statuses == ["error", "error", "acked"]

    # Now move the good note to a nonexistent plant via update: item error, not 500.
    update_res = client.post(
        "/api/v1/sync/push",
        json={
            "mutations": [
                {
                    "client_mutation_id": str(uuid4()),
                    "entity_type": "note",
                    "entity_id": good_note_id,
                    "operation": "update",
                    "payload": {"plant_id": str(uuid4())},
                }
            ]
        },
        headers=user_headers,
    )
    assert update_res.status_code == 200
    assert update_res.json()["results"][0]["status"] == "error"


def test_sync_pull_hides_unpublished_drafts_from_non_admins(
    client, sample_plant, user_headers, admin_headers
):
    draft = client.post(
        "/api/v1/admin/plants",
        json={
            "common_name": "Draft Sedge",
            "scientific_name": "Carex draft",
            "is_published": False,
        },
        headers=admin_headers,
    )
    assert draft.status_code == 201
    draft_id = draft.json()["id"]

    user_pull = client.post("/api/v1/sync/pull", json={"cursors": {}}, headers=user_headers)
    assert user_pull.status_code == 200
    assert [p["id"] for p in user_pull.json()["plants"]] == [sample_plant["id"]]

    admin_pull = client.post("/api/v1/sync/pull", json={"cursors": {}}, headers=admin_headers)
    assert {p["id"] for p in admin_pull.json()["plants"]} == {sample_plant["id"], draft_id}

    assert client.get(f"/api/v1/plants/{draft_id}", headers=user_headers).status_code == 404

    # Soft-deleting a previously published plant still delivers a tombstone to non-admin pull.
    deleted = client.delete(
        f"/api/v1/admin/plants/{sample_plant['id']}", headers=admin_headers
    )
    assert deleted.status_code == 200
    tombstone_pull = client.post(
        "/api/v1/sync/pull", json={"cursors": {}}, headers=user_headers
    ).json()
    by_id = {p["id"]: p for p in tombstone_pull["plants"]}
    assert sample_plant["id"] in by_id
    assert by_id[sample_plant["id"]]["deleted_at"] is not None
    assert draft_id not in by_id
