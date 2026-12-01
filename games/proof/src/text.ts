import { coord, forms, ready, secured } from './rules';
import type { Evidence, State } from './rules';
export type Lang = 'ru' | 'en';
export type Pair = readonly [string, string];
export const tr = (lang: Lang, p: Pair) => p[lang === 'ru' ? 0 : 1];
export const name: Pair = ['Пробный оттиск', 'Proof of Life'];
export const chapterNames: Pair[] = [
  ['Чужой палец', 'A stranger’s thumb'],
  ['Два причала', 'Two landings'],
  ['Право подписи', 'Under whose hand'],
];
export const evidence: Record<Evidence, Pair> = {
  thumb: ['Отпечаток Ады', 'Ada’s thumbprint'],
  laundry: ['Прачечная', 'Washhouse'],
  foundry: ['Литейная', 'Foundry'],
  seal: ['Портовая печать', 'Harbour seal'],
  ada: ['Подпись Ады', 'Ada’s signature'],
  ruta: ['Подпись Руты', 'Ruta’s signature'],
};
export const speakers = {
  ruta: ['Рута · наборщица', 'Ruta · compositor'],
  lev: ['Лев · посыльный', 'Lev · courier'],
  pilot: ['Из журнала катера', 'From the launch log'],
} as const;
interface Line {
  who: keyof typeof speakers;
  words: Pair;
  action: Pair;
}
export function line(s: State): Line {
  const laundry = s.edition.includes('laundry');
  const pages: Line[][] = [
    [
      {
        who: 'lev',
        words: [
          'Вы напечатали «Берег пуст». Моя сестра прочла. Велела спросить, кто тогда держал газету.',
          'You printed “Shore evacuated.” My sister read it. She’d like to know who you think was holding the paper.',
        ],
        action: ['Посмотреть листок', 'Look at the slip'],
      },
      {
        who: 'ruta',
        words: [
          'Большой палец в краске. И завиток цел. Дай сюда, Лев. Катер ещё у буя. Успеем напечатать поправку.',
          'A thumb in printer’s ink. The whorl’s still sharp. Give it here, Lev. The launch hasn’t passed the buoy. There’s time for a correction.',
        ],
        action: ['Вставить оттиск в раму', 'Set the thumbprint'],
      },
    ],
    [
      {
        who: 'lev',
        words: [
          'Я оба причала обежал. На каждом ждут. А капитан сказал: «Пока в газете берег пуст, на мель я за вами не полезу».',
          'I ran to both landings. People at both. The skipper said, “So long as the paper says the shore is clear, I won’t risk the shoals.”',
        ],
        action: ['Развернуть карту', 'Unfold the chart'],
      },
      {
        who: 'ruta',
        words: [
          'Только один адрес. У прачечной катер подождёт у сходней. Название литейной — на сухом картоне. Срежем край на прокладку. Вместе справимся. Ты держишь педаль, я жму рукоять. Или наоборот.',
          'Room for one address. At the washhouse the boat can wait by the slip. The foundry card is dry. We could trim it for packing. We can do this together. You hold the treadle, I pull the handle. Or we swap.',
        ],
        action: ['Набрать адрес', 'Set the address'],
      },
    ],
    [
      {
        who: 'lev',
        words: laundry
          ? [
              'Сходни длинные. Есть ещё минута. Скажите честно: куда из вчерашней газеты делись их имена?',
              'It’s a long slip. We have a minute. Tell me the truth. What happened to their names in yesterday’s edition?',
            ]
          : [
              'Край карты я срезал. Вот, сухой. Скажите честно: куда из вчерашней газеты делись их имена?',
              'I trimmed the card. Here. Bone dry. Tell me the truth. What happened to their names in yesterday’s edition?',
            ],
        action: ['Открыть кассу', 'Open the type case'],
      },
      {
        who: 'ruta',
        words: [
          'Вчера я сняла с полосы имена. Не хотела, чтоб капитан сел на мель. Можем поставить портовую печать. А можем вернуть Адину подпись. Моё имя пойдёт рядом.',
          'Yesterday I took the names out. I couldn’t bear to put his boat on the shoals. We can stamp the harbour seal. Or put Ada’s name back. Mine will go beside it.',
        ],
        action: ['Собрать последнюю форму', 'Set the last form'],
      },
    ],
  ];
  return pages[s.chapter][s.page];
}
export function printed(s: State): Pair {
  if (s.chapter === 0)
    return [
      'Ада жива. На большом пальце белый серп от старого пореза. Лев узнаёт его раньше, чем высохнет краска.',
      'Ada is alive. An old cut leaves a white crescent across the whorl. Lev knows it before the ink dries.',
    ];
  if (s.chapter === 1)
    return s.found.includes('laundry')
      ? [
          'Сигнальщик спускает сходни. С носа ему отвечают коротким свистком. Даже на отливе здесь можно подождать.',
          'The signalman lowers the gangway. A short whistle answers from the bow. At this landing the launch can wait out the tide.',
        ]
      : [
          'Лев срезает полоску с адресной карточки. Картон сухой. Он кладёт его под последний чистый лист.',
          'Lev trims a strip from the address card. Dry cardboard. He slips it beneath the last clean sheet.',
        ];
  return s.found.includes('seal')
    ? [
        'На полях отпечатался портовый якорь. Теперь это приказ. Лев сворачивает лист печатью наружу.',
        'The harbour anchor bites into the margin. It’s an order now. Lev rolls the sheet with the seal facing out.',
      ]
    : [
        'Под отпечатком стоят два имени. Лев сдувает с них бумажную пыль и берёт лист обеими руками.',
        'Two names beneath the thumbprint. Lev blows the paper dust off them and takes the sheet in both hands.',
      ];
}
export function goal(s: State): Pair {
  if (s.chapter === 0 && !s.found.length) return ['Возьмите отпечаток на A4.', 'Take the thumbprint on A4.'];
  if (s.chapter === 1 && !s.found.length)
    return [
      'Выберите причал. Прачечная B5 или литейная E3.',
      'Choose a landing. Washhouse B5 or foundry E3.',
    ];
  if (s.chapter === 2 && !s.found.length)
    return [
      'Возьмите печать C5 или обе подписи A5 и E3.',
      'Take the seal on C5 or both signatures on A5 and E3.',
    ];
  if (s.chapter === 2 && !s.found.includes('seal') && s.found.length === 1)
    return s.found.includes('ada')
      ? ['Доберите подпись Руты на E3.', 'Get Ruta’s signature on E3.']
      : ['Доберите подпись Ады на A5.', 'Get Ada’s signature on A5.'];
  if (!secured(s))
    return ['Снимите кляксу на C4. Она держит пресс.', 'Capture the blot on C4. It has jammed the press.'];
  const f = forms[s.chapter],
    occupied = Object.values(s.pieces);
  if (ready(s) && f.treadle !== undefined) {
    const pedal = coord(f.treadle);
    if (occupied.includes(f.treadle))
      return [
        'Педаль зажата. Второй фигурой встаньте на пресс E5.',
        'Treadle held. Bring the other piece to the press on E5.',
      ];
    if (occupied.includes(f.press))
      return [
        'Пресс готов. Второй фигурой зажмите педаль ' + pedal + '.',
        'Press ready. Hold the treadle on ' + pedal + ' with the other piece.',
      ];
    return [
      'Нужны обе фигуры. Одна на педаль ' + pedal + ', другая на пресс E5.',
      'Use both pieces. One on treadle ' + pedal + ', one on press E5.',
    ];
  }
  return ['Проведите Руту к прессу на E4.', 'Move Ruta to the press on E4.'];
}
