import type { GameDefinition, GameId, LocalText } from './types';
const t = (ru: string, en: string): LocalText => ({ ru, en });
export const GAMES: GameDefinition[] = [
  {
    id: 'second-take',
    name: t('Второй дубль', 'Second Take'),
    subtitle: t('У отеля отличная память. А у вас?', 'The hotel remembers. Do you?'),
    description: t(
      'Запомните сцену. Во втором дубле найдите изменившиеся предметы, пока ваше кресло не доехало до пилы.',
      'Memorise the scene. Find changed objects in its second take before your chair reaches the saw.'
    ),
    instructions: [
      t(
        'Первые 8 секунд: запоминайте предметы и их места.',
        'First 8 seconds: remember objects and their positions.'
      ),
      t(
        'После затемнения нажимайте только на изменившиеся предметы.',
        'After the blackout, select only the changed objects.'
      ),
      t(
        'Верный ответ даёт очко. Три ошибки — кресло уезжает под сцену.',
        'A correct answer earns a point. Three mistakes send your chair below the stage.'
      ),
    ],
    controls: t('Нажимайте на предметы', 'Click the objects'),
    skill: t('Память и внимание', 'Memory & attention'),
    seconds: 35,
    rounds: 3,
    cooperative: false,
    color: '#d4ad65',
    icon: '◈',
  },
  {
    id: 'ricochet',
    name: t('Рикошетный зал', 'Ricochet Lounge'),
    subtitle: t('Зеркала помнят каждую пулю', 'Every bullet finds a reflection'),
    description: t(
      'Уклоняйтесь, цельтесь через зеркала и перезаряжайтесь у стойки. Отражённая собственная пуля тоже опасна.',
      'Dodge, aim through mirrors and reload at the bar. Your own reflected bullet is dangerous too.'
    ),
    instructions: [
      t(
        'Двигайтесь и цельтесь. У револьвера три патрона.',
        'Move and aim. Your revolver holds three rounds.'
      ),
      t(
        'Зеркальная стена отражает пулю один раз. Стреляйте из-за укрытия.',
        'A mirrored wall reflects a bullet once. Shoot around cover.'
      ),
      t(
        'Перезаряжайтесь у золотой стойки. Выживание важнее числа выстрелов.',
        'Reload beside a golden stand. Survival matters more than shooting.'
      ),
    ],
    controls: t(
      'WASD — идти · мышь — цель · удержание — огонь · R — перезарядка',
      'WASD move · pointer aim · hold fire · R reload'
    ),
    skill: t('Прицел и движение', 'Aim & movement'),
    seconds: 40,
    rounds: 3,
    cooperative: false,
    color: '#54bfaf',
    icon: '⌖',
  },
  {
    id: 'full-house',
    name: t('Аншлаг', 'Full House'),
    subtitle: t('Весь зал — под вашим командованием', 'Command the entire stage'),
    description: t(
      'Отправляйте три труппы занимать сцены. Они дерутся сами — вы выбираете маршрут, подкрепление и момент отхода.',
      'Send three troupes to occupy stages. They fight on their own; you choose routes, reinforcements and retreats.'
    ),
    instructions: [
      t(
        'Выберите свою труппу, затем нажмите на место назначения.',
        'Select your troupe, then click its destination.'
      ),
      t(
        'Удерживайте золотые площадки: каждая приносит очки.',
        'Hold the golden stages to earn points.'
      ),
      t(
        'Красная разметка предупреждает о падающей декорации. Отводите людей.',
        'Red markings warn of falling scenery. Pull your people out.'
      ),
    ],
    controls: t('Нажать на труппу, затем на сцену', 'Click a troupe, then its destination'),
    skill: t('Стратегия в реальном времени', 'Real-time strategy'),
    seconds: 60,
    rounds: 2,
    cooperative: false,
    color: '#c47b76',
    icon: '♜',
  },
  {
    id: 'chandeliers',
    name: t('Через люстры', 'Chandelier Run'),
    subtitle: t('Пол сегодня необязателен', 'The floor is optional tonight'),
    description: t(
      'Раскачивайтесь на люстрах, отпускайте трос в нужный момент и пройдите кольца по порядку.',
      'Swing from chandeliers, release at the right moment and pass the hoops in order.'
    ),
    instructions: [
      t('Нажмите на люстру, чтобы зацепить трос.', 'Click a chandelier to attach your cable.'),
      t(
        'Раскачивайтесь стрелками или WASD. Пробел отпускает трос.',
        'Pump your swing with arrows or WASD. Space releases the cable.'
      ),
      t(
        'Проходите кольца по порядку. Перегруженная люстра скоро оборвётся.',
        'Pass the numbered hoops in order. An overloaded chandelier will break.'
      ),
    ],
    controls: t(
      'Люстра — зацепиться · WASD — качаться · пробел — отпустить',
      'Chandelier attach · WASD swing · Space release'
    ),
    skill: t('Инерция и траектории', 'Momentum & trajectories'),
    seconds: 40,
    rounds: 3,
    cooperative: false,
    color: '#d4bc7a',
    icon: '◇',
  },
  {
    id: 'lift',
    name: t('Лифт без страховки', 'Uninsured Lift'),
    subtitle: t('Ваш этаж. Ваш тормозной путь.', 'Your floor. Your stopping distance.'),
    description: t(
      'Развозите гостей по этажам, планируйте остановки и тормозите заранее. Полная кабина тяжелее пустой.',
      'Deliver guests, plan stops and brake early. A full cabin is heavier than an empty one.'
    ),
    instructions: [
      t(
        'Выберите этаж. Лифт направится к нему, но тормозить нужно вам.',
        'Choose a floor. The lift heads there, but you control the brake.'
      ),
      t(
        'Удерживайте тормоз у отметки этажа, чтобы посадить и высадить гостей.',
        'Hold the brake at a floor marker to board and deliver guests.'
      ),
      t(
        'Гости дают чаевые. Удары о края шахты повреждают кабину.',
        'Guests leave tips. Hitting the ends of the shaft damages your cabin.'
      ),
    ],
    controls: t(
      'Кнопки этажей · пробел — тормоз · ↑↓ — ручной ход',
      'Floor buttons · Space brake · ↑↓ manual throttle'
    ),
    skill: t('Маршруты и точный контроль', 'Routing & precise control'),
    seconds: 55,
    rounds: 2,
    cooperative: false,
    color: '#8aa8b0',
    icon: '↕',
  },
  {
    id: 'prompter',
    name: t('Суфлёрская', 'The Prompter Booth'),
    subtitle: t('Вы знаете что. Друг знает где.', 'You know what. Your friend knows where.'),
    description: t(
      'Спасите спектакль вместе. Подсказка о чужом механизме находится на вашем пульте — передайте её тому, кто может действовать.',
      'Save the show together. Your desk holds a clue for someone else’s mechanism; tell the person who can operate it.'
    ),
    instructions: [
      t(
        'Читайте личную карточку и сообщайте указание нужному игроку.',
        'Read your private cue and relay it to its operator.'
      ),
      t(
        'Нажимайте только нужный рычаг. Ошибки закрывают сцену и ранят актёров.',
        'Operate the correct lever. Mistakes obscure the stage and injure actors.'
      ),
      t(
        'Аварийная остановка даётся одна на сценку. Призраки продолжают подсказывать.',
        'One emergency stop per scene. Ghosts can still relay cues.'
      ),
    ],
    controls: t(
      'Личные рычаги · карточка — передать подсказку · стоп — 3 секунды',
      'Your levers · cue card relay · emergency stop 3 seconds'
    ),
    skill: t('Коммуникация и кооперация', 'Communication & cooperation'),
    seconds: 45,
    rounds: 3,
    cooperative: true,
    color: '#e3ae6d',
    icon: '☷',
  },
  {
    id: 'waltz',
    name: t('Последний вальс', 'The Last Waltz'),
    subtitle: t('Не сбейтесь. Под вами пустота.', 'Keep time. There is nothing below.'),
    description: t(
      'Попадайте в ритм двумя клавишами. Каждая ошибка разбивает часть танцпола; музыка не ждёт.',
      'Play two keys in time. Every mistake cracks the dance floor; the music will not wait.'
    ),
    instructions: [
      t(
        'Ноты движутся к золотой линии. Нажмите нужную сторону при касании.',
        'Notes move toward the golden line. Hit the matching side at contact.'
      ),
      t('A / ← — левая нота. D / → — правая.', 'A / ← hits left. D / → hits right.'),
      t(
        'Пять промахов обрушат площадку. Серия точных ударов даёт больше очков.',
        'Five misses collapse your platform. Accurate streaks earn more.'
      ),
    ],
    controls: t('A / ← и D / → · на телефоне — две площадки', 'A / ← and D / → · two touch pads'),
    skill: t('Ритм и точность', 'Rhythm & precision'),
    seconds: 35,
    rounds: 3,
    cooperative: false,
    color: '#b5a1d9',
    icon: '♫',
  },
  {
    id: 'shadows',
    name: t('Театр теней', 'Shadow Theatre'),
    subtitle: t('Свет здесь совсем не тёплый', 'This light will not warm you'),
    description: t(
      'Переставляйте ширмы между лампой и своим силуэтом. Во время вспышки ваша тень должна полностью скрыть гостя.',
      'Move screens between the lamp and your silhouette. Your shadow must cover the guest when the light flashes.'
    ),
    instructions: [
      t(
        'Двигайте ширму влево-вправо и ближе-дальше от лампы.',
        'Move the screen left/right and toward/away from the lamp.'
      ),
      t(
        'Смотрите на проекцию. При смене лампы прежнее укрытие не спасёт.',
        'Watch the projection. A new lamp position changes the safe cover.'
      ),
      t(
        'На вспышке силуэт должен оказаться внутри тени. Три ожога — конец.',
        'Cover the silhouette at each flash. Three burns end the round.'
      ),
    ],
    controls: t(
      'WASD / стрелки — ширма · нажать в своей зоне — передвинуть',
      'WASD / arrows move screen · click your area to reposition'
    ),
    skill: t('Пространственное мышление', 'Spatial reasoning'),
    seconds: 40,
    rounds: 3,
    cooperative: false,
    color: '#bbc1cd',
    icon: '◐',
  },
  {
    id: 'billiards',
    name: t('Бильярд навылет', 'Last Pocket'),
    subtitle: t('Луза — это ваше место', 'Your seat is the pocket'),
    description: t(
      'Закрывайте свои ворота ракеткой, заряжайте удар и отправляйте шар к друзьям. Два пропущенных — площадка исчезает.',
      'Defend your pocket, charge a strike and send the ball at your friends. Concede twice and your platform disappears.'
    ),
    instructions: [
      t('Передвигайте ракетку вдоль своих ворот.', 'Move your paddle across your goal.'),
      t(
        'Удерживайте удар, затем отпустите перед касанием шара.',
        'Hold to charge, then release just before ball contact.'
      ),
      t(
        'После двух пропущенных ваши ворота станут стеной. Остальные продолжают.',
        'After two goals your pocket becomes a wall. The others keep playing.'
      ),
    ],
    controls: t(
      '←→ / A D — ракетка · пробел — зарядить удар',
      '←→ / A D paddle · Space charge shot'
    ),
    skill: t('Реакция и углы', 'Reflexes & angles'),
    seconds: 40,
    rounds: 3,
    cooperative: false,
    color: '#53b5a4',
    icon: '●',
  },
  {
    id: 'ballet',
    name: t('Заводной балет', 'Clockwork Ballet'),
    subtitle: t('Четыре команды. Никаких извинений.', 'Four commands. No apologies.'),
    description: t(
      'Запрограммируйте танцора на четыре действия. Затем все планы исполняются одновременно среди движущихся декораций.',
      'Program four moves. Everyone’s plans execute at once among moving stage machinery.'
    ),
    instructions: [
      t(
        'За 8 секунд составьте четыре команды: вперёд, влево, вправо, прыжок или пауза.',
        'In 8 seconds queue four commands: forward, left, right, jump or wait.'
      ),
      t(
        'За следующие 7 секунд танцоры исполнят всё одновременно.',
        'During the next 7 seconds everyone executes their plans.'
      ),
      t(
        'Посещайте золотые клетки, обходите опасные. В раунде три цикла.',
        'Visit golden tiles and avoid hazards. Each round has three cycles.'
      ),
    ],
    controls: t('Четыре карточки команд · отмена последней', 'Four command cards · undo last'),
    skill: t('Планирование последовательностей', 'Sequence planning'),
    seconds: 45,
    rounds: 2,
    cooperative: false,
    color: '#ca976b',
    icon: '♟',
  },
  {
    id: 'banquet',
    name: t('Последний банкет', 'The Last Banquet'),
    subtitle: t('Один стол. Слишком много амбиций.', 'One table. Too many ambitions.'),
    description: t(
      'Стройте башню из фарфора на общем столе. Масса наклоняет стол, а соседний чайник может испортить ваш сервиз.',
      'Stack china on a shared table. Weight tilts it; a neighbour’s teapot can ruin your service.'
    ),
    instructions: [
      t(
        'Выберите чашку, тарелку или чайник, затем место в своём секторе.',
        'Choose a cup, plate or teapot, then a spot in your sector.'
      ),
      t(
        'Смотрите на наклон. Ставьте широкие основания и распределяйте массу.',
        'Watch the tilt. Use broad bases and spread the weight.'
      ),
      t(
        'Последние 5 секунд нельзя ставить предметы. Считается только уцелевшая башня.',
        'No placing during the last 5 seconds. Only the settled tower counts.'
      ),
    ],
    controls: t('Выбрать посуду · нажать на свой сектор', 'Choose china · click your sector'),
    skill: t('Баланс и конструкция', 'Balance & construction'),
    seconds: 40,
    rounds: 3,
    cooperative: false,
    color: '#dda5a3',
    icon: '♧',
  },
  {
    id: 'silent-cinema',
    name: t('Немое кино', 'Silent Cinema'),
    subtitle: t('Покажите. Пока плёнка цела.', 'Show it before the film tears'),
    description: t(
      'Соберите короткую пантомиму из жестов и реквизита, затем разгадайте фильм другого игрока. Все снимают и угадывают одновременно.',
      'Make a short pantomime using gestures and props, then decipher another player’s film. Everyone creates and guesses at once.'
    ),
    instructions: [
      t(
        '25 секунд: изобразите секретное задание жестами и реквизитом.',
        '25 seconds: stage your secret prompt with gestures and props.'
      ),
      t(
        '15 секунд: посмотрите чужой фильм и напишите, что происходит.',
        '15 seconds: watch another film and type what is happening.'
      ),
      t(
        'На общем просмотре можно принять верный синоним. Итог — общий.',
        'During the screening you may accept a correct synonym. The result is shared.'
      ),
    ],
    controls: t(
      'Реквизит и жесты · текст ответа · принять синоним',
      'Props & gestures · typed guess · accept synonym'
    ),
    skill: t('Выразительность и ассоциации', 'Expression & association'),
    seconds: 60,
    rounds: 2,
    cooperative: true,
    color: '#d8c5a3',
    icon: '▣',
  },
];
export const gameDefinition = (id: GameId) => GAMES.find((g) => g.id === id)!;
export const HOTEL_RULES = 'grand-hotel-v1';
export const HOTEL_CONTENT = 'grand-hotel-2026.1';
export const STANDARD_PLAYLIST = GAMES.map((g) => ({ gameId: g.id, rounds: g.rounds }));
