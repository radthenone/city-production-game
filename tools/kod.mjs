#!/usr/bin/env node
/**
 * Czytanie kodu po kawałku zamiast całych plików.
 *
 *   node tools/kod.mjs <plik>...              spis: numery wierszy i nagłówki
 *   node tools/kod.mjs <plik> <nazwa>...      treść wskazanych funkcji, metod, klas, stałych
 *
 * Nazwa metody może być z klasą: `Sim.load`. Obsługuje .ts, .mjs, .js i .py.
 * Koniec bloku wynika z wcięć, więc plik musi być zwykle sformatowany.
 */
import { existsSync, readFileSync } from "node:fs";
import { extname } from "node:path";

const HEAD_WIDTH = 110;
const WORDS = new Set(["if", "for", "while", "switch", "catch", "return", "function", "else", "do", "new"]);

const TS_TOP =
  /^(?:export\s+)?(?:default\s+)?(?:declare\s+)?(?:abstract\s+)?(?:async\s+)?(?:function\*?|class|interface|type|enum|const|let|var)\s+([\w$]+)/;
const TS_MEMBER =
  /^ {2}(?:(?:public|private|protected|static|readonly|async|override|get|set)\s+)*\*?#?([\w$]+)\s*(?:<[^>]*>)?(?:\(|=\s*(?:async\s*)?(?:\(|[\w$]+\s*=>))/;
/** Funkcja wewnątrz dużej funkcji, np. etap generatora mapy. */
const TS_INNER = /^ {2}(?:async\s+)?(?:function\*?\s+([\w$]+)|const\s+([\w$]+)(?::[^=]+)?\s*=\s*(?:async\s*)?\(.*(?:=>|[({,])\s*$)/;
const BIG = 150;
const PY = /^( {4})?(?:async\s+)?(?:def|class)\s+(\w+)/;
const PY_CONST = /^([A-Z][A-Z0-9_]+)\s*=/;

const indentOf = (line) => line.length - line.trimStart().length;

/** Ostatni wiersz bloku, który zaczyna się w wierszu `start` (liczone od 0). */
function blockEnd(lines, start) {
  const indent = indentOf(lines[start]);
  let end = start;
  for (let i = start + 1; i < lines.length; i++) {
    const line = lines[i];
    if (!line.trim()) continue;
    const depth = indentOf(line);
    if (depth > indent) {
      end = i;
      continue;
    }
    // Nawias zamykający na tym samym wcięciu należy do bloku; `) {` i `] = [` otwierają dalszy ciąg.
    if (depth === indent && /^[}\])]/.test(line.trimStart())) {
      end = i;
      if (/[{([:]\s*$/.test(line)) continue;
    }
    break;
  }
  return end;
}

function outline(path) {
  const python = extname(path) === ".py";
  const lines = readFileSync(path, "utf8").split("\n");
  const items = [];
  let owner = null;
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    let name;
    let member = false;
    if (python) {
      const m = PY.exec(line);
      name = m ? m[2] : PY_CONST.exec(line)?.[1];
      member = Boolean(m?.[1]);
      if (member && !(owner && i <= owner.end)) continue;
    } else {
      name = TS_TOP.exec(line)?.[1];
      if (!name && owner && i <= owner.end) {
        const m = owner.inner ? TS_INNER.exec(line) : TS_MEMBER.exec(line);
        name = m?.[1] ?? m?.[2];
        member = Boolean(name);
        if (WORDS.has(name)) continue;
      }
    }
    if (!name) continue;
    const item = { name, start: i, end: blockEnd(lines, i), member, owner: member ? owner.name : null };
    if (!member) {
      const isClass = /\bclass\b/.test(line);
      item.inner = !isClass;
      owner = isClass || item.end - i > BIG ? item : null;
    }
    items.push(item);
  }
  return { lines, items };
}

const args = process.argv.slice(2);
const files = args.filter((a) => existsSync(a));
const names = args.filter((a) => !existsSync(a));
if (!files.length || names.some((n) => /[/\\]|\.(ts|js|mjs|py)$/.test(n))) {
  console.error("Użycie: node tools/kod.mjs <plik>... [nazwa]...   (sprawdź, czy plik istnieje)");
  process.exit(2);
}

const found = new Set();
for (const path of files) {
  const { lines, items } = outline(path);
  if (!names.length) {
    console.log(`# ${path} (${lines.length} wierszy)`);
    for (const it of items) {
      const head = lines[it.start].trim().slice(0, HEAD_WIDTH);
      console.log(`${it.member ? "  " : ""}${it.start + 1}-${it.end + 1} ${head}`);
    }
    continue;
  }
  for (const it of items) {
    const hit = names.filter((n) => n === it.name || n === `${it.owner}.${it.name}`);
    if (!hit.length) continue;
    hit.forEach((n) => found.add(n));
    console.log(`# ${path}:${it.start + 1}-${it.end + 1}`);
    console.log(lines.slice(it.start, it.end + 1).join("\n"));
  }
}
const missing = names.filter((n) => !found.has(n));
if (missing.length) {
  console.error(`Nie ma: ${missing.join(", ")}. Zobacz spis: node tools/kod.mjs ${files.join(" ")}`);
  process.exit(1);
}
