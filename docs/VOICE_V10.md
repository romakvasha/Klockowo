# Каталог реплік для голосу V10 (pl + uk)

Етап V10a, 2026-12-23. Що саме гра може сказати, скільки з цього записано, як часто це чує дитина і де фразу можна різати так, щоб вона не звучала склеєно.
Усі числа порахував код, а не оцінка «на око»: `node tools/voice/catalog.mjs --lang pl` (або `uk`) друкує ті самі таблиці. Кредитів це не витрачає.

## Головне
| | Польська | Українська |
|---|--:|--:|
| Різних речень, які гра взагалі може сказати | 25 297 | 23 110 |
| З них без запису | 22 549 | 21 478 |
| **Фраз, які дитина справді чує браузерним голосом** | **4,2 %** | **23,7 %** |

- **Польська:** усі сталі репліки записані. Браузер озвучує лише речення з числами й предметами, яких немає серед записів.
- **Українська:** найбільша діра — 62 сталі репліки («Хто сьогодні грає?», «Лапки вгору, лічимо!», «Місію виконано!», вступи до світів) і 26 запрошень місії («Метелики чекають на тебе!»). Разом це 1 690 символів, а дають вони 17 з 23,7 %.
- **Записати все підряд неможливо і не треба:** самі лише історії «Na obrazku widać…» — 11 388 речень, а чує їх дитина у 0,15 % випадків.

## Як пораховано
1. **Точний перелік** (`src/dev/voice/domain.ts`): не випадкова вибірка, а повний перебір — кожне завдання програми × 7 світів, де його можуть грати (повторення беруть предмети світу, у якому стоять) × кроки складності −2…2 × «інша гра» на найлегшому кроці × усі числа, предмети й тваринки. Плюс усі екрани.
2. **Як часто чутно** (`src/dev/voice/journey.ts`): модель — 24 «дитини» проходять усю програму справжньою логікою гри (черга повторень, адаптація, помилки, «Pomóż mi», «разом»), 88 000 фраз.
3. **Звірка.** Жодна з 88 000 фраз моделі не вийшла за межі переліку (тест `domain.test.ts`). Випадкова вибірка `dump.mjs --seeds 6000` дала 46 «зайвих» речень на мову — усі з демонстрацій «Kto ma więcej…?» для предметів, яких у таких рівнях немає; у грі вони не звучать.

**Що знайшлось нового.** Старий інвентар не бачив повторень у чужому світі: завдання «Policz i dotknij» зі світу 1, поставлене на повторення у світі 3–7, каже «Policz rybki… Ile jest rybek?» — 16 предметів × 2 речення не записані в обох мовах. Це інструкції, тому їх добре чутно.

## Шаблони
Стовпець «Чує дитина» — частка від усіх почутих речень (польською; українською майже така сама). «Без запису» — скільки з цього зараз каже браузер.

| Шаблон | Приклад (pl) | Слоти (точний домен) | Речень pl / uk | Без запису pl / uk | Чує дитина, % | З них без запису, % pl / uk | Де можна різати |
|---|---|---|--:|--:|--:|--:|---|
| `fixed` | Brawo! | без слотів | 94 / 96 | 0 / 62 | 44,37 | 0,000 / 15,400 | ціле |
| `number` | pięć | 0–100 | 101 / 101 | 0 / 0 | 23,88 | 0,000 / 0,000 | ціле |
| `addSentence` | Trzy dodać dwa równa się pięć. | усі пари до 20 + великі: десятки, +10, одиниці, через десяток | 956 / 956 | 724 / 852 | 3,54 | 0,667 / 1,175 | pl: перед «równa się»; uk: перед «— це» |
| `pairSum` | Siedem i trzy to dziesięć. | усі пари 0–20 | 198 / 198 | 51 / 136 | 2,64 | 0,069 / 0,311 | uk: перед «— це»; pl — ні (коротка) |
| `thereIs` | Są trzy biedronki! | 28 предметів × 1–24 | 608 / 608 | 477 / 527 | 2,17 | 0,276 / 0,698 | ні |
| `countAsk` | Ile jest biedronek? | 28 предметів (+ «Ile jest razem?») | 29 / 28 | 16 / 16 | 1,92 | 0,237 / 0,241 | ціле |
| `missionLine` | Motyle czekają na ciebie! | 26 предметів | 26 / 26 | 0 / 26 | 1,88 | 0,000 / 1,915 | ціле |
| `countTouch` | Policz biedronki. | 28 предметів | 28 / — | 16 / — | 1,77 | 0,237 / — | ціле |
| `twoGroups` | Trzy jabłka i dwa jabłka. | 28 предметів × пари до 20 | 5 080 / 5 080 | 4 664 / 4 895 | 1,67 | 0,275 / 0,538 | **між двома групами** |
| `placeValue` | Cztery dziesiątki i siedem jedności to czterdzieści siedem. | 1–100 | 100 / 100 | 0 / 13 | 1,16 | 0,000 / 0,046 | uk: перед «— це» |
| `rocketStart` | Rakieta jest na liczbie dwadzieścia. | 11–98 | 88 / 88 | 0 / 4 | 0,99 | 0,000 / 0,025 | ні |
| `rocketBy` | Leci o dziesięć dalej. | 17 чисел (1–80) | 17 / 17 | 0 / 0 | 0,99 | 0,000 / 0,000 | ні |
| `whoHas` | Kto ma więcej jabłek? | 4 їжі × більше/менше | 9 / 9 | 0 / 1 | 0,97 | 0,000 / 0,020 | ціле |
| `feedAnimal` | Daj misiowi pięć jabłek. | 8 тваринок × 4 їжі × 1–59 | 1 760 / 1 760 | 1 470 / 1 569 | 0,90 | 0,152 / 0,315 | після «Daj misiowi» — лише якщо проба звучатиме добре |
| `quantity` | Pięć jabłek. | 4 їжі × 1–59 | 220 / 220 | 164 / 180 | 0,88 | 0,108 / 0,121 | ні: розрив «число — предмет» і є «робот» |
| `compareAnswer` | Miś ma więcej jabłek. | 8 тваринок × 4 їжі × більше/менше | 65 / 65 | 0 / 1 | 0,86 | 0,000 / 0,020 | ціле |
| `howManyTogether` | Ile jest jagód razem? | 28 предметів | 28 / 28 | 19 / 19 | 0,71 | 0,029 / 0,029 | ціле |
| `storySetup` | W stawie pływają dwie rybki. | 4 сцени × 1–98 | 392 / 392 | 279 / 381 | 0,66 | 0,212 / 0,556 | ні (наголос тече до предмета) |
| `storyArrival` | Przypływają jeszcze trzy. | 4 сцени × 25 чисел (1–70) | 100 / 100 | 46 / 87 | 0,66 | 0,036 / 0,468 | ні |
| `storyQuestion` | Ile rybek jest teraz w stawie? | 4 сцени | 4 / 4 | 0 / 2 | 0,66 | 0,000 / 0,352 | ціле |
| `numberList` | Trzy, dwa, jeden… | будь-які числа 0–100 (2–4 підряд) | 25 / 25 | 12 / 19 | 0,63 | 0,338 / 0,494 | **після кожної коми** |
| `houseQuestion` | Osiem to trzy i ile? | ціле 3–20 × частина | 189 / 189 | 5 / 62 | 0,60 | 0,005 / 0,079 | ні |
| `neighborAnswer` | Trzydzieści cztery, o dziesięć więcej to czterdzieści cztery. | 1–100, ±1 і ±10 | 377 / 377 | 259 / 368 | 0,59 | 0,211 / 0,562 | **після коми** |
| `neighborBase` | Tu jest liczba trzydzieści cztery. | 1–100 | 100 / 100 | 3 / 10 | 0,59 | 0,002 / 0,009 | ні |
| `neighborAsk` | Która liczba jest o dziesięć większa? | 4 варіанти | 4 / 4 | 0 / 0 | 0,59 | 0,000 / 0,000 | ціле |
| `startFrom` | Zacznij od trzech i licz dalej. | 1–98 | 98 / 98 | 7 / 34 | 0,56 | 0,004 / 0,022 | ні |
| `sumQuestion` | Ile to jest trzy dodać dwa? | 1–9 + 1–9 | 67 / 67 | 12 / 25 | 0,50 | 0,001 / 0,035 | ні |
| `bridgeRest` | I jeszcze trzy — trzynaście. | 1–8 → 11–18 | 8 / 8 | 0 / 0 | 0,46 | 0,000 / 0,000 | перед тире |
| `frogStart` | Żabka jest na liczbie cztery. | 0–16 | 14 / 14 | 0 / 0 | 0,31 | 0,000 / 0,000 | ні |
| `frogBy` | Skacze trzy razy. | 1–6 | 6 / 6 | 0 / 0 | 0,31 | 0,000 / 0,000 | ні |
| `buildNumber` | Zbuduj liczbę czterdzieści siedem. | 11–99 | 89 / 89 | 1 / 7 | 0,31 | 0,002 / 0,014 | ні |
| `packInstruction` | Zapakuj jagody po dziesięć. | 28 предметів | 28 / 28 | 24 / 24 | 0,30 | 0,043 / 0,044 | ціле |
| `howManyMissing` | Ile brakuje do dziesięciu? | лише 10 | 1 / 1 | 0 / 0 | 0,27 | 0,000 / 0,000 | ціле |
| `findNumber` | Znajdź liczbę czterdzieści siedem. | 1–100 | 100 / 100 | 32 / 50 | 0,23 | 0,028 / 0,045 | ні |
| `storyCombine` | Na obrazku widać pięć rybek i jedną łódkę. | 12 пар предметів × 949 пар чисел | 11 388 / 11 388 | 11 388 / 11 388 | 0,15 | 0,150 / 0,153 | **між двома групами** |
| `paintDigit` | Pomaluj liczby z piątką na końcu. | 10 цифр | 10 / 10 | 0 / 0 | 0,14 | 0,000 / 0,000 | ціле |
| `allWithDigit` | Wszystkie liczby z piątką na końcu. | 10 цифр | 10 / 10 | 0 / 0 | 0,11 | 0,000 / 0,000 | ціле |
| `animalHas` | Miś ma pięć marchewek. | 8 тваринок × (pl: 4 їжі ×) 1–99 | 2 848 / 720 | 2 848 / 720 | 0,05 | 0,054 / 0,055 | після «Miś ma» — лише якщо проба добра |
| `animalHasNone` | Lisek nie ma jabłek. | 8 тваринок × 4 їжі | 32 / — | 32 / — | 0,00 | 0,000 / — | ні |

## Де звучить
| Шаблон | Українською | Де звучить |
|---|---|---|
| `fixed` | Браво! | похвала: policzIDotknij, nakarmZwierzaka, blysk, cyfraIObrazek, ktoMaWiecej, zgubionyWagonik, autobusDziesiatka, ileRazem, historyjki, skokiZabki, domekLiczb, zrobDziesiatke, paczkiPoDziesiec, tajemniczaTablica · інструкція: blysk, autobusDziesiatka, ileRazem, policzIDotknij, cyfraIObrazek, zgubionyWagonik, ktoMaWiecej, historyjki, skokiZabki, zrobDziesiatke, tajemniczaTablica · дотик: ktoMaWiecej · підказка: cyfraIObrazek, zgubionyWagonik, skokiZabki, autobusDziesiatka, zrobDziesiatke · разом: cyfraIObrazek, ktoMaWiecej · екрани: Start, Wprowadzenie, Gra — відгук, Koniec poziomu, Ścieżka świata, Sesja, Błąd, Gra — похвала, Wybór pieska, Plac Zabaw, Kto ma więcej? — кнопка, Start — мова, Naklejki, Wprowadzenie — показ |
| `number` | п'ять | підказка: zgubionyWagonik, policzIDotknij, nakarmZwierzaka, cyfraIObrazek, autobusDziesiatka, ileRazem, historyjki, skokiZabki, domekLiczb, zrobDziesiatke, tajemniczaTablica, paczkiPoDziesiec · разом: zgubionyWagonik, policzIDotknij, nakarmZwierzaka, cyfraIObrazek, autobusDziesiatka, skokiZabki, domekLiczb, zrobDziesiatke, tajemniczaTablica, ileRazem, historyjki, paczkiPoDziesiec, blysk · похвала: blysk, zgubionyWagonik, tajemniczaTablica · екрани: лічба, плитки, Plac Zabaw, Wprowadzenie — показ |
| `addSentence` | Три додати два — це п'ять. | похвала: ileRazem, historyjki, skokiZabki · разом: ileRazem, historyjki, skokiZabki · екрани: Wprowadzenie — показ |
| `pairSum` | Сім і три — це десять. | похвала: autobusDziesiatka, domekLiczb, zrobDziesiatke, blysk, skokiZabki · разом: autobusDziesiatka, domekLiczb, zrobDziesiatke, blysk, skokiZabki · підказка: zrobDziesiatke · екрани: Wprowadzenie — показ |
| `thereIs` | Тут три сонечка! | похвала: policzIDotknij · разом: policzIDotknij · екрани: Wprowadzenie — показ |
| `countAsk` | Скільки тут сонечок? | інструкція: policzIDotknij, historyjki |
| `missionLine` | Метелики чекають на тебе! | екрани: Wprowadzenie |
| `countTouch` | (одне речення з countAsk) | інструкція: policzIDotknij |
| `twoGroups` | Три яблука й два яблука. | інструкція: ileRazem · екрани: Wprowadzenie — показ |
| `placeValue` | Чотири десятки й сім одиниць — це сорок сім. | похвала: paczkiPoDziesiec · підказка: paczkiPoDziesiec, tajemniczaTablica, nakarmZwierzaka · разом: paczkiPoDziesiec, tajemniczaTablica |
| `rocketStart` | Ракета на числі двадцять. | інструкція: skokiZabki · підказка: skokiZabki |
| `rocketBy` | Вона летить на десять далі. | інструкція: skokiZabki · підказка: skokiZabki |
| `whoHas` | У кого більше яблук? | інструкція: ktoMaWiecej · екрани: Wprowadzenie — показ |
| `feedAnimal` | Дай ведмедикові п'ять яблук. | інструкція: nakarmZwierzaka · підказка: nakarmZwierzaka |
| `quantity` | П'ять яблук. | похвала: nakarmZwierzaka · разом: nakarmZwierzaka |
| `compareAnswer` | Ведмедик має більше яблук. | похвала: ktoMaWiecej · разом: ktoMaWiecej · екрани: Wprowadzenie — показ |
| `howManyTogether` | Скільки ягідок разом? | інструкція: paczkiPoDziesiec |
| `storySetup` | У ставку плавають дві рибки. | інструкція: historyjki |
| `storyArrival` | Припливають ще три. | інструкція: historyjki |
| `storyQuestion` | Скільки рибок тепер у ставку? | інструкція: historyjki |
| `numberList` | Три, два, один… | похвала: cyfraIObrazek · екрани: Ścieżka świata |
| `houseQuestion` | Вісім — це три й скільки? | інструкція: domekLiczb · підказка: domekLiczb |
| `neighborAnswer` | Тридцять чотири, на десять більше — це сорок чотири. | похвала: tajemniczaTablica · разом: tajemniczaTablica |
| `neighborBase` | Ось число тридцять чотири. | інструкція: tajemniczaTablica |
| `neighborAsk` | Яке число на десять більше? | інструкція: tajemniczaTablica |
| `startFrom` | Почни з трьох і лічи далі. | підказка: ileRazem, historyjki, domekLiczb · разом: ileRazem, historyjki |
| `sumQuestion` | Скільки буде три додати два? | інструкція: ileRazem, zrobDziesiatke |
| `bridgeRest` | І ще три — тринадцять. | похвала: zrobDziesiatke · разом: zrobDziesiatke |
| `frogStart` | Жабка на числі чотири. | інструкція: skokiZabki · підказка: skokiZabki |
| `frogBy` | Вона стрибає три рази. | інструкція: skokiZabki · підказка: skokiZabki |
| `buildNumber` | Склади число сорок сім. | інструкція: paczkiPoDziesiec |
| `packInstruction` | Запакуй ягідки по десять. | інструкція: paczkiPoDziesiec |
| `howManyMissing` | Скільки бракує до десяти? | інструкція: zrobDziesiatke |
| `findNumber` | Знайди число сорок сім. | інструкція: tajemniczaTablica · підказка: tajemniczaTablica |
| `storyCombine` | На малюнку п'ять рибок і один човник. | інструкція: historyjki |
| `paintDigit` | Розфарбуй числа, які закінчуються на п'ять. | інструкція: tajemniczaTablica · підказка: tajemniczaTablica |
| `allWithDigit` | Усі числа, які закінчуються на п'ять. | похвала: tajemniczaTablica |
| `animalHas` | Ведмедик має п'ять. | підказка: ktoMaWiecej |
| `animalHasNone` | — | підказка: ktoMaWiecej |

## Правила різання
- **Можна** там, де людина й сама робить паузу: після коми в лічбі, між двома групами предметів, після «…, o dziesięć więcej to», перед «równa się» / «— це».
- **Не можна** між числом і предметом («trzy | jabłka»), між прийменником і числом («od | trzech»), усередині дієслівної групи («pływają | dwie rybki»). Саме такі шви й звучали як робот.
- Шматок записується з контекстом усього речення (`previous_text` / `next_text` — за контекст ElevenLabs грошей не бере), щоб інтонація не «падала» посередині.
- Які з дозволених місць справді звучать добре, вирішує власник на слух (V10c).

## Чим озвучити без нових записів
Числа 0–100 записані обома мовами, тож жодне завдання не мусить мовчати чи говорити браузером. Порядок для кожного незаписаного речення:
1. те саме іншими словами, якщо таке записано («Trzy dodać dwa równa się pięć» ↔ «Trzy i dwa to pięć»);
2. коротше, але цілим записаним реченням («Miś ma pięć marchewek» → «Pięć marchewek»);
3. саме число чи два числа — предмети при цьому дитина бачить на екрані.

Так польська обходиться без браузера зовсім. Українській для цього бракує сталих реплік: їх замінити нічим, треба записати (V10j).

## Кошторис (V10b)
Порахувано точно, з повного переліку: `node tools/voice/units.mjs --lang pl` (або `uk`); `--list whole` друкує самі речення пакета. Ціна — 0,43 кредиту за символ (виміряно у V9f).
Стовпці з відсотками — як звучатиме почуте **після** цього пакета (попередні вже записані). «Нічим» — те, що зараз мусить казати браузер.

**Польська**

| Пакет (додаються по черзі) | Записів | Символів | Кредитів, разом | Цілим, % | Іншими словами, % | Шматками, % | Коротше, % | Нічим, % |
|---|--:|--:|--:|--:|--:|--:|--:|--:|
| Зараз | 0 | 0 | 0 | 96,86 | 0,93 | 0,00 | 2,21 | 0,00 |
| `whole` — Сталі й короткі репліки цілими реченнями | 232 | 6 923 | 2 977 → 2 977 | 97,56 | 0,40 | 0,00 | 2,04 | 0,00 |
| `things` — Предмети з числом 1–20 («Pięć rybek.») | 520 | 9 015 | 3 876 → 6 853 | 97,60 | 1,05 | 0,00 | 1,35 | 0,00 |
| `cuts` — Шматки з паузою («…dodać pięć», «…równa się dziewięć», «Daj misiowi…») | 145 | 3 361 | 1 445 → 8 299 | 97,60 | 1,05 | 0,93 | 0,42 | 0,00 |
| `sums20` — Приклади до 20 цілими реченнями | 92 | 4 008 | 1 723 → 10 022 | 97,65 | 1,00 | 0,93 | 0,42 | 0,00 |
| `stories` — Історії: «W stawie pływa…» цілими реченнями | 279 | 11 930 | 5 130 → 15 152 | 97,86 | 1,00 | 0,93 | 0,21 | 0,00 |
| `answers` — «…, o dziesięć więcej to…» цілими реченнями | 259 | 14 767 | 6 350 → 21 502 | 98,07 | 1,00 | 0,72 | 0,21 | 0,00 |
| `sums100` — Приклади до 100 цілими реченнями | 632 | 38 325 | 16 480 → 37 981 | 98,69 | 1,00 | 0,10 | 0,21 | 0,00 |

**Українська**

| Пакет (додаються по черзі) | Записів | Символів | Кредитів, разом | Цілим, % | Іншими словами, % | Шматками, % | Коротше, % | Нічим, % |
|---|--:|--:|--:|--:|--:|--:|--:|--:|
| Зараз | 0 | 0 | 0 | 76,26 | 1,28 | 0,00 | 5,07 | 17,40 |
| `whole` — Сталі й короткі репліки цілими реченнями | 579 | 16 849 | 7 245 → 7 245 | 95,33 | 0,76 | 0,00 | 3,91 | 0,00 |
| `things` — Предмети з числом 1–20 («Pięć rybek.») | 520 | 8 955 | 3 851 → 11 096 | 95,38 | 2,00 | 0,00 | 2,63 | 0,00 |
| `cuts` — Шматки з паузою («…dodać pięć», «…równa się dziewięć», «Daj misiowi…») | 145 | 2 287 | 983 → 12 079 | 95,38 | 2,00 | 1,87 | 0,76 | 0,00 |
| `sums20` — Приклади до 20 цілими реченнями | 126 | 4 812 | 2 069 → 14 148 | 95,54 | 1,84 | 1,86 | 0,76 | 0,00 |
| `stories` — Історії: «W stawie pływa…» цілими реченнями | 381 | 15 224 | 6 546 → 20 695 | 96,09 | 1,84 | 1,86 | 0,20 | 0,00 |
| `answers` — «…, o dziesięć więcej to…» цілими реченнями | 368 | 17 855 | 7 678 → 28 372 | 96,65 | 1,84 | 1,30 | 0,20 | 0,00 |
| `sums100` — Приклади до 100 цілими реченнями | 726 | 33 742 | 14 509 → 42 881 | 97,67 | 1,84 | 0,28 | 0,20 | 0,00 |

### Рекомендація (на акаунті 31 581 кредит)
| Що записати | Кредитів | Що це дає |
|---|--:|---|
| Українська: `whole` | ≈ 7 250 | браузерний голос зникає: 17,4 % речень, які зараз сказати нічим, стають цілими записами |
| Польська: `whole` + `things` | ≈ 6 850 | інструкції в повтореннях звучать повністю, предмети названо, а не лише число |
| Українська: `things` | ≈ 3 850 | те саме українською |
| `cuts` обома мовами — **лише якщо проба V10c сподобається** | ≈ 2 450 | приклади з великими числами звучать повністю, а не самою відповіддю |
| `sums20` обома мовами | ≈ 3 800 | приклади до 20 — найприроднішими цілими реченнями |
| **Разом** | **≈ 24 200** | лишається ≈ 7 400 на невдалі дублі |

- `answers` і `sums100` цілими реченнями не радимо: 45 000 кредитів на обидві мови заради ≈ 1 % почутого. Їх закривають `cuts` або сама відповідь.
- Якщо бюджет треба вкласти в найменше: українська `whole` (7 250) — єдиний пакет, без якого браузерного голосу не позбутись.
