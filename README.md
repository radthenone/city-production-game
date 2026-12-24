# Miasto i Fracht (tytuł roboczy)

Gra ekonomiczno-transportowa w duchu Capitalism 2 i Transport Tycoon, z widokiem miasta jak w TheoTown. Zakładasz firmę, kupujesz farmy, kopalnie, fabryki i sklepy, wozisz między nimi towar i walczysz o rynek z innymi firmami, które robią to samo.

![Mapa gry](docs/mapa.webp)

## Uruchomienie gry

```bash
cd game
npm install
npm run dev
```

Testy: `npm test`. Wersja do wgrania na serwer: `npm run build` (katalog `game/dist`, same pliki statyczne).

## Co jest w tej wersji

- Każda nowa gra to inny świat: morze, rzeka, jeziora, lasy, pola i dziesięć miast połączonych drogami i koleją. Ten sam numer świata daje zawsze tę samą mapę.
- Formularz założenia firmy: nazwa, kolor, znak, miasto siedziby, liczba i siła konkurentów.
- Do pięciu firm konkurencyjnych. Kupują zakłady i sklepy za własne pieniądze, wożą towar swoimi pojazdami, zmieniają ceny, a czasem bankrutują. Ich punkty można odkupić.
- Budynki każdej firmy mają obrys, szyldy i ciężarówki w jej kolorze oraz etykietę z nazwą działalności.
- Menu firmy: punkty, finanse, ranking konkurencji, udziały w rynku, towary, transport i cele.
- Miasta mają funkcje (stolica, portowe, przemysłowe, górnicze, rolnicze, leśne, uniwersyteckie, uzdrowisko), które zmieniają wydajność zakładów i popyt.
- Trzynaście towarów, między innymi mleko, pieczywo, meble, narzędzia, telewizory z plastiku i blachy oraz samochody, które sprzedają tylko salony.
- Port skupuje towary na eksport i sprowadza surowce. Pociągi kursują między stacjami miast.
- Małe sklepy, supermarkety, domy handlowe, centra handlowe i salony samochodowe. Klienci wybierają według ceny i wielkości sklepu.
- Miasta gęstnieją od domków po wieżowce, gdy są dobrze zaopatrzone. Po ulicach jeżdżą auta i chodzą ludzie.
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

Pojedynczy budynek: `render_all.py build/obrazki --only tenement1 --force`, a potem `pack.py`.

| Miejsce | Co robi |
| --- | --- |
| `blender/sprites/city.py`, `works.py`, `nature.py` | projekty budynków, zakładów, pól, lasów, dróg i torów |
| `blender/sprites/firms.py` | sklepy, siedziba i nowe fabryki; purpura oznacza miejsca malowane w grze na kolor firmy |
| `blender/sprites/studio.py` | światło, kamera i skala wspólne dla wszystkich obrazków |
| `game/src/world/` | generator świata |
| `game/src/sim/` | ekonomia i transport, bez grafiki; liczby gry są w `config.ts`, decyzje konkurentów w `rivals.ts` |
| `game/src/view/` | rysowanie mapy (WebGL 2), ruch uliczny, przechodnie, statki |
| `game/src/ui/` | interfejs |

Autorzy modeli: [assets/CREDITS.md](assets/CREDITS.md).
