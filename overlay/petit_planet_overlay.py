#!/usr/bin/env python3
"""
Petit Planet Architect — Phase 3B Passive "Tracing Paper" Overlay (Windows PC & macOS)

STRICTLY PASSIVE & OPT-IN:
  - Transparent borderless Qt6 desktop window that displays your active 16x16 chunk
    projected through a 4-corner perspective homography matrix.
  - Connects ONLY to your own local Petit Planet Architect LAN Companion server
    (/api/companion/events and /api/companion/action).
  - NEVER reads game memory, NEVER injects DLLs, NEVER hooks DirectX/Vulkan, and
    NEVER sends mouse/keyboard inputs to any game.
"""

from __future__ import annotations

import argparse
import ctypes
import json
import math
import os
import sys
import threading
import time
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple

from homography import (
    Matrix3x3,
    Point2D,
    compute_unit_square_homography,
    project_point,
    project_tile_quad,
)

try:
    from PySide6.QtCore import QAbstractNativeEventFilter, QPointF, QRect, Qt, QTimer, Signal, QObject
    from PySide6.QtGui import QBrush, QColor, QFont, QPainter, QPen, QPolygonF, QRegion
    from PySide6.QtWidgets import (
        QApplication,
        QCheckBox,
        QComboBox,
        QHBoxLayout,
        QLabel,
        QPushButton,
        QSlider,
        QVBoxLayout,
        QWidget,
    )
except ImportError:
    print("PySide6 is required. Install it with: pip install -r requirements.txt")
    sys.exit(1)

PINS_FILE = Path.home() / ".petit_planet_overlay_pins.json"
UI_FONT_FAMILY = "Helvetica Neue" if sys.platform == "darwin" else "Segoe UI"
MONO_FONT_FAMILY = "Menlo" if sys.platform == "darwin" else "Consolas"

# Win32 constants for click-through & non-hook global hotkeys
GWL_EXSTYLE = -20
WS_EX_LAYERED = 0x00080000
WS_EX_TRANSPARENT = 0x00000020
WM_HOTKEY = 0x0312
MOD_NONE = 0x0000
MOD_ALT = 0x0001
VK_F6 = 0x75
VK_F7 = 0x76
VK_F8 = 0x77
VK_F9 = 0x78
VK_LEFT = 0x25
VK_RIGHT = 0x27


def set_windows_click_through(hwnd: int, enable: bool) -> None:
    """Applies or clears native Win32 WS_EX_TRANSPARENT click-through on Windows."""
    if sys.platform != "win32":
        return
    try:
        user32 = ctypes.windll.user32
        style = user32.GetWindowLongW(hwnd, GWL_EXSTYLE)
        if enable:
            user32.SetWindowLongW(hwnd, GWL_EXSTYLE, style | WS_EX_LAYERED | WS_EX_TRANSPARENT)
        else:
            user32.SetWindowLongW(hwnd, GWL_EXSTYLE, (style | WS_EX_LAYERED) & ~WS_EX_TRANSPARENT)
    except Exception:
        pass


class WinHotkeyFilter(QAbstractNativeEventFilter):
    """Receives standard Win32 RegisterHotKey messages without any keyboard hooks."""

    def __init__(self, on_hotkey_id):
        super().__init__()
        self._cb = on_hotkey_id

    def nativeEventFilter(self, event_type, message):
        if sys.platform == "win32" and event_type in (b"windows_generic_MSG", b"windows_dispatcher_MSG"):
            try:
                class MSG(ctypes.Structure):
                    _fields_ = [
                        ("hwnd", ctypes.c_void_p),
                        ("message", ctypes.c_uint),
                        ("wParam", ctypes.c_size_t),
                        ("lParam", ctypes.c_ssize_t),
                        ("time", ctypes.c_uint),
                        ("pt_x", ctypes.c_long),
                        ("pt_y", ctypes.c_long),
                    ]

                msg = MSG.from_address(int(message))
                if msg.message == WM_HOTKEY:
                    self._cb(int(msg.wParam))
                    return True, 0
            except Exception:
                pass
        return False, 0


class CompanionStreamBridge(QObject):
    """Background SSE client streaming live snapshots from your MacBook/Studio LAN server."""

    snapshot_received = Signal(dict)
    connection_changed = Signal(bool, str)

    def __init__(self, base_url: str):
        super().__init__()
        raw = base_url.strip()
        if raw and "://" not in raw:
            raw = f"http://{raw}"
        parsed = urllib.parse.urlsplit(raw)
        if parsed.scheme and parsed.netloc:
            self.base_url = f"{parsed.scheme}://{parsed.netloc}"
        else:
            self.base_url = raw.rstrip("/")
        self._stop = threading.Event()
        self._thread = threading.Thread(target=self._run_loop, daemon=True)

    def start(self) -> None:
        self._thread.start()

    def stop(self) -> None:
        self._stop.set()

    def post_action(self, action: Dict[str, Any]) -> None:
        def _send():
            url = f"{self.base_url}/api/companion/action"
            payload = json.dumps({"action": action}).encode("utf-8")
            req = urllib.request.Request(
                url,
                data=payload,
                headers={"Content-Type": "application/json"},
                method="POST",
            )
            try:
                with urllib.request.urlopen(req, timeout=5) as resp:
                    body = json.loads(resp.read().decode("utf-8"))
                    if isinstance(body, dict) and isinstance(body.get("snapshot"), dict):
                        self.snapshot_received.emit(body["snapshot"])
            except Exception:
                pass

        threading.Thread(target=_send, daemon=True).start()

    def _run_loop(self) -> None:
        events_url = f"{self.base_url}/api/companion/events?role=companion"
        while not self._stop.is_set():
            try:
                self.connection_changed.emit(False, f"Connecting to {self.base_url}...")
                req = urllib.request.Request(
                    events_url,
                    headers={"Accept": "text/event-stream", "Cache-Control": "no-cache"},
                )
                with urllib.request.urlopen(req, timeout=30) as resp:
                    self.connection_changed.emit(True, f"Live synced · {self.base_url}")
                    for raw_line in resp:
                        if self._stop.is_set():
                            break
                        line = raw_line.decode("utf-8", errors="ignore").strip()
                        if not line.startswith("data:"):
                            continue
                        json_str = line[5:].strip()
                        if not json_str:
                            continue
                        try:
                            msg = json.loads(json_str)
                            if msg.get("type") in ("init", "snapshot") and isinstance(
                                msg.get("snapshot"), dict
                            ):
                                self.snapshot_received.emit(msg["snapshot"])
                        except json.JSONDecodeError:
                            continue
            except Exception:
                self.connection_changed.emit(False, f"Reconnecting to {self.base_url}...")
                time.sleep(2.5)


def flatten_steps(plan: Dict[str, Any]) -> List[Tuple[Dict[str, Any], Dict[str, Any]]]:
    out: List[Tuple[Dict[str, Any], Dict[str, Any]]] = []
    for ch in plan.get("chapters", []):
        for st in ch.get("steps", []):
            out.append((ch, st))
    return out


def compute_chunk_window(
    plan: Dict[str, Any], active_step: Optional[Dict[str, Any]], chunk_choice: str
) -> Tuple[int, int, int, int, str]:
    """Returns (x0, y0, w, h, label) for the target 16x16 chunk matching CompanionSync."""
    cs = int(plan.get("chunkSize") or 16)
    gw = int(plan.get("gridWidth") or 32)
    gh = int(plan.get("gridHeight") or 32)
    region = plan.get("planetRegion") or {}
    starts_top_half = region.get("startChunkY") == 0

    rows: List[Tuple[int, int, int]] = []
    y_cur, cy = 0, 0
    while y_cur < gh:
        rh = min(8, gh - y_cur) if (starts_top_half and cy == 0) else min(cs, gh - y_cur)
        rows.append((y_cur, rh, cy))
        y_cur += rh
        cy += 1

    cols = max(1, math.ceil(gw / cs))
    windows: List[Tuple[int, int, int, int, str]] = []
    for ry, rh, rcy in rows:
        for cx in range(cols):
            wx0 = cx * cs
            ww = min(cs, gw - wx0)
            windows.append((wx0, ry, ww, rh, f"C({cx},{rcy})"))

    if chunk_choice != "auto":
        for w in windows:
            if w[4] == chunk_choice:
                return w

    # Auto-focus chunk containing active step
    fx = int((plan.get("focalPoint") or {}).get("x", gw // 2))
    fy = int((plan.get("focalPoint") or {}).get("y", gh // 2))
    if active_step:
        tr = active_step.get("tileRegion")
        if isinstance(tr, dict):
            fx = int(tr.get("x", 0)) + int(tr.get("w", 1)) // 2
            fy = int(tr.get("y", 0)) + int(tr.get("h", 1)) // 2
        elif active_step.get("highlightObjectIds"):
            hids = set(active_step["highlightObjectIds"])
            for obj in (plan.get("layers") or {}).get("objects", []):
                if obj.get("id") in hids:
                    fx = int(obj.get("x", 0)) + int(obj.get("w", 1)) // 2
                    fy = int(obj.get("y", 0)) + int(obj.get("h", 1)) // 2
                    break

    for w in windows:
        if w[0] <= fx < w[0] + w[2] and w[1] <= fy < w[1] + w[3]:
            return w
    return windows[0]


class TracingCanvasWindow(QWidget):
    """Full-screen transparent homography tracing-paper canvas."""

    pins_changed = Signal()
    interacted = Signal()
    shortcut_action = Signal(str)

    def __init__(self):
        super().__init__()
        self.setWindowTitle("Petit Planet Tracing Paper Canvas")
        flags = Qt.WindowType.FramelessWindowHint | Qt.WindowType.WindowStaysOnTopHint
        if sys.platform == "win32":
            flags |= Qt.WindowType.Tool
        self.setWindowFlags(flags)
        self.setAttribute(Qt.WidgetAttribute.WA_TranslucentBackground, True)
        self.setAttribute(Qt.WidgetAttribute.WA_NoSystemBackground, True)

        screen_geo = QApplication.primaryScreen().availableGeometry()
        self.setGeometry(screen_geo)
        self._cutout_rect: Optional[QRect] = None

        self.locked = False
        self.overlay_visible = True
        self.opacity_pct = 38
        self.chunk_choice = "auto"
        self.show_grid = True
        self.show_water = True
        self.show_cliffs = True
        self.show_paths = True
        self.show_objects = True
        self.snapshot: Optional[Dict[str, Any]] = None

        self.corners: List[Point2D] = self._load_pins(screen_geo.width(), screen_geo.height())
        self._dragging_pin: Optional[int] = None
        self._dragging_whole: bool = False
        self._drag_last_pos: Optional[QPointF] = None

    def _default_pins(self, sw: int, sh: int) -> List[Point2D]:
        # Default 45-degree oblique trapezoid centered on screen
        return [
            (sw * 0.34, sh * 0.28),  # NW
            (sw * 0.66, sh * 0.28),  # NE
            (sw * 0.76, sh * 0.74),  # SE
            (sw * 0.24, sh * 0.74),  # SW
        ]

    def _load_pins(self, sw: int, sh: int) -> List[Point2D]:
        try:
            if PINS_FILE.exists():
                raw = json.loads(PINS_FILE.read_text(encoding="utf-8"))
                if isinstance(raw, list) and len(raw) == 4:
                    return [(float(p[0]), float(p[1])) for p in raw]
        except Exception:
            pass
        return self._default_pins(sw, sh)

    def save_pins(self) -> None:
        try:
            PINS_FILE.write_text(json.dumps(self.corners), encoding="utf-8")
        except Exception:
            pass

    def reset_pins(self) -> None:
        g = self.geometry()
        self.corners = self._default_pins(g.width(), g.height())
        self.save_pins()
        self.update()

    def set_toolbar_cutout(self, global_rect: QRect) -> None:
        """Punches an OS-level hole in the canvas where the control bar sits so it NEVER eats toolbar clicks."""
        self._cutout_rect = global_rect
        self._apply_cutout_mask()

    def _apply_cutout_mask(self) -> None:
        if self.locked:
            self.clearMask()
            return
        if self._cutout_rect is None:
            return
        local_top_left = self.mapFromGlobal(self._cutout_rect.topLeft())
        hole = QRect(local_top_left, self._cutout_rect.size()).adjusted(-6, -6, 6, 6)
        region = QRegion(self.rect()).subtracted(QRegion(hole))
        self.setMask(region)

    def set_locked(self, locked: bool) -> None:
        self.locked = locked
        self.setWindowFlag(Qt.WindowType.WindowTransparentForInput, locked)
        if self.overlay_visible:
            self.show()
        set_windows_click_through(int(self.winId()), locked)
        self._apply_cutout_mask()
        self.update()
        self.interacted.emit()

    def set_overlay_visible(self, visible: bool) -> None:
        self.overlay_visible = visible
        if visible:
            self.show()
            set_windows_click_through(int(self.winId()), self.locked)
            self._apply_cutout_mask()
            self.interacted.emit()
        else:
            self.hide()

    def keyPressEvent(self, event):
        key = event.key()
        if key in (Qt.Key.Key_F8, Qt.Key.Key_L):
            self.shortcut_action.emit("toggle_lock")
        elif key in (Qt.Key.Key_F9, Qt.Key.Key_H):
            self.shortcut_action.emit("toggle_visible")
        elif key == Qt.Key.Key_Left:
            self.shortcut_action.emit("prev_step")
        elif key == Qt.Key.Key_Right:
            self.shortcut_action.emit("next_step")

    def mousePressEvent(self, event):
        if self.locked or event.button() != Qt.MouseButton.LeftButton:
            return
        pos = event.position()
        for idx, (cx, cy) in enumerate(self.corners):
            if math.hypot(pos.x() - cx, pos.y() - cy) <= 22:
                self._dragging_pin = idx
                self.interacted.emit()
                return
        poly = QPolygonF([QPointF(x, y) for x, y in self.corners])
        if poly.containsPoint(pos, Qt.FillRule.OddEvenFill):
            self._dragging_whole = True
            self._drag_last_pos = pos
            self.interacted.emit()

    def mouseMoveEvent(self, event):
        if self.locked:
            return
        pos = event.position()
        if self._dragging_pin is not None:
            self.corners[self._dragging_pin] = (pos.x(), pos.y())
            self.update()
        elif self._dragging_whole and self._drag_last_pos is not None:
            dx = pos.x() - self._drag_last_pos.x()
            dy = pos.y() - self._drag_last_pos.y()
            self.corners = [(x + dx, y + dy) for x, y in self.corners]
            self._drag_last_pos = pos
            self.update()

    def mouseReleaseEvent(self, event):
        if self._dragging_pin is not None or self._dragging_whole:
            self._dragging_pin = None
            self._dragging_whole = False
            self._drag_last_pos = None
            self.save_pins()
            self.pins_changed.emit()
            self.interacted.emit()

    def _draw_quad(
        self,
        painter: QPainter,
        h: Matrix3x3,
        tx: float,
        ty: float,
        tw: float,
        th: float,
        cols: int,
        rows: int,
        fill: QColor,
        stroke: Optional[QColor] = None,
        stroke_w: float = 1.2,
        inset: float = 0.04,
    ) -> QPointF:
        pts = project_tile_quad(h, tx, ty, tw, th, cols, rows, inset=inset)
        poly = QPolygonF([QPointF(x, y) for x, y in pts])
        painter.setBrush(QBrush(fill))
        if stroke:
            painter.setPen(QPen(stroke, stroke_w))
        else:
            painter.setPen(Qt.PenStyle.NoPen)
        painter.drawPolygon(poly)
        cx = sum(p[0] for p in pts) / 4.0
        cy = sum(p[1] for p in pts) / 4.0
        return QPointF(cx, cy)

    def paintEvent(self, event):
        if not self.overlay_visible:
            return
        painter = QPainter(self)
        painter.setRenderHint(QPainter.RenderHint.Antialiasing, True)

        try:
            h = compute_unit_square_homography(self.corners)
        except ValueError:
            return

        alpha_scale = max(0.12, min(0.85, self.opacity_pct / 100.0))

        # Determine active chunk window & step
        x0, y0, gw, gh, chunk_label = 0, 0, 16, 16, "C(0,0)"
        plan: Optional[Dict[str, Any]] = None
        active_step: Optional[Dict[str, Any]] = None
        base_layer = 1

        if self.snapshot and isinstance(self.snapshot.get("plan"), dict):
            plan = self.snapshot["plan"]
            base_layer = int(plan.get("baseLayer") or 1)
            flat = flatten_steps(plan)
            active_id = self.snapshot.get("activeStepId")
            for _, st in flat:
                if st.get("id") == active_id:
                    active_step = st
                    break
            if active_step is None and flat:
                active_step = flat[0][1]
            x0, y0, gw, gh, chunk_label = compute_chunk_window(
                plan, active_step, self.chunk_choice
            )

        # 1. Projected 16x16 Chunk Grid Mesh
        if self.show_grid:
            grid_pen = QPen(QColor(226, 232, 240, int(115 * alpha_scale)), 1.0)
            painter.setPen(grid_pen)
            for i in range(gw + 1):
                u = i / float(gw)
                p1 = project_point(h, u, 0.0)
                p2 = project_point(h, u, 1.0)
                painter.drawLine(QPointF(*p1), QPointF(*p2))
            for j in range(gh + 1):
                v = j / float(gh)
                p1 = project_point(h, 0.0, v)
                p2 = project_point(h, 1.0, v)
                painter.drawLine(QPointF(*p1), QPointF(*p2))

        if plan:
            layers = plan.get("layers") or {}

            # 2. Cliffs (Layers 2..9)
            if self.show_cliffs:
                font_small = QFont(MONO_FONT_FAMILY, 8, QFont.Weight.Bold)
                painter.setFont(font_small)
                for e in layers.get("elevation", []):
                    ex, ey, el = int(e["x"]), int(e["y"]), int(e["layer"])
                    if el <= base_layer or not (x0 <= ex < x0 + gw and y0 <= ey < y0 + gh):
                        continue
                    delta = min(8, el - base_layer)
                    col = QColor(
                        min(255, 110 + delta * 18),
                        max(90, 210 - delta * 12),
                        115,
                        int(155 * alpha_scale),
                    )
                    center = self._draw_quad(
                        painter,
                        h,
                        ex - x0,
                        ey - y0,
                        1,
                        1,
                        gw,
                        gh,
                        col,
                        QColor(255, 255, 255, int(130 * alpha_scale)),
                        0.9,
                    )
                    painter.setPen(QColor(15, 23, 42, int(220 * alpha_scale)))
                    painter.drawText(
                        int(center.x() - 9), int(center.y() + 4), f"L{el}"
                    )

            # 3. Water & Waterfalls
            if self.show_water:
                font_arrow = QFont(UI_FONT_FAMILY, 10, QFont.Weight.Bold)
                painter.setFont(font_arrow)
                arrows = {"S": "↓", "N": "↑", "E": "→", "W": "←"}
                for w in layers.get("water", []):
                    wx, wy = int(w["x"]), int(w["y"])
                    if not (x0 <= wx < x0 + gw and y0 <= wy < y0 + gh):
                        continue
                    is_wf = w.get("kind") == "waterfall"
                    fill = (
                        QColor(56, 189, 248, int(215 * alpha_scale))
                        if is_wf
                        else QColor(2, 132, 199, int(170 * alpha_scale))
                    )
                    center = self._draw_quad(
                        painter,
                        h,
                        wx - x0,
                        wy - y0,
                        1,
                        1,
                        gw,
                        gh,
                        fill,
                        QColor(224, 242, 254, int(190 * alpha_scale)) if is_wf else None,
                        1.4,
                    )
                    if is_wf:
                        painter.setPen(QColor(255, 255, 255, int(240 * alpha_scale)))
                        painter.drawText(
                            int(center.x() - 5),
                            int(center.y() + 5),
                            arrows.get(w.get("facing", "S"), "↓"),
                        )

            # 4. Paths & Rounded Corners
            if self.show_paths:
                for p in layers.get("paths", []):
                    px, py = int(p["x"]), int(p["y"])
                    if not (x0 <= px < x0 + gw and y0 <= py < y0 + gh):
                        continue
                    has_round = bool(p.get("roundedCorners"))
                    fill = QColor(217, 152, 95, int(185 * alpha_scale))
                    stroke = (
                        QColor(254, 240, 138, int(210 * alpha_scale))
                        if has_round
                        else QColor(120, 72, 32, int(150 * alpha_scale))
                    )
                    self._draw_quad(
                        painter, h, px - x0, py - y0, 1, 1, gw, gh, fill, stroke, 1.3, inset=0.10
                    )

            # 5. Objects (Highlighting active step targets!)
            if self.show_objects:
                hi_ids = set((active_step or {}).get("highlightObjectIds") or [])
                font_obj = QFont(UI_FONT_FAMILY, 8, QFont.Weight.Bold)
                painter.setFont(font_obj)
                for obj in layers.get("objects", []):
                    ox, oy = int(obj["x"]), int(obj["y"])
                    ow, oh = int(obj["w"]), int(obj["h"])
                    if ox + ow <= x0 or ox >= x0 + gw or oy + oh <= y0 or oy >= y0 + gh:
                        continue
                    cx0, cy0 = max(x0, ox), max(y0, oy)
                    cx1, cy1 = min(x0 + gw, ox + ow), min(y0 + gh, oy + oh)
                    is_hi = obj.get("id") in hi_ids
                    fill = (
                        QColor(56, 189, 248, int(210 * alpha_scale))
                        if is_hi
                        else QColor(245, 158, 11, int(145 * alpha_scale))
                    )
                    stroke = (
                        QColor(255, 255, 255, int(250 * alpha_scale))
                        if is_hi
                        else QColor(254, 243, 199, int(180 * alpha_scale))
                    )
                    center = self._draw_quad(
                        painter,
                        h,
                        cx0 - x0,
                        cy0 - y0,
                        cx1 - cx0,
                        cy1 - cy0,
                        gw,
                        gh,
                        fill,
                        stroke,
                        2.2 if is_hi else 1.2,
                        inset=0.06,
                    )
                    label = str(obj.get("name", ""))[:12]
                    painter.setPen(QColor(255, 255, 255, int(245 * alpha_scale)))
                    painter.drawText(int(center.x() - len(label) * 3), int(center.y() + 4), label)

            # 6. Active LEGO Step Tile-Region Spotlight
            if active_step and isinstance(active_step.get("tileRegion"), dict):
                tr = active_step["tileRegion"]
                rx0 = max(x0, int(tr.get("x", 0)))
                ry0 = max(y0, int(tr.get("y", 0)))
                rx1 = min(x0 + gw, int(tr.get("x", 0)) + int(tr.get("w", 1)))
                ry1 = min(y0 + gh, int(tr.get("y", 0)) + int(tr.get("h", 1)))
                if rx1 > rx0 and ry1 > ry0:
                    pts = project_tile_quad(
                        h, rx0 - x0, ry0 - y0, rx1 - rx0, ry1 - ry0, gw, gh, inset=0.0
                    )
                    poly = QPolygonF([QPointF(x, y) for x, y in pts])
                    painter.setBrush(QColor(56, 189, 248, int(45 * alpha_scale)))
                    pen = QPen(QColor(56, 189, 248, 235), 2.8, Qt.PenStyle.DashLine)
                    painter.setPen(pen)
                    painter.drawPolygon(poly)

        # 7. Glowing Outer Chunk Border (Align onto Petit Planet's glowing green/orange chunk box!)
        outer_poly = QPolygonF([QPointF(x, y) for x, y in self.corners])
        border_color = QColor(52, 211, 153, 210 if not self.locked else int(220 * alpha_scale))
        painter.setBrush(Qt.BrushStyle.NoBrush)
        painter.setPen(QPen(border_color, 2.6))
        painter.drawPolygon(outer_poly)

        # 8. Draggable 4-Corner Calibration Handles (hidden cleanly when Click-Through Locked!)
        if not self.locked:
            pin_labels = ["NW", "NE", "SE", "SW"]
            painter.setFont(QFont(MONO_FONT_FAMILY, 9, QFont.Weight.Bold))
            for idx, (cx, cy) in enumerate(self.corners):
                painter.setBrush(QColor(14, 165, 233, 230))
                painter.setPen(QPen(QColor(255, 255, 255), 2.2))
                painter.drawEllipse(QPointF(cx, cy), 13, 13)
                painter.setPen(QColor(255, 255, 255))
                painter.drawText(int(cx - 10), int(cy + 4), pin_labels[idx])

            # Helpful alignment banner directly above NW-NE edge
            mid_top = project_point(h, 0.5, 0.0)
            banner = f"CALIBRATION MODE · Drag NW/NE/SE/SW onto {chunk_label} glowing chunk corners · Press F8 to Lock Click-Through"
            painter.setPen(QColor(254, 240, 138))
            painter.drawText(int(mid_top[0] - 250), int(mid_top[1] - 18), banner)


class ControlBarWindow(QWidget):
    """Slim always-clickable floating HUD bar at top-center of screen."""

    def __init__(self, canvas: TracingCanvasWindow, bridge: CompanionStreamBridge):
        super().__init__()
        self.canvas = canvas
        self.bridge = bridge
        self.setWindowTitle("Petit Planet Overlay Controls")
        flags = Qt.WindowType.FramelessWindowHint | Qt.WindowType.WindowStaysOnTopHint
        if sys.platform == "win32":
            flags |= Qt.WindowType.Tool
        self.setWindowFlags(flags)
        self.setStyleSheet(
            f"""
            QWidget {{ background-color: #0b1224; color: #e2e8f0; font-family: '{UI_FONT_FAMILY}', sans-serif; font-size: 11px; }}
            QPushButton {{ background-color: #1e293b; border: 1px solid #334155; border-radius: 6px; padding: 4px 8px; font-weight: 600; }}
            QPushButton:hover {{ background-color: #334155; }}
            QComboBox {{ background-color: #0f172a; border: 1px solid #334155; border-radius: 6px; padding: 3px 6px; }}
            QCheckBox {{ spacing: 4px; }}
            """
        )

        self._drag_offset: Optional[QPointF] = None

        root = QVBoxLayout(self)
        root.setContentsMargins(10, 7, 10, 7)
        root.setSpacing(6)

        # Row 1: Step status + Lock/Hide/Quit
        row1 = QHBoxLayout()
        self.status_lbl = QLabel("Connecting...")
        self.status_lbl.setStyleSheet("color: #7dd3fc; font-weight: 700;")
        row1.addWidget(self.status_lbl, 1)

        self.prev_btn = QPushButton("← Prev")
        self.prev_btn.clicked.connect(lambda: self.bridge.post_action({"type": "step_delta", "delta": -1}))
        row1.addWidget(self.prev_btn)

        self.done_btn = QPushButton("✓ Done")
        self.done_btn.setStyleSheet("background-color: #10b981; color: #022c22; border-color: #34d399;")
        self.done_btn.clicked.connect(self._mark_done)
        row1.addWidget(self.done_btn)

        self.next_btn = QPushButton("Next →")
        self.next_btn.clicked.connect(lambda: self.bridge.post_action({"type": "step_delta", "delta": 1}))
        row1.addWidget(self.next_btn)

        self.lock_btn = QPushButton("Unlock / Drag Pins (F8)")
        self.lock_btn.clicked.connect(self.toggle_lock)
        row1.addWidget(self.lock_btn)

        self.vis_btn = QPushButton("Hide (F9)")
        self.vis_btn.clicked.connect(self.toggle_visible)
        row1.addWidget(self.vis_btn)

        close_btn = QPushButton("✕")
        close_btn.setStyleSheet("background-color: #7f1d1d; color: #fecaca; border-color: #ef4444;")
        close_btn.clicked.connect(QApplication.instance().quit)
        row1.addWidget(close_btn)
        root.addLayout(row1)

        # Row 2: Chunk, Opacity, Layer toggles, Reset Pins
        row2 = QHBoxLayout()
        row2.addWidget(QLabel("Chunk:"))
        self.chunk_combo = QComboBox()
        self.chunk_combo.addItems(["auto", "C(0,0)", "C(1,0)", "C(0,1)", "C(1,1)"])
        self.chunk_combo.currentTextChanged.connect(self._on_chunk_changed)
        row2.addWidget(self.chunk_combo)

        row2.addWidget(QLabel("Opacity:"))
        self.opacity_slider = QSlider(Qt.Orientation.Horizontal)
        self.opacity_slider.setRange(15, 70)
        self.opacity_slider.setValue(self.canvas.opacity_pct)
        self.opacity_slider.setFixedWidth(90)
        self.opacity_slider.valueChanged.connect(self._on_opacity_changed)
        row2.addWidget(self.opacity_slider)

        for label, attr in [
            ("Grid", "show_grid"),
            ("Cliffs", "show_cliffs"),
            ("Water", "show_water"),
            ("Paths", "show_paths"),
            ("Items", "show_objects"),
        ]:
            cb = QCheckBox(label)
            cb.setChecked(True)
            cb.toggled.connect(lambda checked, a=attr: self._toggle_layer(a, checked))
            row2.addWidget(cb)

        reset_btn = QPushButton("Reset Pins")
        reset_btn.clicked.connect(self.canvas.reset_pins)
        row2.addWidget(reset_btn)
        root.addLayout(row2)

        self._update_lock_button()
        avail = QApplication.primaryScreen().availableGeometry()
        self.adjustSize()
        self.move(
            avail.left() + max(10, (avail.width() - self.width()) // 2),
            avail.top() + 8,
        )
        self.canvas.interacted.connect(self.keep_on_top)
        self.canvas.shortcut_action.connect(self._handle_shortcut)

    def keep_on_top(self) -> None:
        self.canvas.set_toolbar_cutout(self.frameGeometry())
        self.raise_()

    def _handle_shortcut(self, action: str) -> None:
        if action == "toggle_lock":
            self.toggle_lock()
        elif action == "toggle_visible":
            self.toggle_visible()
        elif action == "prev_step":
            self.bridge.post_action({"type": "step_delta", "delta": -1})
        elif action == "next_step":
            self.bridge.post_action({"type": "step_delta", "delta": 1})

    def showEvent(self, event):
        super().showEvent(event)
        QTimer.singleShot(0, self.keep_on_top)

    def moveEvent(self, event):
        super().moveEvent(event)
        self.canvas.set_toolbar_cutout(self.frameGeometry())

    def resizeEvent(self, event):
        super().resizeEvent(event)
        self.canvas.set_toolbar_cutout(self.frameGeometry())

    def keyPressEvent(self, event):
        key = event.key()
        if key in (Qt.Key.Key_F8, Qt.Key.Key_L):
            self.toggle_lock()
        elif key in (Qt.Key.Key_F9, Qt.Key.Key_H):
            self.toggle_visible()
        elif key == Qt.Key.Key_Left:
            self.bridge.post_action({"type": "step_delta", "delta": -1})
        elif key == Qt.Key.Key_Right:
            self.bridge.post_action({"type": "step_delta", "delta": 1})

    def _toggle_layer(self, attr: str, checked: bool) -> None:
        setattr(self.canvas, attr, checked)
        self.canvas.update()

    def _on_chunk_changed(self, value: str) -> None:
        self.canvas.chunk_choice = value
        self.canvas.update()

    def _on_opacity_changed(self, val: int) -> None:
        self.canvas.opacity_pct = val
        self.canvas.update()

    def adjust_opacity(self, delta: int) -> None:
        next_val = max(15, min(70, self.opacity_slider.value() + delta))
        self.opacity_slider.setValue(next_val)

    def _mark_done(self) -> None:
        snap = self.canvas.snapshot
        if not snap or not snap.get("activeStepId"):
            return
        self.bridge.post_action(
            {"type": "toggle_complete", "stepId": snap["activeStepId"], "autoAdvance": True}
        )

    def toggle_lock(self) -> None:
        self.canvas.set_locked(not self.canvas.locked)
        self._update_lock_button()

    def toggle_visible(self) -> None:
        self.canvas.set_overlay_visible(not self.canvas.overlay_visible)
        self.vis_btn.setText("Show (F9)" if not self.canvas.overlay_visible else "Hide (F9)")

    def _update_lock_button(self) -> None:
        if self.canvas.locked:
            self.lock_btn.setText("LOCKED · Click-Through (F8)")
            self.lock_btn.setStyleSheet(
                "background-color: #059669; color: #ffffff; border-color: #34d399;"
            )
        else:
            self.lock_btn.setText("CALIBRATING · Lock (F8)")
            self.lock_btn.setStyleSheet(
                "background-color: #0284c7; color: #ffffff; border-color: #38bdf8;"
            )

    def update_from_snapshot(self, snap: Dict[str, Any]) -> None:
        self.canvas.snapshot = snap
        plan = snap.get("plan") or {}
        flat = flatten_steps(plan)
        active_id = snap.get("activeStepId")
        step_title = plan.get("title", "Synced Plan")
        layer_str = ""
        for idx, (ch, st) in enumerate(flat):
            if st.get("id") == active_id:
                step_title = f"Step {idx + 1}/{len(flat)}: {st.get('title', '')}"
                if st.get("layerTarget") is not None:
                    layer_str = f" · Layer {st['layerTarget']}"
                if st.get("pathTool"):
                    layer_str += f" · Tool [{st['pathTool']}]"
                break
        self.status_lbl.setText(f"LIVE · {step_title}{layer_str}")
        self.canvas.update()

    def update_connection(self, connected: bool, msg: str) -> None:
        if not connected:
            self.status_lbl.setText(msg)

    def mousePressEvent(self, event):
        if event.button() == Qt.MouseButton.LeftButton:
            self._drag_offset = event.globalPosition() - QPointF(self.pos())

    def mouseMoveEvent(self, event):
        if self._drag_offset is not None:
            new_pt = event.globalPosition() - self._drag_offset
            self.move(int(new_pt.x()), int(new_pt.y()))

    def mouseReleaseEvent(self, event):
        self._drag_offset = None


def register_windows_hotkeys(ctrl: ControlBarWindow) -> Optional[WinHotkeyFilter]:
    if sys.platform != "win32":
        return None
    user32 = ctypes.windll.user32
    bindings = [
        (1, MOD_NONE, VK_F8, ctrl.toggle_lock),
        (2, MOD_NONE, VK_F9, ctrl.toggle_visible),
        (3, MOD_NONE, VK_F6, lambda: ctrl.adjust_opacity(-8)),
        (4, MOD_NONE, VK_F7, lambda: ctrl.adjust_opacity(8)),
        (5, MOD_ALT, VK_LEFT, lambda: ctrl.bridge.post_action({"type": "step_delta", "delta": -1})),
        (6, MOD_ALT, VK_RIGHT, lambda: ctrl.bridge.post_action({"type": "step_delta", "delta": 1})),
    ]
    callbacks = {}
    for hid, mods, vk, fn in bindings:
        if user32.RegisterHotKey(None, hid, mods, vk):
            callbacks[hid] = fn

    def _dispatch(hid: int):
        fn = callbacks.get(hid)
        if fn:
            QTimer.singleShot(0, fn)

    flt = WinHotkeyFilter(_dispatch)
    QApplication.instance().installNativeEventFilter(flt)
    return flt


def main() -> None:
    parser = argparse.ArgumentParser(
        description="Petit Planet Architect — Passive 4-Corner Homography Tracing-Paper Overlay"
    )
    parser.add_argument(
        "--url",
        default=os.environ.get("PETIT_PLANET_URL", "http://127.0.0.1:5173"),
        help="Your MacBook / Studio LAN URL, e.g. http://172.20.10.2:5173",
    )
    args = parser.parse_args()

    app = QApplication(sys.argv)
    canvas = TracingCanvasWindow()
    bridge = CompanionStreamBridge(args.url)
    ctrl = ControlBarWindow(canvas, bridge)

    bridge.snapshot_received.connect(ctrl.update_from_snapshot)
    bridge.connection_changed.connect(ctrl.update_connection)

    canvas.show()
    ctrl.show()
    ctrl.keep_on_top()
    _hk_filter = register_windows_hotkeys(ctrl)
    bridge.start()

    try:
        exit_code = app.exec()
    finally:
        bridge.stop()
    sys.exit(exit_code)


if __name__ == "__main__":
    main()
