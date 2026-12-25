# Świat

`generate(seed, layout)` w `game/src/world/gen.ts` tworzy morze, rzeki, jeziora, miasta, drogi, kolej, pola, lasy i miejsca na zakłady. Mapa ma 480 na 480 pól po 12 m i 48 miast, około 1250 miejsc do kupienia, w tym ponad 200 farm. Gry w starszych układach mają 240 na 240 pól i 10 miast; w generatorze rozdziela je `big`.

## Powtarzalność

- Ten sam numer świata daje zawsze te same miejsca, działki i drogi, bo zapis gry trzyma tylko numer.
- Zmiana, która przesuwa miejsca, dostaje nowy numer układu (`LAYOUT` w `gen.ts`). Zapis pamięta układ, z którym grę założono, więc stare gałęzie w generatorze zostają: 1 = centra handlowe na obrzeżach, 2 = przy rynku, 3 = duży świat. Po zmianie generatora sprawdź, czy układy 1 i 2 dają mapę identyczną jak przedtem.
- Nowe rzeczy dochodzą na końcu generatora i bez sięgania do wspólnego losowania. Do losowych szczegółów służy `hash(seed, x, y)`.
- Papiernia, drukarnia i fabryka sportowa stają po wszystkich działkach (`outside`), a księgarnia, zabawki, sport, restauracja i hotel na samym końcu, w kwadratach z czterech małych działek. Zakłady spożywcze i hale budowlane (`LATER`) stają po fabryce sportowej, a sklepy budowlane po hotelach. Dawne zapisy dostają je jako wolne punkty.
- Nowe pola albo budynki dopisuj tak, żeby stare miejsca zachowały nazwy (`id`) i położenie.

## Miasta

- Rodzaje i ich zabudowa są w `catalog.ts`. Rodzaj zmienia wydajność zakładów i popyt (`CITY_ROLE` w `config.ts`).
- Duży świat układa `BIG_ORDER`: port, stolica, 3 duże miasta (`metro`), 10 średnich, górnicze, rolnicze i leśne oraz 20 miasteczek (`town`). `BIG_SITES` dodaje im zakłady, a `RURAL` stawia do 220 dalszych na wsi przy szosach.
- Każde miasto ma mieć w zasięgu pierwszego poziomu (`REACH`) farmę, centrum logistyczne i kiosk; pilnuje tego `tests/world.test.ts`.
- Nazwy są losowe. Charakter miasta ma być widać z wyglądu: gra nie pisze wprost, że miasto jest na przykład turystyczne.
- Centrum handlowe (`galeria`) stoi w kwartale przy rynku. W stolicy, w porcie i w dużych miastach jest od razu, w miasteczkach nie ma go wcale, a w pozostałych działka jest skwerem, dopóki miasto nie urośnie (`grow`).
- Lokale centrum to osobne punkty (`mall2.1`, `mall2.2`…) z tym samym obrysem i bramą oraz polem `host`. Na mapie rysuje się i klika tylko samo centrum, a widok pomija punkty z `host`.
- Działki mają `rank`: im większy, tym później miasto je zabuduje. Które działki już stoją i gdzie trwa budowa, pilnuje `view/town.ts`.

## Drogi i kolej

- Drogi i tory to maski kierunków na polach (bity: 1 północ, 2 wschód, 4 południe, 8 zachód).
- `route.ts` szuka trasy i zamienia pola na gładki tor jazdy prawym pasem.
- Sąsiednie miasta w dużym świecie łączą dodatkowe szosy na skróty, żeby nie jeździć przez pół kraju.
- Pociągi jeżdżą liniami z `Network.lines` (`sim/network.ts`). W małym świecie każda para miast ma połączenie bezpośrednie, w dużym linii jest około 20 i wagony się przesiadają: `hop(a, b)` mówi, dokąd jechać najpierw, a `Vehicle.halt` pamięta miasto przesiadki.
- Port, lotnisko i każdy zakład mają bramę (`gate`), czyli pole drogi, do którego dojeżdżają ciężarówki. Dla tras droga kończy się na tym polu; `pave` w `view/scene.ts` tylko dorysowuje odnogę do samej działki.
