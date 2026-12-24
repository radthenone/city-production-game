# Zużycie tokenów

Zasady na co dzień są w `CLAUDE.md`. Tu jest pomiar, z którego wynikają.

## Pomiar z 24 grudnia 2026

Wątek budowy gry od 9:40 do 18:55 UTC, Opus 5.6, według cennika API:

| Co | Tokeny | Koszt |
| --- | --- | --- |
| nowa treść w kontekście (zapis do pamięci podręcznej) | 4,34 mln | 34,7 USD |
| odpowiedzi, z tego 0,30 mln to myślenie | 1,28 mln | 25,6 USD |
| ponowne czytanie kontekstu | 104,5 mln | 20,9 USD |

Skąd bierze się nowa treść, na próbce 50 minut (18:51 do 19:42, około 0,9 mln tokenów; podział to szacunek z regresji):

- około 60% to wyniki narzędzi, w większości wypisany kod (reszta to powiadomienia o PR-ach i listy plików);
- około 18% to kod i skrypty pisane przez agenta;
- około 7% to obrazki, po mniej więcej 1500 tokenów każdy;
- reszta to głównie myślenie.

38% wypisanego tekstu było już wcześniej w tej samej próbce, najczęściej przed streszczeniem rozmowy. Rozmowa zapełniała się i była streszczana co 13 do 19 minut.

## Co z tego wynika

- Najwięcej daje czytanie po kawałku: `tools/kod.mjs`.
- Logi testów, budowania i renderów są już krótkie. Filtr wyników poleceń (rtk) nic by tu nie dał.
- Mniejsze zrzuty ekranu dałyby najwyżej kilka procent, a pogorszyłyby ocenę grafiki.
- Blokada narzędzia Read na duże pliki nic by nie dała, bo kod jest czytany poleceniami powłoki.
- Nowy etap planu lepiej zaczynać w nowym wątku: stan pracy jest w `docs/`, a nie w rozmowie.
