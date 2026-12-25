# Grafika

Wszystkie budynki, pojazdy, ludzie i wnętrza to modele 3D wyrenderowane w Blenderze (Cycles, sam procesor) do obrazków w rzucie izometrycznym. Gra nie rysuje modeli 3D, tylko te obrazki, a kamera się nie obraca. Szczegóły samych wnętrz: [wnetrza.md](wnetrza.md).

## Jak zrobić obrazki

Wszystko powstaje ze skryptów, bez okna programu. Potrzebny jest Python 3.13:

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

Wszystkie trzy skrypty pakujące mają opcję `--add`: katalog zawiera wtedy tylko nowe obrazki, a reszta atlasu zostaje bez zmian. Nie trzeba więc renderować wszystkiego od nowa. W `pack_inside.py` pakowane od nowa są całe grupy, które są w katalogu, więc grupa musi być kompletna.

## Skrypty

| Miejsce | Co robi |
| --- | --- |
| `blender/sprites/city.py`, `works.py`, `nature.py` | projekty budynków, zakładów, pól, lasów, dróg i torów |
| `blender/sprites/firms.py` | sklepy, siedziba i nowe fabryki; purpura oznacza miejsca malowane w grze na kolor firmy |
| `blender/sprites/town.py` | centrale, place budowy, billboardy, przystanki, metro i tory tramwajowe |
| `blender/sprites/inside.py` | maszyny, ściany, podłogi, farma i ludzie do wnętrz; `shop.py` to regały sklepów i salonu, `store.py` magazyn zakładu, karmidło i wózek widłowy; `leisure.py` półki księgarni i sklepu sportowego, zestawy mebli, kuchnia i hotel; `wares.py` regały i palety osobne dla każdego towaru |
| `blender/sprites/daily.py` | półki z chipsami, napojami, słodyczami i kosmetykami, ekspozycje hali budowlanej, linia spożywcza i piec tunelowy |
| `blender/sprites/herd.py` | kojce, maści zwierząt (`COATS`), lady z mięsem, ubrania, buty, krosno, szwalnia, wędzarnia |
| `blender/sprites/trades.py` | farma hodowlana, ubojnia, zakład mięsny, włókienniczy i odzieżowy, sklep mięsny i odzieżowy na mapę |
| `blender/sprites/sights.py` | atrakcje miast (kino, teatr, muzeum, opera, zamek, wesołe miasteczko, aquapark, hotel, rynek, place), promenada, plaża, molo, przystań, kąpiący się i łódki |
| `blender/sprites/stores.py` | zakład spożywczy, hala i sklep budowlany na mapę |
| `blender/sprites/goods.py` | obrazki towarów do okien gry |
| `blender/sprites/rig.py`, `harvester.py` | układanie póz ludzi i zwierząt, czerwony kombajn |
| `blender/sprites/studio.py` | światło, kamera i skala wspólne dla wszystkich obrazków |
| `blender/sprites/actors.py` | pojazdy, statki, samolot, ludzie i zwierzęta: jeden arkusz na postać, wiele kierunków |
| `blender/sprites/pack.py`, `pack_inside.py`, `pack_icons.py` | składanie obrazków w atlasy i pliki WebP dla gry |

## Umowy, na których stoi rysowanie

- Pole mapy ma 12 m i na ekranie 192 na 96 px przy powiększeniu 1. Metr w górę to 9,798 px.
- W skryptach lokalne x idzie w prawo w dół ekranu, a y w głąb działki. Budynek ma dwa ustawienia: `nazwa_0` i `nazwa_1`.
- Purpura `#e000e0` w modelu to miejsce, które gra maluje na kolor firmy.
- Na mapie duży budynek jest cięty na pionowe paski, żeby pojazdy chowały się za nim we właściwej kolejności (`Scene.block`).
- Kierunek postaci i pojazdów: 0 to +x, dalej rośnie ku +y.
- Postaci mają szkielety, a pozy układa `rig.py`.

## Port, lotnisko i stacje przy pracy

- Obrazek portu nie ma suwnic. Każda to trzy osobne obrazki (`craneb`, `cranef`, `cranet`), bo tiry jeżdżą między nogami, a statek stoi pod wysięgnikiem.
- Stanowiska, rampy i pasy ciężarówek w `works.py` muszą się zgadzać z liczbami w `view/freight.ts` i `view/cranes.ts` (metry na działce). Zmiana jednego wymaga zmiany drugiego.
- Hangary (`dockbay`) i bramki na stacji (`gatebay`) to osobne obrazki, bo gra maluje je na kolor firmy, która ma tu towar: zlecenie, własny pojazd albo wagon (`lease` w `freight.ts`). Wolne są szare. Port z frontem w prawo ma jeden hangar w obrazku, bo przed jego rampą stoją kontenery.
- Obce ciężarówki dojeżdżają i odjeżdżają kawałkiem prawdziwej drogi (`approach.ts`). Własna po wyjeździe włącza się od razu w swoją trasę.
- Tir na działce o szerokości 2 pól nie ma gdzie zawrócić, więc wjeżdża przodem i cofa na drogę (`astern` w `lots.ts`).
- Aut i przechodniów jest tyle, ile dróg widać na ekranie, ważonych odległością od rynku i wielkością miasta (`traffic` w `ambient.ts`).
- Zakłady, supermarket, salon i centrum handlowe mają wjazd od frontu: `driveway(g, w, lane)` z `kit.py` rysuje bramę i pas postojowy, a `LANES` w `view/lanes.ts` trzyma tę samą odległość pasa od drogi. Pas zostaje pusty, a przed nim nie stawiaj nic wysokiego, bo ciężarówki rysują się nad budynkiem. Brama działek o parzystej szerokości wypada gdzie indziej w obu obrotach (`gate_x`, `g.turn`).

## Miasta nad wodą i atrakcje

- Co stoi na brzegu, układa `quays` w `view/shore.ts`: promenada przy bulwarze, parasole na piasku, molo na przedłużeniu głównej ulicy, przystań i latarnia. Każdy kawałek ma `grow`, więc przybywa ich razem z miastem.
- Obrazki plaży, kąpiących się, mola i przystani nie mają podłoża: piasek i wodę rysuje shader terenu. Piasek szerokiej plaży idzie trzecim kanałem tekstury mapy (`sandy`).
- Łódki (`sailors`) krążą po każdym jeziorze, także w dawnych światach. Ich położenie i spacerowiczów (`strollers`) wynika z zegara, więc te poza ekranem nic nie kosztują.
- Atrakcje rozdziela `sights` w `view/scene.ts` według rodzaju miasta (`ATTRACTIONS`). W obecnym układzie mają własne działki (`use: 'sight'`), w dawnych zajmują co najwyżej co trzecią dużą działkę. Skwery na pojedynczych polach to `SQUARES`.

## Modele

Gotowe modele pochodzą z biblioteki Polyfork (CC BY 4.0), z paczek npm `pengcut-models-1` do `pengcut-models-10`. Leżą w `assets/models/`. Każdy użyty model trzeba dopisać do `assets/CREDITS.md`, a nieużywanych nie trzymamy w repo. Proste bryły (hale, regały, suwnice) układa się ze skryptu klasą `Mesh` z `kit.py`.

## Autostrady

- Autostrady nie są obrazkami: `view/deck.ts` układa z nich siatkę trójkątów, a jezdnię, pasy, beton i skarpy maluje shader `DECK_FS` w `gl.ts`. Dzięki temu mogą skręcać pod dowolnym kątem i wznosić się nad drogami.
- Kolejność: teren i drogi, jezdnie na nasypach (`base`), pojazdy pod mostami (`scene.under`), mosty (`top`), a potem wszystkie obiekty. `Scene.frame` sam odkłada do `under` pojazd jadący dużo niżej niż most, który zasłania jego pole (`covers`).
- Położenie pojazdu (`Pose`) ma na autostradzie wysokość `z` w metrach.
- Światło ścian i skarp oraz kierunek cienia są takie jak w `studio.py`.
