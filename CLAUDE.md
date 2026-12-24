# Miasto i Fracht: co i jak

Gra ekonomiczno-transportowa w przeglądarce (wzory: Capitalism 2, Transport Tycoon, wygląd miast jak w TheoTown, wnętrza jak w Pizza Connection 2). Tytuł jest roboczy. Teksty w grze, komentarze w kodzie i dokumentacja są po polsku.

Ten plik ma zostać krótki. Szczegóły są w `docs/`, po jednym temacie na plik.

## Zasada dokumentacji

1. Przed pracą przeczytaj z listy poniżej te pliki, których dotyczy zadanie. Nie trzeba czytać wszystkich.
2. Po każdej zmianie popraw te same pliki w tym samym PR: dopisz nowe, usuń nieaktualne. Opisuj stan obecny, a nie historię zmian.
3. Nowy temat dostaje nowy plik w `docs/` i wiersz w tabeli niżej. Gdy plik przekroczy około 150 wierszy, podziel go.
4. Do `CLAUDE.md` trafia tylko to, co potrzebne przy każdym zadaniu.

| Plik | Czytaj, gdy |
| --- | --- |
| [docs/plan.md](docs/plan.md) | wybierasz, co robić dalej, albo sprawdzasz życzenia co do gry |
| [docs/zasady-gry.md](docs/zasady-gry.md) | zmieniasz ekonomię: towary, zakłady, sklepy, transport, handel, konkurentów |
| [docs/budowa-kodu.md](docs/budowa-kodu.md) | szukasz, gdzie coś jest, albo zmieniasz stan gry i zapis |
| [docs/swiat.md](docs/swiat.md) | zmieniasz generator mapy, miasta, drogi albo kolej |
| [docs/grafika.md](docs/grafika.md) | dodajesz lub zmieniasz obrazki na mapie, pojazdy, ludzi, modele 3D |
| [docs/wnetrza.md](docs/wnetrza.md) | zmieniasz wnętrza sklepów i fabryk albo farmę z bliska |
| [docs/wydanie.md](docs/wydanie.md) | sprawdzasz grę, robisz PR albo wgrywasz nową wersję |
| [docs/tokeny.md](docs/tokeny.md) | zmieniasz sposób pracy agentów albo szukasz, gdzie uciekają tokeny |

## Czytanie kodu

Czytanie plików z kodem zużywa tu najwięcej tokenów. Pliku powyżej 300 wierszy nie wypisuj w całości (`cat`, długie `sed -n`):

```bash
node tools/kod.mjs game/src/sim/sim.ts               # spis z numerami wierszy, około 9% rozmiaru pliku
node tools/kod.mjs game/src/sim/sim.ts load unload   # tylko te funkcje, metody albo stałe
```

- Nie czytaj drugi raz tego, co już jest w rozmowie, ani pliku, który właśnie zmieniłeś. Po streszczeniu rozmowy wróć tylko do funkcji, które teraz zmieniasz.
- Szukaj przez `rg` albo `git grep`, nie `grep -r`: ten wypisuje też `node_modules` i pliki generowane. `game/public/assets/*.json` i `package-lock.json` są generowane, więc ich nie wypisuj.

## Komendy

```bash
cd game
npm install
npm run dev         # gra na komputerze
npm test            # testy zasad gry, wnętrz i generatora
npm run typecheck
npm run build       # typy i pliki do wgrania w game/dist
```

Obrazki z Blendera: [docs/grafika.md](docs/grafika.md).

## Najważniejsze reguły

- Zasady gry są w `game/src/sim/` i nie znają grafiki ani DOM. Liczby są w jednym miejscu: `game/src/sim/config.ts`.
- Ten sam numer świata musi zawsze dać tę samą mapę, bo zależą od niej zapisane gry. Szczegóły: `docs/swiat.md`.
- Każda zmiana kształtu stanu gry podnosi numer wersji zapisu i dopisuje przejście w `upgradeSave`.
- Gra ma działać płynnie i czytelnie na telefonie. Każdy nowy ekran sprawdź też w szerokości 390 px.
- Konkurenci grają według tych samych zasad co gracz.
