from app.core.config import Settings
from app.db.base import Repository
from app.db.memory import InMemoryRepository
from app.db.postgres import PgPool, PostgresRepository, apply_migrations


def build_repository(settings: Settings) -> tuple[Repository, PgPool | None]:
    if not settings.database_url:
        return InMemoryRepository(), None
    pool = PgPool(settings.database_url)
    if settings.auto_apply_migrations:
        apply_migrations(pool)
    return PostgresRepository(pool), pool
