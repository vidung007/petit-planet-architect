# Petit Planet Architect — Phase 3B Passive PC "Tracing Paper" Overlay

> **Opt-In Safety Notice:** This overlay is a **passive, visual-only** transparent Qt6 desktop window (similar to a Discord or PureRef overlay). It **never** reads game memory, **never** injects DLLs, **never** hooks DirectX/Vulkan, and **never** sends mouse or keyboard inputs to *Petit Planet*. Because HoYoverse’s Terms of Service broadly cover third-party overlays, treat this honestly as **low-risk opt-in** (if you prefer strictly zero third-party windows over the game, use our **Phase 3A iPhone / Side-Window Companion** instead).

## Quick Start on Windows PC (Connected to Your MacBook Over Wi-Fi)

1. Copy the `overlay/` folder onto your Windows gaming PC (AirDrop / USB / Git / Shared folder).
2. Keep **Petit Planet Architect** running on your MacBook and check your LAN URL in **`Companion`** (e.g., `http://172.20.10.2:5173`).
3. Double-click **`run_overlay.bat`** (or run in Command Prompt):
   ```bat
   run_overlay.bat http://172.20.10.2:5173
   ```
4. Open *Petit Planet* → **Planet Maker (`K`)** (use **Borderless Windowed** display mode so transparent overlays sit cleanly on top).
5. **Align the 4 Corners (`NW`, `NE`, `SE`, `SW`):**
   - Hover inside a chunk in Planet Maker so its glowing **`16×16` Area Load border box** lights up.
   - Drag the 4 blue corner pins onto those 4 glowing corners — our pure-Python **3×3 projective homography** warps the blueprint grid to match Planet Maker's ~45° oblique 3D camera!
6. Press **`F8`** to lock **Click-Through Mode** — mouse clicks now go 100% into *Petit Planet* while you trace directly over your semi-transparent blueprint!

## Hotkeys (Windows)
- **`F8`** — Toggle **Locked Click-Through Mode** ↔ **4-Corner Pin Calibration Mode**
- **`F9`** — Show / Hide Tracing Paper
- **`F6` / `F7`** — Decrease / Increase Opacity (`15%`–`70%`)
- **`Alt + ←` / `Alt + →`** — Previous / Next LEGO Step (syncs live with your MacBook & iPhone!)
