-- ============================================
-- Poster Designs (AI-generated poster layouts)
-- ============================================
CREATE TABLE IF NOT EXISTS poster_designs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  listing_id UUID REFERENCES crm_listings(id) ON DELETE SET NULL,
  size TEXT NOT NULL CHECK (size IN ('1080x1350','1080x1080','1080x1920')),
  width INTEGER NOT NULL,
  height INTEGER NOT NULL,
  prompt TEXT,
  style TEXT,
  logo_url TEXT,
  layers JSONB NOT NULL DEFAULT '[]'::jsonb,
  ai_model TEXT,
  replicate_prediction_id TEXT,
  credits_used INTEGER NOT NULL DEFAULT 1,
  status TEXT NOT NULL DEFAULT 'completed' CHECK (status IN ('completed','failed')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS poster_designs_user_listing_idx ON poster_designs(user_id, listing_id);
CREATE INDEX IF NOT EXISTS poster_designs_user_created_idx ON poster_designs(user_id, created_at DESC);

ALTER TABLE poster_designs ENABLE ROW LEVEL SECURITY;

DO $$ BEGIN
  CREATE POLICY "Users can view own poster designs" ON poster_designs
    FOR SELECT TO authenticated USING (auth.uid() = user_id);
  EXCEPTION WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
  CREATE POLICY "Users can insert own poster designs" ON poster_designs
    FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);
  EXCEPTION WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
  CREATE POLICY "Users can update own poster designs" ON poster_designs
    FOR UPDATE TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
  EXCEPTION WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
  CREATE POLICY "Users can delete own poster designs" ON poster_designs
    FOR DELETE TO authenticated USING (auth.uid() = user_id);
  EXCEPTION WHEN duplicate_object THEN null;
END $$;