"""Seed sample native plant records (idempotent by scientific_name).

Usage (from backend/, with DATABASE_URL set):
    py scripts/seed_plants.py
"""

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from app.core.config import get_settings  # noqa: E402
from app.db.postgres import PgPool, PostgresRepository  # noqa: E402

SAMPLE_PLANTS = [
    {
        "common_name": "Purple Coneflower",
        "scientific_name": "Echinacea purpurea",
        "family": "Asteraceae",
        "description": "Upright perennial with purple-pink ray flowers and a spiky central cone.",
        "native_region": "Eastern and central North America",
        "habitat": "Prairies, meadows, and open woods",
        "bloom_season": "Summer to early fall",
    },
    {
        "common_name": "Wild Bergamot",
        "scientific_name": "Monarda fistulosa",
        "family": "Lamiaceae",
        "description": "Aromatic mint-family perennial with lavender flower clusters.",
        "native_region": "North America",
        "habitat": "Dry fields, roadsides, and woodland edges",
        "bloom_season": "Summer",
    },
    {
        "common_name": "Milkweed (Common)",
        "scientific_name": "Asclepias syriaca",
        "family": "Apocynaceae",
        "description": "Host plant for monarch butterflies with fragrant pink flower clusters.",
        "native_region": "Eastern North America",
        "habitat": "Fields, meadows, and sunny roadsides",
        "bloom_season": "June to August",
    },
    {
        "common_name": "Black-eyed Susan",
        "scientific_name": "Rudbeckia hirta",
        "family": "Asteraceae",
        "description": "Golden-yellow petals surrounding a dark brown dome center.",
        "native_region": "North America",
        "habitat": "Open fields and sunny slopes",
        "bloom_season": "Summer to early fall",
    },
    {
        "common_name": "Cardinal Flower",
        "scientific_name": "Lobelia cardinalis",
        "family": "Campanulaceae",
        "description": "Brilliant red tubular flowers highly attractive to hummingbirds.",
        "native_region": "North America",
        "habitat": "Moist stream banks and wetland edges",
        "bloom_season": "Late summer",
    },
    {
        "common_name": "Eastern Redbud",
        "scientific_name": "Cercis canadensis",
        "family": "Fabaceae",
        "description": "Small deciduous tree with magenta-pink spring blossoms on bare branches.",
        "native_region": "Eastern and central North America",
        "habitat": "Woodland understory and forest edges",
        "bloom_season": "Early spring",
    },
]


def main() -> int:
    settings = get_settings()
    if not settings.database_url:
        print("Error: DATABASE_URL is required to seed plants.")
        return 1
    pool = PgPool(settings.database_url)
    repo = PostgresRepository(pool)
    inserted = 0
    for item in SAMPLE_PLANTS:
        existing = repo.list_plants(q=item["scientific_name"], include_deleted=True, published_only=False)
        if any(p["scientific_name"] == item["scientific_name"] for p in existing):
            continue
        # created_by is nullable in Postgres; use None for system seed.
        with pool.connection() as conn:
            conn.run(
                """
                insert into public.plants (
                    common_name, scientific_name, family, description,
                    native_region, habitat, bloom_season, is_published
                ) values (
                    :common_name, :scientific_name, :family, :description,
                    :native_region, :habitat, :bloom_season, true
                )
                """,
                **item,
            )
        inserted += 1
    print(f"Seed complete: inserted {inserted} new plant(s).")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
