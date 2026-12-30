from abc import ABC, abstractmethod
from datetime import datetime, timezone

_last_tick: datetime | None = None


def utcnow() -> datetime:
    """Return a timezone-aware UTC timestamp (monotonic within the process)."""
    global _last_tick
    now = datetime.now(timezone.utc)
    if _last_tick is not None and now <= _last_tick:
        from datetime import timedelta

        now = _last_tick + timedelta(microseconds=1)
    _last_tick = now
    return now


def to_utc(value: datetime | str | None) -> datetime | None:
    if value is None or isinstance(value, datetime) is False and value == "":
        return None
    if isinstance(value, str):
        value = datetime.fromisoformat(value.replace("Z", "+00:00"))
    if value.tzinfo is None:
        return value.replace(tzinfo=timezone.utc)
    return value.astimezone(timezone.utc)


class Repository(ABC):
    """Storage contract shared by the Postgres implementation and the dev/test store."""

    # Profiles
    @abstractmethod
    def get_profile(self, user_id: str) -> dict | None: ...

    @abstractmethod
    def create_profile(
        self,
        user_id: str,
        email: str,
        display_name: str | None = None,
        role: str = "user",
    ) -> dict: ...

    @abstractmethod
    def update_profile(self, user_id: str, fields: dict) -> dict | None: ...

    @abstractmethod
    def list_profiles(self, limit: int = 100, offset: int = 0) -> list[dict]: ...

    @abstractmethod
    def update_role(self, user_id: str, role: str) -> dict | None: ...

    @abstractmethod
    def count_admins(self) -> int: ...

    # Plants
    @abstractmethod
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
    ) -> list[dict]: ...

    @abstractmethod
    def get_plant(self, plant_id: str) -> dict | None: ...

    @abstractmethod
    def create_plant(self, data: dict, actor_id: str, plant_id: str | None = None) -> dict: ...

    @abstractmethod
    def update_plant(self, plant_id: str, fields: dict, actor_id: str) -> dict | None: ...

    @abstractmethod
    def soft_delete_plant(self, plant_id: str, actor_id: str) -> dict | None: ...

    @abstractmethod
    def pull_plants(
        self, since: datetime | None, limit: int, published_only: bool = False
    ) -> list[dict]: ...

    # Notes
    @abstractmethod
    def list_notes(
        self,
        user_id: str,
        plant_id: str | None = None,
        updated_since: datetime | None = None,
        include_deleted: bool = False,
        limit: int = 100,
        offset: int = 0,
    ) -> list[dict]: ...

    @abstractmethod
    def get_note(self, note_id: str) -> dict | None: ...

    @abstractmethod
    def create_note(
        self,
        user_id: str,
        data: dict,
        note_id: str | None = None,
        client_mutation_id: str | None = None,
    ) -> dict: ...

    @abstractmethod
    def update_note(
        self,
        note_id: str,
        user_id: str,
        fields: dict,
        base_updated_at: datetime | None = None,
        client_mutation_id: str | None = None,
    ) -> tuple[str, dict | None]: ...

    @abstractmethod
    def delete_note(
        self,
        note_id: str,
        user_id: str,
        base_updated_at: datetime | None = None,
        client_mutation_id: str | None = None,
    ) -> tuple[str, dict | None]: ...

    @abstractmethod
    def pull_notes(self, user_id: str, since: datetime | None, limit: int) -> list[dict]: ...

    # Favorites
    @abstractmethod
    def list_favorites(
        self,
        user_id: str,
        include_deleted: bool = False,
        updated_since: datetime | None = None,
    ) -> list[dict]: ...

    @abstractmethod
    def set_favorite(
        self,
        user_id: str,
        plant_id: str,
        active: bool,
        client_mutation_id: str | None = None,
    ) -> dict: ...

    @abstractmethod
    def pull_favorites(self, user_id: str, since: datetime | None, limit: int) -> list[dict]: ...

    # Idempotency log
    @abstractmethod
    def get_processed_mutation(self, client_mutation_id: str, user_id: str) -> dict | None: ...

    @abstractmethod
    def record_processed_mutation(
        self, client_mutation_id: str, user_id: str, result: dict
    ) -> None: ...
