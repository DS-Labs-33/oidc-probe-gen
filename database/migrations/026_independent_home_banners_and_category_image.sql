-- 026: Decouple homepage banners from categories & switch categories to a single 3:4 image_url

CREATE TABLE IF NOT EXISTS public."home_banners" (
    "id" uuid DEFAULT uuid_generate_v4() NOT NULL,
    "desktop_image_url" text,
    "mobile_image_url" text,
    "link_url" text NOT NULL DEFAULT '/shop',
    "alt_text" text,
    "sort_order" integer NOT NULL DEFAULT 0,
    "is_active" boolean NOT NULL DEFAULT true,
    "created_at" timestamptz NOT NULL DEFAULT now(),
    "updated_at" timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT "home_banners_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "home_banners_media_required_check" CHECK (
        "desktop_image_url" IS NOT NULL OR "mobile_image_url" IS NOT NULL
    )
);

CREATE INDEX IF NOT EXISTS "idx_home_banners_active_sort"
    ON public."home_banners" ("is_active", "sort_order", "created_at");

ALTER TABLE public."categories"
    ADD COLUMN IF NOT EXISTS "image_url" text;

DO $$
BEGIN
    IF EXISTS (
        SELECT 1
        FROM information_schema.columns
        WHERE table_schema = 'public'
          AND table_name = 'categories'
          AND column_name = 'banner_desktop_url'
    ) THEN
        IF NOT EXISTS (SELECT 1 FROM public."home_banners" LIMIT 1) THEN
            INSERT INTO public."home_banners" (
                "desktop_image_url",
                "mobile_image_url",
                "link_url",
                "alt_text",
                "sort_order",
                "is_active"
            )
            SELECT
                c."banner_desktop_url",
                c."banner_mobile_url",
                '/shop?category=' || c."slug",
                c."name",
                COALESCE(c."sort_order", 0),
                true
            FROM public."categories" c
            WHERE c."banner_desktop_url" IS NOT NULL
               OR c."banner_mobile_url" IS NOT NULL
            ORDER BY c."sort_order" ASC, c."created_at" ASC;
        END IF;

        IF EXISTS (
            SELECT 1
            FROM information_schema.columns
            WHERE table_schema = 'public'
              AND table_name = 'categories'
              AND column_name = 'banner_mobile_url'
        ) THEN
            UPDATE public."categories"
            SET "image_url" = COALESCE("image_url", "banner_mobile_url")
            WHERE "banner_mobile_url" IS NOT NULL;
        END IF;

        ALTER TABLE public."categories"
            DROP COLUMN IF EXISTS "banner_desktop_url",
            DROP COLUMN IF EXISTS "banner_mobile_url";
    END IF;
END $$;
