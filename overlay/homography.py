"""
Pure-Python 2D Projective Homography solver for Petit Planet Tracing-Paper Overlay.

Maps normalized chunk coordinates (u, v) in [0, 1] x [0, 1] onto any user-pinned
convex quadrilateral on screen (NW, NE, SE, SW), accurately matching Petit Planet's
~45-degree oblique 3D rotatable Planet Maker camera with zero heavy CV dependencies.
"""

from __future__ import annotations

from typing import List, Sequence, Tuple

Point2D = Tuple[float, float]
Matrix3x3 = Tuple[
    Tuple[float, float, float],
    Tuple[float, float, float],
    Tuple[float, float, float],
]


def _solve_linear_8x8(a: List[List[float]], b: List[float]) -> List[float]:
    """Solves A*x = b for an 8x8 system using Gaussian elimination with partial pivoting."""
    n = 8
    aug = [a[i][:] + [b[i]] for i in range(n)]

    for col in range(n):
        pivot_row = max(range(col, n), key=lambda r: abs(aug[r][col]))
        if abs(aug[pivot_row][col]) < 1e-12:
            raise ValueError("Degenerate corner pins: corners must form a non-collinear quad.")
        if pivot_row != col:
            aug[col], aug[pivot_row] = aug[pivot_row], aug[col]

        pivot_val = aug[col][col]
        for j in range(col, n + 1):
            aug[col][j] /= pivot_val

        for r in range(n):
            if r == col:
                continue
            factor = aug[r][col]
            if abs(factor) < 1e-15:
                continue
            for j in range(col, n + 1):
                aug[r][j] -= factor * aug[col][j]

    return [aug[i][n] for i in range(n)]


def compute_unit_square_homography(corners: Sequence[Point2D]) -> Matrix3x3:
    """
    Computes 3x3 homography H mapping unit square corners:
        (0, 0) -> corners[0] (NW)
        (1, 0) -> corners[1] (NE)
        (1, 1) -> corners[2] (SE)
        (0, 1) -> corners[3] (SW)
    """
    if len(corners) != 4:
        raise ValueError("Exactly 4 corner points (NW, NE, SE, SW) are required.")

    src: List[Point2D] = [(0.0, 0.0), (1.0, 0.0), (1.0, 1.0), (0.0, 1.0)]
    a: List[List[float]] = []
    b: List[float] = []

    for (u, v), (x, y) in zip(src, corners):
        a.append([u, v, 1.0, 0.0, 0.0, 0.0, -x * u, -x * v])
        b.append(float(x))
        a.append([0.0, 0.0, 0.0, u, v, 1.0, -y * u, -y * v])
        b.append(float(y))

    h0, h1, h2, h3, h4, h5, h6, h7 = _solve_linear_8x8(a, b)
    return (
        (h0, h1, h2),
        (h3, h4, h5),
        (h6, h7, 1.0),
    )


def project_point(h: Matrix3x3, u: float, v: float) -> Point2D:
    """Projects normalized chunk coordinate (u, v) through homography H into screen (x, y)."""
    w = h[2][0] * u + h[2][1] * v + h[2][2]
    if abs(w) < 1e-12:
        w = 1e-12
    x = (h[0][0] * u + h[0][1] * v + h[0][2]) / w
    y = (h[1][0] * u + h[1][1] * v + h[1][2]) / w
    return (x, y)


def project_tile_quad(
    h: Matrix3x3,
    tx: float,
    ty: float,
    tw: float,
    th: float,
    grid_cols: int,
    grid_rows: int,
    inset: float = 0.0,
) -> List[Point2D]:
    """
    Returns the 4 projected screen vertices (NW, NE, SE, SW) for a rectangular tile
    or multi-tile footprint (tx, ty, tw, th) inside a grid_cols x grid_rows chunk.
    """
    u0 = (tx + inset) / float(grid_cols)
    v0 = (ty + inset) / float(grid_rows)
    u1 = (tx + tw - inset) / float(grid_cols)
    v1 = (ty + th - inset) / float(grid_rows)
    return [
        project_point(h, u0, v0),
        project_point(h, u1, v0),
        project_point(h, u1, v1),
        project_point(h, u0, v1),
    ]
