# Miasto i Fracht (tytuł roboczy)

Gra ekonomiczno-transportowa w duchu Capitalism 2 i Transport Tycoon. Kupujesz farmę, kopalnie, hutę i sklep, wozisz między nimi towar ciężarówkami i pociągami, a w mieście konkurujesz ceną.

![Mapa gry](docs/mapa.webp)

## Uruchomienie gry

```bash
cd game
npm install
npm run dev
```

Testy symulacji: `npm test`. Wersja do wgrania na serwer: `npm run build` (katalog `game/dist`, same pliki statyczne).

`npm run build:link` robi osobną wersję (`game/dist-link`) z modelami zapisanymi jako JSON, bo podgląd gry w Claude nie przyjmuje plików `.glb`.

## Co jest w tej wersji

- Dwa łańcuchy: zboże → chleb oraz węgiel i ruda → stal → narzędzia.
- Furgon, ciężarówka, parowóz i lokomotywa spalinowa z wybieraną trasą.
- Sklep z suwakiem cen, konkurent, który reaguje na Twoje ceny, i eksport po cenach hurtowych.
- Miasto, które rośnie i stawia nowe budynki, gdy jest dobrze zaopatrzone.
- Kredyt, miesięczny bilans, cele i automatyczny zapis w przeglądarce.

## Skąd się bierze świat

Mapa powstaje w Blenderze ze skryptów, bez klikania i bez okna programu. Potrzebny jest Python 3.13:

```bash
python3.13 -m venv .venv && .venv/bin/pip install -r blender/requirements.txt
.venv/bin/python blender/build_world.py     # build/miasto.blend i surowe pliki GLB
cd game && npm run assets && cd ..          # kompresja do game/public/assets
.venv/bin/python blender/render_thumbs.py   # miniatury do interfejsu
.venv/bin/python blender/animate.py         # build/miasto_animacja.blend
.venv/bin/python blender/render_film.py build/klatki   # film, ok. 40 minut na 4 rdzeniach
```

Pliki `.blend` z katalogu `build/` można otworzyć w Blenderze 5.3.

| Miejsce | Co robi |
| --- | --- |
| `blender/layout.py` | plan mapy: drogi, tory, zakłady, budynki; wspólny dla Blendera i gry |
| `blender/build_world.py` | budowa terenu, miasta i zakładów, eksport |
| `game/src/sim/` | ekonomia i transport, bez grafiki; tu są testy i liczby (`config.ts`) |
| `game/src/view/` | scena Three.js, pojazdy, dym |
| `game/src/ui/` | interfejs |

Po zmianie `layout.py` uruchom `build_world.py` i `npm run assets`, bo gra czyta trasy z wygenerowanego `layout.json`.

Autorzy modeli: [assets/CREDITS.md](assets/CREDITS.md).
