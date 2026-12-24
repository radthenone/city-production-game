// Kompresuje surowe GLB z Blendera (build/raw) do game/public/assets.
import { spawnSync } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const game = join(dirname(fileURLToPath(import.meta.url)), '..');
const raw = join(game, '..', 'build', 'raw');
const out = join(game, 'public', 'assets');
const cli = join(game, 'node_modules', 'gltfpack', 'cli.js');
mkdirSync(out, { recursive: true });

// Statyczny świat scala się i instancjonuje; ruchome modele zachowują nazwy części.
const jobs = { static: ['-mi'], dynamic: ['-kn', '-ke'], vehicles: ['-kn', '-ke'] };
for (const [name, flags] of Object.entries(jobs)) {
  const r = spawnSync(process.execPath, [cli, '-i', join(raw, `${name}.glb`), '-o', join(out, `${name}.glb`), '-cc', '-vpf', ...flags], { stdio: 'inherit' });
  if (r.status !== 0) process.exit(r.status ?? 1);
  console.log(`${name}.glb gotowe`);
}
