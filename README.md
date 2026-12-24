# Miasto i Fracht (tytuł roboczy)

Gra ekonomiczno-transportowa w duchu Capitalism 2 i Transport Tycoon, z widokiem miasta jak w TheoTown. Zakładasz firmę, kupujesz farmy, kopalnie, fabryki i sklepy, wozisz między nimi towar i walczysz o rynek z innymi firmami, które robią to samo.

![Mapa gry](docs/mapa.webp)

![Lotnisko](docs/lotnisko.webp)

![Wnętrze centrum handlowego](docs/wnetrze.webp)

## Uruchomienie gry

```bash
cd game
npm install
npm run dev
```

Testy: `npm test`. Wersja do wgrania na serwer: `npm run build` (katalog `game/dist`, same pliki statyczne).

## Co jest w tej wersji

- Każda nowa gra to inny świat: morze, rzeka, jeziora, lasy, pola i dziesięć miast połączonych drogami i koleją. Ten sam numer świata daje zawsze tę samą mapę.
- Formularz założenia firmy: nazwa, kolor, znak, liczba i siła konkurentów. Potem wybór miejsca na mapie i zakup pierwszej, małej centrali.
- Centrala ma pięć poziomów, od małego biura po wieżowiec na większym terenie. Od poziomu zależy, ile punktów firma może prowadzić, a w mieście z centralą punkty kosztują mniej.
- Do pięciu firm konkurencyjnych. Kupują zakłady i sklepy za własne pieniądze, wożą towar swoimi pojazdami, zmieniają ceny, a czasem bankrutują. Ich punkty można odkupić.
- Budynki każdej firmy mają obrys, szyldy i ciężarówki w jej kolorze oraz etykietę z nazwą działalności.
- Menu firmy: punkty, finanse, ranking konkurencji, udziały w rynku, towary, transport i cele.
- Miasta mają funkcje (stolica, portowe, przemysłowe, górnicze, rolnicze, leśne, uniwersyteckie, uzdrowisko), które zmieniają wydajność zakładów i popyt.
- Trzynaście towarów, między innymi mleko, pieczywo, meble, narzędzia, telewizory z plastiku i blachy oraz samochody, które sprzedają tylko salony.
- Wspólny port i lotnisko. Od ręki port skupuje towary i sprzedaje surowce, a lepsze ceny dają zlecenia eksportu i importu do pięciu krajów.
- Ogólne kontenerowce i samolot towarowy kursują według rozkładu. Własne kontenery obniżają fracht i pływają na statkach w kolorze firmy.
- Ogólne pociągi jeżdżą po stałych liniach i łączą wszystkie miasta. Firmy doczepiają do nich własne wagony w swoim kolorze. Na drogach do wyboru jest pięć pojazdów, od dostawczaka po ciągnik z naczepą.
- Siedem modeli samochodów do zaprojektowania. Każdy ma inną cenę, zużycie blachy i miasta, w których się podoba, a z czasem się starzeje. Sprzedane auta jeżdżą po ulicach w kolorze firmy.
- Małe sklepy, supermarkety, domy handlowe, centra handlowe i salony samochodowe. Klienci wybierają według ceny i wielkości sklepu.
- Miasta rosną razem z centralami i zaopatrzeniem, aż do największej powierzchni: widać wykopy i rusztowania, przybywa ulic, domów, wieżowców, sklepów i centrów handlowych.
- Po ulicach jeżdżą auta, autobusy i tramwaje, chodzą ludzie, a w większych miastach są wejścia do metra.
- Reklama na autobusach, tramwajach, przystankach, wejściach do metra i billboardach. Każde miejsce podnosi przychód sklepów w mieście o 1 do 5%, zależnie od liczby mieszkańców, a umowa trwa 6 miesięcy.
- Do każdego własnego punktu można wejść: widać klientów i załogę przy pracy. W trybie budowy stawia się regały, maszyny i ozdoby, zmienia podłogi i ściany, a osobno ustala liczbę pracowników i pensje. Od tego zależą zapasy, liczba klientów i wydajność.
- Kredyt, miesięczny bilans, cele i automatyczny zapis w przeglądarce.

## Skąd się biorą obrazki

Budynki, pojazdy i ludzie to modele 3D wyrenderowane w Blenderze (Cycles) do obrazków w rzucie izometrycznym, wszystko ze skryptów i bez okna programu. Potrzebny jest Python 3.13:

```bash
python3.13 -m venv .venv && .venv/bin/pip install -r blender/requirements.txt
.venv/bin/python blender/sprites/render_all.py build/obrazki        # budynki i teren, ok. 40 minut na 4 rdzeniach
.venv/bin/python blender/sprites/actors.py build/obrazki/actors     # pojazdy, statki, ludzie
.venv/bin/pip install pillow
.venv/bin/python blender/sprites/pack.py build/obrazki game/public/assets   # atlasy dla gry
```

Wnętrza powstają osobno i gra pobiera je dopiero po wejściu do budynku:

```bash
.venv/bin/python blender/sprites/inside.py build/wnetrza --samples 40
.venv/bin/python blender/sprites/pack_inside.py build/wnetrza game/public/assets
```

Duże obrazki do okien gry (zakłady, pojazdy, wyposażenie i towary) powstają z tych samych modeli z opcją `--icons`:

```bash
for skrypt in render_all actors inside; do .venv/bin/python blender/sprites/$skrypt.py build/ikony --icons --samples 40; done
.venv/bin/python blender/sprites/pack_icons.py build/ikony game/public/assets/icons
```

Pojedynczy budynek: `render_all.py build/obrazki --only tenement1 --force`, a potem `pack.py`.

| Miejsce | Co robi |
| --- | --- |
| `blender/sprites/city.py`, `works.py`, `nature.py` | projekty budynków, zakładów, pól, lasów, dróg i torów |
| `blender/sprites/firms.py` | sklepy, siedziba i nowe fabryki; purpura oznacza miejsca malowane w grze na kolor firmy |
| `blender/sprites/town.py` | centrale, place budowy, billboardy, przystanki, metro i tory tramwajowe |
| `blender/sprites/inside.py` | meble, maszyny, ściany, podłogi i ludzie do wnętrz |
| `blender/sprites/goods.py` | obrazki towarów do okien gry |
| `blender/sprites/rig.py`, `harvester.py` | układanie póz ludzi i krów, czerwony kombajn |
| `blender/sprites/studio.py` | światło, kamera i skala wspólne dla wszystkich obrazków |
| `game/src/world/` | generator świata |
| `game/src/sim/` | ekonomia i transport, bez grafiki; liczby gry są w `config.ts`, decyzje konkurentów w `rivals.ts`, wyposażenie wnętrz w `room.ts`, pociągi w `trains.ts`, handel zagraniczny w `trade.ts` |
| `game/src/view/` | rysowanie mapy (WebGL 2), ruch uliczny, przechodnie, statki, samolot |
| `game/src/ui/` | interfejs |

Autorzy modeli: [assets/CREDITS.md](assets/CREDITS.md).
