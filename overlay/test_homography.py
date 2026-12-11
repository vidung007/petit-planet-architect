import unittest
from homography import (
    compute_unit_square_homography,
    project_point,
    project_tile_quad,
)


class TestHomography(unittest.TestCase):
    def test_exact_corner_reprojection_on_oblique_trapezoid(self):
        # Realistic 45-degree oblique perspective chunk box on a 1920x1080 Windows display
        corners = [
            (620.0, 260.0),   # NW (farther back, narrower)
            (1300.0, 260.0),  # NE
            (1540.0, 820.0),  # SE (closer to camera, wider)
            (380.0, 820.0),   # SW
        ]
        h = compute_unit_square_homography(corners)
        expected_uv = [(0.0, 0.0), (1.0, 0.0), (1.0, 1.0), (0.0, 1.0)]
        for (u, v), (ex, ey) in zip(expected_uv, corners):
            px, py = project_point(h, u, v)
            self.assertAlmostEqual(px, ex, places=6)
            self.assertAlmostEqual(py, ey, places=6)

        # Verify true perspective foreshortening: midpoint v=0.5 sits slightly ABOVE arithmetic y midpoint!
        _, mid_y = project_point(h, 0.5, 0.5)
        linear_mid_y = (260.0 + 820.0) / 2.0
        self.assertLess(mid_y, linear_mid_y)

    def test_rotated_diamond_chunk_continuity(self):
        # 45-degree compass rotation in Planet Maker (diamond orientation)
        corners = [
            (960.0, 220.0),   # NW (top tip)
            (1460.0, 520.0),  # NE (right tip)
            (960.0, 880.0),   # SE (bottom tip)
            (460.0, 520.0),   # SW (left tip)
        ]
        h = compute_unit_square_homography(corners)
        q_left = project_tile_quad(h, 5, 7, 1, 1, 16, 16)
        q_right = project_tile_quad(h, 6, 7, 1, 1, 16, 16)

        # East edge of tile (5,7) must share exact vertices with West edge of tile (6,7)
        self.assertAlmostEqual(q_left[1][0], q_right[0][0], places=6)
        self.assertAlmostEqual(q_left[1][1], q_right[0][1], places=6)
        self.assertAlmostEqual(q_left[2][0], q_right[3][0], places=6)
        self.assertAlmostEqual(q_left[2][1], q_right[3][1], places=6)

    def test_collinear_pins_raise_value_error(self):
        bad = [(0.0, 0.0), (100.0, 0.0), (200.0, 0.0), (300.0, 0.0)]
        with self.assertRaises(ValueError):
            compute_unit_square_homography(bad)


if __name__ == "__main__":
    unittest.main()
