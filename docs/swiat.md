# Świat

`generate(seed, layout)` w `game/src/world/gen.ts` tworzy morze, rzeki, jeziora, miasta, drogi, kolej, pola, lasy i miejsca na zakłady. Mapa ma 720 na 720 pól po 12 m, 109 miast i około 2700 punktów na mapie. Gry w starszych układach mają 240 na 240 pól i 10 miast albo 480 na 480 i 48 miast; w generatorze rozdzielają je `big`, `huge` i `motor`.

## Powtarzalność

- Ten sam numer świata daje zawsze te same miejsca, działki i drogi, bo zapis gry trzyma tylko numer.
- Zmiana, która przesuwa miejsca, dostaje nowy numer układu (`LAYOUT` w `gen.ts`). Zapis pamięta układ, z którym grę założono, więc stare gałęzie w generatorze zostają: 1 = centra handlowe na obrzeżach, 2 = przy rynku, 3 = 48 miast, 4 = 109 miast, 5 = autostrady, 6 = miasta nad jeziorami. Po zmianie generatora sprawdź, czy starsze układy dają mapę identyczną jak przedtem.
- Nowe rzeczy dochodzą na końcu generatora i bez sięgania do wspólnego losowania. Do losowych szczegółów służy `hash(seed, x, y)`.
- Papiernia, drukarnia i fabryka sportowa stają po wszystkich działkach (`outside`), a księgarnia, zabawki, sport, restauracja i hotel na samym końcu, w kwadratach z czterech małych działek. Zakłady spożywcze i hale budowlane (`LATER`) stają po fabryce sportowej, a sklepy budowlane po hotelach. Hodowla, ubojnie, zakłady mięsne, włókiennicze i odzieżowe (`HERDS`) stają po nich, a sklepy mięsne (jedno pole) i odzieżowe na końcu listy sklepów. Dawne zapisy dostają je jako wolne punkty.
- Nowe pola albo budynki dopisuj tak, żeby stare miejsca zachowały nazwy (`id`) i położenie.

## Miasta

- Rodzaje i ich zabudowa są w `catalog.ts`. Rodzaj zmienia wydajność zakładów i popyt (`CITY_ROLE` w `config.ts`).
- Obecny świat układa `HUGE_ORDER`: port, stolica, 7 dużych miast (`metro`), 22 średnie, 21 górniczych, rolniczych i leśnych oraz 57 miasteczek (`town`); układ 3 ma `BIG_ORDER`. `BIG_SITES` dodaje im zakłady, a `RURAL` stawia do 500 dalszych na wsi przy szosach.
- Każde miasto ma mieć w zasięgu pierwszego poziomu (`REACH`) farmę, centrum logistyczne i kiosk; pilnuje tego `tests/world.test.ts`.
- Nazwy są losowe, ze wspólnej puli (`POOL`), żeby nie zdradzały, z czego miasto żyje. Podpis mówi tylko o wielkości (`sizeName`), a charakter ma być widać z wyglądu: gra nigdzie nie pisze, że miasto jest na przykład turystyczne.
- Ponad 30 miast leży nad jeziorem wykopanym tuż przy nich (`world/shore.ts`): wszystkie uzdrowiska, ponad połowa dużych i część mniejszych (`CHANCE`). Jezioro jest zawsze od strony widza (+x albo +y), żeby zabudowa go nie zasłaniała. Ostatnia ulica to bulwar, za nim jest promenada, plaża i woda, a molo przedłuża główną ulicę. Pola brzegu mają w `used` kod 11 i nic tam nie staje ani nie przejeżdża.
- Miasto nad wodą rośnie z dwóch środków: rynku i bulwaru.
- Od układu 6 miasta mają działki na atrakcje (`SIGHTS`), a większe także duże działki pod wieżowce. W porcie więcej działek jest przemysłowych.
- Centrum handlowe (`galeria`) stoi w kwartale przy rynku. W stolicy, w porcie i w dużych miastach jest od razu, w miasteczkach nie ma go wcale, a w pozostałych działka jest skwerem, dopóki miasto nie urośnie (`grow`).
- Lokale centrum to osobne punkty (`mall2.1`, `mall2.2`…) z tym samym obrysem i bramą oraz polem `host`. Na mapie rysuje się i klika tylko samo centrum, a widok pomija punkty z `host`.
- Działki mają `rank`: im większy, tym później miasto je zabuduje. Które działki już stoją i gdzie trwa budowa, pilnuje `view/town.ts`.

## Drogi i kolej

- Drogi i tory to maski kierunków na polach (bity: 1 północ, 2 wschód, 4 południe, 8 zachód).
- `route.ts` szuka trasy i zamienia pola na gładki tor jazdy prawym pasem.
- Sąsiednie miasta w dużym świecie łączą dodatkowe szosy na skróty, żeby nie jeździć przez pół kraju.
- Pociągi jeżdżą liniami z `Network.lines` (`sim/network.ts`). W małym świecie każda para miast ma połączenie bezpośrednie, w dużym linii jest około 40 i wagony się przesiadają: `hop(a, b)` mówi, dokąd jechać najpierw, a `Vehicle.halt` pamięta miasto przesiadki.
- Port, lotnisko i każdy zakład mają bramę (`gate`), czyli pole drogi, do którego dojeżdżają ciężarówki. Dla tras droga kończy się na tym polu; `pave` w `view/scene.ts` tylko dorysowuje odnogę do samej działki.

## Autostrady

- Plan, wysokości i łącznice są w `world/highway.ts`. `plan` kładzie dwie osie wzdłuż morza i trzy w jego stronę, zanim staną miasta; większe miasta trzymają się blisko węzłów.
- Oś ma punkty (`Pin`): skrzyżowanie autostrad (koniczyna), węzeł z drogą (ósemka) i koniec przechodzący w zwykłą drogę. Między nimi skręca łagodnie (`lateral`).
- Pas autostrady i węzły zajmują pola w `used` (kody od 7 w `gen.ts`). Drogi i tory przecinają pas tylko na wprost, a przez sam węzeł przechodzi jedynie droga, z którą się łączy.
- `raise` działa na końcu generatora, gdy leżą już wszystkie drogi: podnosi jezdnię nad każdą drogą, torem i wodą.
- `Highway.hops` to gotowe przejazdy z każdego wjazdu do każdego zjazdu. Szukanie trasy (`drive`) bierze je jako skróty tańsze o `WAY_SPEED`, więc ciężarówki same wybierają autostradę, gdy się opłaca.
