# Zasady gry

Wszystkie liczby są w `game/src/sim/config.ts`. Tu jest opis tego, co z nich wynika i czego nie zmieniać bez decyzji.

## Czas i pieniądze

- Dzień trwa 3 sekundy przy prędkości x1, miesiąc ma 30 dni. Raz w miesiącu jest bilans.
- Punkt i wyposażenie sprzedaje się za 60% ceny. Kredyt do 500 000 zł.
- Gra testowa (wybór „Rodzaj gry” w formularzu) różni się od zwykłej tylko tym, że gracz zaczyna z miliardem złotych (`TEST_MONEY`).

## Firma i centrala

- Najpierw formularz firmy, potem wybór miejsca i zakup małej centrali. Centrala ma pięć poziomów; od poziomu zależy, ile punktów firma może prowadzić.
- Miasto rośnie razem z centralami i zaopatrzeniem, aż do swojej największej powierzchni.

## Punkty: poziomy, pola i linie

- Każdy punkt ma trzy poziomy. Od poziomu zależy zasięg samochodów (`REACH`), a nie liczba odbiorców. Port, lotnisko i pociągi nie mają ograniczenia.
- Farma ma tyle kwadratowych pól, ile wynosi poziom. Na każdym polu rośnie osobna uprawa, a zmiana uprawy kosztuje i trzeba poczekać 25 dni na plony.
- Zakład ma tyle linii, ile wynosi poziom. Każda linia ma własne maszyny i może robić inny produkt (`LINES`). Maszyna pracuje na tej linii, na której odcinku hali stoi. Każdy poziom dokłada halę produkcyjną i magazynową, więc na poziomie 2 są dwie i dwie.
- Farma mleczna ma na każdym poziomie jedno pastwisko i stado oraz kolejną część obory. Tempo zależy od liczby stanowisk udojowych, a karmidła podnoszą zapał.
- Farma jest urządzana na zewnątrz, a nie w hali. Każde pole ma swój ciągnik, którego się nie kupuje. Zbiory czekają przy polu w skrzyniach i snopkach, a potem trafiają na płytę magazynową na podwórzu. Dokupiona płyta powiększa magazyn.

## Centra handlowe

- Centrum nie jest do kupienia. Kupuje się w nim lokale: jeden duży i pięć małych (`MALL_UNITS`), każdy jako osobny sklep.
- Lokal ma branżę (`TRADES`, pole `trade` w stanie punktu). Od niej zależą towary, siła przyciągania i fabryczne wyposażenie. Dom towarowy ze wszystkimi towarami mieści się tylko w dużym lokalu.
- Przed zakupem branżę wybiera się za darmo. Potem zmiana kosztuje ćwierć ceny lokalu, a stary towar idzie na tani skup.

## Towary

- Zboże idzie do młyna, drewno do tartaku i mebli, ruda i węgiel do huty, ropa do zakładów chemicznych.
- Mleko surowe, ziemniaki i warzywa trzeba najpierw zapakować w centrum logistycznym (w kodzie `packer`). Pakuje ono wszystko naraz, bez wyboru linii, a gotowy towar sklepowy z fabryk przyjmuje i rozsyła dalej. Do drugiego centrum nie wozi.
- Zmiana linii albo uprawy zostawia stary towar w magazynie. Auta dowożą resztki, a gracz może je też wyprzedać na miejscu.
- Towar przyjeżdża na zaplecze nawet wtedy, gdy półki nie ma albo jest zastawiona. Sprzedaje się tylko z dostępnej półki.
- Na półki trafia 12 towarów, w tym samochody, które sprzedają tylko salony. Sklep bez towaru ma puste półki i nie sprzedaje.
- Samochodów jest siedem modeli do zaprojektowania. Auta sprzedane przez firmę jeżdżą po mieście w jej kolorze.

## Transport

- Firma ma na własność tylko samochody dostawcze, ciężarówki i ciągniki z naczepą.
- Pociągi, statki i samoloty są ogólne i jeżdżą według rozkładu. Firma dokupuje do pociągu wagon z towarem, a na statek kontener.
- Port i lotnisko są wspólne. Od ręki skupują towary i sprzedają surowce, a lepsze ceny dają zlecenia eksportu i importu do pięciu krajów (`trade.ts`).

### Przydział pojazdu

- Pojazd ma `from`, `to` i `want`. Puste `want` znaczy: w każdym kursie to, czego najbardziej brakuje u odbiorcy (`choose` w `sim.ts`). Import z portu zawsze trzeba nazwać, bo kosztuje.
- Do portu jedzie tylko nadwyżka (ponad połowa magazynu), jeśli ten sam punkt zaopatruje też sklepy albo zakłady.
- Zmiana przydziału nie przenosi auta i nie gubi towaru: kończy ono odcinek, na którym jest (`leg`), i dopiero skręca. „Przekieruj dostawców” (`takeSuppliers`) zmienia odbiorcę wszystkim autom naraz.
- Żaden pojazd nie zmienia odbiorcy sam. Gdy nie ma czego wozić, punkt zgłasza kłopot.

## Kłopoty

- `troubles` (`sim/trouble.ts`) mówi pełnymi zdaniami, co w punkcie nie działa. Mapa i sala pokazują tylko wykrzyknik, a zdania są w panelu.
- Po zaznaczeniu punktu odbiorcy jego towaru w zasięgu mają na mapie kolor firmy (`receivers`).

## Wnętrza i załoga

- Sklepy i farma mają dwoje ludzi na poziomie 1 i jedną osobę więcej z każdym poziomem (`crewOf`). W sklepie to na zmianę kasjer i wykładacz, na farmie jedna osoba nosi zbiory, a każda następna ma swoje pole. W zakładach liczbę ludzi wyznaczają maszyny.
- Każdy sklep i lokal w centrum handlowym (oprócz salonu samochodowego) ma zaplecze. Regały i palety stoją tylko tam, a półki, kasy i wystrój tylko na sali.
- Wyposażenie daje pojemność półek, liczbę klientów, wydajność albo urok. Od liczby pracowników i pensji zależy wydajność.
- Zmiana ścian i podłogi ma najpierw podgląd. Płaci się dopiero po zatwierdzeniu.

## Reklama

- Autobusy, tramwaje, przystanki, wejścia do metra i billboardy. Każde miejsce podnosi przychód sklepów w mieście o 1 do 5%, zależnie od ludności. Umowa trwa 6 miesięcy.

## Konkurenci

- Do pięciu firm. Kupują, wożą, sprzedają i bankrutują według tych samych zasad co gracz (`rivals.ts`). Ich punkty można odkupić.
