def test_notes_and_favorites_crud(client, sample_plant, user_headers):
    pid = sample_plant["id"]

    # Validation error on empty note body
    bad = client.post("/api/v1/notes", json={"plant_id": pid, "body": ""}, headers=user_headers)
    assert bad.status_code == 422

    created = client.post(
        "/api/v1/notes",
        json={"plant_id": pid, "title": "Spring", "body": "Blooming early", "location_text": "Trailhead"},
        headers=user_headers,
    )
    assert created.status_code == 201
    note_id = created.json()["id"]

    listed = client.get(f"/api/v1/notes?plant_id={pid}", headers=user_headers).json()
    assert len(listed) == 1

    updated = client.put(f"/api/v1/notes/{note_id}", json={"body": "Updated"}, headers=user_headers)
    assert updated.status_code == 200
    assert updated.json()["body"] == "Updated"
    assert updated.json()["title"] == "Spring"

    fav = client.post("/api/v1/favorites", json={"plant_id": pid}, headers=user_headers)
    assert fav.status_code == 201
    assert len(client.get("/api/v1/favorites", headers=user_headers).json()) == 1

    unfav = client.delete(f"/api/v1/favorites/{pid}", headers=user_headers)
    assert unfav.status_code == 204

    assert client.delete(f"/api/v1/notes/{note_id}", headers=user_headers).status_code == 204
    assert client.get(f"/api/v1/notes/{note_id}", headers=user_headers).status_code == 404


def test_plant_search_and_profile_update(client, sample_plant, user_headers):
    res = client.get("/api/v1/plants?q=coneflower", headers=user_headers)
    assert res.status_code == 200
    assert len(res.json()) == 1

    res = client.get("/api/v1/plants?q=nonexistent", headers=user_headers)
    assert res.json() == []

    me = client.patch("/api/v1/me", json={"display_name": "Plant Lover"}, headers=user_headers)
    assert me.status_code == 200
    assert me.json()["display_name"] == "Plant Lover"
