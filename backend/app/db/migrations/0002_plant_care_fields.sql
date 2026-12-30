ALTER TABLE public.plants
    ADD COLUMN IF NOT EXISTS sunlight text,
    ADD COLUMN IF NOT EXISTS soil text,
    ADD COLUMN IF NOT EXISTS water text,
    ADD COLUMN IF NOT EXISTS growing_conditions text;

CREATE INDEX IF NOT EXISTS idx_plants_sunlight ON public.plants (sunlight);
