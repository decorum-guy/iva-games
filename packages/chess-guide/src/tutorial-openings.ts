type Words = readonly [ru: string, en: string]
interface Opening { title: Words; change: Words; rule: Words; exercise: Words }

export const tutorialOpenings = {
  tricky: {
    title: ['Мат в четыре хода', 'Mate in four'],
    change: ['Ваша цель — мат. В начале партии пешку f7 защищает только король.', 'Your goal is checkmate. At the start only the king guards the pawn on f7.'],
    rule: ['Слон и ферзь могут атаковать f7 вместе. Если слон защищает ферзя, король не сможет забрать его.', 'The bishop and queen can attack f7 together. If the bishop guards the queen, the king cannot take her.'],
    exercise: ['Играйте белыми. Нажмите на пешку e2, затем на e4. Слон сможет выйти.', 'Play White. Tap the e2 pawn, then e4. This frees your bishop.'],
  },
  remorse: {
    title: ['Цена взятия', 'The cost of a capture'],
    change: ['Цель — мат. Пешка, которая взяла чужую фигуру, может почувствовать вину. Пока это чувство не пройдёт, она не может ни брать, ни давать шах.', 'Checkmate wins. Capturing a piece can leave a pawn feeling guilty. Until it recovers it can’t capture or give check.'],
    rule: ['При первом обычном взятии пешкой кубик определяет её реакцию. В партии результат случаен. В уроке можно сравнить несколько исходов.', 'A die roll decides how the pawn reacts to its first ordinary capture. In a game that roll is random. The lesson lets you compare several outcomes.'],
    exercise: ['Займите центр белыми. После взятия сравните, что меняется при разных бросках. Дальше вы научитесь спасать своих и переманивать чужих.', 'Take the centre as White. Compare different rolls for the same capture. Then learn to rescue allies and win enemies over.'],
  },
  overdrive: {
    title: ['Заряд на всю армию', 'Power for the whole army'],
    change: ['В «Форсаже» побеждают матом. Взятия и новые шахи заряжают две батареи по три деления. В игре их называют банками. Заряд общий для всех ваших фигур.', 'In Overdrive, checkmate wins. Captures and fresh checks charge two energy banks. Each holds three points. Your whole army shares them.'],
    rule: ['У каждой фигуры есть особый приём. «Импульс» даёт применить его один раз за три деления. «Форсаж» стоит все шесть. Одна фигура сможет пользоваться приёмом три ваших хода.', 'Each piece has a special ability. Spend three points on Impulse to use it once. Spend all six on Overdrive to give one piece that ability for three of your turns.'],
    exercise: ['Попробуйте таран. Ладья займёт поле коня и сдвинет его дальше. Сравните с обычным взятием и проследите за зарядом.', 'Try Ram. The rook takes the knight’s square and pushes it back. Compare a normal capture and watch your energy.'],
  },
  colossus: {
    title: ['Армия против босса', 'Your army faces a boss'],
    change: ['В «Колоссе» у босса и фигур есть здоровье. HP — очки здоровья. Снимите у босса все очки раньше, чем он погубит вашего короля.', 'In Colossus a hit can wound a piece. HP means health points. Bring the boss down to zero before your king falls.'],
    rule: ['Смотритель показывает свой замысел на доске. До его ответа у вас три команды. Каждая фигура может один раз пойти, ударить или защититься.', 'The Warden shows his plan on the board. You have three commands before he responds. Each piece can move, strike or guard once.'],
    exercise: ['Королю грозят сразу два удара. Сначала проверьте, сколько здоровья он потеряет на месте. Затем отведите его в безопасную сторону.', 'Two attacks threaten the king. See how much health standing still would cost, then move to safety.'],
  },
  wildcard: {
    title: ['Карта может спасти короля', 'A card can save your king'],
    change: ['Мат по-прежнему решает партию. Но если короля спасает карта, игра продолжается. У каждого своя колода из 32 карт. Соперник видит только количество карт у вас в руке.', 'Checkmate still wins, but a card may give the king an escape. Each side has a deck of 32. Your opponent sees how many cards you hold, never their faces.'],
    rule: ['За ход можно сыграть одну карту или обойтись без неё. Надпись «Карта + ход» означает, что нужно ещё и сходить фигурой. Карта с пометкой «Весь ход» сразу передаёт очередь сопернику.', 'You can play one card per turn or simply make a chess move. With “Card + move” you must move a piece as well. A “Whole turn” card passes play to your opponent immediately.'],
    exercise: ['Сначала ограничим чёрную ладью. Можно ли закрыть для неё одно поле и всё же оставить ей путь вперёд?', 'First, try restricting Black’s rook. Can you keep it off one square while still letting it pass through?'],
  },
  chorus: {
    title: ['Один ход для целого ряда', 'One move can carry a whole rank'],
    change: ['В «Хоре» цель — мат. Отдай приказ одной фигуре. Все твои фигуры того же типа получат тот же приказ.', 'Checkmate wins in Chorus. Pick one piece and all your other pieces of that type receive the same order.'],
    rule: ['Приказ задаёт направление и расстояние. Если выбранная пешка идёт на две клетки вперёд, другие пешки тоже пытаются пройти две. Каждая проверяет путь со своей клетки.', 'An order gives a direction and distance. If the chosen pawn goes two squares forward, the other pawns try to go two squares forward too. Each checks the path from its own square.'],
    exercise: ['Займи целый ряд за один ход. Прежде чем подтвердить приказ, проверь, кто двинется вместе с выбранной фигурой, а кто останется на месте.', 'Fill a whole rank in one turn. Before you confirm, check who will move with your chosen piece and who will stay put.'],
  },
  chimera: {
    title: ['Две фигуры могут стать одной', 'Two pieces can join forces'],
    change: ['В «Химере» мат по-прежнему заканчивает партию. Свои ладьи, слоны и кони могут объединяться попарно на одной клетке.', 'Checkmate still ends the game in Chimera. Your rooks, bishops and knights can join in pairs on one square.'],
    rule: ['Приведи одну фигуру на клетку другой своим обычным ходом. Теперь на доске химера. Она может ходить как любая из двух частей. Позже их можно разделить.', 'Move one piece onto the other using its normal move. On a later turn the combined piece chooses either member’s movement. The two can split again.'],
    exercise: ['Ладье мешают пешки. Сможет ли конь перенести её к чужому королю? Попробуй за три хода соединить пару, дать шах и разделиться.', 'Pawns are in the rook’s way. Can a knight carry it towards the enemy king? Fuse, give check and split in three turns.'],
  },
  signal: {
    title: ['Без связи с королём нельзя брать', 'Stay connected to capture'],
    change: ['В «Связи» мат остаётся целью. Фигура без связи может сделать обычный ход на свободное поле, но временно теряет взятия и шах.', 'Checkmate wins in Signal. A disconnected piece can make a normal move to an empty square, but temporarily loses its captures and checks.'],
    rule: ['Связь проходит по своим фигурам. Две фигуры соединены, если хотя бы одна защищает клетку другой своим шахматным ходом. Через несколько таких звеньев сигнал может дойти от короля до коня.', 'The signal travels through your pieces. Two pieces connect if either one guards the other’s square with its normal movement. A chain of these links can connect a distant knight to its king.'],
    exercise: ['Конь может допрыгнуть до чужой пешки. Сравните одно и то же взятие без помощи ладьи и с ней. Затем попробуйте выключить шах.', 'The knight can reach an enemy pawn. Try the same capture with and without a rook’s help. Then see if you can switch off a check.'],
  },
  echo: {
    title: ['Можно переиграть свой последний ход', 'You can replay your last move'],
    change: ['В «Эхе» побеждают матом. В начале у каждого по два жетона эха. Пока партия продолжается, жетон позволяет изменить решение после ответа соперника.', 'Checkmate wins in Echo. Each player starts with two echo tokens. While the game is still in progress you can spend a token to change a move after seeing the reply.'],
    rule: ['Отмените свой последний ход и ответ соперника. Из той же позиции сделайте другой ход. Соперник увидит замену и ответит заново.', 'Take back your last move and your opponent’s reply. Now you must play a different move. Your opponent sees the change and gets a fresh reply.'],
    exercise: ['Сравните два способа занять центр. Потом сыграйте за чёрных и найдите защиту там, где в обычных шахматах уже был бы мат.', 'Try two ways to take the centre. Then play Black and look for a defence in a position that would normally be checkmate.'],
  },
  veil: {
    title: ['Противника видно лишь частично', 'You can only see part of the opposing army'],
    change: ['В «Завесе» вы побеждаете, когда берёте короля. Каждый видит своих и клетки под их ударом. Остальное закрыто туманом.', 'In Veil you win by capturing the king. Each player sees their own pieces and the squares they attack. Everything else is covered by fog.'],
    rule: ['Пешка видит две передние диагонали. Поле прямо перед ней может быть скрыто. Разведка тратит один из двух зарядов, открывает участок 3 × 3 и оставляет вам ход.', 'A pawn sees the two forward diagonals. The square directly ahead can be hidden. Scouting spends one of your two charges to reveal a 3 × 3 area. You still get to move.'],
    exercise: ['У белой пешки впереди две клетки в тумане. Сравните, что вы узнаете, если пойти вслепую или сначала потратить заряд.', 'Two squares ahead of White’s pawn are hidden. Compare what you learn from trying a blind move and from scouting first.'],
  },
  synchro: {
    title: ['Оба хода происходят одновременно', 'Both moves happen together'],
    change: ['В начале раунда оба игрока тайно выбирают по одному ходу. Чтобы победить, возьмите чужого короля и сохраните своего до конца раунда.', 'In Synchro both players secretly choose one move per round. To win, capture the enemy king and keep your own alive until the round ends.'],
    rule: ['Пока оба не подтвердят приказы, вы видите свой ход и знаете, готов ли соперник. Когда оба готовы, фигуры движутся одновременно. Цель может ускользнуть, а другая фигура — встать на пути.', 'Your order stays secret until both players confirm. You can see when your opponent is ready. Both pieces then move at the same time. A target can escape, or someone else can get in the way.'],
    exercise: ['Вес пешки — 1, ладьи — 5. При столкновении тяжёлая фигура берёт лёгкую и сразу останавливается. Используйте это, чтобы спасти короля.', 'A pawn weighs 1 and a rook weighs 5. In a collision the heavier piece takes the lighter one and stops. Use that to save your king.'],
  },
  paradox: {
    title: ['Одна фигура может стоять в двух местах', 'One piece can occupy two squares'],
    change: ['В «Парадоксе» цель — мат. Целую фигуру, кроме короля, можно расщепить. Выберите два её хода на пустые клетки. Она займёт обе сразу. У каждой стороны может быть до двух таких пар.', 'Checkmate wins in Paradox. Pick a whole piece other than the king. Split it by choosing two moves to empty squares. It occupies both at once. Each side can have up to two such pairs.'],
    rule: ['Обе половины занимают клетки, но не дают шах. Попробуйте взять одну из них. Монета решит, где останется целая фигура. Если на другой клетке, взятие сорвётся.', 'Both halves occupy squares but neither can give check. Try to take one. A coin toss decides which square the whole piece stays on. If it’s the other square, the capture fails.'],
    exercise: ['Создайте две угрозы одним конём. Затем попробуйте взять раздвоенную ладью и найдите безопасный ход короля.', 'Split a knight to threaten two pieces at once. Try catching a split rook, then find a safe square for your king.'],
  },
  umbra: {
    title: ['Под каждой клеткой есть ещё одна', 'Every square has a second layer'],
    change: ['В «Изнанке» у каждой клетки два слоя — Явь и Тень. Оба видны. Фигуры ходят и берут внутри своего слоя. Чтобы победить, поставьте мат на том слое, где стоит чужой король.', 'Every square in Umbra has two visible layers, Waking and Shadow. Pieces move and capture within their own layer. Win by checkmating the enemy king on its current layer.'],
    rule: ['Переход между слоями занимает ход. Парная клетка должна быть пуста. На фигуре появится якорь ⚓. Обычный ход этой фигурой снимет якорь. Тогда она снова сможет перейти.', 'Crossing takes a turn. The matching square must be empty. An anchor ⚓ marks the piece that crossed. Move it normally to lift the anchor before it can cross again.'],
    exercise: ['Чёрная ладья в Тени хочет подняться в Явь. Закройте ей выход. Затем сыграйте за чёрных и найдите другой путь.', 'A black rook in Shadow wants to surface. Block its exit, then switch sides and find another way out.'],
  },
  market: {
    title: ['За взятия начисляют очки', 'Captures earn points'],
    change: ['В «Бирже» фигуры ходят по обычным правилам. Можно победить матом или получить отрыв в восемь очков и удержать его после ответа соперника.', 'Pieces move normally in Market. Win by checkmate or take an eight-point lead and hold it through the opponent’s reply.'],
    rule: ['За взятую фигуру вы получаете её текущую цену. Затем цена следующих фигур того же типа растёт для обоих игроков. Поэтому одна пешка в конце размена может стоить дороже слона.', 'A captured piece pays its current price. The price of that type then rises for both players. By the end of an exchange a pawn may be worth more than a bishop.'],
    exercise: ['Пешка уже стоит пять. Сначала вы попробуете выиграть за белых, а потом сами найдёте спасение за чёрных.', 'A pawn is already worth five. First play for the win as White, then switch sides and find a way to save Black.'],
  },
  seam: {
    title: ['Ладья может пройти через край', 'A rook can cross the edge'],
    change: ['В «Шве» побеждают матом. Когда пешка идёт вперёд без взятия, она сшивает левый и правый края своего нового ряда.', 'Checkmate wins in Seam. When a pawn advances without capturing, it stitches together the left and right edges of its new rank.'],
    rule: ['Через шов могут пройти ладьи и ферзи обоих цветов. Следующий шаг любой пешки без взятия перенесёт шов. При взятии он остаётся на месте.', 'Rooks and queens of both colours can cross the seam. The next pawn advance moves it to a new rank. Captures leave it in place.'],
    exercise: ['У белой ладьи есть короткий путь через край. Сумеют ли чёрные его закрыть?', 'White’s rook could take a shortcut across the edge. Can Black close it in time?'],
  },
  impostor: {
    title: ['У вас есть агент в чужой армии', 'You have an agent in the opposing army'],
    change: ['В «Самозванце» цель — мат. Перед партией каждый тайно выбирает одного чужого коня или слона. До раскрытия соперник ходит им как своей обычной фигурой.', 'Checkmate wins in Impostor. Before play each side secretly recruits an opposing knight or bishop. Until revealed, the opponent controls it like any other piece.'],
    rule: ['В свой ход можно раскрыть агента. Он идёт своим обычным способом на пустое поле под защитой вашей армии и меняет цвет. Поэтому заранее подготовьте ему безопасное место перехода.', 'On your turn you can reveal the agent. It moves normally onto an empty square guarded by your army and changes sides. Prepare a protected destination for its defection.'],
    exercise: ['Выберите агента за белых. Потом сыграйте за чёрных и откройте своей ладье путь к королю с помощью чужого слона.', 'Recruit an agent for White. Then play Black and use an enemy bishop to open your rook’s path to the king.'],
  },
  'two-faced': {
    title: ['Цвет клетки меняет ход фигуры', 'The square changes how a piece moves'],
    change: ['В «Двуликих» цель — мат. Цвет поля под фигурой задаёт её ход. На новом поле сразу меняются и угрозы. Король всегда делает обычный шаг.', 'Checkmate wins in Two-Faced. A piece moves according to the colour under it. Its attacks change as soon as it lands. The king always takes a normal step.'],
    rule: ['Например, со светлой клетки пешка идёт прямо и берёт наискось. С тёмной — идёт наискось на пустое поле и берёт прямо. Посмотрите на цвет клетки до выбора цели.', 'From a light square a pawn moves straight and captures diagonally. From a dark square it moves diagonally into an empty square and captures straight ahead. Check its starting square first.'],
    exercise: ['Попробуйте одной пешкой взять две фигуры в разных направлениях. Белый кружок на цели показывает светлую форму, чёрный — тёмную.', 'Try two different captures with the same pawn. A white dot marks the light form and a black dot the dark form.'],
  },
  doubles: {
    title: ['Одно взятие может убрать две фигуры', 'One capture can take two pieces off the board'],
    change: ['В «Двойниках» фигуры ходят обычно, цель — мат. В начале партии шесть открытых пар связывают белые фигуры с чёрными. Короли играют без пары.', 'Pieces move normally and checkmate wins in Doubles. At the start, six visible pairs each link a white piece with a black one. The kings have no doubles.'],
    rule: ['Если взять связанную фигуру, её двойник тоже снимается с доски. Одинаковые номера на белой и чёрной фигурах показывают пару. Перед разменом найдите обе фигуры и посчитайте, кто исчезнет.', 'Capturing a linked piece also removes its double. Matching numbers on a white piece and a black piece show the pair. Before an exchange, find both pieces and check what will disappear.'],
    exercise: ['Начнём с двух пар. Вы за чёрных. Прежде чем забрать белую пешку, выясните, какую цену придётся за неё заплатить.', 'Start with two pairs and play Black. Before taking a white pawn, find out what it would cost you.'],
  },
  'borrowed-strike': {
    title: ['Ладья берёт слона по диагонали', 'A rook takes a bishop diagonally'],
    change: ['Цель «Чужого удара» — мат. На пустое поле все ходят как обычно. Особое правило действует, когда конь, слон, ладья или ферзь берёт одну из этих четырёх фигур.', 'In Borrowed Strike, checkmate and moves to empty squares work as usual. A special rule applies when a knight, bishop, rook or queen captures one of those four pieces.'],
    rule: ['Берите так, как ходит жертва. Слона можно взять по диагонали, ладью по прямой, коня прыжком. Ладья, взявшая слона, останется ладьёй.', 'For that capture, borrow the victim’s move. Take a bishop on a diagonal, a rook in a straight line or a knight with an L-shaped jump. A rook that captures a bishop is still a rook.'],
    exercise: ['Ладья хочет объявить шах с линии f. Проверьте путь к одной клетке дважды. Сначала на ней будет слон, затем конь.', 'Your rook wants to give check along the f-file. Try reaching the same square when it holds a bishop and when it holds a knight.'],
  },
  fms: {
    title: ['Две вакансии или мат', 'Two jobs or checkmate'],
    change: ['Поставьте мат или устройте двух разных пешек на работу. За каждый трудовой договор вы получаете очко. Кто первым наберёт два, тот выиграл.', 'Checkmate wins. You can also win by hiring two different pawns. A signed contract is worth one point. First to two wins.'],
    rule: ['У каждого предприятия одно место. Белые ищут светлые таблички на c5 и f5, чёрные — тёмные на c4 и f4. Взятие пешки не отнимает заработанное очко.', 'Each job can be filled once. Look for light signs on c5 and f5 for White and dark signs on c4 and f4 for Black. Capturing a worker can’t take the point away.'],
    exercise: ['Начнём с «Квартального плана». Белой пешке нужен завод f5. По дороге получите печать у слона и подайте заявление через ладью. Потом сравните оба режима.', 'Start with Quarterly quota. Get White’s pawn to the factory on f5. You’ll earn a permit from a bishop and file through a rook, then compare the two modes.'],
  },
  'right-of-passage': {
    title: ['Проведите посла и удержите выход', 'Get your envoy to an exit and hold it'],
    change: ['Это гонка двух послов. Проведите своего к одному из двух выходов на противоположном краю и удержите клетку до начала своего следующего хода. Белые идут к b8 или g8, чёрные — к b1 или g1.', 'Two envoys race across a chessboard. Guide yours to one of two exits on the far edge and hold it until your next turn begins. White heads for b8 or g8, Black for b1 or g1.'],
    rule: ['Дипломатический иммунитет защищает посла от взятия. Шаха и мата здесь нет. Атака на выход мешает победе. Решайте, вести своего посла или перекрыть путь сопернику.', 'Diplomatic immunity protects each envoy from capture. There is no check or checkmate. An attack on an exit can stop a win. Decide whether to advance your envoy or cover your opponent’s exit.'],
    exercise: ['В начале у каждого по одному пропуску. Потратьте свой, чтобы белый посол перепрыгнул чужую пешку у g8. Успеет ли чёрная ладья помешать победе?', 'Each side starts with one pass. Spend yours to jump White’s envoy over the pawn near g8. Can Black’s rook still stop a win?'],
  },
} as const satisfies Record<string, Opening>

export type TutorialGame = keyof typeof tutorialOpenings
