// Проба на слух V10c (audition.mjs): що послухати й з чого складати.
//  • replace — речення без власного запису: як гра скаже їх наявними записами (правила src/speech/voice/rules*.ts), 0 кредитів;
//  • pieces — речення зі шматків: слово в лапках «say» — новий шматок, clip — наявний запис; from — інше речення, з якого цей шматок
//    вирізаємо за часовими мітками (так і буде в грі: один шматок служить багатьом реченням).

export const REPLACE = {
  pl: [
    'Trzy, cztery, pięć.',
    'Trzydzieści cztery dodać pięć równa się trzydzieści dziewięć.',
    'Piętnaście i jeden to szesnaście.',
    'Ile to jest trzy dodać cztery?',
    'Trzydzieści cztery, o jeden więcej to trzydzieści pięć.',
    'Policz muszelki.',
    'Ile jest muszelek?',
    'Dwa jabłka i jedno jabłko.',
    'Jest pięć jabłek!',
    'Na skale siedzi osiem rozgwiazd.',
    'Podpływa jeszcze osiem.',
    'Daj sowie pięć jabłek.',
    'Zacznij od siedemdziesięciu dziewięciu i licz dalej.',
  ],
  uk: [
    'Три, чотири, п’ять.'.replace('’', "'"),
    "Тридцять чотири додати п'ять — це тридцять дев'ять.",
    'Скільки буде два додати три?',
    'Тут дві морквинки!',
    "Два яблука й одне яблуко.",
    'Дай ведмедикові чотири яблука.',
    'Почни з двадцяти трьох і лічи далі.',
  ],
};

export const PIECES = {
  pl: [
    {
      title: 'Приклад до 20',
      whole: 'Pięć dodać trzy równa się osiem.',
      parts: [
        { clip: 'pięć' },
        { say: 'dodać trzy', before: 'Pięć', after: 'równa się osiem.', from: 'Sześć dodać trzy równa się dziewięć.' },
        { say: 'równa się osiem', before: 'Pięć dodać trzy', from: 'Dwa dodać sześć równa się osiem.' },
      ],
    },
    {
      title: 'Приклад із великим числом',
      whole: 'Sześćdziesiąt siedem dodać jeden równa się sześćdziesiąt osiem.',
      parts: [
        { clip: 'sześćdziesiąt siedem' },
        { say: 'dodać jeden', before: 'Sześćdziesiąt siedem', after: 'równa się sześćdziesiąt osiem.', from: 'Sześć dodać jeden równa się siedem.' },
        { say: 'równa się sześćdziesiąt osiem', before: 'Sześćdziesiąt siedem dodać jeden', from: 'Pięćdziesiąt osiem dodać dziesięć równa się sześćdziesiąt osiem.' },
      ],
    },
    {
      title: 'Сусід числа',
      whole: 'Dwadzieścia siedem, o dziesięć więcej to trzydzieści siedem.',
      parts: [
        { clip: 'dwadzieścia siedem' },
        { say: 'o dziesięć więcej to', before: 'Dwadzieścia siedem,', after: 'trzydzieści siedem.', from: 'Czterdzieści, o dziesięć więcej to pięćdziesiąt.' },
        { clip: 'trzydzieści siedem' },
      ],
    },
    {
      title: 'Тваринка просить',
      whole: 'Daj misiowi trzy jabłka.',
      parts: [{ say: 'Daj misiowi', after: 'trzy jabłka.', from: 'Daj misiowi cztery gruszki.' }, { clip: 'trzy jabłka' }],
    },
    {
      title: 'У тваринки є',
      whole: 'Miś ma pięć jabłek.',
      parts: [{ say: 'Miś ma', after: 'pięć jabłek.', from: 'Miś ma dwie gruszki.' }, { clip: 'pięć jabłek' }],
    },
  ],
};
