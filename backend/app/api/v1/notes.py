from datetime import datetime

from fastapi import APIRouter, HTTPException, Query, status

from app.core.dependencies import CurrentPrincipal, RepoDep
from app.models import NoteCreate, NoteOut, NoteUpdate
from app.services.catalog import ensure_owned_note, ensure_visible_plant

router = APIRouter(tags=["notes"])


@router.get("/notes", response_model=list[NoteOut])
def list_notes(
    principal: CurrentPrincipal,
    repo: RepoDep,
    plant_id: str | None = None,
    updated_since: datetime | None = None,
    limit: int = Query(default=100, ge=1, le=500),
    offset: int = Query(default=0, ge=0),
) -> list[dict]:
    return repo.list_notes(
        principal.id,
        plant_id=plant_id,
        updated_since=updated_since,
        limit=limit,
        offset=offset,
    )


@router.get("/notes/{note_id}", response_model=NoteOut)
def get_note(note_id: str, principal: CurrentPrincipal, repo: RepoDep) -> dict:
    return ensure_owned_note(repo, note_id, principal.id)


@router.post("/notes", response_model=NoteOut, status_code=status.HTTP_201_CREATED)
def create_note(body: NoteCreate, principal: CurrentPrincipal, repo: RepoDep) -> dict:
    try:
        ensure_visible_plant(repo, body.plant_id)
    except HTTPException as exc:
        if exc.status_code == status.HTTP_404_NOT_FOUND:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST, detail="Referenced plant does not exist"
            ) from exc
        raise
    data = body.model_dump(exclude={"client_mutation_id"})
    try:
        return repo.create_note(
            principal.id, data, client_mutation_id=body.client_mutation_id
        )
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc


@router.put("/notes/{note_id}", response_model=NoteOut)
@router.patch("/notes/{note_id}", response_model=NoteOut)
def update_note(
    note_id: str, body: NoteUpdate, principal: CurrentPrincipal, repo: RepoDep
) -> dict:
    ensure_owned_note(repo, note_id, principal.id)
    fields = body.model_dump(exclude_unset=True, exclude={"base_updated_at", "client_mutation_id"})
    try:
        state, record = repo.update_note(
            note_id,
            principal.id,
            fields,
            base_updated_at=body.base_updated_at,
            client_mutation_id=body.client_mutation_id,
        )
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc
    if state == "conflict":
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail={"message": "Note was modified elsewhere", "current": record},
        )
    if not record:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Note not found")
    return record


@router.delete("/notes/{note_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_note(note_id: str, principal: CurrentPrincipal, repo: RepoDep) -> None:
    ensure_owned_note(repo, note_id, principal.id)
    repo.delete_note(note_id, principal.id)
