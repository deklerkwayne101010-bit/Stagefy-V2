# Active Context: Stagefy SaaS Platform

## Current State

**Project Status**: 🚀 Stagefy MVP Complete

Stagefy is a comprehensive real estate media creation platform built with Next.js 16, Supabase, and React. The platform helps real estate agents edit listing photos, create videos, generate templates, and manage their CRM - all powered by AI.

## Recently Completed

### Core Features
- [x] Authentication system (Supabase Auth) with login/signup
- [x] Onboarding flow with brokerage and market selection
- [x] Main dashboard with credit balance and quick actions
- [x] AI Photo Editing page (Qwen Image Edit Plus)
- [x] Image to Video page (Replicate)
- [x] AI Template Builder page (Google Nano Banana Pro)
- [x] CRM with Contacts, Listings, and Media management
- [x] Billing & Credits page with subscription plans
- [x] Admin Dashboard for user and usage monitoring
- [x] Settings page with profile, notifications, security

### Admin Dashboard Enhancements
- [x] Admin user usage history tab with chronological activity feed
- [x] History API mode in `/api/admin/usage` supporting `mode=history`
- [x] Agent name mapping from credit transaction descriptions

### Video Make Studio
- [x] New `/video-make-studio` page with 7-step wizard
- [x] Batch image-to-video generation (3-30 images)
- [x] Sequential server-side Replicate processing
- [x] Credit reservation/refund per clip
- [x] FFmpeg WASM stitching with transitions
- [x] Calling card overlay support
- [x] Download and save to media library
- [x] Retry failed clips individually

### AI Posters (Stage 1)
- [x] `poster_designs` table + RLS (migration `009_poster_designs.sql` + `supabase-setup.sql`)
- [x] `poster_generation: 1` credit cost
- [x] `/api/poster/generate` — JWT auth, ownership check, real listing data + photos (via `media_items`), Replicate OpenAI GPT-5.6-luna, JSON validate + 1 retry, save design, refund on failure
- [x] "Poster" button + dialog on `/crm/listings` (size 1080x1350/1080x1080/1080x1920, optional logo upload, optional style, preview, try-another)
- [x] Model configurable via `REPLICATE_POSTER_MODEL` (default `openai/gpt-5.6-luna`)

### AI Posters (Stage 2)
- [x] `/api/poster/save` — update layers/width/height/size, ownership-checked, free (no extra credit)
- [x] `PosterEditor` (Konva + react-konva): select/move (drag)/resize/rotate (Transformer)/delete, edit text (text/font/size/colour/align), replace image (upload), add text/rectangle/circle/line/logo, reorder (forward/backward), undo/redo, zoom, save, PNG/PDF export (jsPDF)
- [x] Wired into generator: after generate, "Edit in full editor" opens Konva; "Save" persists to poster_designs; PNG/PDF download
- [x] Deps added: konva, react-konva, jspdf

### AI Posters (Stage 3)
- [x] `/api/poster/list` — GET own posters (id/size/w/h/layers/created_at) and DELETE own poster
- [x] `/api/poster/chat` — AI-edit layers from a message or a one-pass "fix"; keeps existing image URLs; free (no credit)
- [x] `PosterGallery` — grid of previews, open in editor, delete; wired via "My Posters" button on /crm/listings
- [x] `PosterEditor` additions — chat panel + "Fix design" (applies layers to canvas, persists on Save), inline text editing (double-click text → textarea, Enter/blur commits)
- [x] `MiniPreview` — compact gallery preview

### AI Posters (general + templates)
- [x] `/api/poster/generate` now supports optional `listingId` (general posters with no listing) + `template`, `heading`, `subtext`, `contact`
- [x] Pre-defined templates: Christmas, Holiday Season, Just Listed, Open House, Price Drop, Modern Minimal, Luxury, Custom (`src/lib/poster/templates.ts`)
- [x] PosterGenerator: template selector (pre-fills size), optional heading/subtext/contact; general posters from gallery "New poster"

### Technical Foundation
- [x] Supabase client configuration
- [x] Database types and interfaces
- [x] Auth context provider
- [x] Reusable UI components (Button, Card, Input, Badge)
- [x] Sidebar navigation with credit balance
- [x] Header with notifications dropdown
- [x] API routes for AI services (photo-edit, image-to-video, template)
- [x] Free usage tier system with 3 free AI actions
- [x] Watermark system for free tier outputs
- [x] Visual indicators for free tier usage limits

## Current Structure

| File/Directory | Purpose | Status |
|----------------|---------|--------|
| `src/app/(landing)/` | Marketing landing page | ✅ Complete |
| `src/app/login/` | Login page | ✅ Complete |
| `src/app/signup/` | Signup page | ✅ Complete |
| `src/app/onboarding/` | Onboarding flow | ✅ Complete |
| `src/app/dashboard/` | Main dashboard | ✅ Complete |
| `src/app/photo-edit/` | AI photo editing | ✅ Complete |
| `src/app/image-to-video/` | Image to video | ✅ Complete |
| `src/app/templates/` | Template builder | ✅ Complete |
| `src/app/crm/` | CRM (contacts, listings, media) | ✅ Complete |
| `src/app/billing/` | Billing & credits | ✅ Complete |
| `src/app/admin/` | Admin dashboard | ✅ Complete |
| `src/app/settings/` | Account settings | ✅ Complete |
| `src/app/video-make-studio/` | Video Make Studio wizard | ✅ Complete |
| `src/app/api/ai/video-make-studio/` | Video Make Studio API routes | ✅ Complete |
| `src/lib/video-make-studio/` | Replicate helper | ✅ Complete |
| `src/app/api/poster/generate/route.ts` | AI poster generation API | ✅ Complete |
| `src/components/poster/PosterGenerator.tsx` | Poster dialog + layer preview | ✅ Complete |
| `src/lib/poster/types.ts` | Poster design/layer types + size options | ✅ Complete |
| `supabase/migrations/009_poster_designs.sql` | poster_designs table + RLS | ✅ Complete |
| `src/app/api/poster/save/route.ts` | Save poster edits (free) | ✅ Complete |
| `src/components/poster/PosterEditor.tsx` | Konva editor (move/resize/rotate/delete, text/colour, replace image, add shapes/logo, reorder, undo/redo, zoom, save, PNG/PDF, chat/fix, inline text) | ✅ Complete |
| `src/app/api/poster/list/route.ts` | List/delete posters | ✅ Complete |
| `src/app/api/poster/chat/route.ts` | AI chat/fix edits to layers (free) | ✅ Complete |
| `src/components/poster/PosterGallery.tsx` | Posters gallery (preview/edit/delete) | ✅ Complete |
| `src/components/poster/MiniPreview.tsx` | Compact poster preview | ✅ Complete |
| `src/app/crm/posters/page.tsx` | Posters gallery page (URL-only, not in sidebar) | ✅ Complete |
| `src/lib/poster/templates.ts` | Pre-defined poster templates (Christmas, etc.) | ✅ Complete |
| `src/lib/` | Utilities & types | ✅ Complete |
| `src/components/ui/` | UI components | ✅ Complete |
| `src/components/layout/` | Layout components | ✅ Complete |

## Free Usage Tier

| Feature | Description |
|---------|-------------|
| Free Actions | 3 AI actions per new account |
| Watermark | Applied to all free tier outputs |
| Visual Indicator | Progress bar showing remaining free actions |
| Limit Warning | Alert when free limit is reached |

Users on the free tier (subscription_tier='free' with 0 credits) get 3 free AI actions. After that, they must upgrade or purchase credits.

| Operation | Credit Cost |
|-----------|-------------|
| Photo Edit | 1 credit |
| Image to Video (3s) | 5 credits |
| Image to Video (5s) | 8 credits |
| Image to Video (10s) | 15 credits |
| Template Generation | 3 credits |

## Credit Packages

| Package | Price | Credits |
|---------|-------|---------|
| 50 Credits | $15 | 50 |
| 100 Credits | $25 | 100 |
| 250 Credits | $55 | 250 |
| 500 Credits | $99 | 500 |

## Subscription Plans

| Plan | Price/Month | Credits |
|------|-------------|---------|
| Free | $0 | 50 one-time |
| Basic | $29 | 200/month |
| Pro | $79 | 500/month |
| Enterprise | $199 | 1,500/month |

## PayFast Integration

| Feature | Status |
|---------|--------|
| Payment processing | ✅ Complete |
| Subscription plans | ✅ Complete |
| Credit packages | ✅ Complete |
| Webhook handler | ✅ Complete |
| Failed payment handling | ✅ Complete |

## Template Builder Types

| Template Type | Description |
|---------------|-------------|
| Professional Template | Clean and professional design |
| Wacky Template | Creative and fun style |
| Infographic | Data-driven visual content |
| Marketing Material | Promotional content |
| Custom | Create your own |

## Description Generator Formats

| Format | Description |
|--------|-------------|
| Property24 | Standard property listing format (150-300 words) |
| TikTok | Short, engaging caption with hashtags (50-100 words) |
| Facebook | Medium post with engagement hook (150-250 words) |
| Instagram | Visual-focused with hashtags (100-150 words) |
| Twitter/X | Concise, punchy tweet (50-100 chars) |

## Environment Variables Required

```
NEXT_PUBLIC_SUPABASE_URL=your-supabase-url
NEXT_PUBLIC_SUPABASE_ANON_KEY=your-anon-key
SUPABASE_SERVICE_ROLE_KEY=your-service-role-key
REPLICATE_API_TOKEN=your-replicate-token
PAYFAST_MERCHANT_ID=your-merchant-id
PAYFAST_MERCHANT_KEY=your-merchant-key
PAYFAST_PASSPHRASE=your-passphrase
PAYFAST_ENVIRONMENT=sandbox # or 'live'
```

## Next Steps

1. [x] **Connect Supabase database tables** - Run schema from `supabase-schema.md` or `supabase-setup.sql`
2. [ ] Configure PayFast sandbox for testing
3. [ ] Deploy to production
4. [ ] Add email notifications
5. [ ] Implement real-time webhooks for AI services
6. [x] **Add Video Make Studio** - Batch image-to-video wizard with FFmpeg stitching
7. [x] **Add admin usage history** - Chronological activity feed with agent name mapping

| Date | Changes |
|------|---------|
| Initial | Base Next.js template created |
| Today | Built complete Stagefy SaaS platform |
| 2026-02-03 | Fixed TypeScript errors, added Badge className prop, installed @supabase/supabase-js, fixed unescaped entities, fixed auth-context hook |
| 2026-02-03 | Lazy load Supabase client for demo mode without env vars |
| 2026-02-03 | Added `supabase-schema.md` with complete database schema (11 tables, enums, RLS policies) |
| 2026-02-03 | Added PayFast payment integration (subscriptions, credit packages, webhook handler) |
| 2026-02-03 | Implemented free usage tier (3 free AI actions, watermark on outputs, visual indicators) |
| 2026-02-03 | Created premium marketing landing page with hero, before/after slider, features, and pricing |
| 2026-02-03 | Redesigned login and signup pages with clean, minimal design |
| 2026-02-03 | Fixed landing page routing - removed conflicting page.tsx so landing page displays at / |
| 2026-02-04 | Made Supabase SQL idempotent with IF NOT EXISTS clauses to handle already-exists errors |
| 2026-02-04 | Fixed RLS verification query - changed row_security_level to row_security_enabled |
| 2026-02-04 | Fixed RLS query again - use pg_tables.rowsecurity for compatibility |
| 2026-02-04 | Optimized authentication performance - parallelized user fetching, added database index for users.id |
| 2026-02-04 | Updated photo edit to use Replicate qwen/qwen-image-edit-plus model with reference image support |
| 2026-02-05 | Fixed Supabase storage RLS policies syntax with DO $ blocks for idempotent execution |
| 2026-02-05 | Updated photo-edit to use Supabase URL for AI processing when available |
| 2026-02-05 | Added output format option to description generator (Property24, TikTok, Facebook, Instagram, Twitter) |
| 2026-02-05 | Added cancel subscription functionality with PayFast API |
| 2026-02-05 | Added billing success and cancelled pages |
| 2026-02-05 | Added GitHub Actions and Vercel Cron for monthly credit reset |
| 2026-02-05 | Fixed PGRST116 error when user row not found |
| 2026-02-05 | **Synced all commits to GitHub repository** |
| 2026-08-15 | Added admin user usage history tab with chronological activity feed, agent name mapping, and time range filters (24h/7d/30d/all/custom) |
| 2026-08-15 | Built Video Make Studio: batch image-to-video wizard with 7 steps (format, images, calling card, generate, review, transition, finish), sequential Replicate processing, FFmpeg WASM stitching, credit reservation/refund, retry logic, and media library save |
| 2027-01-01 | Stage 1 AI Posters: poster_designs table + RLS, 1-credit poster_generation cost, /api/poster/generate (auth, ownership, real data + photos, Replicate gpt-5.6-luna, JSON validate/retry, save, refund), and Poster button + dialog with preview on /crm/listings. Model configurable via REPLICATE_POSTER_MODEL. |
| 2027-01-01 | Stage 2 Konva poster editor: /api/poster/save (free edits), PosterEditor (select/move/resize/rotate/delete, edit text/font/colour/align, replace image, add text/shape/logo, reorder, undo/redo, zoom, save, PNG/PDF via jsPDF), wired into generator; added konva/react-konva/jspdf. |
| 2027-01-01 | Stage 3 AI posters: /api/poster/list (GET/DELETE) + /api/poster/chat (AI layer edits, free, preserves image URLs), PosterGallery (preview/open/delete) + "My Posters" button, PosterEditor chat panel + "Fix design" one-pass + inline double-click text editing; added MiniPreview. |
| 2027-01-01 | Posters now a standalone page at /crm/posters (URL-only, not in sidebar); listings "My Posters" button links to it; removed the modal. |
| 2027-01-01 | Posters decoupled from listings (optional listingId) + pre-defined templates (Christmas, Holiday, Just Listed, Open House, Price Drop, Modern Minimal, Luxury, Custom) via /api/poster/generate general flow; gallery "New poster" creates general posters with template/size/text/logo. |
| 2027-01-01 | Poster fix pass: removed templates entirely (deleted templates.ts, no template prop/UI); added optional letterSpacing/lineHeight/borderRadius/gradient/objectFit to poster layers and preview/editor/export; Google font loading before draw/export; logo objectFit contain (photos default cover); new 5-credit generation cost enforced server-side; rewritten prompts (1 focal photo, 1 headline, <=2 fonts/3 colours, 64px margins, min 28px text, dark gradient behind text); chat fix pass now sends the rendered poster as an image; "New poster" offers a listing picker plus general posters; build blocked by Google Fonts fetch for Geist (environmental, unrelated). |
| 2027-01-01 | Poster quality pass: added a detailed art-director design brief + size-specific layout recipes, switched default poster model to gpt-5.6-sol (REPLICATE_POSTER_MODEL still overrides), added server-side design validation (28px min text, 64px safe margins, <=2 fonts, <=4 flat colours incl background, photo required when images exist) with a targeted correction retry, and a second review pass that regenerates the layout against the brief before saving. Typecheck + eslint pass. |
| 2027-01-01 | Switched default poster AI model from gpt-5.6-sol to openai/gpt-5.6-terra (generation + chat), still overridable via REPLICATE_POSTER_MODEL. Typecheck passes. |
| 2027-01-01 | Poster creator rebuilt as a 5-step wizard (Photos -> Agent -> Style -> Details -> Review) mirroring the AI template wizard: photo count 1-6 with selectable listing photos/general uploads, logo, agent profile include, StyleSelector (color schemes, typography, icons), 8 layout styles, poster size, header presets, price/location/type/beds/baths/area/key features/subtext/contact, and review with 5-credit cost. Generate route now accepts and applies details, palette, font family/weight, layout style, icons, and selected photo URLs (listing photos ownership-verified; limited to 8). Typecheck + eslint pass. |
| 2027-01-01 | Reintroduced poster templates as AI themes (not fixed images): new `src/lib/poster/templates.ts` with Holidays (New Year, Christmas, Holiday Season, Valentine's, Easter, Mother's/Father's Day, Back to School, Halloween), Referrals (Referral Programme, Refer a Friend, Thank You), Listings (Just Listed, New Release, Open House, Price Drop, Sold, Luxury) and General (Modern Minimal, Custom). Poster creator now starts with a Template step with category tabs and cards; selection sets the AI style and default size, and the generate route applies the template style. Typecheck + eslint pass. |
| 2027-01-01 | Restyled poster wizard to mirror the AI template wizard: 5 steps (Photo Frames -> Upload/Choose Photos -> Agent Profile -> Style -> Property Details), same gradient icons, progress stepper, upload progress bar, remove-image controls, style selector, 8 layout options, required-details validation, and the same sticky footer with Back/Continue/Generate Poster (5 credits). Template picker moved into the Style step with category tabs. Typecheck + eslint pass. |
EOF
echo done
| 2027-01-01 | Restyled poster wizard to mirror the AI template wizard: 5 steps (Photo Frames -> Upload/Choose Photos -> Agent Profile -> Style -> Property Details), same gradient icons, progress stepper, upload progress bar, remove-image controls, style selector, 8 layout options, required-details validation, and the same sticky footer with Back/Continue/Generate Poster (5 credits). Template picker moved into the Style step with category tabs. Typecheck + eslint pass. |
| 2027-01-02 | Poster templates expanded with the AI template types (Professional, Infographic, Holiday Promos, Testimonials, Agent Showcase, Custom) plus new infographic/testimonial/agent-showcase templates; Style step filters by type and shows a quote field for testimonials; generate route includes quote text. Typecheck + eslint pass. |
| 2027-01-02 | Poster creator now opens the exact AI template wizards per type (ProfessionalTemplateWizard, InfographicWizard, HolidayPromoWizard, TestimonialWizard, AgentShowcaseWizard) after a type picker, with Custom still using the native poster wizard. Wizard results are mapped to the poster generation API (photos, details, palette, fonts, layout, brief) and produce an editable poster. Typecheck + eslint pass. |
| 2027-01-02 | Added a generation progress overlay (animated progress bar + rotating status messages) to both the poster wrapper and custom wizard, shown while generation runs, plus a "Your poster is ready" confirmation screen; generation no longer appears to do nothing. Typecheck + eslint pass. |
