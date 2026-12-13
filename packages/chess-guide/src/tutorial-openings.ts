type Words = readonly [ru: string, en: string]
interface Opening { title: Words; change: Words; rule: Words; exercise: Words }

export const tutorialOpenings = {
  remorse: {
    title: ['У взятия есть последствия', 'Capturing changes a piece'],
    change: ['Цель Remorse — поставить мат. Когда фигура впервые берёт соперника, её дальнейшие возможности могут измениться.', 'Checkmate wins in Remorse. When a piece captures for the first time, what it can do afterwards may change.'],
    rule: ['После первого взятия пешкой бросают кубик. Например, при вине она может идти на пустое поле, но теряет взятия и шах. Прежде чем разменивать фигуру, подумайте, потребуется ли она для атаки после взятия.', 'After a pawn’s first capture it rolls a die. With guilt, for example, it can move to an empty square but cannot capture or give check. Before exchanging, consider whether you need that piece to keep attacking.'],
    exercise: ['Вы проведёте белую пешку с e2 на e4. После ответа чёрных возьмёте пешку на d5 и увидите, что выпало именно вашей пешке.', 'Move the white pawn from e2 to e4. After Black replies, capture on d5 and see which reaction your pawn receives.'],
  },
  overdrive: {
    title: ['Взятия заряжают приёмы', 'Captures power special moves'],
    change: ['В «Форсаже» побеждают матом. У каждой стороны есть ещё и запас энергии. Его пополняют взятия и новые шахи.', 'Checkmate wins in Overdrive. Each side also has an energy reserve, filled by captures and new checks.'],
    rule: ['Одна банка (3 энергии) покупает разовый импульс. Две (6 энергии) дают фигуре три своих хода с бесплатным приёмом, включая ход включения. Вы выбираете между эффектом сейчас и серией ходов.', 'One bank (3 energy) buys a one-off impulse. Two (6 energy) give a piece three of your turns with a free ability, including the activation turn. Choose between an immediate effect and a sequence.'],
    exercise: ['Включите «Импульс» для ладьи и укажите коня на её линии. Таран сдвинет коня, если за ним есть место. Проверьте заряд до и после хода. Обычные ходы можно повторить отдельно.', 'Choose Impulse for the rook and target the knight on its line. Ram pushes the knight if there is space behind it. Watch the energy before and after. Ordinary moves are available separately.'],
  },
  colossus: {
    title: ['Армия против босса', 'Your army faces a boss'],
    change: ['В «Колоссе» цель охоты — снять у босса всё здоровье и сохранить своего короля. У фигур тоже есть здоровье, поэтому попадание может только ранить.', 'In a Colossus hunt, bring the boss to zero health while keeping your king alive. Your pieces have health too, so a hit may only wound them.'],
    rule: ['Сначала доска показывает, куда ударит босс. Пока вы распоряжаетесь своей армией, можно отвести фигуру, прикрыть её или атаковать. Затем босс выполняет показанный замысел.', 'The board shows where the boss is about to strike. Use your commands to move a piece to safety, protect it or attack. The boss then carries out its announced attack.'],
    exercise: ['Найдите белого короля на e1. Посмотрите на линию луча и тень с f2, затем выведите короля из-под обоих ударов.', 'Find the white king on e1. Look at the ray and the shadow attacking from f2, then move the king clear of both.'],
  },
  wildcard: {
    title: ['К шахматам добавляется рука карт', 'You also hold a hand of cards'],
    change: ['В «Джокере» по-прежнему нужен мат. В свою очередь вы можете сделать шахматный ход или сыграть карту с руки. У каждой карты своё действие.', 'Checkmate still wins in Wildcard. On your turn you can make a chess move or play a card from your hand. Each card changes what that turn allows.'],
    rule: ['«Карантин» временно запрещает противнику останавливаться на выбранной пустой клетке. В этот же ход вы передвигаете свою фигуру. Другая карта может задать иной порядок действий.', 'Quarantine temporarily prevents an enemy piece from landing on an empty square you choose. You also move one of your pieces that turn. Other cards have their own instructions.'],
    exercise: ['Выберите «Карантин» в руке и закройте пустую клетку, например g6 перед ладьёй g7. Затем передвиньте коня c3 и найдите метку, которая ограничит ответ чёрных.', 'Choose Quarantine from your hand and close an empty square, such as g6 in front of the rook on g7. Then move your c3 knight and find the mark that limits Black’s reply.'],
  },
  chorus: {
    title: ['Один ход для целого ряда', 'One move can carry a whole rank'],
    change: ['В «Хоре» цель — мат. Вы выбираете одну фигуру, а остальные свои фигуры того же типа получают тот же приказ.', 'Checkmate wins in Chorus. Pick one piece and all your other pieces of that type receive the same order.'],
    rule: ['Приказ задаёт направление и расстояние. Если выбранная пешка идёт на две клетки вперёд, другие пешки тоже пытаются пройти две. Каждая проверяет путь со своей клетки.', 'An order gives a direction and distance. If the chosen pawn goes two squares forward, the other pawns try to go two squares forward too. Each checks the path from its own square.'],
    exercise: ['Прикажите пешке a2 пойти на a4. Перед ходом посмотрите на весь белый пешечный ряд, а после него — какие пешки дошли до четвёртой горизонтали.', 'Order the pawn on a2 to go to a4. Look at the whole white pawn rank before the move, then see which pawns reached the fourth rank.'],
  },
  chimera: {
    title: ['Две фигуры могут стать одной', 'Two pieces can join forces'],
    change: ['В «Химере» мат по-прежнему заканчивает партию. Свои ладьи, слоны и кони могут объединяться попарно на одной клетке.', 'Checkmate still ends the game in Chimera. Your rooks, bishops and knights can join in pairs on one square.'],
    rule: ['Подведите одну фигуру к другой её обычным ходом. Получившаяся химера в свой следующий ход выбирает способ движения одной из частей. Позже их можно разделить.', 'Move one piece onto the other using its normal move. On a later turn the combined piece chooses either member’s movement. The two can split again.'],
    exercise: ['Соедините ладью d1 с конём d3. Затем попробуйте перепрыгнуть заслон: конь перенесёт ладью вместе с собой.', 'Join the rook on d1 to the knight on d3. Then try jumping over a blocker: the knight will carry the rook along.'],
  },
  signal: {
    title: ['Для взятия нужна связь с королём', 'Capturing needs a connection to the king'],
    change: ['В «Связи» мат остаётся целью. Фигура без связи может сделать обычный ход на свободное поле, но временно теряет взятия и шах.', 'Checkmate wins in Signal. A disconnected piece can make a normal move to an empty square, but temporarily loses its captures and checks.'],
    rule: ['Связь проходит по своим фигурам. Две фигуры соединены, если хотя бы одна защищает клетку другой своим шахматным ходом. Через несколько таких звеньев сигнал может дойти от короля до коня.', 'The signal travels through your pieces. Two pieces connect if either one guards the other’s square with its normal movement. A chain of these links can connect a distant knight to its king.'],
    exercise: ['У белого коня c3 нет связи. Переведите его на b1 и посмотрите, как восстановится путь к королю. В следующей позиции связь позволит коню взять пешку.', 'The white knight on c3 is disconnected. Move it to b1 and watch its path to the king return. In the next position a connection will let the knight capture a pawn.'],
  },
  echo: {
    title: ['Можно переиграть свой последний ход', 'You can replay your last move'],
    change: ['В «Эхе» ставят обычный мат, но у каждого со старта есть два жетона эха. Пока партия продолжается, жетон позволяет изменить решение после ответа соперника.', 'Ordinary checkmate wins in Echo, and each player starts with two echo tokens. During the game, a token lets you change a decision after seeing the opponent’s reply.'],
    rule: ['Верните свой предыдущий ход вместе с ответом соперника. Из восстановленной позиции выберите другой законный ход. Соперник видит замену и отвечает заново.', 'Take back your previous move and the opponent’s reply together. From the restored position choose a different legal move. Your opponent sees the replacement and gets a fresh reply.'],
    exercise: ['Сыграйте e2–e4 и дождитесь e7–e5. Затем потратьте жетон и сравните, что изменится, если вместо этого начать пешкой d2.', 'Play e2–e4 and let Black reply e7–e5. Then spend a token and see what changes if you open with the d2 pawn instead.'],
  },
  veil: {
    title: ['Противника видно лишь частично', 'You can only see part of the opposing army'],
    change: ['В «Завесе» вы побеждаете, когда берёте короля. Каждый видит своих и клетки под их ударом. Остальное закрыто туманом.', 'In Veil you win by capturing the king. Each player sees their own pieces and the squares they attack. Everything else is covered by fog.'],
    rule: ['Пешка видит две передние диагонали. Клетка прямо перед ней может быть скрыта. Разведка открывает участок 3 × 3, после чего в этот же ход можно передвинуть фигуру.', 'A pawn sees its two forward diagonals. The square directly ahead can be hidden. Scouting reveals a 3 × 3 area, and you still get to move a piece that turn.'],
    exercise: ['Осмотрите путь белой пешки e2. Разведка покажет, почему она может дойти до e3 и что мешает ей пройти сразу на e4.', 'Look at the route ahead of the white pawn on e2. Scout it to find out why e3 is reachable and what blocks the double step to e4.'],
  },
  synchro: {
    title: ['Оба хода происходят одновременно', 'Both moves happen together'],
    change: ['В «Синхроне» оба игрока тайно выбирают по ходу в одном раунде. Чтобы победить, возьмите чужого короля и сохраните своего до конца раунда.', 'In Synchro both players secretly choose one move per round. To win, capture the enemy king and keep your own alive at the end of that round.'],
    rule: ['До раскрытия вы видите свой приказ и готовность соперника. Когда оба подтвердят, фигуры идут по маршрутам одновременно. Поэтому цель может уйти, а встречная фигура — перехватить атакующую.', 'Before the reveal you see your own order and whether your opponent is ready. Once both confirm, pieces travel at the same time. A target can escape, and a piece moving into the path can intercept.'],
    exercise: ['Белая пешка b3 подстерегает ладью. Отдайте приказ на a4, хотя клетка пока пуста, и посмотрите, кто окажется там при вскрытии.', 'The white pawn on b3 can ambush a rook. Order it to a4 while that square is still empty and watch who arrives when the orders are revealed.'],
  },
  paradox: {
    title: ['Одна фигура может стоять в двух местах', 'One piece can occupy two squares'],
    change: ['В «Парадоксе» цель — мат. Вместо обычного хода можно расщепить свою цельную фигуру, кроме короля, между двумя пустыми клетками, на которые она могла бы пойти.', 'Checkmate wins in Paradox. Instead of moving, you can split a whole piece other than the king between two empty squares it could move to.'],
    rule: ['Обе половины занимают клетки, но не дают шах. При попытке взятия монета решает, какая половина станет целой. Остаться может дальняя, поэтому рассчитывайте и на то, что взятие сорвётся.', 'Both halves occupy squares but cannot give check. A capture attempt calls for a coin toss to decide which half becomes whole. It can be the more distant one, so plan for the capture to fail.'],
    exercise: ['Разделите коня e4 между d6 и f6. Затем увидите, как попытка взятия меняет положение на доске.', 'Split the knight on e4 between d6 and f6. Then see how a capture attempt changes the position.'],
  },
  umbra: {
    title: ['Под каждой клеткой есть ещё одна', 'Every square has a second layer'],
    change: ['В «Изнанке» над одной координатой расположены два открытых слоя — Явь и Тень. Фигуры ходят и берут внутри своего слоя. Королю ставят мат там, где он находится.', 'In Umbra every coordinate has two visible layers, Waking and Shadow. Pieces move and capture within their own layer. A king can be checkmated on its current layer.'],
    rule: ['Переход между слоями занимает ход. Парная клетка должна быть пуста. После перехода фигура должна сходить на другую координату, прежде чем сможет сменить слой снова.', 'Crossing layers takes a turn. The matching square must be empty. After crossing, that piece must move to another coordinate before it can cross again.'],
    exercise: ['Под a4 уже стоит чёрная ладья. Поставьте ладью a1 на a4 в Яви и увидите, почему чёрная не сможет выйти наверх. Затем сыграете за чёрных и уведёте её внутри Тени.', 'A black rook already stands below a4. Move the waking rook from a1 to a4 to seal the other rook’s exit. Then play Black and move the trapped rook within Shadow.'],
  },
  market: {
    title: ['За взятия начисляют очки', 'Captures earn points'],
    change: ['В «Бирже» фигуры ходят по обычным правилам. Можно победить матом или получить отрыв в восемь очков и удержать его после ответа соперника.', 'Pieces move normally in Market. Win by checkmate or take an eight-point lead and hold it through the opponent’s reply.'],
    rule: ['За взятую фигуру вы получаете её текущую цену. Затем цена следующих фигур того же типа растёт для обоих игроков. Поэтому одна пешка в конце размена может стоить дороже слона.', 'A captured piece pays its current price. The price of that type then rises for both players. By the end of an exchange a pawn may be worth more than a bishop.'],
    exercise: ['В учебной позиции пешка уже стоит пять очков. Возьмите её ладьёй a4 на a6, затем попробуйте за чёрных сократить разрыв в счёте.', 'In this position a pawn already pays five points. Capture it on a6 with the a4 rook, then take Black’s side and try to cut the lead.'],
  },
  seam: {
    title: ['Ладья может пройти через край', 'A rook can cross the edge'],
    change: ['В «Шве» цель — мат. Ход пешки открывает проход между левым и правым краями на той горизонтали, где пешка остановилась.', 'Checkmate wins in Seam. A pawn move opens a passage between the left and right edges on the rank where the pawn lands.'],
    rule: ['На этой горизонтали ладьи и ферзи обеих сторон могут перейти с линии a на h и обратно. Следующий ход пешки переносит шов на её конечную горизонталь и закрывает прежний проход.', 'On that rank, rooks and queens of either side can cross from the a-file to the h-file and back. The next pawn move shifts the seam to its landing rank and closes the old passage.'],
    exercise: ['Проведите пешку с e3 на e4. Когда четвёртый ряд откроется, проверьте короткий путь ладьи с a4 на h4.', 'Move the e3 pawn to e4. Once rank four opens, try the rook’s shortcut from a4 to h4.'],
  },
  impostor: {
    title: ['У вас есть агент в чужой армии', 'You have an agent in the opposing army'],
    change: ['В «Самозванце» цель — мат. Перед партией каждый тайно выбирает одного чужого коня или слона. До раскрытия соперник ходит им как своей обычной фигурой.', 'Checkmate wins in Impostor. Before play each side secretly recruits an opposing knight or bishop. Until revealed, the opponent controls it like any other piece.'],
    rule: ['В свой ход можно раскрыть агента. Он идёт своим обычным способом на пустое поле под защитой вашей армии и меняет цвет. Поэтому заранее подготовьте ему безопасное место перехода.', 'On your turn you can reveal the agent. It moves normally onto an empty square guarded by your army and changes sides. Prepare a protected destination for its defection.'],
    exercise: ['За белых завербуйте коня b8. Во второй позиции вы сыграете за чёрных и укроете завербованного слона под защитой пешки.', 'As White, recruit the knight on b8. In the next position you will play Black and bring a recruited bishop under a pawn’s protection.'],
  },
  'two-faced': {
    title: ['Цвет клетки меняет ход фигуры', 'The square changes how a piece moves'],
    change: ['В «Двуликих» цель — мат. У фигур две формы. То, как фигура пойдёт сейчас, задаёт клетка под ней. После хода форму задаст новая клетка. Подпись на доске показывает цвет клетки.', 'Checkmate wins in Two-Faced. Pieces have two forms. The square under a piece determines its move now. The square it lands on determines its next form. The board label identifies the square colour.'],
    rule: ['Например, со светлой клетки пешка идёт прямо и берёт наискось. С тёмной — идёт наискось на пустое поле и берёт прямо. Посмотрите на цвет клетки до выбора цели.', 'From a light square a pawn moves straight and captures diagonally. From a dark square it moves diagonally into an empty square and captures straight ahead. Check its starting square first.'],
    exercise: ['Белая пешка на тёмной e3 может взять чёрную пешку прямо перед собой. На e4 она сменит форму, и следующее взятие станет диагональным.', 'The white pawn on dark e3 can take the black pawn directly ahead. On e4 its form changes, and its next capture will be diagonal.'],
  },
  doubles: {
    title: ['Взятие может стоить вам своей фигуры', 'A capture can cost you one of your own pieces'],
    change: ['В «Двойниках» фигуры ходят обычно, цель — мат. В начале партии шесть открытых пар связывают белые фигуры с чёрными. Короли играют без пары.', 'Pieces move normally and checkmate wins in Doubles. At the start, six visible pairs each link a white piece with a black one. The kings have no doubles.'],
    rule: ['Если взять связанную фигуру, её двойник тоже снимается с доски. Одинаковые номера на белой и чёрной фигурах показывают пару. Перед разменом найдите обе фигуры и посчитайте, кто исчезнет.', 'Capturing a linked piece also removes its double. Matching numbers on a white piece and a black piece show the pair. Before an exchange, find both pieces and check what will disappear.'],
    exercise: ['Вы играете за чёрных. Слон c6 может взять белую пешку a4, но её двойник — ваш ферзь h5. Сначала найдите обе отметки, затем попробуйте взятие.', 'You play Black. The c6 bishop can take the white pawn on a4, but its double is your queen on h5. Find their matching marks before trying the capture.'],
  },
  'borrowed-strike': {
    title: ['Способ взятия подсказывает цель', 'The target tells you how to capture it'],
    change: ['В «Чужом ударе» мат и мирные ходы остаются привычными. Особое правило действует, когда конь, слон, ладья или ферзь берёт одну из этих четырёх фигур.', 'In Borrowed Strike, checkmate and moves to empty squares work as usual. A special rule applies when a knight, bishop, rook or queen captures one of those four pieces.'],
    rule: ['Атакующий идёт способом жертвы. Слона берут по диагонали, ладью по прямой, коня прыжком. После взятия нападающий остаётся фигурой своего типа.', 'The attacker uses the victim’s movement. Capture a bishop along a diagonal, a rook in a straight line and a knight with an L-shaped leap. The attacker keeps its own identity afterwards.'],
    exercise: ['На d4 стоит белая ладья, на f6 — чёрный слон. Если e5 свободно, ладья может взять слона по его диагонали. Затем сравните позицию с конём на f6.', 'A white rook stands on d4 and a black bishop on f6. With e5 clear, the rook can take the bishop along its diagonal. Then compare what happens with a knight on f6.'],
  },
  fms: {
    title: ['О чем игра', 'About the game'],
    change: ['Два управления соревнуются за квартальную премию. Поставьте мат или устройте двух разных пешек на работу. У белых вакансии на c5 и f5, у черных на c4 и f4.', 'Two offices compete for a quarterly bonus. Checkmate or get two different pawns hired. White has jobs on c5 and f5, Black on c4 and f4.'],
    rule: ['Пешка получает печать, когда сама приходит под защиту слона. На вакансии ей нужна открытая линия до ладьи. Тогда заявление подано, и у соперника один ход, чтобы помешать.', 'A pawn earns a permit by moving under a bishop’s protection. At a job square, a clear line to a rook files the application. Your opponent has one move to stop it.'],
    exercise: ['В первом примере белой пешке e4 нужно попасть на завод f5 с белой табличкой. Слон c3 поможет ей получить право на один шаг вбок.', 'In the first position the white pawn on e4 needs to reach the factory with the white plate on f5. The c3 bishop can give it one sideways move.'],
  },
  'right-of-passage': {
    title: ['О чем игра', 'About the game'],
    change: ['Это гонка двух послов. Проведите своего к одному из двух выходов на противоположном краю и удержите клетку до начала своего следующего хода. Белые идут к b8 или g8, чёрные — к b1 или g1.', 'Two envoys race across a chessboard. Guide yours to one of two exits on the far edge and hold it until your next turn begins. White heads for b8 or g8, Black for b1 or g1.'],
    rule: ['Дипломатический иммунитет защищает посла от взятия. Шаха и мата здесь нет. Обычно для победы нужен выход вне боя. Допуск позволяет выдержать одну атаку. Решайте, вести своего посла или перекрыть выход сопернику.', 'Diplomatic immunity protects each envoy from capture. There is no check or checkmate. A safe exit normally wins. A permit lets you withstand one attack. Decide whether to advance your envoy or cover your opponent’s exit.'],
    exercise: ['Пешка закрыла дорогу к g8. Попробуйте перепрыгнуть её за один пропуск, затем посмотрите, как соперник может удержать выход.', 'A pawn blocks the road to g8. Spend one pass to jump it, then see how your opponent can keep the exit closed.'],
  },
} as const satisfies Record<string, Opening>

export type TutorialGame = keyof typeof tutorialOpenings
