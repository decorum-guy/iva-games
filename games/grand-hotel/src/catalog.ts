import type { GameDefinition, GameId, LocalText } from './types';
const t = (ru: string, en: string): LocalText => ({ ru, en });
export const GAMES: GameDefinition[] = [
  {
    id: 'second-take',
    name: t('Второй дубль', 'Second Take'),
    subtitle: t('Запомните предметы и найдите перемены', 'Remember the objects and spot what changed'),
    description: t(
      'Сначала запомните предметы на сцене. После короткого затемнения нажмите на те, что изменились. Успейте до пилы.',
      'Remember the objects on stage. After a short blackout, click the ones that changed. Find them before your chair reaches the saw.'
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
        'За верную находку дают очко. После трёх ошибок вы выбываете из раунда.',
        'Each correct find earns a point. Three mistakes knock you out of the round.'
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
    subtitle: t('Выживите в перестрелке с рикошетами', 'Survive a shootout with ricochets'),
    description: t(
      'Двигайтесь, стреляйте в соперников и прячьтесь за укрытиями. Пули отскакивают от боковых зеркал и могут попасть в вас.',
      'Move, shoot at opponents and use cover. Bullets bounce off the side mirrors and can hit you too.'
    ),
    instructions: [
      t(
        'WASD — движение. Наведите мышь на соперника и нажмите левую кнопку, чтобы стрелять. Можно удерживать её.',
        'Move with WASD. Aim the pointer at an opponent and left-click to fire. You can hold the button.'
      ),
      t(
        'У вас три патрона. Боковое зеркало отражает пулю один раз; берегитесь своего рикошета.',
        'You have three bullets. A side mirror reflects each bullet once; watch out for your own ricochet.'
      ),
      t(
        'Подойдите к золотой стойке и нажмите R для перезарядки. За попадания и выживание дают очки.',
        'Stand beside a gold ammo stand and press R to reload. Hits and survival earn points.'
      ),
    ],
    controls: t(
      'WASD — идти · мышь — прицел · левая кнопка — огонь · R у стойки — патроны',
      'WASD move · pointer aim · left-click fire · R at ammo stand reload'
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
    subtitle: t('Отправьте группы на золотые площадки', 'Send your teams to the gold stages'),
    description: t(
      'У вас три группы актёров. Отправляйте их на золотые площадки: пока ваши люди стоят там, вы набираете очки. С соперниками они дерутся сами.',
      'You control three small troupes. Send them to the gold stages to earn points while they hold them. They fight opponents automatically.'
    ),
    instructions: [
      t(
        'Выберите «Группа 1», 2 или 3 справа. Затем нажмите на золотую площадку на поле или кнопку её направления.',
        'Choose Troupe 1, 2 or 3 on the right. Then click a gold stage in the scene or its destination button.'
      ),
      t(
        'Группа сама дойдёт до площадки и будет сражаться. Площадка приносит очки, пока вы её удерживаете.',
        'Your troupe moves and fights on its own. A stage earns points while your troupe holds it.'
      ),
      t(
        'Если появилась красная разметка, отправьте группу в сторону: туда скоро упадёт декорация.',
        'When a red mark appears, move your troupe away: scenery will fall there soon.'
      ),
    ],
    controls: t('Выбрать группу справа → указать золотую площадку', 'Choose a team → send it to a gold stage'),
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
    subtitle: t('Пройдите три кольца и приземлитесь', 'Pass three hoops and land'),
    description: t(
      'Зацепитесь за люстру, раскачайтесь и отпустите трос так, чтобы пролететь через три кольца и попасть на дальний балкон.',
      'Grab a chandelier, swing, then release to pass three hoops and land on the far balcony.'
    ),
    instructions: [
      t('Вы начинаете на тросе. Когда приблизитесь к другой люстре, нажмите на неё, чтобы перехватить трос.', 'You start attached to a cable. Click another chandelier when you get close enough to grab its cable.'),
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
      'Близкая люстра — сменить трос · WASD — качаться · пробел — отпустить',
      'Nearby chandelier — switch cable · WASD swing · Space release'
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
    subtitle: t('Доставьте гостей на их этажи', 'Deliver guests to their floors'),
    description: t(
      'Выберите этаж, подвезите к нему кабину и удерживайте тормоз у отметки. Так гости войдут или выйдут. Полная кабина тормозит дольше.',
      'Choose a floor, move the cabin there and hold the brake at its marker to board or deliver guests. A full cabin takes longer to stop.'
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
    subtitle: t('Передайте подсказку другу у нужного рычага', 'Tell your teammate which lever to use'),
    description: t(
      'У каждого свои рычаги. Если вам досталась карточка, нажмите её, чтобы передать подсказку указанному игроку. Когда подсказка придёт вам, нажмите названный рычаг на золотой метке.',
      'Each player has their own levers. Click your cue card to send its clue to the named teammate. When you receive a clue, pull the named lever at the gold mark.'
    ),
    instructions: [
      t(
        'Карточка для другого игрока: нажмите её, чтобы отправить подсказку. Свои рычаги пока не трогайте.',
        'A card for another player? Click it to send the clue. Leave your own levers alone for now.'
      ),
      t(
        'Получили подсказку для себя? Нужный рычаг подсветится. Нажмите его, когда откроется золотая метка. Ошибка ранит актёра.',
        'Received a clue for yourself? The matching lever lights up. Pull it when the gold mark opens. A mistake hurts the actor.'
      ),
      t(
        'Аварийная остановка даётся одна на сценку. Призраки продолжают подсказывать.',
        'One emergency stop per scene. Ghosts can still relay cues.'
      ),
    ],
    controls: t(
      'Нажать карточку — передать · нажать свой рычаг по подсказке · стоп — 3 секунды',
      'Click card to send · click your named lever · emergency stop for 3 seconds'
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
    subtitle: t('Нажимайте A и D в такт нотам', 'Hit A and D in time with the notes'),
    description: t(
      'Нажимайте A или D, когда нота касается золотой линии. За пять промахов танцпол под вами ломается.',
      'Press A or D when its note reaches the gold line. Five misses break your part of the dance floor.'
    ),
    instructions: [
      t(
        'Ноты движутся к золотой линии. Нажмите нужную сторону при касании.',
        'Notes move toward the golden line. Hit the matching side at contact.'
      ),
      t('A / ← — левая нота. D / → — правая.', 'A / ← hits left. D / → hits right.'),
      t(
        'Первые 8 нот — тренировка: ошибки не ломают пол. Потом пять промахов выбивают вас из раунда.',
        'The first 8 notes are practice: misses do not break the floor. After that, five misses knock you out.'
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
    subtitle: t('Спрячьте силуэт за тенью ширмы', 'Hide your silhouette in the screen’s shadow'),
    description: t(
      'Передвигайте свою ширму так, чтобы её тень закрыла вашего гостя до вспышки лампы.',
      'Move your screen until its shadow covers your guest before the lamp flashes.'
    ),
    instructions: [
      t(
        'Двигайте ширму влево-вправо и ближе-дальше от лампы.',
        'Move the screen left/right and toward/away from the lamp.'
      ),
      t(
        'Рамка вашего цвета — гость, бирюзовая — тень ширмы. Совместите их. При смене лампы тень сдвинется.',
        'Your colour marks the guest; turquoise marks the screen shadow. Overlap them. The shadow moves when the lamp changes.'
      ),
      t(
        'На вспышке силуэт должен оказаться внутри тени. Три ожога — конец.',
        'Cover the silhouette at each flash. Three burns end the round.'
      ),
    ],
    controls: t(
      'WASD / стрелки — двигать ширму · нажать в своей зоне — поставить',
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
    subtitle: t('Отбивайте шар от своих ворот', 'Keep the ball out of your pocket'),
    description: t(
      'Двигайте ракетку вдоль своих ворот и отбивайте шар. Пропустите дважды — вы выбываете.',
      'Move your paddle along your pocket and hit the ball away. Concede two goals and you are out.'
    ),
    instructions: [
      t('У вас есть 3 секунды до первого удара. Передвиньте ракетку вдоль подсвеченных ворот.', 'You have 3 seconds before the first serve. Move your paddle along your highlighted goal.'),
      t(
        'Стрелка у шара показывает направление. Ракетка отбивает шар сама при касании; пробел можно зажать и отпустить для сильного удара.',
        'The arrow shows the ball direction. Your paddle blocks on contact; hold and release Space for a stronger hit.'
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
    subtitle: t('Составьте четыре команды для танцора', 'Queue four moves for your dancer'),
    description: t(
      'Выберите танцору четыре действия. После отсчёта он выполнит их по порядку; заходите на золотые клетки и избегайте красных.',
      'Queue four moves for your dancer. After the countdown they run in order; step onto gold tiles and avoid red ones.'
    ),
    instructions: [
      t(
        'За 8 секунд выберите до четырёх команд. «Шаг» идёт вперёд; «Повернуть» только меняет направление.',
        'In 8 seconds queue up to four moves. Step goes forward; Turn only changes your direction.'
      ),
      t(
        'Следующие 7 секунд танцор выполняет команды по порядку. Затем вы выбираете новый план.',
        'For the next 7 seconds the dancer runs the moves in order. Then you choose a new plan.'
      ),
      t(
        'Заходите на золотые клетки и избегайте красных. За раунд план составляется трижды.',
        'Step onto gold tiles and avoid red ones. You make three plans each round.'
      ),
    ],
    controls: t('Четыре команды · Backspace стирает последнюю', 'Four moves · Backspace removes the last one'),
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
    subtitle: t('Постройте башню, которая устоит', 'Build a tower that stays standing'),
    description: t(
      'Выберите посуду и нажмите в своём секторе стола, чтобы поставить её. Чем выше и тяжелее башня, тем легче она падает.',
      'Choose a dish and click your part of the table to place it. Taller, heavier towers are easier to knock over.'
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
    subtitle: t('Покажите свой сюжет и угадайте чужой', 'Act out your prompt and guess another'),
    description: t(
      'По своему секретному заданию выберите реквизит и жесты. Затем посмотрите фильм другого игрока и напишите, что он показывает.',
      'Use props and gestures to show your secret prompt. Then watch another player’s film and type what they are acting out.'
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
