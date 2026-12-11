# Petit Planet Architect

Constraint-aware AI base-building, terraforming, and multi-screen companion studio for HoYoverse's **Petit Planet** — with a pluggable **Multi-Game Pack** engine (*Genshin Impact · Serenitea Pot*, *Animal Crossing: New Horizons*, *Stardew Valley*, *Minecraft*, and custom `.pack.json` packs).

Closes the gap between *"I know a gorgeous build when I see one"* and *"place these exact cliffs, paths, and props on these exact tiles"* — turning single prompts, YouTube tours, or screenshots into validated 3D/2D blueprints, zero-teardown LEGO manuals, planet-wide shopping lists, and real-time second-screen build guides.

---

## Core Capabilities

### 1. Ground-Truth *Petit Planet* Calibration (`v0.3.0-lifeguide-verified`)
- **Real 1:1 Planet Dimensions:** `10 × 8.5` chunks (`160 × 136` tiles; standard `16×16` Area Load boxes + `16×8` top half-row; `10,000.00` Area Load cap per chunk).
- **Outer Beach Edge Rules:** Perimeter chunks allow **Items only** (zero cliff/water terraforming).
- **Official Life Guide Elevation (`Layer 1–10` HUD):** Ground = `Layer 1`, Cliffs = `Layers 2–9` (max 8 cliff layers high), enforcing **1-tile inward recession on all 4 sides every 3 cliff layers added** and **mid-cliff waterfall centering**.
- **Official Planet Maker Controls:** `[1] Brush / Add`, `[2] Erase / Remove`, `[3] Refine Edges (Scissors)`, `[4] Quick Move`, brush slider `Tile: 1 / 4 / 9`, and on-foot Paint Roller (`N` pattern selector, `T` Precision Painting Mode).

### 2. Full-Planet AI Studio & Interactive 3D / 2D Viewports
- **One-Prompt Entire Planet (`Design → Entire Planet ★`):** Describe one cohesive world theme (e.g., Elden Ring Lands Between) → partitions all 6 non-overlapping districts across the `10×8.5` map with 1-click **`Build All Remaining`**.
- **Three.js 3D Cozy Diorama + Illustrated 2D Map + Hero 1:1 Atlas:** Lush Meadow ↔ Winter Snow, Day ↔ Twilight lighting, GPU `InstancedMesh` rendering for 100+ botanical flower gardens & forest groves, and direct 2D drag/nudge/rotate/paint editing with Undo/Redo.
- **Dual Gemini + Claude Engine:** Runs locally via Vite middleware (`/api/ai/*`) with Gemini 4 Neon (`high`/`xhigh` thinking) + Claude fallback, automatic deterministic validation & auto-repair, optional **Vibe Check** concept art, and **`Add Visual Weight ✨`** master finishing passes.
- **Steal YouTube / Image Build + Pro Builder Library:** 2-stage Fast Video Scout (`gemini-3.8-flash`) → Master Architect (`gemini-4-neon`) pipeline with credit-saving clip trimming, plus a permanent **Pro Library** (`Design → Pro Library`) with bulk tip paste, YouTube/screenshot trick harvesting (`/api/ai/extract-tricks`), and JSON import/export.

### 3. Planet-Wide Audit, Shopping & Screenshot Coach
- **Full-Planet Shopping & Crafting (`Build Guide → Shopping`):** Toggle **This District** vs **Entire Planet** for combined crafting totals (`Broken Wood`, `Stone`), botanical flower/tree counts, persistent owned checkmarks, and 1-click **Copy Markdown** (for Obsidian / Apple Notes).
- **Planet Audit (`Inspect → Area Load & Rules`):** Audits global Neighbor House capacity (`X/11`), catches duplicate 1-per-planet landmarks (`Luca Arbor`, `Planet Tender Cottage`, `Glenn's Shop`) across districts, and checks cross-district road seam alignment.
- **Screenshot Coach (`Inspect → Screenshot Coach`):** Upload an in-game progress screenshot for zero-teardown architectural coaching.

### 4. Phase 3A — Live Second-Screen Companion (iPhone QR + Windows Mini-HUD · Zero Risk)
- Click **`Companion`** in the top header to scan a LAN QR code on your **iPhone/iPad** or open the URL on your **Windows PC** browser beside *Petit Planet*.
- Real-time bidirectional SSE sync (`/api/companion/events`): zoomed `16×16` tile-counting grid with tap-to-inspect coordinates, **Awake ON** screen-lock toggle (including iOS Wi-Fi HTTP fallback), live **District Switcher**, Whole-Planet Shopping, and **Prev / Done & Next / Next** controls (`←` / `→` / `Space` on PC).
- **100% browser-only — zero interaction with game files, memory, or inputs.**

### 5. Phase 3B — Passive PC "Tracing Paper" Overlay (`overlay/` · Opt-In)
- Standalone transparent, borderless, click-through **PySide6** overlay that connects over Wi-Fi to your Studio's live Companion stream.
- Drag **4 corner pins (`NW`, `NE`, `SE`, `SW`)** onto one glowing `16×16` Area Load chunk box; our pure-Python **3×3 projective homography** warps the active blueprint layer to match Planet Maker's ~45° oblique camera.
- Press **`F8`** on Windows (or click **Lock** on macOS) for click-through tracing. See [overlay/README.md](overlay/README.md) for setup and opt-in safety details.

### 6. Phase 3C — Multi-Game Pack Switcher (`Packs`)
- Click **`Packs`** in the top-left header to swap between **Petit Planet**, **Genshin Impact · Serenitea Pot**, **Animal Crossing: New Horizons**, **Stardew Valley**, and **Minecraft**, or import/export custom `.pack.json` packs.

---

## Quick Start

### macOS (1-Click)
Double-click **`start_studio.command`** in Finder — or run in Terminal:
```bash
npm install
npm run dev
```
Open **`http://localhost:5173`** on your Mac, then click **`Settings`** to add your Gemini and/or Anthropic Claude API key (stored locally in your browser — or put them in `.env` from `.env.example`).

### Windows PC Overlay (Optional, Phase 3B)
Copy the `overlay/` folder to your Windows PC and run:
```bat
overlay\run_overlay.bat http://<YOUR-MAC-LAN-IP>:5173
```
*(On macOS, double-click `overlay/run_overlay_mac.command` to preview locally.)*

---

## Scripts & Verification

- `npm run dev` — Start Vite Studio + local AI proxy + LAN Companion SSE server (`0.0.0.0:5173`)
- `npm test` — Run TypeScript Vitest suites (Validator, Companion Sync, Planet Aggregator, Multi-Game Packs)
- `npm run test:all` — Run **all** TypeScript Vitest tests **and** Python homography unit tests (`21` tests total)
- `npm run build` — TypeScript check (`tsc -b`) + production bundle (`vite build`)

---

## Project Layout

```text
├── server/
│   ├── aiMiddleware.ts          # Local Gemini + Claude AI proxy, 2-stage YT Scout, Trick Harvester
│   └── companionMiddleware.ts   # LAN QR info, SSE live-sync stream & action relay
├── src/
│   ├── data/                    # Petit Planet pack, 4 extra Game Packs, curated blueprints, stores
│   ├── engine/                  # Validator, plan editor, companion sync, planet aggregator + tests
│   └── components/              # 3D Diorama, 2D Map, 1:1 Atlas, Companion HUD, Studio panels & modals
├── overlay/
│   ├── homography.py            # Pure-Python 3×3 projective homography solver (8×8 linear system)
│   ├── test_homography.py       # Sub-pixel oblique trapezoid & diamond unit tests
│   ├── petit_planet_overlay.py  # Passive click-through PySide6 Tracing-Paper Overlay
│   ├── run_overlay.bat          # 1-click Windows PC launcher
│   └── run_overlay_mac.command  # 1-click macOS preview launcher
└── start_studio.command         # 1-click macOS Studio launcher
```
