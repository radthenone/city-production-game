import { describe, expect, it } from 'vitest';
import meta from '../public/assets/inside.json';
import { WALLS, type WallStyle } from '../src/sim/room';
import { wallArt, type Box } from '../src/view/art';

describe('obrazki ścian', () => {
  it('każdy styl ściany ma czym narysować każdy rodzaj kawałka', () => {
    const sprites = meta.sprites as unknown as Record<string, Box>;
    for (const style of Object.keys(WALLS) as WallStyle[])
      for (const side of [0, 1] as const)
        for (const kind of ['plain', 'window', 'door', 'back', 'clock', 'board', 'safety', 'pipes', 'glass0', 'glass1', 'glass2']) expect(wallArt(sprites, style, side, kind), `${style} ${side} ${kind}`).toBeDefined();
  });
});
