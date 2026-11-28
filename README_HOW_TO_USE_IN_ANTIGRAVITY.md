# How to Use This Document Set in Google Antigravity

This kit is structured natively for **Google Antigravity** (using `AGENTS.md`, `.agents/rules/*.md`, `.agents/skills/*/SKILL.md`, and phase-by-phase build specs in `docs/phases/`).

---

## Step 1: Drop the Folder Contents into Your Project Root

Create an empty repository folder (e.g., `sjec-atlas/`) and copy **all files and hidden folders** from this zip into it so your workspace looks like this:

```text
sjec-atlas/
├── AGENTS.md
├── .agents/
│   ├── rules/
│   │   ├── 01-architecture-and-stack.md
│   │   ├── 02-design-system-and-ux.md
│   │   ├── 03-data-truthfulness-and-privacy.md
│   │   └── 04-mapping-routing-positioning.md
│   └── skills/
│       ├── execute-phase/SKILL.md
│       └── verify-atlas-ui/SKILL.md
└── docs/
    ├── 00_SYSTEM_ARCHITECTURE_AND_DATA_MODEL.md
    ├── 01_REFERENCE_BENCHMARKS.md
    ├── 02_DATA_COLLECTION_AND_SURVEY_KIT.md
    ├── 03_ANTIGRAVITY_PROMPT_PLAYBOOK.md
    └── phases/
        ├── PHASE_0_PRODUCT_AND_DATA_FOUNDATION.md
        ├── PHASE_1_COMPLETE_UI_FOUNDATION.md
        ├── PHASE_2_OUTDOOR_CAMPUS_MAP.md
        ├── PHASE_3_INDOOR_MAPPING_AND_DIRECTORY.md
        ├── PHASE_4_CONNECTED_ROUTING_ENGINE.md
        ├── PHASE_5_POSITIONING_QR_AND_RECOVERY.md
        └── PHASE_6_OFFLINE_TOURS_AND_ADMIN.md
```

> **Important:** Make sure the hidden `.agents/` folder is copied intact. Antigravity automatically discovers `AGENTS.md`, `.agents/rules/*.md`, and `.agents/skills/*/SKILL.md` from your project root.

---

## Step 2: Verify Customizations Loaded in Antigravity

1. Open the `sjec-atlas/` folder in **Google Antigravity**.
2. Open **Customizations** (top-right `...` menu in the agent side panel -> **Customizations**).
3. Confirm you see:
   - **Rules:** `AGENTS.md` + the 4 modular rules (`01-architecture-and-stack`, `02-design-system-and-ux`, `03-data-truthfulness-and-privacy`, `04-mapping-routing-positioning`).
   - **Skills:** `execute-phase` and `verify-atlas-ui`.
4. Recommended Antigravity mode: **Planning mode** with **Review-driven** or **Agent-assisted** execution so you can approve each phase's Implementation Plan before the agent writes files.

---

## Step 3: Build Phase by Phase (One Clean Conversation per Phase)

Do **not** dump all 7 phases into one giant chat! Antigravity produces dramatically higher-quality code when you run **one fresh conversation per phase** (or per sprint inside Phase 1):

1. Open `docs/03_ANTIGRAVITY_PROMPT_PLAYBOOK.md`.
2. Copy the prompt for **Phase 0** and paste it into a new Antigravity chat.
3. Review the Implementation Plan artifact -> approve -> let Antigravity build and verify.
4. Run a quick `git commit` after each verified phase so you always have a clean rollback checkpoint.
5. Start a **new conversation** for **Phase 1 (Sprint 1A, 1B, 1C)**, then **Phase 2**, **Phase 3**, **Phase 4**, **Phase 5**, and **Phase 6**.

---

## Why This Order Works

| Phase | What You Get at the End | Real Campus Survey Needed Yet? |
|---|---|---|
| **Phase 0** | Vite + React + TS + Tailwind + shadcn/ui + Design tokens + Full TypeScript schema + Canonical seed data | No (uses official SJEC seeds + clearly tagged samples) |
| **Phase 1** | Complete, clickable, responsive UI for all 12 screens (Explore, Search, Places, Shops/Menus, Depts, Staff, Directory, Buildings, Floor Viewer, Route Preview, Active Nav, Saved) | No — lets you demo & test UX immediately |
| **Phase 2** | Real interactive MapLibre SJEC outdoor campus map with footprints, synced category layers, deep links & manual origin selection | Partial (outdoor building footprints & entrances) |
| **Phase 3** | Real interactive SVG floor plans + verified rooms, departments, staff & shop menus replacing sample records | Yes (floor plans, shop & dept survey via `docs/02_DATA_COLLECTION_AND_SURVEY_KIT.md`) |
| **Phase 4** | Unified outdoor + multi-floor indoor graph & A* routing with step-by-step instructions | Yes (walkthrough-verified edges & transitions) |
| **Phase 5** | Outdoor GPS, QR door checkpoints (generator + camera scanner), optional step counter calibration, 3-state confidence UI & "I'm lost" recovery | Yes (QR checkpoint placement) |
| **Phase 6** | PWA offline cache, step-free/covered routing, landmark photos, guided campus tours, Supabase backend & Admin verification portal | Ongoing campus maintenance |
