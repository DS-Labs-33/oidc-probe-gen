-- Migration 025: Drop unused category hero headline and tagline columns
-- Justification: The storefront hero tagline overlay and admin tagline editor were removed.
-- Banner photography carries hero copy directly without DB-backed tagline text.

BEGIN;

ALTER TABLE public.categories
  DROP COLUMN IF EXISTS headline,
  DROP COLUMN IF EXISTS tagline;

COMMIT;
