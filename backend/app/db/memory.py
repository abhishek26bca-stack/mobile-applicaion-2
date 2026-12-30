from datetime import datetime
from uuid import uuid4

from app.db.base import Repository, to_utc, utcnow


class InMemoryRepository(Repository):
    """Non-persistent repository for local development (without DATABASE_URL) and tests."""

    def __init__(self) -> None:
        self.profiles: dict[str, dict] = {}
        self.plants: dict[str, dict] = {}
        self.notes: dict[str, dict] = {}
        self.favorites: dict[tuple[str, str], dict] = {}
        self.processed_mutations: dict[str, tuple[str, dict]] = {}

    # Profiles
    def get_profile(self, user_id: str) -> dict | None:
        row = self.profiles.get(str(user_id))
        return dict(row) if row else None

    def create_profile(
        self,
        user_id: str,
        email: str,
        display_name: str | None = None,
        role: str = "user",
    ) -> dict:
        now = utcnow()
        row = {
            "id": str(user_id),
            "email": email,
            "display_name": display_name,
            "role": role,
            "created_at": now,
            "updated_at": now,
        }
        self.profiles[row["id"]] = row
        return dict(row)

    def update_profile(self, user_id: str, fields: dict) -> dict | None:
        row = self.profiles.get(str(user_id))
        if not row:
            return None
        if "display_name" in fields:
            row["display_name"] = fields["display_name"]
        row["updated_at"] = utcnow()
        return dict(row)

    def list_profiles(self, limit: int = 100, offset: int = 0) -> list[dict]:
        rows = sorted(self.profiles.values(), key=lambda r: r["created_at"])
        return [dict(r) for r in rows[offset : offset + limit]]

    def update_role(self, user_id: str, role: str) -> dict | None:
        row = self.profiles.get(str(user_id))
        if not row:
            return None
        row["role"] = role
        row["updated_at"] = utcnow()
        return dict(row)

    def count_admins(self) -> int:
        return sum(1 for row in self.profiles.values() if row["role"] == "admin")

    # Plants
    def list_plants(
        self,
        q: str | None = None,
        region: str | None = None,
        sunlight: list[str] | None = None,
        soil: list[str] | None = None,
        water: list[str] | None = None,
        environment: list[str] | None = None,
        updated_since: datetime | None = None,
        include_deleted: bool = False,
        published_only: bool = True,
        limit: int = 100,
        offset: int = 0,
    ) -> list[dict]:
        rows = list(self.plants.values())
        if not include_deleted:
            rows = [r for r in rows if r["deleted_at"] is None]
        if published_only:
            rows = [r for r in rows if r["is_published"]]
        if region:
            needle = region.lower()
            rows = [r for r in rows if r.get("native_region") and needle in r["native_region"].lower()]
        if sunlight:
            sunlight_values = {value.strip().lower() for value in sunlight if value.strip()}
            rows = [
                r
                for r in rows
                if (r.get("sunlight") or "").strip().lower() in {
                    "partial shade" if value == "partial shade" else value
                    for value in sunlight_values
                }
                or (
                    "partial shade" in sunlight_values
                    and (r.get("sunlight") or "").strip().lower() == "partial sun"
                )
            ]
        if soil:
            rows = [
                r
                for r in rows
                if any(
                    value.strip().lower() in (r.get("soil") or "").lower()
                    for value in soil
                    if value.strip()
                )
            ]
        if water:
            rows = [
                r
                for r in rows
                if any(
                    (r.get("water") or "").strip().lower().startswith(value.strip().lower())
                    for value in water
                    if value.strip()
                )
            ]
        if environment:
            rows = [
                r
                for r in rows
                if any(
                    value.strip().lower() in (r.get("habitat") or "").lower()
                    for value in environment
                    if value.strip()
                )
            ]
        if q:
            needle = q.lower()
            rows = [
                r
                for r in rows
                if needle in r["common_name"].lower()
                or needle in r["scientific_name"].lower()
                or (r.get("family") and needle in r["family"].lower())
            ]
        since = to_utc(updated_since)
        if since:
            rows = [r for r in rows if r["updated_at"] > since]
        rows.sort(key=lambda r: (r["common_name"].lower(), r["id"]))
        return [dict(r) for r in rows[offset : offset + limit]]

    def get_plant(self, plant_id: str) -> dict | None:
        row = self.plants.get(str(plant_id))
        return dict(row) if row else None

    def create_plant(self, data: dict, actor_id: str, plant_id: str | None = None) -> dict:
        now = utcnow()
        new_id = str(plant_id or uuid4())
        row = {
            "id": new_id,
            "common_name": data["common_name"],
            "scientific_name": data["scientific_name"],
            "family": data.get("family"),
            "description": data.get("description"),
            "native_region": data.get("native_region"),
            "habitat": data.get("habitat"),
            "bloom_season": data.get("bloom_season"),
            "image_url": data.get("image_url"),
            "sunlight": data.get("sunlight"),
            "soil": data.get("soil"),
            "water": data.get("water"),
            "growing_conditions": data.get("growing_conditions"),
            "is_published": data.get("is_published", True),
            "created_by": actor_id,
            "updated_by": actor_id,
            "created_at": now,
            "updated_at": now,
            "deleted_at": None,
        }
        self.plants[new_id] = row
        return dict(row)

    def update_plant(self, plant_id: str, fields: dict, actor_id: str) -> dict | None:
        row = self.plants.get(str(plant_id))
        if not row:
            return None
        allowed = {
            "common_name",
            "scientific_name",
            "family",
            "description",
            "native_region",
            "habitat",
            "bloom_season",
            "image_url",
            "sunlight",
            "soil",
            "water",
            "growing_conditions",
            "is_published",
        }
        for key in allowed:
            if key in fields and (fields[key] is not None or key not in {"common_name", "scientific_name", "is_published"}):
                row[key] = fields[key]
        row["updated_by"] = actor_id
        row["updated_at"] = utcnow()
        return dict(row)

    def soft_delete_plant(self, plant_id: str, actor_id: str) -> dict | None:
        row = self.plants.get(str(plant_id))
        if not row:
            return None
        now = utcnow()
        row["deleted_at"] = now
        row["updated_at"] = now
        row["updated_by"] = actor_id
        return dict(row)

    def pull_plants(
        self, since: datetime | None, limit: int, published_only: bool = False
    ) -> list[dict]:
        after = to_utc(since)
        rows = [
            r
            for r in self.plants.values()
            if (after is None or r["updated_at"] > after)
            and (not published_only or r["is_published"])
        ]
        rows.sort(key=lambda r: (r["updated_at"], r["id"]))
        return [dict(r) for r in rows[:limit]]

    # Notes
    def list_notes(
        self,
        user_id: str,
        plant_id: str | None = None,
        updated_since: datetime | None = None,
        include_deleted: bool = False,
        limit: int = 100,
        offset: int = 0,
    ) -> list[dict]:
        rows = [r for r in self.notes.values() if r["user_id"] == str(user_id)]
        if not include_deleted:
            rows = [r for r in rows if r["deleted_at"] is None]
        if plant_id:
            rows = [r for r in rows if r["plant_id"] == str(plant_id)]
        since = to_utc(updated_since)
        if since:
            rows = [r for r in rows if r["updated_at"] > since]
        rows.sort(key=lambda r: (r["updated_at"], r["id"]), reverse=True)
        return [dict(r) for r in rows[offset : offset + limit]]

    def get_note(self, note_id: str) -> dict | None:
        row = self.notes.get(str(note_id))
        return dict(row) if row else None

    def _validate_plant_ref(self, plant_id: str) -> bool:
        plant = self.plants.get(str(plant_id))
        return bool(plant and plant["deleted_at"] is None)

    def create_note(
        self,
        user_id: str,
        data: dict,
        note_id: str | None = None,
        client_mutation_id: str | None = None,
    ) -> dict:
        if not self._validate_plant_ref(data["plant_id"]):
            raise ValueError("Referenced plant does not exist")
        now = utcnow()
        row = {
            "id": str(note_id or uuid4()),
            "plant_id": str(data["plant_id"]),
            "user_id": str(user_id),
            "title": data.get("title"),
            "body": data["body"],
            "location_text": data.get("location_text"),
            "observed_at": to_utc(data.get("observed_at")),
            "created_at": now,
            "updated_at": now,
            "deleted_at": None,
            "client_mutation_id": client_mutation_id,
        }
        self.notes[row["id"]] = row
        return dict(row)

    def update_note(
        self,
        note_id: str,
        user_id: str,
        fields: dict,
        base_updated_at: datetime | None = None,
        client_mutation_id: str | None = None,
    ) -> tuple[str, dict | None]:
        row = self.notes.get(str(note_id))
        if not row:
            return "not_found", None
        if row["user_id"] != str(user_id):
            return "forbidden", None
        if base_updated_at is not None:
            base = to_utc(base_updated_at)
            if row["updated_at"] > base:
                return "conflict", dict(row)
        plant_id = fields.get("plant_id", row["plant_id"])
        if plant_id and not self._validate_plant_ref(str(plant_id)):
            raise ValueError("Referenced plant does not exist")
        for key in ("plant_id", "title", "body", "location_text"):
            if key in fields and (fields[key] is not None or key in {"title", "location_text"}):
                row[key] = str(plant_id) if key == "plant_id" else fields[key]
        if "observed_at" in fields:
            row["observed_at"] = to_utc(fields["observed_at"])
        if client_mutation_id:
            row["client_mutation_id"] = client_mutation_id
        row["updated_at"] = utcnow()
        return "ok", dict(row)

    def delete_note(
        self,
        note_id: str,
        user_id: str,
        base_updated_at: datetime | None = None,
        client_mutation_id: str | None = None,
    ) -> tuple[str, dict | None]:
        row = self.notes.get(str(note_id))
        if not row:
            return "not_found", None
        if row["user_id"] != str(user_id):
            return "forbidden", None
        if row["deleted_at"] is not None:
            return "ok", dict(row)
        if base_updated_at is not None and row["updated_at"] > to_utc(base_updated_at):
            return "conflict", dict(row)
        now = utcnow()
        row["deleted_at"] = now
        row["updated_at"] = now
        if client_mutation_id:
            row["client_mutation_id"] = client_mutation_id
        return "ok", dict(row)

    def pull_notes(self, user_id: str, since: datetime | None, limit: int) -> list[dict]:
        after = to_utc(since)
        rows = [
            r
            for r in self.notes.values()
            if r["user_id"] == str(user_id) and (after is None or r["updated_at"] > after)
        ]
        rows.sort(key=lambda r: (r["updated_at"], r["id"]))
        return [dict(r) for r in rows[:limit]]

    # Favorites
    def list_favorites(
        self,
        user_id: str,
        include_deleted: bool = False,
        updated_since: datetime | None = None,
    ) -> list[dict]:
        rows = [r for r in self.favorites.values() if r["user_id"] == str(user_id)]
        if not include_deleted:
            rows = [r for r in rows if r["deleted_at"] is None]
        since = to_utc(updated_since)
        if since:
            rows = [r for r in rows if r["updated_at"] > since]
        rows.sort(key=lambda r: r["created_at"], reverse=True)
        return [dict(r) for r in rows]

    def set_favorite(
        self,
        user_id: str,
        plant_id: str,
        active: bool,
        client_mutation_id: str | None = None,
    ) -> dict:
        if not self._validate_plant_ref(plant_id):
            raise ValueError("Referenced plant does not exist")
        key = (str(user_id), str(plant_id))
        now = utcnow()
        existing = self.favorites.get(key)
        if existing:
            existing["deleted_at"] = None if active else now
            existing["updated_at"] = now
            if client_mutation_id:
                existing["client_mutation_id"] = client_mutation_id
            return dict(existing)
        row = {
            "user_id": str(user_id),
            "plant_id": str(plant_id),
            "created_at": now,
            "updated_at": now,
            "deleted_at": None if active else now,
            "client_mutation_id": client_mutation_id,
        }
        self.favorites[key] = row
        return dict(row)

    def pull_favorites(self, user_id: str, since: datetime | None, limit: int) -> list[dict]:
        after = to_utc(since)
        rows = [
            r
            for r in self.favorites.values()
            if r["user_id"] == str(user_id) and (after is None or r["updated_at"] > after)
        ]
        rows.sort(key=lambda r: (r["updated_at"], r["plant_id"]))
        return [dict(r) for r in rows[:limit]]

    # Idempotency log
    def get_processed_mutation(self, client_mutation_id: str, user_id: str) -> dict | None:
        entry = self.processed_mutations.get(client_mutation_id)
        if not entry or entry[0] != str(user_id):
            return None
        return dict(entry[1])

    def record_processed_mutation(
        self, client_mutation_id: str, user_id: str, result: dict
    ) -> None:
        self.processed_mutations[client_mutation_id] = (str(user_id), dict(result))
