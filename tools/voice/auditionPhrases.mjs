// Проба на слух V10c (audition.mjs): що послухати й з чого складати.
//  • REPLACE — речення без власного запису: як гра скаже їх наявними записами (правила src/speech/voice/rules*.ts), 0 кредитів;
//    ті, що гра вже складає з вирізок, сторінка пропускає (їх слухають на сторінці cutsPage.mjs);
//  • PIECES — речення, складені зі шматків двома способами.

/** За тим, що дитина чує найчастіше (звіт units.mjs, моделювання journey.ts): кожна поширена заміна — одним прикладом. */
export const REPLACE = {
  pl: [
    'Trzydzieści cztery dodać pięć równa się trzydzieści dziewięć.',
    'Jest dwanaście baloników!',
    'Siedemnaście rowerów i trzy rowery.',
    'Dwa jabłka i jedno jabłko.', // так після пакета things звучатиме й попереднє
    'Policz muszelki.',
    'Ile jest muszelek?',
    'Na skale siedzi osiem rozgwiazd.',
    'Trzydzieści cztery, o jeden więcej to trzydzieści pięć.',
    'Daj sowie pięć jabłek.',
    'Na obrazku widać jedną łódkę i trzy rybki.',
    'Piętnaście i jeden to szesnaście.',
  ],
  uk: [
    'Тут три ягідки!',
    'На камені сидить одна морська зірка.',
    'Три ракети й дві ракети.',
    'Два яблука й одне яблуко.', // так після пакета things звучатиме й попереднє
    'Приповзає ще одна.',
    'Скільки човників тепер біля берега?',
    'На малюнку один човник і три рибки.',
    'Скільки тут рибок?',
    'Скільки тут парасольок?',
    'Тринадцять морквинок.',
    'Дай ведмедикові тринадцять яблук.',
    "П'ятнадцять — це чотирнадцять і скільки?",
  ],
};

/**
 * pauses — тиша на стиках, мс: стільки мовчить голос у цілих записаних реченнях (виміряно: після коми ≈ 330, перед «równa się» ≈ 110).
 * a — окремі записи: clip — запис, що вже є в грі; say — новий шматок, озвучений із контекстом before / after (так робить generate.mjs --pack cuts).
 *     Посеред речення — без розділового знака: з «…» і комою голос на ≈ 6 півтонів вищий, ніж у справжньому реченні, і тягне останній склад.
 * b — вирізки з ІНШИХ записаних речень, 0 кредитів: from / to — межі, с (слово знайдено за зразком з іншого запису,
 *     межа — у найтихішому місці поруч: sound.mjs);
 *     take — речення, якого в грі немає, записане для проби.
 */
export const PIECES = {
  pl: [
    {
      title: 'Лічба',
      whole: 'Trzy, cztery, pięć.',
      pauses: [210, 200],
      a: [{ clip: 'trzy' }, { clip: 'cztery' }, { clip: 'pięć' }],
      b: [{ clip: 'trzy, dwa, cztery', to: 0.58 }, { clip: 'dwa, cztery, pięć', from: 0.68, to: 1.43 }, { clip: 'trzy, jeden, pięć', from: 1.43 }],
    },
    {
      title: 'Приклад до 20',
      whole: 'Pięć dodać trzy równa się osiem.',
      pauses: [0, 110],
      a: [{ clip: 'pięć' }, { say: 'dodać trzy', before: 'Pięć', after: 'równa się osiem.' }, { say: 'równa się osiem.', before: 'Pięć dodać trzy' }],
      b: [
        { clip: 'pięć dodać dwa równa się siedem', to: 0.49 },
        { clip: 'sześć dodać trzy równa się dziewięć', from: 0.565, to: 1.731 },
        { clip: 'dwa dodać sześć równa się osiem', from: 1.495 },
      ],
    },
    {
      title: 'Приклад із великим числом',
      whole: 'Sześćdziesiąt siedem dodać jeden równa się sześćdziesiąt osiem.',
      pauses: [0, 110],
      a: [
        { clip: 'sześćdziesiąt siedem' },
        { say: 'dodać jeden', before: 'Sześćdziesiąt siedem', after: 'równa się sześćdziesiąt osiem.' },
        { say: 'równa się sześćdziesiąt osiem.', before: 'Sześćdziesiąt siedem dodać jeden' },
      ],
      b: [
        { clip: 'sześćdziesiąt siedem dodać dziesięć równa się siedemdziesiąt siedem', to: 1.36 },
        { clip: 'cztery dodać jeden równa się pięć', from: 0.473, to: 1.538 },
        { clip: 'pięćdziesiąt osiem dodać dziesięć równa się sześćdziesiąt osiem', from: 2.468 },
      ],
    },
    {
      title: 'Сусід числа',
      whole: 'Dwadzieścia siedem, o dziesięć więcej to trzydzieści siedem.',
      pauses: [330, 90],
      a: [{ clip: 'dwadzieścia siedem' }, { say: 'o dziesięć więcej to', before: 'Dwadzieścia siedem,', after: 'trzydzieści siedem.' }, { clip: 'trzydzieści siedem' }],
      b: [
        { clip: 'dwadzieścia siedem, o jeden więcej to dwadzieścia osiem', to: 1.412 },
        { clip: 'czterdzieści, o dziesięć więcej to pięćdziesiąt', from: 1.117, to: 2.774 },
        { clip: 'trzydzieści sześć, o jeden więcej to trzydzieści siedem', from: 3.049 },
      ],
    },
    {
      title: 'Історія',
      whole: 'Na obrazku widać jedną łódkę i dwie muszelki.',
      pauses: [120],
      a: [{ say: 'Na obrazku widać jedną łódkę', after: 'i dwie muszelki.' }, { say: 'i dwie muszelki.', before: 'Na obrazku widać jedną łódkę' }],
      b: [{ take: 'Na obrazku widać jedną łódkę i trzy rybki.', to: 2.31 }, { take: 'Na obrazku widać dwie rybki i dwie muszelki.', from: 2.14 }],
    },
    {
      title: 'Тваринка просить',
      whole: 'Daj misiowi trzy jabłka.',
      pauses: [75],
      a: [{ say: 'Daj misiowi', after: 'trzy jabłka.' }, { clip: 'trzy jabłka' }],
      b: [{ clip: 'daj misiowi cztery gruszki', to: 0.947 }, { clip: 'daj kotkowi trzy jabłka', from: 0.976 }],
    },
    {
      title: 'У тваринки є',
      whole: 'Miś ma pięć jabłek.',
      pauses: [75],
      a: [{ say: 'Miś ma', after: 'pięć jabłek.' }, { clip: 'pięć jabłek' }],
      b: [{ take: 'Miś ma trzy gruszki.', to: 0.69 }, { clip: 'daj jeżykowi pięć jabłek', from: 1.171 }],
    },
  ],
};
