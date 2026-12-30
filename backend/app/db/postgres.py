import json
import ssl
import threading
from contextlib import contextmanager
from datetime import datetime, timezone
from pathlib import Path
from queue import Empty, Queue
from urllib.parse import parse_qs, unquote, urlparse
from uuid import UUID, uuid4

from pg8000.native import Connection

from app.db.base import Repository, to_utc, utcnow

MIGRATIONS_DIR = Path(__file__).parent / "migrations"


def _normalize_value(value):
    if isinstance(value, UUID):
        return str(value)
    if isinstance(value, datetime):
        if value.tzinfo is None:
            return value.replace(tzinfo=timezone.utc)
        return value.astimezone(timezone.utc)
    return value


class PgPool:
    """Minimal thread-safe connection pool for synchronous FastAPI handlers."""

    def __init__(self, database_url: str, max_size: int = 5) -> None:
        parsed = urlparse(database_url)
        if parsed.scheme not in {"postgres", "postgresql"}:
            raise ValueError("DATABASE_URL must be a postgres:// or postgresql:// URL")
        query = parse_qs(parsed.query)
        sslmode = query.get("sslmode", ["require"])[0]
        self._connect_args = {
            "user": unquote(parsed.username or "postgres"),
            "password": unquote(parsed.password or ""),
            "host": parsed.hostname or "localhost",
            "port": parsed.port or 5432,
            "database": parsed.path.lstrip("/") or "postgres",
            "ssl_context": ssl.create_default_context() if sslmode != "disable" else None,
        }
        self._max_size = max_size
        self._queue: Queue[Connection] = Queue(maxsize=max_size)
        self._semaphore = threading.BoundedSemaphore(max_size)

    def _new_connection(self) -> Connection:
        return Connection(**self._connect_args)

    @contextmanager
    def connection(self):
        self._semaphore.acquire()
        conn = None
        reusable = False
        try:
            try:
                conn = self._queue.get_nowait()
            except Empty:
                conn = None

            if conn is not None:
                try:
                    conn.run("select 1")
                except Exception:
                    try:
                        conn.close()
                    except Exception:  # noqa: BLE001
                        pass
                    conn = None

            if conn is None:
                conn = self._new_connection()

            yield conn
            conn.run("commit")
            reusable = True
        except Exception:
            if conn is not None:
                try:
                    conn.run("rollback")
                    reusable = True
                except Exception:
                    reusable = False
            raise
        finally:
            if conn is not None:
                if reusable:
                    try:
                        self._queue.put_nowait(conn)
                    except Exception:
                        try:
                            conn.close()
                        except Exception:  # noqa: BLE001
                            pass
                else:
                    try:
                        conn.close()
                    except Exception:  # noqa: BLE001
                        pass
            self._semaphore.release()


def _rows_to_dicts(conn: Connection, rows: list[list]) -> list[dict]:
    if not rows:
        return []
    names = [col["name"] for col in (conn.columns or [])]
    return [
        {name: _normalize_value(value) for name, value in zip(names, row)}
        for row in rows
    ]


def _dt_param(value: datetime | None) -> datetime | None:
    return to_utc(value)


class PostgresRepository(Repository):
    def __init__(self, pool: PgPool) -> None:
        self.pool = pool

    def _one(self, sql: str, **params) -> dict | None:
        with self.pool.connection() as conn:
            rows = conn.run(sql, **params)
            items = _rows_to_dicts(conn, rows)
            return items[0] if items else None

    def _all(self, sql: str, **params) -> list[dict]:
        with self.pool.connection() as conn:
            rows = conn.run(sql, **params)
            return _rows_to_dicts(conn, rows)

    # Profiles
    def get_profile(self, user_id: str) -> dict | None:
        return self._one("select * from public.profiles where id = :uid", uid=user_id)

    def create_profile(
        self,
        user_id: str,
        email: str,
        display_name: str | None = None,
        role: str = "user",
    ) -> dict:
        row = self._one(
            """
            insert into public.profiles (id, email, display_name, role)
            values (:uid, :email, :display_name, :role)
            on conflict (id) do update set email = excluded.email
            returning *
            """,
            uid=user_id,
            email=email,
            display_name=display_name,
            role=role,
        )
        return row

    def update_profile(self, user_id: str, fields: dict) -> dict | None:
        if "display_name" not in fields:
            return self.get_profile(user_id)
        return self._one(
            "update public.profiles set display_name = :dn where id = :uid returning *",
            dn=fields["display_name"],
            uid=user_id,
        )

    def list_profiles(self, limit: int = 100, offset: int = 0) -> list[dict]:
        return self._all(
            "select * from public.profiles order by created_at asc limit :lim offset :off",
            lim=limit,
            off=offset,
        )

    def update_role(self, user_id: str, role: str) -> dict | None:
        return self._one(
            "update public.profiles set role = :role where id = :uid returning *",
            role=role,
            uid=user_id,
        )

    def count_admins(self) -> int:
        with self.pool.connection() as conn:
            rows = conn.run("select count(*) from public.profiles where role = 'admin'")
            return int(rows[0][0])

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
        clauses = ["1=1"]
        params: dict = {"lim": limit, "off": offset}
        if not include_deleted:
            clauses.append("deleted_at is null")
        if published_only:
            clauses.append("is_published = true")
        if q:
            clauses.append(
                "(common_name ilike :q or scientific_name ilike :q or coalesce(family, '') ilike :q)"
            )
            params["q"] = f"%{q}%"
        if region:
            clauses.append("coalesce(native_region, '') ilike :region")
            params["region"] = f"%{region}%"
        if sunlight:
            sunlight_clauses = []
            for index, value in enumerate(sunlight):
                key = f"sunlight_{index}"
                normalized = value.strip().lower()
                if normalized == "partial shade":
                    sunlight_clauses.append(
                        "lower(trim(coalesce(sunlight, ''))) in ('partial shade', 'partial sun')"
                    )
                else:
                    sunlight_clauses.append(f"lower(trim(coalesce(sunlight, ''))) = :{key}")
                    params[key] = normalized
            if sunlight_clauses:
                clauses.append(f"({' or '.join(sunlight_clauses)})")
        if soil:
            soil_clauses = []
            for index, value in enumerate(soil):
                key = f"soil_{index}"
                soil_clauses.append(f"lower(coalesce(soil, '')) ilike :{key}")
                params[key] = f"%{value.strip().lower()}%"
            if soil_clauses:
                clauses.append(f"({' or '.join(soil_clauses)})")
        if water:
            water_clauses = []
            for index, value in enumerate(water):
                key = f"water_{index}"
                water_clauses.append(f"lower(trim(coalesce(water, ''))) like :{key}")
                params[key] = f"{value.strip().lower()}%"
            if water_clauses:
                clauses.append(f"({' or '.join(water_clauses)})")
        if environment:
            environment_clauses = []
            for index, value in enumerate(environment):
                key = f"environment_{index}"
                environment_clauses.append(f"lower(coalesce(habitat, '')) ilike :{key}")
                params[key] = f"%{value.strip().lower()}%"
            if environment_clauses:
                clauses.append(f"({' or '.join(environment_clauses)})")
        if updated_since:
            clauses.append("updated_at > :updated_since")
            params["updated_since"] = _dt_param(updated_since)
        return self._all(
            f"select * from public.plants where {' and '.join(clauses)} "
            "order by lower(common_name) asc, id asc limit :lim offset :off",
            **params,
        )

    def get_plant(self, plant_id: str) -> dict | None:
        return self._one("select * from public.plants where id = :pid", pid=plant_id)

    def create_plant(self, data: dict, actor_id: str, plant_id: str | None = None) -> dict:
        return self._one(
            """
            insert into public.plants (
                id, common_name, scientific_name, family, description, native_region,
                habitat, bloom_season, image_url, sunlight, soil, water, growing_conditions,
                is_published, created_by, updated_by
            ) values (
                :pid, :common_name, :scientific_name, :family, :description, :native_region,
                :habitat, :bloom_season, :image_url, :sunlight, :soil, :water, :growing_conditions,
                :is_published, :actor, :actor
            )
            returning *
            """,
            pid=plant_id or str(uuid4()),
            common_name=data["common_name"],
            scientific_name=data["scientific_name"],
            family=data.get("family"),
            description=data.get("description"),
            native_region=data.get("native_region"),
            habitat=data.get("habitat"),
            bloom_season=data.get("bloom_season"),
            image_url=data.get("image_url"),
            sunlight=data.get("sunlight"),
            soil=data.get("soil"),
            water=data.get("water"),
            growing_conditions=data.get("growing_conditions"),
            is_published=data.get("is_published", True),
            actor=actor_id,
        )

    def update_plant(self, plant_id: str, fields: dict, actor_id: str) -> dict | None:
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
        sets = ["updated_at = now()", "updated_by = :actor"]
        params: dict = {"pid": plant_id, "actor": actor_id}
        for key, value in fields.items():
            if key in allowed:
                if value is None and key in {"common_name", "scientific_name", "is_published"}:
                    continue
                sets.append(f"{key} = :{key}")
                params[key] = value
        return self._one(
            f"update public.plants set {', '.join(sets)} where id = :pid returning *",
            **params,
        )

    def soft_delete_plant(self, plant_id: str, actor_id: str) -> dict | None:
        return self._one(
            """
            update public.plants
            set deleted_at = coalesce(deleted_at, now()), updated_by = :actor
            where id = :pid
            returning *
            """,
            pid=plant_id,
            actor=actor_id,
        )

    def pull_plants(
        self, since: datetime | None, limit: int, published_only: bool = False
    ) -> list[dict]:
        pub_clause = "and is_published = true" if published_only else ""
        return self._all(
            f"""
            select * from public.plants
            where (cast(:since as timestamptz) is null or updated_at > cast(:since as timestamptz))
            {pub_clause}
            order by updated_at asc, id asc limit :lim
            """,
            since=_dt_param(since),
            lim=limit,
        )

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
        clauses = ["user_id = :uid"]
        params: dict = {"uid": user_id, "lim": limit, "off": offset}
        if not include_deleted:
            clauses.append("deleted_at is null")
        if plant_id:
            clauses.append("plant_id = :pid")
            params["pid"] = plant_id
        if updated_since:
            clauses.append("updated_at > :updated_since")
            params["updated_since"] = _dt_param(updated_since)
        return self._all(
            f"select * from public.plant_notes where {' and '.join(clauses)} "
            "order by updated_at desc, id asc limit :lim offset :off",
            **params,
        )

    def get_note(self, note_id: str) -> dict | None:
        return self._one("select * from public.plant_notes where id = :nid", nid=note_id)

    def create_note(
        self,
        user_id: str,
        data: dict,
        note_id: str | None = None,
        client_mutation_id: str | None = None,
    ) -> dict:
        row = self._one(
            """
            insert into public.plant_notes (
                id, plant_id, user_id, title, body, location_text, observed_at, client_mutation_id
            ) values (
                :nid, :pid, :uid, :title, :body, :location_text, :observed_at, :cmid
            )
            on conflict (id) do nothing
            returning *
            """,
            nid=note_id or str(uuid4()),
            pid=data["plant_id"],
            uid=user_id,
            title=data.get("title"),
            body=data["body"],
            location_text=data.get("location_text"),
            observed_at=_dt_param(data.get("observed_at")),
            cmid=client_mutation_id,
        )
        if row is None:
            existing = self.get_note(str(note_id)) if note_id else None
            if existing and existing["user_id"] == user_id:
                return existing
            raise ValueError("Note could not be created (conflicting identifier)")
        return row

    def update_note(
        self,
        note_id: str,
        user_id: str,
        fields: dict,
        base_updated_at: datetime | None = None,
        client_mutation_id: str | None = None,
    ) -> tuple[str, dict | None]:
        existing = self.get_note(note_id)
        if not existing:
            return "not_found", None
        if existing["user_id"] != user_id:
            return "forbidden", None
        if base_updated_at is not None and existing["updated_at"] > to_utc(base_updated_at):
            return "conflict", existing

        allowed = {"plant_id", "title", "body", "location_text", "observed_at"}
        sets = []
        params: dict = {"nid": note_id}
        for key, value in fields.items():
            if key not in allowed:
                continue
            if value is None and key in {"plant_id", "body"}:
                continue
            if key == "plant_id" and value is not None:
                plant_row = self._one(
                    "select id, deleted_at from public.plants where id = :pid",
                    pid=str(value),
                )
                if not plant_row or plant_row["deleted_at"] is not None:
                    raise ValueError("Referenced plant does not exist")
            if key == "observed_at":
                value = _dt_param(value)
            sets.append(f"{key} = :{key}")
            params[key] = value
        if client_mutation_id:
            sets.append("client_mutation_id = :cmid")
            params["cmid"] = client_mutation_id
        if not sets:
            return "ok", existing
        row = self._one(
            f"update public.plant_notes set {', '.join(sets)} where id = :nid returning *",
            **params,
        )
        return "ok", row

    def delete_note(
        self,
        note_id: str,
        user_id: str,
        base_updated_at: datetime | None = None,
        client_mutation_id: str | None = None,
    ) -> tuple[str, dict | None]:
        existing = self.get_note(note_id)
        if not existing:
            return "not_found", None
        if existing["user_id"] != user_id:
            return "forbidden", None
        if existing["deleted_at"] is not None:
            return "ok", existing
        if base_updated_at is not None and existing["updated_at"] > to_utc(base_updated_at):
            return "conflict", existing
        row = self._one(
            """
            update public.plant_notes
            set deleted_at = now(), client_mutation_id = coalesce(:cmid, client_mutation_id)
            where id = :nid returning *
            """,
            nid=note_id,
            cmid=client_mutation_id,
        )
        return "ok", row

    def pull_notes(self, user_id: str, since: datetime | None, limit: int) -> list[dict]:
        return self._all(
            """
            select * from public.plant_notes
            where user_id = :uid
              and (cast(:since as timestamptz) is null or updated_at > cast(:since as timestamptz))
            order by updated_at asc, id asc limit :lim
            """,
            uid=user_id,
            since=_dt_param(since),
            lim=limit,
        )

    # Favorites
    def list_favorites(
        self,
        user_id: str,
        include_deleted: bool = False,
        updated_since: datetime | None = None,
    ) -> list[dict]:
        clauses = ["user_id = :uid"]
        params: dict = {"uid": user_id}
        if not include_deleted:
            clauses.append("deleted_at is null")
        if updated_since:
            clauses.append("updated_at > :since")
            params["since"] = _dt_param(updated_since)
        return self._all(
            f"select * from public.favorites where {' and '.join(clauses)} order by created_at desc",
            **params,
        )

    def set_favorite(
        self,
        user_id: str,
        plant_id: str,
        active: bool,
        client_mutation_id: str | None = None,
    ) -> dict:
        return self._one(
            """
            insert into public.favorites (user_id, plant_id, deleted_at, client_mutation_id)
            values (
                :uid, :pid,
                case when cast(:active as boolean) then null else now() end,
                :cmid
            )
            on conflict (user_id, plant_id) do update
            set deleted_at = excluded.deleted_at,
                client_mutation_id = coalesce(excluded.client_mutation_id, public.favorites.client_mutation_id)
            returning *
            """,
            uid=user_id,
            pid=plant_id,
            active=active,
            cmid=client_mutation_id,
        )

    def pull_favorites(self, user_id: str, since: datetime | None, limit: int) -> list[dict]:
        return self._all(
            """
            select * from public.favorites
            where user_id = :uid
              and (cast(:since as timestamptz) is null or updated_at > cast(:since as timestamptz))
            order by updated_at asc, plant_id asc limit :lim
            """,
            uid=user_id,
            since=_dt_param(since),
            lim=limit,
        )

    # Idempotency log
    def get_processed_mutation(self, client_mutation_id: str, user_id: str) -> dict | None:
        with self.pool.connection() as conn:
            rows = conn.run(
                "select result_json from public.sync_mutations where client_mutation_id = :cmid and user_id = :uid",
                cmid=client_mutation_id,
                uid=user_id,
            )
            return rows[0][0] if rows else None

    def record_processed_mutation(
        self, client_mutation_id: str, user_id: str, result: dict
    ) -> None:
        with self.pool.connection() as conn:
            conn.run(
                """
                insert into public.sync_mutations (client_mutation_id, user_id, result_json)
                values (:cmid, :uid, cast(:result as jsonb))
                on conflict (client_mutation_id) do nothing
                """,
                cmid=client_mutation_id,
                uid=user_id,
                result=json.dumps(result, default=str),
            )


def apply_migrations(pool: PgPool) -> None:
    with pool.connection() as conn:
        conn.run(
            """
            create table if not exists public.app_schema_migrations (
                version text primary key,
                applied_at timestamptz not null default now()
            )
            """
        )
        applied = {row[0] for row in conn.run("select version from public.app_schema_migrations")}
        for migration_file in sorted(MIGRATIONS_DIR.glob("*.sql")):
            version = migration_file.stem
            if version in applied:
                continue
            conn.run(migration_file.read_text(encoding="utf-8"))
            conn.run(
                "insert into public.app_schema_migrations (version) values (:v)",
                v=version,
            )
