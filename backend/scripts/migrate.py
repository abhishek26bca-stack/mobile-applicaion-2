"""Apply SQL migrations to the configured Postgres database.

Usage (from backend/):
    py scripts/migrate.py
"""

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from app.core.config import get_settings  # noqa: E402
from app.db.postgres import PgPool, apply_migrations  # noqa: E402


def main() -> int:
    settings = get_settings()
    if not settings.database_url:
        print("DATABASE_URL is not set; nothing to migrate (in-memory dev store is used).")
        return 0
    pool = PgPool(settings.database_url)
    apply_migrations(pool)
    print("Migrations applied successfully.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
