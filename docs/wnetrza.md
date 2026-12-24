# Wnętrza i farma z bliska

Do każdego własnego punktu można wejść. Sklepy i zakłady to sala z dwiema ścianami, farma to podwórze i pola na zewnątrz.

## Układ sali

- Pole wnętrza ma 1 m, a tylny narożnik to (0, 0). Drzwi wejściowe są w lewej ścianie, drzwi zaplecza w tylnej.
- Startowe układy są ręcznie ułożone w `PLANS` (`sim/room.ts`): lista `[rodzaj, x, y, obrót]`. Wyższy poziom dodaje kolejny odcinek sali.
- Obrót 0 to front w stronę +y, dalej 1 to +x, 2 to −y, 3 to −x.
- Przedmiot działa tylko wtedy, gdy ktoś może do niego dojść (`usable`). Testy pilnują, żeby startowe układy były całe dostępne.

## Rysowanie

- `view/inside.ts` rysuje salę, `view/yard.ts` farmę. Regały mają obrazki pełne, do połowy i puste, zależnie od zapasu w magazynie punktu.
- Nie każdy styl ściany ma każdy rodzaj kawałka. Rysuj ściany przez `wallArt` (`view/art.ts`), które w razie braku bierze zwykłą ścianę albo okno.
- Obrazki są podzielone na grupy (`hall`, `shop`, `cars`, `works`, `farm`), a `view/art.ts` pobiera tylko te, które są potrzebne w danym budynku. Na telefonie oszczędza to pamięć.
- Farma ma trzy kwadratowe pola 12 na 12 m. Każde ma własny zegar prac: orka, wzrost, zbiór.

## Ludzie

- `view/crowd.ts` prowadzi klientów, kasjerów i załogę. Klienci biorą wózki, chodzą po działach i stają w kolejce do kasy, a załoga nosi kartony z zaplecza na regały.
- Liczba klientów wynika z prawdziwej sprzedaży, a liczba załogi z zatrudnienia. Ludzie nie zmieniają stanu gry.
- Arkusz postaci ma osiem kierunków, osiem klatek chodu, postój, cztery klatki pracy i osiem chodu z kartonem.

## Nowy przedmiot

1. Model w `blender/sprites/inside.py` albo `shop.py`, potem render i `pack_inside.py`.
2. Obrazek do okna: `inside.py --icons`, potem `pack_icons.py`.
3. Wpis w `ITEMS` (`sim/room.ts`) i miejsce w `PLANS`.
4. Grupa obrazków w `pack_inside.py`, jeśli nazwa nie pasuje do żadnej istniejącej.
