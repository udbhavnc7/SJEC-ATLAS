---
name: execute-phase
description: Executes a single SJEC ATLAS development phase end-to-end using Antigravity's Plan -> Implement -> Verify -> Walkthrough workflow. Use when the user asks to start, build, or complete Phase 0, 1, 2, 3, 4, 5, or 6 of SJEC ATLAS.
---

# Execute an SJEC ATLAS Build Phase

Follow this exact four-stage workflow whenever executing a phase specification from `docs/phases/`.

## Stage 1 — Read Context & Produce Implementation Plan
1. Read `AGENTS.md`, `docs/00_SYSTEM_ARCHITECTURE_AND_DATA_MODEL.md`, and the requested phase document in `docs/phases/PHASE_*.md`.
2. Inspect the current codebase (`package.json`, `src/` tree, and `docs/PROGRESS_LOG.md` if present) to understand what is already built.
3. Produce a clear **Implementation Plan** artifact covering:
   - Exact deliverables & requirement IDs (`MAP-*`, `SRCH-*`, `PLC-*`, `DIR-*`, `BLD-*`, `ROUTE-*`, `POS-*`) addressed in this phase.
   - New and modified files (keeping `src/engines/` pure TypeScript and UI modular).
   - Data/truthfulness guardrails applied (confirming zero fabricated prices, phone numbers, or unverified claims).
   - Explicit test & browser verification checklist.
4. Wait for user approval if in review-driven mode before writing code.

## Stage 2 — Incremental Implementation
1. Build bottom-up: **Types -> Pure Engines -> Data/Services -> Hooks -> UI Components -> Pages/Routes**.
2. Keep every file focused and cohesive. Never dump an entire feature into one giant component.
3. Ensure every screen handles **loading, empty, error, and unverified-data** states cleanly.
4. Ensure URL query/hash synchronization works for any new shareable state (selected place, active category, floor, or route).

## Stage 3 — Automated & Visual Verification
Run all checks and fix every error before declaring completion:
1. Type-check: `npx tsc --noEmit`
2. Unit tests: `npm test` (write/update Vitest tests for every engine change in `src/engines/`).
3. Data integrity: `npm run validate:data`
4. Production build: `npm run build`
5. Launch the dev server and use the Antigravity browser to verify:
   - Mobile viewport (`390×844`) — bottom nav, touch targets, bottom sheet clearance, no horizontal overflow.
   - Desktop viewport (`1440×900`) — collapsible rail, side panel, map canvas balance.
   - Light mode and Dark mode contrast.
   - Interactive flows listed in the phase's Acceptance Criteria.

## Stage 4 — Walkthrough & Progress Log
1. Append a dated entry to `docs/PROGRESS_LOG.md` summarizing completed items, test results, and any remaining sample/unverified records.
2. Present a concise **Walkthrough** artifact with verification evidence and the exact next recommended step (and remind the user to start a fresh conversation for the next phase).
