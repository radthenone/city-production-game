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

- Zakłady przemysłowe rosną do poziomu 6, a farmy, sklepy, restauracje i hotele do 3 (`topLevel`). Od poziomu zależy zasięg samochodów (`REACH`), a nie liczba odbiorców. Zasięg kończy się na poziomie 3, wyższe dają już tylko wydajność. Port, lotnisko i pociągi nie mają ograniczenia.
- Farma ma tyle kwadratowych pól, ile wynosi poziom. Na każdym polu rośnie osobna uprawa, a zmiana uprawy kosztuje i trzeba poczekać 25 dni na plony.
- Zakład ma tyle linii, ile wynosi poziom. Każda linia ma własne maszyny i może robić inny produkt (`LINES`). Maszyna pracuje na tej linii, na której odcinku hali stoi. Każdy poziom dokłada halę produkcyjną i magazynową, więc na poziomie 2 są dwie i dwie.
- Farma mleczna ma na każdym poziomie jedno pastwisko i stado oraz kolejną część obory. Tempo zależy od liczby stanowisk udojowych, a karmidła podnoszą zapał.
- Farma hodowlana (`ranch`) działa tak samo, ale każda linia to osobne stado: świnie, bydło albo owce. Wolne farmy mają różne stada (`wild` w `sim.ts`). Wymiana stada kosztuje i trzeba poczekać, aż młode dorosną, tak jak przy zmianie uprawy.
- Farma jest urządzana na zewnątrz, a nie w hali. Każde pole ma swój ciągnik, którego się nie kupuje. Zbiory czekają przy polu w skrzyniach i snopkach, a potem trafiają na płytę magazynową na podwórzu. Dokupiona płyta powiększa magazyn.

## Centra handlowe

- Centrum nie jest do kupienia. Kupuje się w nim lokale: jeden duży i pięć małych (`MALL_UNITS`), każdy jako osobny sklep.
- Lokal ma branżę (`TRADES`, pole `trade` w stanie punktu). Od niej zależą towary, siła przyciągania i fabryczne wyposażenie. Dom towarowy ze wszystkimi towarami mieści się tylko w dużym lokalu.
- Przed zakupem branżę wybiera się za darmo. Potem zmiana kosztuje ćwierć ceny punktu w nowej branży i dopłatę, gdy jest droższa. Stary towar idzie na tani skup.

## Supermarkety

- Supermarket ma branżę z `MARKETS`: wszystko po trochu (tak zaczyna i takie kupują konkurenci), spożywczy, meblowy, budowlany, odzieżowy albo elektroniczny. Zmienia się tak samo jak w lokalu.
- Specjalizacja przyciąga po swój towar więcej klientów i ma własną cenę, zwykle wyższą.

## Towary

- Zboże idzie do młyna, drewno do tartaku i mebli, ruda i węgiel do huty, ropa do zakładów chemicznych.
- Mleko surowe, ziemniaki i warzywa trzeba najpierw zapakować w centrum logistycznym (w kodzie `packer`). Pakuje ono wszystko naraz, bez wyboru linii, a gotowy towar sklepowy z fabryk przyjmuje i rozsyła dalej. Do drugiego centrum nie wozi.
- Zmiana linii albo uprawy zostawia stary towar w magazynie. Auta dowożą resztki, a gracz może je też wyprzedać na miejscu.
- Towar przyjeżdża na zaplecze nawet wtedy, gdy półki nie ma albo jest zastawiona. Sprzedaje się tylko z dostępnej półki.
- Samochody sprzedają tylko salony. Sklep bez towaru ma puste półki i nie sprzedaje.
- Drewno idzie też do papierni, a papier do drukarni, która robi książki, gry planszowe i artykuły papiernicze. Sprzedaje je księgarnia.
- Zakład spożywczy robi chipsy z ziemniaków, napoje z warzyw i plastiku oraz słodycze ze zboża i mleka prosto z farm, więc pakowanie nie jest potrzebne. Kosmetyki to trzecia linia zakładu chemicznego. Towar idzie do supermarketów, kiosków, sklepów w centrum i drogerii.
- Zwierzęta idą do ubojni, która z linii do wyboru daje mięso albo skóry. Zakład mięsny robi z mięsa wędliny. Mięso i wędliny sprzedaje sklep mięsny, supermarket i lokal „Mięso i wędliny” w centrum, a restauracja ma z mięsa menu z grilla.
- Wełna idzie do zakładu włókienniczego, który robi tkaniny także z plastiku. Z tkanin fabryka odzieży szyje ubrania, a ze skór buty. Sprzedaje je sklep odzieżowy, dom towarowy i lokal „Moda”. Skóry i tkaniny można też sprowadzić z zagranicy.
- Hala budowlana (`buildhall`) robi płytki, deski podłogowe i dachówkę. Ma przepis i jednocześnie `pull`, więc ludzie kupują w niej na miejscu, a reszta jedzie do sklepów budowlanych i portu.
- Fabryka sprzętu sportowego robi hulajnogi, skutery, sprzęt do ćwiczeń, kajaki i namioty. Sprzedaje je sklep sportowy. Sklep z zabawkami ma zabawki, gry i rowery.

## Usługi

- Restauracja sprzedaje posiłki, a hotel noclegi. Są zakładem i sklepem naraz: mają `recipe` i `pull`, zużywają dowieziony towar, a wynik sprzedają na miejscu.
- `SERVICES` w `config.ts` to „towary”, których się nie wozi: nie ma ich w porcie ani w pojazdach (`CARGO`). Co punkt sprzedaje ludziom, mówi `sells`, a co przyjmuje, `accepts`.
- Kuchnie i pralnie dają tempo, a stoliki i pokoje są półkami dla usług.

## Projekty

- Firma projektuje własne modele 13 towarów (`FORMS` w `sim/projects.ts`): formę, jakość, najwyżej dwa dodatki i kolor. Od tego zależą cena, zużycie surowca, tempo linii i to, w jakich miastach model się podoba (`specOf`, `tasteOf`).
- Projekt auta trwa 40 dni, innych towarów 20. Potem wybiera się go na linii (`setModel`). Bez projektu linia robi zwykły towar, a w fabryce aut model `mini`.
- Punkt pamięta, ile czego ma z każdego modelu (`kinds`). Kilka modeli w sklepie daje większy wybór i więcej klientów (`offer`). Po roku model powoli traci zainteresowanie, a odświeżenie je przywraca.
- Auta sprzedane przez firmę jeżdżą po mieście w kolorze projektu.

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
- Billboardy przy autostradach (`way`) działają w najbliższym mieście i są mocniejsze od miejskich.
- Autostradą ciężarówki jadą 1,6 raza szybciej (`WAY_SPEED`).

## Konkurenci

- Do pięciu firm. Kupują, wożą, sprzedają i bankrutują według tych samych zasad co gracz (`rivals.ts`), także projektują modele i prowadzą usługi. Ostatniego sklepu nie sprzedają, gdy brakuje im pieniędzy.

## Licytacje i odkupywanie punktów

Zasady są w `sim/market.ts`, okno w `ui/auction.ts`.

- Punkt konkurenta można kupić od ręki za cenę właściciela (`askingPrice`) albo zaproponować mniej. Właściciel zgadza się, schodzi z ceny albo się obraża. Po trzech próbach nie rozmawia przez 60 dni.
- Licytacja trwa 30 dni, a po każdej ofercie zostaje co najmniej 6 dni na przebicie. Kwotę wpłaca się od razu, a przebity dostaje ją z powrotem. Punktu pod młotkiem nie da się kupić od ręki.
- Konkurenci wystawiają słabe sklepy ze stratą i fabryki, z których nic nie jeździ. Zakład w łańcuchu zawsze ma stratę, bo zarabia sklep, więc strata zakładu nie jest powodem do sprzedaży. Licytują głównie punkty ze swojej branży i nie wydają na to więcej niż część gotówki.
- Gracz też może wystawić swój punkt. Czasem konkurent sam proponuje kupno punktu gracza, a gracz ma 45 dni na odpowiedź.

## Rodzaje gry

- **Samouczek** prowadzi dziesięcioma krokami od farmy mlecznej do dwóch sklepów, rozbudowy i wyboru uprawy (`sim/tutorial.ts`). Krok zalicza stan gry, więc można go zrobić po swojemu. Zaczyna się z miliardem złotych, a po zakończeniu gra toczy się dalej.
- **Zwykła** zaczyna się z normalną gotówką, a **Testowa** z miliardem złotych i bez podpowiedzi. Konkurenci zawsze mają zwykłą gotówkę.
