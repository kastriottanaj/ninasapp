"""Deterministic point-in-polygon matching for delivery zones (no GIS dependency)."""

from __future__ import annotations

from collections.abc import Iterable, Sequence

Point = Sequence[float]  # (lat, lng)

_EPS = 1e-12


def _on_segment(p: Point, a: Point, b: Point) -> bool:
    (py, px), (ay, ax), (by, bx) = p, a, b
    cross = (px - ax) * (by - ay) - (py - ay) * (bx - ax)
    if abs(cross) > _EPS:
        return False
    return min(ax, bx) - _EPS <= px <= max(ax, bx) + _EPS and min(ay, by) - _EPS <= py <= max(ay, by) + _EPS


def contains(polygon: Sequence[Point], point: Point) -> bool:
    """True when ``point`` is inside ``polygon`` or exactly on its boundary (closed polygon)."""
    n = len(polygon)
    if n < 3:
        return False
    for i in range(n):
        if _on_segment(point, polygon[i], polygon[(i + 1) % n]):
            return True
    lat, lng = point
    inside = False
    j = n - 1
    for i in range(n):
        yi, xi = polygon[i]
        yj, xj = polygon[j]
        if (yi > lat) != (yj > lat):
            x_cross = xi + (lat - yi) * (xj - xi) / (yj - yi)
            if lng < x_cross:
                inside = not inside
        j = i
    return inside


def first_matching_zone(zones: Iterable, lat: float, lng: float):
    """Return the first zone (already ordered by priority, id) that contains the point."""
    for zone in zones:
        if contains(zone.polygon, (lat, lng)):
            return zone
    return None
