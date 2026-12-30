"""Seed the curated 56-species native plant catalog (idempotent by id / scientific_name).

Reads the exact same curated dataset bundled with the mobile app so local guest browsing
and server-synced catalogs share identical UUIDs and care fields.

Usage (from backend/, with DATABASE_URL set):
    py scripts/seed_plants.py
"""

import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from app.core.config import get_settings  # noqa: E402
from app.db.postgres import PgPool  # noqa: E402

CURATED_JSON_PATH = (
    Path(__file__).resolve().parents[2]
    / "Source-Code"
    / "src"
    / "data"
    / "curated-plants.json"
)


def load_curated_plants() -> list[dict]:
    raw = json.loads(CURATED_JSON_PATH.read_text(encoding="utf-8"))
    return [
        {
            "id": item["id"],
            "common_name": item["commonName"],
            "scientific_name": item["scientificName"],
            "family": item.get("family"),
            "description": item.get("description"),
            "native_region": item.get("nativeRegion"),
            "habitat": item.get("habitat"),
            "bloom_season": item.get("bloomSeason"),
            "image_url": item.get("imageUrl"),
            "sunlight": item.get("sunlight"),
            "soil": item.get("soil"),
            "water": item.get("water"),
            "growing_conditions": item.get("growingConditions"),
        }
        for item in raw
    ]


def main() -> int:
    settings = get_settings()
    if not settings.database_url:
        print("Error: DATABASE_URL is required to seed plants.")
        return 1
    pool = PgPool(settings.database_url)
    curated = load_curated_plants()
    inserted = 0
    updated = 0
    with pool.connection() as conn:
        for item in curated:
            existing = conn.run(
                "select id from public.plants where id = :id or scientific_name = :scientific_name "
                "order by case when id = :id then 0 else 1 end limit 1",
                id=item["id"],
                scientific_name=item["scientific_name"],
            )
            if existing:
                existing_id = str(existing[0][0])
                conn.run(
                    """
                    update public.plants set
                        common_name = :common_name,
                        scientific_name = :scientific_name,
                        family = :family,
                        description = :description,
                        native_region = :native_region,
                        habitat = :habitat,
                        bloom_season = :bloom_season,
                        image_url = coalesce(:image_url, image_url),
                        sunlight = :sunlight,
                        soil = :soil,
                        water = :water,
                        growing_conditions = :growing_conditions,
                        is_published = true,
                        deleted_at = null,
                        updated_at = now()
                    where id = :existing_id
                    """,
                    **item,
                    existing_id=existing_id,
                )
                updated += 1
            else:
                conn.run(
                    """
                    insert into public.plants (
                        id, common_name, scientific_name, family, description,
                        native_region, habitat, bloom_season, image_url,
                        sunlight, soil, water, growing_conditions, is_published
                    ) values (
                        :id, :common_name, :scientific_name, :family, :description,
                        :native_region, :habitat, :bloom_season, :image_url,
                        :sunlight, :soil, :water, :growing_conditions, true
                    )
                    """,
                    **item,
                )
                inserted += 1
    print(f"Seed complete: inserted {inserted} and updated {updated} plant(s) from curated catalog.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
