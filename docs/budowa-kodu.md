# Budowa kodu

Vite i TypeScript bez frameworka. Mapa to własny renderer WebGL 2, wnętrza to canvas 2D, a interfejs to zwykły DOM.

| Miejsce | Co robi |
| --- | --- |
| `game/src/main.ts` | pętla gry, wczytanie zapisu, połączenie symulacji z widokiem |
| `game/src/world/` | generator świata, katalog budynków i miast, trasy: [swiat.md](swiat.md) |
| `game/src/sim/config.ts` | wszystkie liczby gry |
| `game/src/sim/sim.ts` | stan gry, produkcja, sprzedaż, pojazdy, zapis |
| `game/src/sim/projects.ts` | formy, jakość i dodatki projektów oraz co z nich wynika |
| `game/src/sim/trouble.ts` | co w punkcie nie działa, pełnymi zdaniami |
| `game/src/sim/tutorial.ts` | kroki samouczka i to, kiedy są zaliczone |
| `game/src/sim/room.ts` | wyposażenie i układ wnętrz oraz co z nich wynika |
| `game/src/sim/trains.ts`, `trade.ts`, `market.ts`, `rivals.ts` | ogólne pociągi, handel zagraniczny, licytacje i odkupywanie punktów, decyzje konkurentów |
| `game/src/view/scene.ts`, `gl.ts`, `town.ts` | co i w jakiej kolejności narysować na mapie, rosnące miasta |
| `game/src/view/ambient.ts`, `fleet.ts`, `flight.ts`, `farm.ts` | ruch uliczny, przechodnie, statki, pojazdy firm, samolot, praca na polach |
| `game/src/world/shore.ts`, `game/src/view/shore.ts` | miasta nad jeziorami: gdzie jest woda i bulwar, a w obrazie plaża, molo, łódki i spacerowicze |
| `game/src/view/cranes.ts`, `freight.ts` | przeładunek: suwnice w porcie; hangary w barwach firm, ciężarówki pod rampami, tragarze i wózki w porcie, na lotnisku i stacjach |
| `game/src/view/approach.ts` | łączy place portu, lotniska i stacji z prawdziwą drogą przed bramą |
| `game/src/world/highway.ts`, `view/deck.ts`, `view/motorway.ts` | autostrady: przebieg i trasy, siatka jezdni i mostów dla karty graficznej, ruch w tle |
| `game/src/view/lanes.ts`, `lots.ts`, `chase.ts` | place przed zakładami i sklepami: które działki mają wjazd, manewry ciężarówek i kolejka przed bramą, doganianie pozycji z symulacji po wyjeździe i zawracanie |
| `game/src/view/passage.ts`, `game/src/ui/mall.ts` | pasaż centrum handlowego |
| `game/src/view/inside.ts`, `yard.ts`, `pasture.ts`, `lift.ts`, `crowd.ts`, `shelves.ts`, `art.ts` | wnętrza i farma z bliska: [wnetrza.md](wnetrza.md) |
| `game/src/ui/` | pasek, panele, okna firmy, formularz założenia, mała mapa; `projects.ts` to okno „Projekty” |
| `game/tests/` | testy zasad gry, wnętrz i generatora; `chains.test.ts` wozi każdy towar na każdą półkę |

## Zasady

- `sim/` nie importuje nic z `view/` ani `ui/`. Widok tylko czyta stan gry. Ludzie, dźwigi i dym niczego w nim nie zmieniają.
- To, co na mapie ma zależeć od rozkładu (statki, samolot, prace na polach), wylicza się z dnia gry, a nie z czasu animacji. Dzięki temu po wczytaniu zapisu wygląda tak samo.

## Płynność w dużym świecie

- Mapa jest rysowana z części (`Part` w `scene.ts`): jedna to teren poza miastami, który powstaje raz, a po jednej ma każde miasto. Po zmianie buduje się od nowa tylko to miasto, a z każdej części rysuje się pas widoczny na ekranie. Nie dodawaj niczego, co co klatkę przegląda całą mapę.
- Etykiety (`hud.ts`) dostają treść dopiero, gdy są na ekranie. Miasta handlują na zmianę co kilka kroków (`substep` w `sim.ts`), za cały ten czas naraz, a przy setkach pociągów każdy sprawdza tor przed sobą co kilka kroków (`runTrains`).

## Zapis

- Stan jest w `localStorage` jako JSON, z polem `version`. Obecnie wersja 20. Tablice linii (`lines`, `sown`, `runs`, `models`) mają zawsze `UNITS` miejsc.
- Do zapisu nie trafiają punkty, których nikt nie ruszył (`slim`); po wczytaniu dostają je z powrotem jako wolne.
- Zmiana kształtu stanu: podnieś wersję i dopisz przejście ze starszych w `upgradeSave` (`sim.ts`) razem z testem.
- W zapisie jest numer świata i układu (`world`, `layout`), a nie mapa, więc mapa musi dać się odtworzyć bez zmian.
