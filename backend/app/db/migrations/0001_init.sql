-- Native Plant Finder Notes — initial schema (PostgreSQL / Supabase)
CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TABLE IF NOT EXISTS public.profiles (
    id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
    email text NOT NULL,
    display_name text,
    role text NOT NULL DEFAULT 'user' CHECK (role IN ('user', 'admin')),
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.plants (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    common_name text NOT NULL,
    scientific_name text NOT NULL,
    family text,
    description text,
    native_region text,
    habitat text,
    bloom_season text,
    image_url text,
    is_published boolean NOT NULL DEFAULT true,
    created_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
    updated_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now(),
    deleted_at timestamptz
);

CREATE INDEX IF NOT EXISTS idx_plants_common_name ON public.plants (lower(common_name));
CREATE INDEX IF NOT EXISTS idx_plants_scientific_name ON public.plants (lower(scientific_name));
CREATE INDEX IF NOT EXISTS idx_plants_updated_at ON public.plants (updated_at);

CREATE TABLE IF NOT EXISTS public.plant_notes (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    plant_id uuid NOT NULL REFERENCES public.plants(id) ON DELETE CASCADE,
    user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    title text,
    body text NOT NULL,
    location_text text,
    observed_at timestamptz,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now(),
    deleted_at timestamptz,
    client_mutation_id uuid UNIQUE
);

CREATE INDEX IF NOT EXISTS idx_plant_notes_user_updated ON public.plant_notes (user_id, updated_at DESC);
CREATE INDEX IF NOT EXISTS idx_plant_notes_plant_user ON public.plant_notes (plant_id, user_id);

CREATE TABLE IF NOT EXISTS public.favorites (
    user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    plant_id uuid NOT NULL REFERENCES public.plants(id) ON DELETE CASCADE,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now(),
    deleted_at timestamptz,
    client_mutation_id uuid UNIQUE,
    PRIMARY KEY (user_id, plant_id)
);

CREATE INDEX IF NOT EXISTS idx_favorites_user_created ON public.favorites (user_id, created_at DESC);

CREATE TABLE IF NOT EXISTS public.sync_mutations (
    client_mutation_id text PRIMARY KEY,
    user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    result_json jsonb NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_sync_mutations_user ON public.sync_mutations (user_id, created_at);

CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
    NEW.updated_at = now();
    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_profiles_updated_at ON public.profiles;
CREATE TRIGGER trg_profiles_updated_at
BEFORE UPDATE ON public.profiles
FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_plants_updated_at ON public.plants;
CREATE TRIGGER trg_plants_updated_at
BEFORE UPDATE ON public.plants
FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_plant_notes_updated_at ON public.plant_notes;
CREATE TRIGGER trg_plant_notes_updated_at
BEFORE UPDATE ON public.plant_notes
FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_favorites_updated_at ON public.favorites;
CREATE TRIGGER trg_favorites_updated_at
BEFORE UPDATE ON public.favorites
FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- Row Level Security (defense in depth for direct PostgREST access).
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.plants ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.plant_notes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.favorites ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sync_mutations ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS profiles_select_own ON public.profiles;
CREATE POLICY profiles_select_own ON public.profiles
    FOR SELECT TO authenticated
    USING (id = auth.uid());

DROP POLICY IF EXISTS profiles_insert_own ON public.profiles;
CREATE POLICY profiles_insert_own ON public.profiles
    FOR INSERT TO authenticated
    WITH CHECK (id = auth.uid());

DROP POLICY IF EXISTS profiles_update_own ON public.profiles;
CREATE POLICY profiles_update_own ON public.profiles
    FOR UPDATE TO authenticated
    USING (id = auth.uid())
    WITH CHECK (id = auth.uid());

DROP POLICY IF EXISTS plants_read_published ON public.plants;
CREATE POLICY plants_read_published ON public.plants
    FOR SELECT TO authenticated
    USING (is_published = true AND deleted_at IS NULL);

DROP POLICY IF EXISTS plant_notes_owner_all ON public.plant_notes;
CREATE POLICY plant_notes_owner_all ON public.plant_notes
    FOR ALL TO authenticated
    USING (user_id = auth.uid())
    WITH CHECK (user_id = auth.uid());

DROP POLICY IF EXISTS favorites_owner_all ON public.favorites;
CREATE POLICY favorites_owner_all ON public.favorites
    FOR ALL TO authenticated
    USING (user_id = auth.uid())
    WITH CHECK (user_id = auth.uid());

DROP POLICY IF EXISTS sync_mutations_owner_all ON public.sync_mutations;
CREATE POLICY sync_mutations_owner_all ON public.sync_mutations
    FOR ALL TO authenticated
    USING (user_id = auth.uid())
    WITH CHECK (user_id = auth.uid());

-- Schema migrations bookkeeping (used by the app's migration runner).
CREATE TABLE IF NOT EXISTS public.app_schema_migrations (
    version text PRIMARY KEY,
    applied_at timestamptz NOT NULL DEFAULT now()
);
