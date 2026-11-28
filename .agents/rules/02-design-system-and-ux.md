---
trigger: glob
globs:
  - "src/components/**"
  - "src/pages/**"
  - "src/index.css"
  - "tailwind.config.*"
description: Visual design system, responsive map-first layout, accessibility, and interaction rules for SJEC ATLAS.
---

# Design System & UX Rules

## Aesthetic Direction
Inspired by the spatial clarity of Apple Maps / Google Maps and the structured campus exploration of Penn State's Concept3D map (`map.psu.edu`) — calm, minimal, high-contrast, and utility-first.
- **Light Theme (Default):** Warm neutral canvas (`#FAF9F6` / `#FFFFFF`), subtle slate borders (`#E5E7EB`), primary ink (`#0F172A`), muted ink (`#475569`).
- **Dark Theme (First-class):** Deep slate surfaces (`#0B1120` / `#111827`), elevated cards (`#1E293B`), crisp legibility, matched dark map style.
- **Primary Accent:** Deep Indigo / Electric Blue (`#2563EB` light / `#60A5FA` dark) for active routes, primary CTAs, and selected pins.
- **Semantic Category Tokens:** Distinct, restrained colors + distinct Lucide icons (never color alone!) for:
  - Food & Drinks (Amber/Orange + `Utensils`)
  - Shops & Services (Teal + `ShoppingBag`)
  - Academic Departments / Blocks (Indigo + `GraduationCap` / `Building2`)
  - Labs & Classrooms (Violet + `FlaskConical`)
  - Halls & Venues (Rose + `Theater` / `Landmark`)
  - Facilities & Accessibility (Emerald + `Compass` / `Accessibility`)
- **Typography:** `Inter` or `Geist` sans-serif; tabular numerals (`tabular-nums`) for room numbers, prices, distances, and step counts.

## Responsive Layout Rules
- **Mobile (`< 768px`):**
  - Compact 5-item bottom navigation bar (`Explore`, `Search`, `Directory`, `Saved`, `Settings`).
  - On Explore, keep the interactive map full-bleed with a floating top search bar + horizontal scrollable category chips + draggable/expandable bottom sheet (`collapsed` / `half` / `full`) that NEVER blocks the map controls.
  - Minimum touch target: `44px × 44px` for every button, chip, floor pill, and map control (designed for walking use).
- **Desktop (`>= 1024px`):**
  - Collapsible slim left navigation rail (`64px–72px`) + contextual side panel (`380px–420px`, inspired by `map.psu.edu`) + large interactive map canvas filling remaining viewport width.
  - Side panel collapses cleanly to maximize map space during navigation or floor viewing.

## Interaction & State Rules
- **Tapping any map marker or building footprint** opens a compact preview card/sheet first (name, category, building/floor, verification badge, quick `Directions` + `Details` buttons) before expanding to the full canonical profile.
- **Synchronized filters:** Changing category chips or sidebar category checkboxes MUST update both visible map markers and list results simultaneously.
- **Active Navigation Mode:** Hide nonessential chrome (bottom nav, discovery chips) so the next turn instruction, distance/floor transition, confidence indicator, and `I'm lost` button dominate cleanly.
- **Every view requires 4 states:** Populated, Loading skeleton, Empty state, and Error/Unavailable state.
- **Accessibility:** Every icon-only button requires `aria-label`; WCAG AA contrast; never convey verification status or route type by color alone (always pair with icon + text label).
