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
- Farmy mają od jednego do trzech kwadratowych pól, a zakłady od jednej do trzech linii, zależnie od poziomu. Każde pole i każda linia może robić co innego.
- Dwanaście towarów na półki, między innymi mleko, pieczywo, meble, zabawki, rowery, chemia, telewizory i sprzęt AGD, oraz samochody, które sprzedają tylko salony. Mleko, ziemniaki i warzywa trzeba najpierw zapakować.
- Wspólny port i lotnisko. Od ręki port skupuje towary i sprzedaje surowce, a lepsze ceny dają zlecenia eksportu i importu do pięciu krajów.
- Ogólne kontenerowce i samolot towarowy kursują według rozkładu. Własne kontenery obniżają fracht i pływają na statkach w kolorze firmy.
- Ogólne pociągi jeżdżą po stałych liniach i łączą wszystkie miasta. Firmy doczepiają do nich własne wagony w swoim kolorze. Na drogach do wyboru jest pięć pojazdów, od dostawczaka po ciągnik z naczepą.
- Siedem modeli samochodów do zaprojektowania. Każdy ma inną cenę, zużycie blachy i miasta, w których się podoba, a z czasem się starzeje. Sprzedane auta jeżdżą po ulicach w kolorze firmy.
- Małe sklepy, supermarkety, domy handlowe, centra handlowe i salony samochodowe. Klienci wybierają według ceny i wielkości sklepu.
- Miasta rosną razem z centralami i zaopatrzeniem, aż do największej powierzchni: widać wykopy i rusztowania, przybywa ulic, domów, wieżowców, sklepów i centrów handlowych.
- Po ulicach jeżdżą auta, autobusy i tramwaje, chodzą ludzie, a w większych miastach są wejścia do metra.
- Reklama na autobusach, tramwajach, przystankach, wejściach do metra i billboardach. Każde miejsce podnosi przychód sklepów w mieście o 1 do 5%, zależnie od liczby mieszkańców, a umowa trwa 6 miesięcy.
- Do każdego własnego punktu można wejść: widać klientów z wózkami, kolejki do kas i załogę, która nosi towar z zaplecza na półki. Gdy towaru brakuje, półki są puste. W trybie budowy stawia się regały, maszyny i ozdoby, zmienia podłogi i ściany, a osobno ustala liczbę pracowników i pensje. Od tego zależą zapasy, liczba klientów i wydajność.
- Kredyt, miesięczny bilans, cele i automatyczny zapis w przeglądarce.

## Dokumentacja

Zasady gry, budowa kodu, grafika i plan prac są w katalogu [docs/](docs/), a spis i najważniejsze reguły w [CLAUDE.md](CLAUDE.md).

Autorzy modeli: [assets/CREDITS.md](assets/CREDITS.md).
