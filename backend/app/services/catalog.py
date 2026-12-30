from fastapi import HTTPException, status

from app.db.base import Repository


def ensure_visible_plant(repo: Repository, plant_id: str) -> dict:
    plant = repo.get_plant(plant_id)
    if not plant or plant.get("deleted_at") is not None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Plant not found")
    return plant


def ensure_owned_note(repo: Repository, note_id: str, user_id: str) -> dict:
    note = repo.get_note(note_id)
    if not note or note.get("deleted_at") is not None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Note not found")
    if note["user_id"] != user_id:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Not your note")
    return note
