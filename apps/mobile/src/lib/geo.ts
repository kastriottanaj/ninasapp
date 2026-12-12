// Web-Mercator helpers for the tile map used to place the delivery pin.
export const TILE_SIZE = 256;
export type LatLng = { lat: number; lng: number };
export type Point = { x: number; y: number };

const clampLat = (lat: number) => Math.max(-85.05112878, Math.min(85.05112878, lat));

export function project({ lat, lng }: LatLng, zoom: number): Point {
  const scale = TILE_SIZE * 2 ** zoom;
  const sin = Math.sin((clampLat(lat) * Math.PI) / 180);
  return {
    x: ((lng + 180) / 360) * scale,
    y: (0.5 - Math.log((1 + sin) / (1 - sin)) / (4 * Math.PI)) * scale,
  };
}

export function unproject({ x, y }: Point, zoom: number): LatLng {
  const scale = TILE_SIZE * 2 ** zoom;
  const lng = (x / scale) * 360 - 180;
  const n = Math.PI - (2 * Math.PI * y) / scale;
  const lat = (180 / Math.PI) * Math.atan(0.5 * (Math.exp(n) - Math.exp(-n)));
  return { lat, lng };
}

export type Tile = { key: string; x: number; y: number; z: number; left: number; top: number };

/** Tiles needed to cover a width×height viewport centred on `center`. */
export function visibleTiles(center: LatLng, zoom: number, width: number, height: number): Tile[] {
  const c = project(center, zoom);
  const originX = c.x - width / 2;
  const originY = c.y - height / 2;
  const max = 2 ** zoom;
  const tiles: Tile[] = [];
  for (let tx = Math.floor(originX / TILE_SIZE); tx <= Math.floor((originX + width) / TILE_SIZE); tx++) {
    for (let ty = Math.floor(originY / TILE_SIZE); ty <= Math.floor((originY + height) / TILE_SIZE); ty++) {
      if (ty < 0 || ty >= max) continue;
      const wrappedX = ((tx % max) + max) % max;
      tiles.push({ key: `${zoom}/${tx}/${ty}`, x: wrappedX, y: ty, z: zoom, left: tx * TILE_SIZE - originX, top: ty * TILE_SIZE - originY });
    }
  }
  return tiles;
}

/** Moves a centre by a screen-space drag of (dx, dy) pixels. */
export function panBy(center: LatLng, zoom: number, dx: number, dy: number): LatLng {
  const p = project(center, zoom);
  return unproject({ x: p.x - dx, y: p.y - dy }, zoom);
}

export const round6 = (n: number) => Math.round(n * 1e6) / 1e6;
