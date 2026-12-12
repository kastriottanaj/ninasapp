import { panBy, project, round6, TILE_SIZE, unproject, visibleTiles } from '@/lib/geo';

const PRISHTINA = { lat: 42.6629, lng: 21.1655 };

describe('map projection', () => {
  it('round-trips a coordinate', () => {
    const back = unproject(project(PRISHTINA, 16), 16);
    expect(round6(back.lat)).toBeCloseTo(PRISHTINA.lat, 6);
    expect(round6(back.lng)).toBeCloseTo(PRISHTINA.lng, 6);
  });

  it('moves the centre opposite to the drag', () => {
    const moved = panBy(PRISHTINA, 16, 100, 0); // drag the map right → centre moves west
    expect(moved.lng).toBeLessThan(PRISHTINA.lng);
    expect(moved.lat).toBeCloseTo(PRISHTINA.lat, 6);
    expect(panBy(PRISHTINA, 16, 0, 0)).toEqual(expect.objectContaining({ lat: expect.closeTo(PRISHTINA.lat, 9) }));
  });

  it('covers the whole viewport with tiles', () => {
    const tiles = visibleTiles(PRISHTINA, 16, 390, 300);
    const left = Math.min(...tiles.map((t) => t.left));
    const top = Math.min(...tiles.map((t) => t.top));
    const right = Math.max(...tiles.map((t) => t.left + TILE_SIZE));
    const bottom = Math.max(...tiles.map((t) => t.top + TILE_SIZE));
    expect(left).toBeLessThanOrEqual(0);
    expect(top).toBeLessThanOrEqual(0);
    expect(right).toBeGreaterThanOrEqual(390);
    expect(bottom).toBeGreaterThanOrEqual(300);
    expect(new Set(tiles.map((t) => t.key)).size).toBe(tiles.length);
  });
});
