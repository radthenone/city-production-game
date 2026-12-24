// Wersja do udostępniania linkiem: modele GLB jako base64 w JSON i same nowoczesne fonty.
import { readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const dir = join(dirname(fileURLToPath(import.meta.url)), '..', 'dist-link', 'assets');
for (const f of readdirSync(dir)) {
  const path = join(dir, f);
  if (f.endsWith('.glb')) writeFileSync(`${path}.json`, JSON.stringify(readFileSync(path).toString('base64')));
  if (f.endsWith('.glb') || f.endsWith('.woff')) rmSync(path);
}
