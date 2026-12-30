"""Promote an existing Supabase Auth user to admin (first-admin bootstrap tool).

Usage (from backend/, with DATABASE_URL set in environment or .env):
    py scripts/bootstrap_admin.py --email person@example.com
"""

import argparse
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from app.core.config import get_settings  # noqa: E402
from app.db.postgres import PgPool  # noqa: E402


def main() -> int:
    parser = argparse.ArgumentParser(description="Set a user's profile role to admin.")
    parser.add_argument("--email", required=True, help="Email of an existing Supabase Auth user")
    args = parser.parse_args()

    settings = get_settings()
    if not settings.database_url:
        print("Error: DATABASE_URL is required.")
        return 1

    pool = PgPool(settings.database_url)
    with pool.connection() as conn:
        rows = conn.run("select id from auth.users where lower(email) = lower(:email)", email=args.email)
        if not rows:
            print(f"Error: no auth.users entry found for {args.email}. Sign up first.")
            return 1
        uid = str(rows[0][0])
        conn.run(
            """
            insert into public.profiles (id, email, role)
            values (:uid, :email, 'admin')
            on conflict (id) do update set role = 'admin', updated_at = now()
            """,
            uid=uid,
            email=args.email,
        )
    print(f"User {args.email} ({uid}) promoted to admin.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
