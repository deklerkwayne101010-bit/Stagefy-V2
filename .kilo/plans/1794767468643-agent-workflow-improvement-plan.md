# Stagefy Agent Workflow Improvement Plan

## Context

Stagefy is a real-estate AI toolkit for agents. Three core creation features were reviewed in depth:
- **Image Editing** (`/photo-edit`) — Qwen Image Edit 2511 via Replicate
- **Video** (`/video-editor` client-side FFmpeg, `/video-make-studio` server-side Replicate + client stitch)
- **Templates** (`/templates`) — 5 wizards + direct form → GPT Image 2 via Replicate

Goal: make the agent workflow **easier and simpler**. User approved a **full refactor + simplify** approach.

### Cross-cutting problems found (all three areas)
1. **Silent failures / fake success** — errors return HTTP 200 with mock/original images; agents see broken results with no explanation.
2. **Credit system inconsistency** — 3+ sources of truth (`CREDIT_COSTS`, `CREDIT_COSTS_TEMPLATE`, hardcoded page constants); non-atomic deduction; refund reference-id mismatch; permissive fallbacks grant free credits.
3. **Too many steps** — template flow is wizard (4-5 steps) → main page → version popup → generate. Video Make Studio has 7 steps.
4. **No progress feedback** during long AI/FFmpeg operations.
5. **Massive duplication** — FFmpeg stitching, agent-branding prompt blocks, color schemes, wizard modal shells all copy-pasted.
6. **Dead code** — reference-image feature unreachable; template Flow C charges credits but produces nothing.
7. **No error boundaries / retry / cancellation / timeouts.**

---

## Phase P0 — Fix broken & misleading behavior (do first)

1. **Photo-edit: check prediction status** — `src/app/api/ai/photo-edit/route.ts:136-146` returns `prediction.output` without checking `status`. Handle `processing`/`failed`; return proper error status (not 200 with null).
2. **Photo-edit: stop faking success** — `route.ts:147-162` returns `outputUrl: 'https://example.com/edited-image.jpg'` on error. Return real error + refund with **matching** reference id (use one `projectId` for both reserve & refund, `route.ts:94` & `:151`).
3. **Photo-edit: stop showing original as result** — `src/app/photo-edit/page.tsx:242-247` sets `processedImage = targetImage` on error. Clear result + show error instead.
4. **Photo-edit: make reference-image reachable or remove** — `setUseReference` never called (`page.tsx:45`). Either wire a toggle in the Reference card (`page.tsx:283`) or delete the dead branch (`route.ts:107`, `page.tsx:191-213`).
5. **Templates: stop faking success** — `src/app/templates/page.tsx:543` sets result to `https://example.com/template.jpg`. Surface the real error.
6. **Templates: remove dead-end Flow C** — `TemplateSelectionModal` → `LayoutGenerationPopup` → Qwen → `PromptReviewInterface` → `AgentProfilePopup` → `alert()` (`page.tsx:615-624`). It charges credits (`layout/route.ts:106`) but generates nothing. Remove the flow or complete it; until then, stop charging.
7. **Templates: switch model to openai/gpt-image-2.6-sunburst with variant High** — `src/app/api/ai/template/route.ts:50` changes `GPT_IMAGE_2_MODEL` from `'openai/gpt-image-2'` to `'openai/gpt-image-2.6-sunburst'`; set `quality: 'high'` (variant High) in the Replicate input (`route.ts:135`), matching your verified curl payload (`quality: "high"`, `aspect_ratio`, `background`, `moderation`, `number_of_images`, `output_format`, `output_compression`, `svg_model`, etc.).
8. **Video: fix wrong upload function** — `src/components/video/VideoMakeStudioWizard.tsx:418` calls `uploadImage` for an MP4. Use `uploadMedia(file, userId, 'video')`.
9. **Credits: make deduction atomic** — `src/lib/credits.ts:87-128` is read-modify-write (race condition). Use an atomic UPDATE with `credits >= cost` guard, or a Postgres function.
10. **Credits: remove free-credit fallbacks** — `src/lib/credits.ts:34,39,44` returns 10/3 on error/missing profile. Return 0 and surface an error so agents can't spend phantom credits.
11. **All routes: add request timeouts** — Replicate `fetch` calls (photo-edit `route.ts:120`, template `route.ts:171-186`, video batch) have no timeout; hung calls block serverless + UI indefinitely.

---

## Phase P1 — Simplify the agent workflow (fewer steps, clear feedback)

12. **Templates: merge wizard → generate** — eliminate the return-to-main-page + version popup. Wizard's final step calls the generate API directly with a default (standard) version; offer Pro as an upsell on the result card. Removes 2 clicks + 1 modal per template.
13. **Templates: replace every `alert()` with in-UI feedback** — completion handlers in `page.tsx:1497-1713` and `AgentShowcaseWizard.tsx:121-176` (also drop the fake `setTimeout(500)`).
14. **Templates: default image aspect ratio to match orientation** — API hardcodes 1:1 (`template/route.ts:136`) despite wizards collecting orientation. Pass orientation through.
15. **Templates: persist "Save to Library"** — `page.tsx:549-558` is local state only. Write to `media_items`/`templates` table so it survives refresh.
16. **Video: preload FFmpeg on mount** — 25MB WASM currently downloads on first export (`VideoEditorWizard.tsx:312-322`), causing 10-30s stall. Start load in `useEffect` on mount; show a small "preparing" indicator.
17. **Video: add clip trim UI** — clips auto-trim to 5s (`VideoEditorWizard.tsx:182`) with no control. Add start/end sliders per clip.
18. **Video: collapse Video Make Studio 7 steps → 4** — merge Format+Images, merge Transition into Finish, drop the separate Review step (show inline).
19. **Photo-edit: implement advertised drag-and-drop** — text says "Drag & drop or click" (`page.tsx:343,353`) but only click works. Add `onDrop`/`onDragOver`.
20. **Photo-edit: enforce file size/type** — UI says "PNG, JPG up to 10MB" (`page.tsx:354`) but no check. Validate `file.size`/MIME before upload; show actionable message.
21. **Photo-edit: surface upload + generation progress** — `uploading` state (`page.tsx:44`) is set but never rendered; generation has only a button spinner. Add a progress bar/percentage.
22. **Photo-edit: don't destroy typed prompt on preset click** — `page.tsx:182` overwrites `customPrompt`. Append or confirm.
23. **All: add "Reset" / "Try again with same settings"** — photo-edit and templates require full re-entry after an error.
24. **Out-of-credits dead-end** — disabled submit (`photo-edit page.tsx:625`, templates `page.tsx:458`) with no explanation. Show balance + link to `/shop`.

---

## Phase P2 — Structural refactor (deduplicate, unify, delete dead code)

25. **Unify credit constants** — single `CREDIT_COSTS` in `src/lib/types.ts`; delete `CREDIT_COSTS_TEMPLATE` (`types.ts:590-594`) and hardcoded `CREDIT_COST` in `photo-edit/page.tsx:27` and `templates/page.tsx:73`. Fix `template/route.ts:72` to use `CREDIT_COSTS.template_generation`.
26. **Extract `useVideoEditor` hook** — shared state/logic between `VideoEditorWizard.tsx` and `VideoMakeStudioWizard.tsx` (17-20 useState each).
27. **Extract shared `stitchVideoWithFFmpeg`** — dedupe `VideoEditorWizard.tsx:298-430` and `videoEditorHelpers.ts:346-449`.
28. **Extract shared wizard shell** — `<WizardModal>` (backdrop, close, stepper, footer) + shared `agentPlacements`/`orientations`/`colorSchemes` constants currently duplicated across 5 wizards.
29. **Extract `usePhotoEdit` hook + components** — decompose 685-line `photo-edit/page.tsx` into `UploadZone`, `PresetGrid`, `PromptPanel`, `ResultCard`, `HistoryStrip`.
30. **Decompose `templates/page.tsx` (1862 lines)** — split into `CreateForm`, `AgentProfileTab`, `LibraryTab`, and per-wizard modules; move prompt-building out of the page into a `lib/templatePrompts.ts`.
31. **Unify agent-branding prompt block** — one `appendAgentBranding(prompt, profile, placement)` helper replacing the copy-pasted block in 4 wizards.
32. **Fix `generate-prompt` agency map duplication** — `generate-prompt/route.ts:19-91` hardcodes 13 agencies with different colors than `PREDEFINED_BRANDS` (`types.ts:521-585`). Single source.
33. **Remove dead state** — `isWatermarked` (`photo-edit page.tsx:42`), `uploading` if unused after P1, Flow C components if not completed.
34. **Add route `error.tsx` + `loading.tsx`** — none exist for photo-edit/video/templates.
35. **Replace `any` types in API routes** — `user: any`, `prediction` untyped, `client.from as any` in `credits.ts`/`batch` routes.
36. **Add tests** — credit reserve/refund/idempotency, photo-edit status handling, template prompt builders.

---

## Validation

- **Photo-edit**: happy path produces real edited image; forced Replicate failure shows error + refunds exactly once (check `credit_transactions`); reference toggle works or is gone; drag-drop + size check work.
- **Video**: FFmpeg preloads on mount (no first-export stall); `uploadMedia` saves MP4 to library; trim sliders reflected in output; Make Studio ≤4 steps.
- **Templates**: wizard final step generates directly (no main-page round-trip); no `alert()` anywhere; orientation respected in output; saved library persists across refresh; Flow C removed or completed (no orphan credit charge); model is `openai/gpt-image-2.6-sunburst` with `quality: 'high'` (variant High).
- **Credits**: concurrent requests can't double-spend; missing profile yields 0 credits + error; one constant drives all costs.
- Run `bun typecheck && bun lint` after each phase.

## Out of scope
- Server-side video rendering (replacing client FFmpeg) — noted as a future option, not in this plan.
- WebCodecs hardware-encode fallback.
- Real web-search for infographic auto-fill (currently aspirational copy).
- Replicate model swaps / cost renegotiation (beyond the `gpt-image-2.6-sunburst` change).

## Open questions
- Flow C (template layout) can be **removed** or **completed** — plan assumes removal; flag if you'd rather finish it.