from datetime import datetime, timedelta, timezone

from app.core.security import AuthPrincipal
from app.db.base import Repository
from app.models import (
    SyncPullRequest,
    SyncPullResponse,
    SyncPushItem,
    SyncPushRequest,
    SyncPushResponse,
    SyncPushResult,
)
def _ensure_sync_plant(
    repo: Repository, plant_id: str, *, require_published: bool = False
) -> None:
    plant = repo.get_plant(plant_id)
    if not plant or plant.get("deleted_at") is not None:
        raise ValueError("Referenced plant does not exist")
    if require_published and not plant.get("is_published", False):
        raise ValueError("Referenced plant is not available")


def pull_changes(
    repo: Repository,
    user_id: str,
    body: SyncPullRequest,
    include_unpublished: bool = False,
) -> SyncPullResponse:
    server_time = datetime.now(timezone.utc)
    plants = repo.pull_plants(
        body.cursors.get("plants"), body.limit, published_only=not include_unpublished
    )
    notes = repo.pull_notes(user_id, body.cursors.get("notes"), body.limit)
    favorites = repo.pull_favorites(user_id, body.cursors.get("favorites"), body.limit)

    # Overlap cursor slightly so rows sharing the same updated_at timestamp are never skipped.
    # Client-side upserts by primary key make re-reading overlapping rows safe.
    overlap = timedelta(seconds=5)
    next_cursors = {}
    for key, rows in (("plants", plants), ("notes", notes), ("favorites", favorites)):
        if rows:
            next_cursors[key] = max(r["updated_at"] for r in rows) - overlap
        elif key in body.cursors:
            next_cursors[key] = body.cursors[key]

    return SyncPullResponse(
        server_time=server_time,
        plants=plants,
        notes=notes,
        favorites=favorites,
        next_cursors=next_cursors,
    )


def _clean_note_payload(payload: dict) -> dict:
    allowed = {"plant_id", "title", "body", "location_text", "observed_at"}
    return {key: value for key, value in payload.items() if key in allowed}


def _apply_mutation(repo: Repository, principal: AuthPrincipal, item: SyncPushItem) -> SyncPushResult:
    if item.entity_type == "note":
        if item.operation == "create":
            note_id = item.entity_id or item.payload.get("id")
            existing = repo.get_note(note_id) if note_id else None
            if existing:
                if existing["user_id"] == principal.id:
                    return SyncPushResult(
                        client_mutation_id=item.client_mutation_id,
                        entity_type=item.entity_type,
                        entity_id=item.entity_id,
                        status="acked",
                        record=existing,
                    )
                return SyncPushResult(
                    client_mutation_id=item.client_mutation_id,
                    entity_type=item.entity_type,
                    entity_id=item.entity_id,
                    status="error",
                    error="Identifier already in use",
                )
            plant_id = item.payload.get("plant_id")
            if not plant_id:
                return SyncPushResult(
                    client_mutation_id=item.client_mutation_id,
                    entity_type=item.entity_type,
                    entity_id=item.entity_id,
                    status="error",
                    error="plant_id is required",
                )
            try:
                _ensure_sync_plant(repo, str(plant_id))
                record = repo.create_note(
                    principal.id,
                    _clean_note_payload(item.payload),
                    note_id=str(note_id) if note_id else None,
                    client_mutation_id=item.client_mutation_id,
                )
            except ValueError as exc:
                return SyncPushResult(
                    client_mutation_id=item.client_mutation_id,
                    entity_type=item.entity_type,
                    entity_id=item.entity_id,
                    status="error",
                    error=str(exc),
                )
            return SyncPushResult(
                client_mutation_id=item.client_mutation_id,
                entity_type=item.entity_type,
                entity_id=str(record["id"]),
                status="acked",
                record=record,
            )

        if item.operation == "update":
            try:
                state, record = repo.update_note(
                    item.entity_id,
                    principal.id,
                    _clean_note_payload(item.payload),
                    base_updated_at=item.base_updated_at,
                    client_mutation_id=item.client_mutation_id,
                )
            except ValueError as exc:
                return SyncPushResult(
                    client_mutation_id=item.client_mutation_id,
                    entity_type=item.entity_type,
                    entity_id=item.entity_id,
                    status="error",
                    error=str(exc),
                )
            if state == "not_found":
                # The note may have been created on another device or purged; return error for review.
                return SyncPushResult(
                    client_mutation_id=item.client_mutation_id,
                    entity_type=item.entity_type,
                    entity_id=item.entity_id,
                    status="error",
                    error="Note not found on server",
                )
            if state == "forbidden":
                return SyncPushResult(
                    client_mutation_id=item.client_mutation_id,
                    entity_type=item.entity_type,
                    entity_id=item.entity_id,
                    status="error",
                    error="Not your note",
                )
            return SyncPushResult(
                client_mutation_id=item.client_mutation_id,
                entity_type=item.entity_type,
                entity_id=item.entity_id,
                status="conflict" if state == "conflict" else "acked",
                record=record,
            )

        # delete
        state, record = repo.delete_note(
            item.entity_id,
            principal.id,
            base_updated_at=item.base_updated_at,
            client_mutation_id=item.client_mutation_id,
        )
        if state == "not_found":
            # Deleting an already-absent note is idempotent.
            return SyncPushResult(
                client_mutation_id=item.client_mutation_id,
                entity_type=item.entity_type,
                entity_id=item.entity_id,
                status="acked",
                record=None,
            )
        return SyncPushResult(
            client_mutation_id=item.client_mutation_id,
            entity_type=item.entity_type,
            entity_id=item.entity_id,
            status="conflict" if state == "conflict" else ("error" if state == "forbidden" else "acked"),
            record=record,
            error="Not your note" if state == "forbidden" else None,
        )

    # Favorites
    plant_id = item.payload.get("plant_id") or item.entity_id
    if not plant_id:
        return SyncPushResult(
            client_mutation_id=item.client_mutation_id,
            entity_type=item.entity_type,
            entity_id=item.entity_id,
            status="error",
            error="plant_id is required",
        )
    try:
        _ensure_sync_plant(
            repo,
            str(plant_id),
            require_published=item.operation != "delete",
        )
        if item.operation == "delete":
            record = repo.set_favorite(
                principal.id, str(plant_id), active=False, client_mutation_id=item.client_mutation_id
            )
        else:
            active = item.payload.get("active", True)
            record = repo.set_favorite(
                principal.id,
                str(plant_id),
                active=bool(active),
                client_mutation_id=item.client_mutation_id,
            )
    except ValueError as exc:
        return SyncPushResult(
            client_mutation_id=item.client_mutation_id,
            entity_type=item.entity_type,
            entity_id=item.entity_id,
            status="error",
            error=str(exc),
        )
    return SyncPushResult(
        client_mutation_id=item.client_mutation_id,
        entity_type=item.entity_type,
        entity_id=item.entity_id,
        status="acked",
        record=record,
    )


def push_mutations(
    repo: Repository, principal: AuthPrincipal, body: SyncPushRequest
) -> SyncPushResponse:
    results: list[SyncPushResult] = []
    for item in body.mutations:
        cached = repo.get_processed_mutation(item.client_mutation_id, principal.id)
        if cached is not None:
            results.append(SyncPushResult.model_validate(cached))
            continue
        result = _apply_mutation(repo, principal, item)
        # Only cache non-transient outcomes.
        if result.status in {"acked", "conflict"}:
            repo.record_processed_mutation(
                item.client_mutation_id, principal.id, result.model_dump(mode="json")
            )
        results.append(result)
    return SyncPushResponse(server_time=datetime.now(timezone.utc), results=results)
