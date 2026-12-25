# Sprawdzanie i wydanie

## Przed PR

- `npm test`, `npm run typecheck` i `npm run build` w katalogu `game`.
- Obejrzyj zmianę w przeglądarce na szerokim ekranie i w szerokości 390 px. Bez karty graficznej wystarczy Chromium z programowym WebGL (`--use-angle=swiftshader`).
- W konsoli przeglądarki stan gry jest pod `window.game` (`sim`, `scene`, `hud`, `cam`), co pozwala ustawić pieniądze, poziomy i zapasy do prób.
- Popraw dokumentację zgodnie z zasadą z `CLAUDE.md`.

## PR

- Jedna część planu to jeden PR. CI uruchamia testy i budowanie. Po zielonym CI PR jest scalany bez czekania na zgodę, chyba że w zleceniu było inaczej.

## Wersja do grania

- `npm run build` tworzy `game/dist`: same pliki statyczne, bez serwera.
- `index.html` i nowe pliki `js` i `css` wgrywaj razem, bo mają w nazwach skróty treści. Stare usuń.
- Ścieżki są względne, więc gra działa z dowolnego katalogu.
- CI zapisuje `game/dist` jako artefakt `game-dist` na 7 dni, więc bez budowania u siebie: `gh run download <id> -n game-dist -D <katalog>`. Branch bez PR zbudujesz przez `gh workflow run ci.yml --ref <branch>` (działa, gdy ten wyzwalacz jest już w `main`).
