# Wnętrza i farma z bliska

Do każdego własnego punktu można wejść. Sklep to sala z dwiema ścianami, zakład to hale: magazynowa i produkcyjna, a farmy ogląda się od zewnątrz.

## Układ sali

- Pole wnętrza ma 1 m, a tylny narożnik to (0, 0). Drzwi wejściowe są w lewej ścianie, drzwi zaplecza w tylnej.
- Startowe układy są ręcznie ułożone w `PLANS` (`sim/room.ts`): lista `[rodzaj, x, y, obrót]`. Wyższy poziom dodaje kolejny odcinek sali.
- Zakłady buduje `works()`: każdy poziom to para hal tej samej szerokości. Z tyłu, do linii `STORE_DEPTH`, jest magazyn z regałami i paletami, z przodu maszyny jednej linii. `hasHalls` mówi, które punkty tak wyglądają. Halę budowlaną składa `market()`: to samo, a z przodu ekspozycje i kasa dla ludzi.
- Sklep ma zaplecze głębokie na `BACK` rzędów za salą: regały, przejście, palety i ściankę działową. `Room.gap` to kolumna przejścia na salę. Położenia w `PLANS` liczy się bez zaplecza, dodaje je `fill`. Zasad ustawiania pilnuje `fits`.
- Salę sklepu składa `shopfloor()`: półki pod całą tylną ścianą (`wall`), niskie stoiska pod oknami (`side`), regały dwustronne co cztery metry (`isles`) i rząd kas bokiem do wyjścia (`till`). Każdy poziom dodaje cztery metry z nową alejką i kasą. Skróty: `superstore`, `unit`, `anchor`, `boutique`. W regale dwustronnym z lewej stoi towar nie wyższy niż z prawej, bo inaczej widać gołe plecy.
- `findPlace` w sklepie najpierw szuka miejsca, które nie zasłania innej półki ani kasy.
- Płyta magazynowa (`slab`) na farmie leży na ziemi i można po niej chodzić. Skrzynie i snopki na niej to prawdziwy zapas farmy.
- Farma mleczna to obora ze stanowiskami udojowymi i karmidłami oraz jedno pastwisko na poziom. Farma hodowlana ma taki sam plac, a zamiast stanowisk udojowych kojce (`pen`), w których stoją zwierzęta z danej linii.
- Obrót 0 to front w stronę +y, dalej 1 to +x, 2 to −y, 3 to −x.
- Przedmiot działa tylko wtedy, gdy ktoś może do niego dojść (`usable`). Testy pilnują, żeby startowe układy były całe dostępne.

## Rysowanie

- `view/inside.ts` rysuje salę, `view/yard.ts` farmę, `view/pasture.ts` pastwiska ze stadami, a `view/lift.ts` prowadzi wózek widłowy między regałami a paletami. Gdy gracz zastawi alejkę, wózka nie ma. Regały mają obrazki pełne, do połowy i puste, zależnie od zapasu w magazynie punktu.
- To, w czym leży towar w magazynie (kartony z rysunkiem, beczki, role papieru, węgiel), wybiera `storeArt` w `view/art.ts`. Każdy regał i paleta pokazuje jeden z towarów, które punkt naprawdę ma (`stored` w `view/inside.ts`). Obrazki są pełne, do połowy i puste.
- Półki sklepu prowadzi `view/shelves.ts`. Każda ma poziom od 0 do 2, a ich suma wynika z zapasu. Klient zdejmuje towar, a obsługa go dokłada, i wtedy na pustej półce może stanąć inny zestaw (`books~b`, `furniture~beds`). Gdy sklep ma meble z projektów, stoją te formy, które są w zapasie.
- Nie każdy styl ściany ma każdy rodzaj kawałka. Rysuj ściany przez `wallArt` (`view/art.ts`), które w razie braku bierze zwykłą ścianę albo okno.
- Obrazki są podzielone na grupy (`hall`, `shop`, `cars`, `works`, `farm`, `cows`, `leisure`, `homes`, `depot`, `service`, `press`, `daily`, `build`, `mall`, `herd`, `meat`, `wear`, `stock`), a `view/art.ts` pobiera tylko te, które są potrzebne w danym budynku. Na telefonie oszczędza to pamięć.
- Farma ma trzy kwadratowe pola 12 na 12 m. Każde ma własny zegar prac: orka, wzrost, zbiór. Ciągnik pola nigdy nie znika: pracuje albo stoi na drodze przy polu. Kombajn przyjeżdża tylko na żniwa. Zbiory z pól nosi `Carrier` w `view/yard.ts`, a `view/crowd.ts` farmy nie dotyczy.

## Ludzie

- `view/crowd.ts` prowadzi klientów, kasjerów i załogę. Klienci biorą wózki, chodzą po działach i stają w kolejce do kasy, a załoga nosi kartony z zaplecza na regały.
- W tłumie ludzie omijają się słabiej, niż idą, a kto przez sekundę nie zbliża się do celu, przeciska się prosto. Pilnuje tego `tests/crowd.test.ts`.
- Bez towaru nikt nie stoi: załoga robi porządki (`chore`), a wózek widłowy wolniej przestawia palety. O przestoju mówi wykrzyknik na mapie i opis w panelu.
- Liczba klientów wynika z prawdziwej sprzedaży, a liczba załogi z zatrudnienia. Ludzie nie zmieniają stanu gry.
- Arkusz postaci ma osiem kierunków, osiem klatek chodu, postój, cztery klatki pracy i osiem chodu z kartonem.

## Nowy przedmiot

1. Model w `blender/sprites/inside.py`, `shop.py`, `leisure.py`, `daily.py`, `herd.py`, `wares.py` albo `store.py` (magazyn i obora), potem render i `pack_inside.py`.
2. Obrazek do okna: `inside.py --icons`, potem `pack_icons.py`.
3. Wpis w `ITEMS` (`sim/room.ts`) i miejsce w `PLANS`.
4. Grupa obrazków w `pack_inside.py`, jeśli nazwa nie pasuje do żadnej istniejącej.

## Pasaż centrum handlowego

- Rysuje go `view/passage.ts`, a dotyk i otwieranie obsługuje `ui/mall.ts` (`hud.mall`). Pasaż ma 44 x 35 m: duży lokal i lokale 2, 3 stoją przy tylnej ścianie, a lokale 4, 5, 6 przy lewej, obrócone o ćwierć (`moved`).
- W kupionym lokalu widać prawdziwą salę i towar z tego sklepu, bez zaplecza, a w wolnym cenę na podłodze. Pobierają się tylko grupy obrazków tych branż, które ktoś tu prowadzi (`groups` w `ui/mall.ts`). Rzeczy, które wystają poza 9 m (duży lokal: 18 m) albo 8 m w głąb, nie są rysowane.
- Pasaż wczytuje własny zestaw obrazków w neutralnym kolorze, bo jeden zestaw ma jeden kolor firmy. Barwy firm są na szyldach i progach. Po wyjściu zestaw jest zwalniany.
- Podłoga, ściany i szyldy to jeden gotowy obraz (`paint`), malowany od nowa tylko po zmianie właściciela, branży albo ustawienia. Meble placu są w `blender/sprites/hall.py`, grupa `mall`.
- Spacerowicze (`Strollers`) dziedziczą po `Crowd` szukanie drogi i chodzenie.
