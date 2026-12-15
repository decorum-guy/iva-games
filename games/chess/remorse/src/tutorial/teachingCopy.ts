import type { Copy, TeachingBeat } from './lessonTypes'

const copy = (ru: string, en: string): Copy => ({ ru, en })

/**
 * Required explanations belong to the action that caused them. Keeping these
 * beats outside the step list preserves the indices in existing learning saves.
 * Each beat is held until the learner chooses its next action.
 */
export const TEACHING_BEATS: Readonly<Record<string, readonly TeachingBeat[]>> = {
  'capture-and-roll': [
    {
      id: 'first-reaction-four',
      title: copy('Выпало 4 — без изменений', 'Rolled 4 — unaffected'),
      text: copy(
        'Пешка на d5 по-прежнему может ходить, брать и давать шах.',
        'Your pawn on d5 can still move, capture and give check.',
      ),
      rule: copy(
        'Она запомнила этот результат. Следующее обычное взятие обойдётся без кубика.',
        'It remembers this result. Its next ordinary capture will not need a roll.',
      ),
      action: copy(
        'Все результаты кубика',
        'All die results',
      ),
      focus: { square: 'd5', subject: 'piece' },
    },
    {
      id: 'first-dice-legend',
      title: copy('Что означают числа', 'What the numbers mean'),
      text: copy(
        'При 4 и 5 пешка остаётся в норме. Выберите другое число, чтобы сравнить то же взятие на доске.',
        'A 4 or 5 leaves the pawn unaffected. Choose another number to see what the same capture would do.',
      ),
      action: copy(
        'Взятые фигуры',
        'Captured pieces',
      ),
      diceLegend: true,
    },
  ],
  'guilt-roll': [
    {
      id: 'rook-feels-guilt',
      title: copy('Выпало 2 — вина', 'Rolled 2 — guilt'),
      text: copy(
        'Ладья сожалеет о взятии пешки. Теперь она может ходить, но не берёт и не даёт шах.',
        'The rook regrets taking the pawn. It can still move, but cannot capture or give check.',
      ),
      rule: copy(
        'Ладья остаётся на доске и по-прежнему закрывает линии других фигур.',
        'The rook stays on the board and still blocks other pieces’ lines.',
      ),
      action: copy(
        'Посмотреть ход короля',
        'Watch the king move',
      ),
      focus: { square: 'c4', subject: 'piece' },
    },
  ],
  'guilt-forbids-capture': [
    {
      id: 'guilt-capture-refused',
      title: copy('Вина остановила взятие', 'Guilt stopped the capture'),
      text: copy(
        'Вина запрещает взятие. Ладья осталась на c4, чёрная пешка — на d4.',
        'Guilt prevents the capture. The rook stays on c4, and the black pawn stays on d4.',
      ),
      rule: copy('Но на пустую клетку ладья ходить может.', 'The rook can still move to an empty square.'),
      action: copy('Сходить без взятия', 'Try a quiet move'),
    },
  ],
  'devastation-roll': [
    {
      id: 'rook-devastated',
      title: copy('Выпало 1 — опустошение', 'Rolled 1 — devastation'),
      text: copy(
        'Ладья застыла на c4. Теперь она только перекрывает линию.',
        'The rook is frozen on c4. All it can do now is block the file.',
      ),
      rule: copy(
        'Ладья не ходит и не атакует. Без помощи она исчезнет через три цикла. Один цикл — по ходу каждой стороны.',
        'The rook cannot move or attack. Without help it disappears after three cycles. A cycle is one turn by each side.',
      ),
      action: copy('Посмотреть отсчёт', 'Look at the countdown'),
      focus: { square: 'c4', subject: 'piece' },
    },
  ],
  'devastated-immobile': [
    {
      id: 'devastation-move-refused',
      title: copy('Опустошение не даёт двигаться', 'Devastation prevents movement'),
      text: copy(
        'Ладья осталась на c4. Даже ход на пустую клетку ей недоступен.',
        'The rook stayed on c4. It cannot even move to an empty square.',
      ),
      rule: copy(
        'Пока ладья на доске, она всё ещё перекрывает линии других фигур.',
        'While it remains on the board, it still blocks other pieces’ lines.',
      ),
      action: copy('Узнать о милосердии', 'Learn about mercy'),
    },
  ],
  'mercy-capture': [
    {
      id: 'mercy-without-reaction',
      title: copy('Милосердие — без кубика', 'Mercy — no die roll'),
      text: copy(
        'Ладья взяла опустошённого коня. При милосердном взятии нет ни броска, ни повтора запомненной реакции.',
        'The rook took the devastated knight. Mercy captures neither roll the die nor repeat a remembered reaction.',
      ),
      rule: copy(
        'Взятие засчитано, ладья в норме. Даже за опустошённого слона пришлось бы заплатить. Причину увидим дальше.',
        'The capture counts and the rook is fine. Even a devastated bishop would carry a penalty. You’ll see why shortly.',
      ),
      action: copy(
        'Проверить срок',
        'Check the deadline',
      ),
      focus: { square: 'c4', subject: 'piece' },
    },
  ],
  'start-two-cures': [
    {
      id: 'bishop-started-healing',
      title: copy('Лечение началось', 'Healing has begun'),
      text: copy(
        'Слон на e3 лечит всех своих соседей сразу. Ладья e4 стоит перед ним, а конь f4 — по диагонали. Поле лечения подсвечено.',
        'The bishop on e3 heals all adjacent allies at once. The e4 rook is straight ahead and the f4 knight is diagonally adjacent. The highlighted squares show its reach.',
      ),
      rule: copy(
        'Ход слона запустил лечение. Нужна ещё пара ходов рядом с ним. Сначала ходят чёрные, затем белые.',
        'The bishop’s move starts treatment. Both pieces need one more pair of turns beside it, first Black’s and then White’s.',
      ),
      action: copy(
        'Ход чёрных',
        'Black’s turn',
      ),
      focus: { square: 'e3', subject: 'piece' },
    },
  ],
  'cure-two-pieces': [
    {
      id: 'bishop-cured-both',
      title: copy('Ладья и конь исцелены', 'The rook and knight are healed'),
      text: copy(
        'Прошёл полный цикл. Слон снял вину ладьи и опустошение коня.',
        'A full cycle has passed. The bishop cleared the rook’s guilt and the knight’s devastation.',
      ),
      rule: copy(
        'Оба снова ходят и атакуют. Счётчик исчез, конь спасён.',
        'Both pieces can move and attack again. The countdown is gone. Your knight is safe.',
      ),
      action: copy(
        'Продолжить',
        'Continue',
      ),
      focus: { square: 'f4', subject: 'piece' },
    },
  ],
  'bishop-pacifism': [
    {
      id: 'bishop-refuses-capture',
      title: copy('Слон — пацифист', 'The bishop is a pacifist'),
      text: copy(
        'Слон остался на e3. Пешка на c5 в безопасности.',
        'The bishop stays on e3. The pawn on c5 is safe.',
      ),
      rule: copy(
        'Слоны ходят по диагонали, но никогда не берут и не шахуют.',
        'Bishops move diagonally, but never capture or give check.',
      ),
      action: copy('Снова взять ладьёй', 'Capture with the rook again'),
    },
  ],
  'remembered-guilt': [
    {
      id: 'guilt-returns-from-memory',
      title: copy('Вина вернулась без броска', 'Guilt returned without a roll'),
      text: copy(
        'Ладья снова взяла пешку и снова почувствовала вину.',
        'The rook took another pawn and feels guilty again.',
      ),
      rule: copy(
        'Лечение снимает текущее состояние, но фигура помнит свою реакцию на взятие.',
        'Healing clears the current state, but the piece remembers how it reacts to captures.',
      ),
      action: copy('Узнать о взятии слона', 'Learn about taking a bishop'),
      focus: { square: 'e6', subject: 'piece' },
    },
  ],
  'bishop-capture-cost': [
    {
      id: 'knight-devastated-by-bishop',
      title: copy('Взятие слона опустошило коня', 'Taking the bishop devastated the knight'),
      text: copy(
        'Конь взял слона — и сразу получил опустошение, без кубика. Даже первое взятие коня здесь не спасает.',
        'The knight took a bishop and was immediately devastated, without a roll. Even its first-capture exemption does not protect it here.',
      ),
      rule: copy(
        'За взятие слона не страдают король и фигуры в ярости. Дальше вы попробуете оба исключения.',
        'The king and berserk pieces can capture bishops safely. You will try both exceptions later.',
      ),
      action: copy(
        'Следующий урок',
        'Next lesson',
      ),
      focus: { square: 'e5', subject: 'countdown' },
    },
  ],
  'start-shame': [
    {
      id: 'enemy-bishop-shame-started',
      title: copy('Слон вызывает стыд у противника', 'A bishop shames enemy pieces'),
      text: copy(
        'Ладья пока в норме. Стыд подействует, если она останется рядом со слоном ещё на ход чёрных и ход белых.',
        'The rook is still safe. Shame takes effect if it stays beside the bishop for Black’s turn and White’s next turn.',
      ),
      rule: copy(
        'Сначала придёт вина, потом опустошение. На третьем этапе ладья станет вашей. Конь на d4 в ярости, стыд на него не действует.',
        'First comes guilt, then devastation. On the third stage the rook joins you. The berserk knight on d4 is immune to shame.',
      ),
      action: copy(
        'Ход чёрных',
        'Black’s turn',
      ),
      focus: { square: 'e3', subject: 'piece' },
    },
  ],
  'shame-does-not-stack': [
    {
      id: 'shame-caused-guilt',
      title: copy('Первый цикл — вина', 'First cycle — guilt'),
      text: copy(
        'После первой пары ходов ладья чувствует вину. Она ещё ходит, но уже не берёт и не даёт шах.',
        'After one pair of turns the rook feels guilty. It can still move, but it can no longer capture or give check.',
      ),
      rule: copy(
        'Второй слон не ускоряет стыд. Уход от обоих остановит отсчёт, но уже полученная вина останется.',
        'The second bishop does not speed up shame. Moving away from both stops the countdown, but guilt already received remains.',
      ),
      action: copy('Посмотреть следующий цикл', 'Watch the next cycle'),
      focus: { square: 'e4', subject: 'piece' },
    },
  ],
  'shame-devastation': [
    {
      id: 'shame-caused-devastation',
      title: copy('Второй цикл — опустошение', 'Second cycle — devastation'),
      text: copy(
        'Ладья осталась рядом со слонами ещё на пару ходов. Вина сменилась опустошением, и ладья замерла.',
        'The rook stayed beside the bishops for another pair of turns. Guilt gave way to devastation. The rook is frozen.',
      ),
      rule: copy(
        'Ещё через цикл рядом со слоном ладья перейдёт к вам — раньше, чем успеет исчезнуть.',
        'After one more cycle beside the bishop, the rook will join your side before it can disappear.',
      ),
      action: copy('Посмотреть обращение', 'Watch the conversion'),
      focus: { square: 'e4', subject: 'piece' },
    },
  ],
  'convert-rook': [
    {
      id: 'rook-joined-white',
      title: copy('Ладья перешла к белым', 'The rook has joined White'),
      text: copy(
        'После третьей пары ходов ладья перешла к белым. Вина забыта, счёт взятий обнулился.',
        'After the third pair of turns the rook joined White. It has forgotten its guilt and its capture count is back to zero.',
      ),
      rule: copy(
        'Материал перешёл к вам. Взятия не было — значок под именем не добавляется.',
        'The material changed sides. There was no capture, so no captured-piece icon is added.',
      ),
      action: copy(
        'Продолжить',
        'Continue',
      ),
      focus: { square: 'e4', subject: 'piece' },
    },
  ],
  'rebirth-new-roll': [
    {
      id: 'reborn-rook-new-reaction',
      title: copy('Выпало 4 — без изменений', 'Rolled 4 — unaffected'),
      text: copy(
        'После обращения это первое взятие ладьи. Она бросила кубик заново и получила другую реакцию.',
        'This is the rook’s first capture since changing sides. It rolled again and received a different reaction.',
      ),
      rule: copy(
        'Теперь ладья помнит четвёрку. При обычном взятии она останется в норме.',
        'It now remembers the 4. An ordinary capture will leave it unaffected.',
      ),
      action: copy(
        'Защита от стыда',
        'Defending against shame',
      ),
      focus: { square: 'e6', subject: 'piece' },
    },
  ],
  'parry-shame': [
    {
      id: 'friendly-bishop-stopped-shame',
      title: copy('Защита сразу, лечение позже', 'Protection now, healing later'),
      text: copy(
        'Ваш слон встал рядом с ладьёй и сразу остановил стыд от чужого слона.',
        'Your bishop moved beside the rook and immediately stopped the enemy bishop’s shame.',
      ),
      rule: copy(
        'Вина пока остаётся. Для исцеления нужно пробыть рядом целый цикл.',
        'The rook still feels guilty. The cure takes a full cycle together.',
      ),
      action: copy(
        'Ход чёрных',
        'Black’s turn',
      ),
      focus: { square: 'e4', subject: 'piece' },
    },
  ],
  'protected-cure-matures': [
    {
      id: 'protected-rook-healed',
      title: copy('Вина снята', 'Guilt is cleared'),
      text: copy(
        'Свой слон провёл рядом с ладьёй полный цикл и снял вину. Чужой слон ей больше не мешает, пока свой рядом.',
        'Your bishop stayed beside the rook for a full cycle and cured its guilt. The enemy bishop cannot harm it while yours is nearby.',
      ),
      action: copy('Узнать о помощи короля', 'Learn about the king’s help'),
      focus: { square: 'e4', subject: 'piece' },
    },
  ],
  'rally-two-pieces': [
    {
      id: 'king-rallied-allies',
      title: copy('Король поддержал своих', 'The king rallied its allies'),
      text: copy(
        'Король сразу снял вину ладьи и опустошение коня. Он помогает всем своим на восьми соседних клетках, даже по диагонали.',
        'The king immediately cleared the rook’s guilt and the knight’s devastation. Its aid reaches all allies on the eight neighboring squares, including diagonals.',
      ),
      rule: copy(
        'Пока свои фигуры рядом с королём, они защищены от стыда. На ярость и вражеские фигуры эта помощь не действует.',
        'Allies stay protected from shame while beside their king. This help does not affect berserk or enemy pieces.',
      ),
      action: copy(
        'Ход чёрных',
        'Black’s turn',
      ),
      focus: { square: 'g2', subject: 'piece' },
    },
  ],
  'king-captures-without-roll': [
    {
      id: 'king-unaffected-by-capture',
      title: copy('Королю кубик не нужен', 'The king needs no die'),
      text: copy(
        'Король взял слона и остался в норме. Он не получает состояний и не переходит в другую армию.',
        'The king took the bishop and stayed unaffected. It cannot receive these states or change sides.',
      ),
      rule: copy(
        'Оставлять короля под шахом нельзя — даже в надежде на удачный кубик. Ход должен быть безопасен при любом результате.',
        'You cannot leave your king in check and hope for a lucky roll. A move must be safe for every possible result.',
      ),
      action: copy(
        'Следующий урок',
        'Next lesson',
      ),
      focus: { square: 'h2', subject: 'piece' },
    },
  ],
  'knight-free-capture': [
    {
      id: 'knight-first-capture-free',
      title: copy('Первое взятие — без реакции', 'First capture — no reaction'),
      text: copy(
        'Конь взял первую пешку без кубика. На обычном втором взятии он уже получит реакцию.',
        'The knight took its first pawn without rolling. Its next ordinary capture will give it a reaction.',
      ),
      rule: copy(
        'Милосердное взятие тоже расходует эту возможность. За взятие слона конь всё равно поплатится опустошением.',
        'A mercy capture also uses up the free capture. Taking a bishop still leaves the knight devastated.',
      ),
      action: copy(
        'Ход чёрных',
        'Black’s turn',
      ),
      focus: { square: 'd2', subject: 'piece' },
    },
  ],
  'knight-second-capture-six': [
    {
      id: 'knight-enjoys-capturing',
      title: copy('Выпало 6 — ярость', 'Rolled 6 — berserk'),
      text: copy(
        'Конь в ярости. Он может прыгнуть снова до ответа чёрных.',
        'The capture sent the knight berserk. It can now act once more before Black replies.',
      ),
      rule: copy(
        'Только этот конь и только один раз. После хода без взятия бонуса нет.',
        'Only this knight can act, just once more. A quiet first move earns no bonus.',
      ),
      action: copy(
        'Взять слона',
        'Capture the bishop',
      ),
      focus: { square: 'f3', subject: 'piece' },
    },
  ],
  'bonus-bishop-and-third-capture': [
    {
      id: 'third-capture-bloodlust',
      title: copy('Ярость стала жаждой крови', 'Berserk became bloodlust'),
      text: copy(
        'Это третье взятие коня, считая первое до ярости. Ярость уберегла его от опустошения за слона.',
        'This is the knight’s third capture, counting the first one before berserk. Berserk spared it devastation for taking the bishop.',
      ),
      rule: copy(
        'При жажде крови тоже можно сделать до двух действий за ход, но оба — только со взятием. Можно брать своих, кроме короля.',
        'A piece in bloodlust can take up to two actions per turn, both captures. It may also capture allies other than the king.',
      ),
      action: copy(
        'Два действия за ход',
        'Two actions in one turn',
      ),
      focus: { square: 'h4', subject: 'piece' },
    },
    {
      id: 'two-actions-one-turn',
      title: copy('Два действия — один ход', 'Two actions — one turn'),
      text: copy(
        'Конь сделал два действия, но это был один ход белых. Теперь очередь чёрных.',
        'The knight took two actions, but they were one White turn. Black moves next.',
      ),
      rule: copy(
        'Дополнительное действие не отсчитывается отдельно для лечения, стыда и исчезновения.',
        'The extra action does not count as another turn for healing, shame, or disappearance.',
      ),
      action: copy(
        'Ход чёрных',
        'Black’s turn',
      ),
    },
  ],
  'bloodlust-forbids-quiet': [
    {
      id: 'bloodlust-quiet-refused',
      title: copy('Без взятия конь не пойдёт', 'The knight will not move without a capture'),
      text: copy(
        'На g2 никого нет, поэтому конь остался на h4.',
        'There is nobody on g2, so the knight stayed on h4.',
      ),
      rule: copy(
        'В партии можно выбрать другую фигуру. Здесь проверьте, какие цели появились у коня. Он может взять даже своего.',
        'In a game you can move a different piece. Look at the knight’s new targets. Even an ally is fair game.',
      ),
      action: copy(
        'Взять свою ладью',
        'Capture your own rook',
      ),
    },
  ],
  'friendly-capture': [
    {
      id: 'bloodlust-took-ally',
      title: copy('Конь взял свою ладью', 'The knight took its own rook'),
      text: copy(
        'Ваша ладья снята с доски. Она не попадает в ряд взятых вражеских фигур.',
        'Your rook leaves the board. It does not appear in the row of captured enemy pieces.',
      ),
      rule: copy(
        'У коня осталось дополнительное взятие, но его можно пропустить.',
        'The knight has a bonus capture available, but you may skip it.',
      ),
      action: copy('Как завершить ход?', 'How do I end the turn?'),
      focus: { square: 'f5', subject: 'piece' },
    },
  ],
  'promote-inherit': [
    {
      id: 'promotion-kept-guilt',
      title: copy('Новая фигура, прежняя вина', 'A new piece, the same guilt'),
      text: copy(
        'Вина осталась. Новая фигура может двигаться, но ей по-прежнему нельзя брать и давать шах.',
        'The new piece still feels guilty. It can move, but captures and checks are still off limits.',
      ),
      rule: copy(
        'Ферзь, ладья и конь наследуют реакцию пешки и число её взятий. Эта пешка уже брала, поэтому у коня нет бесплатного взятия.',
        'Queens, rooks and knights inherit the pawn’s reaction and capture count. This pawn has captured before, so a knight gets no free capture.',
      ),
      action: copy('Посмотреть баланс фигур', 'Look at the material balance'),
      focus: { square: 'g8', subject: 'piece' },
    },
  ],
  'bishop-promotion-rebirth': [
    {
      id: 'promotion-bishop-cleared-reaction',
      title: copy('Превращение сняло ярость', 'The bishop is no longer berserk'),
      text: copy(
        'Слон начал с чистого листа. Ярость прошла, реакция забыта, число взятий снова равно нулю.',
        'Promotion clears the reaction and sets the capture count back to zero.',
      ),
      rule: copy(
        'Ярость снята, поэтому бонус отменён. Слон ходит по диагоналям, но не берёт и не даёт шах.',
        'Rage ends, so the bonus is canceled. Bishops move diagonally but can’t capture or give check.',
      ),
      action: copy('Сравнить варианты превращения', 'Compare promotion choices'),
      focus: { square: 'h8', subject: 'piece' },
    },
  ],
}

export const bishopPromotionReaction: TeachingBeat = {
  id: 'promotion-pawn-berserk',
  title: copy('Выпало 6 — ярость', 'Rolled 6 — berserk'),
  text: copy('Пешка на h8 взяла ладью и впала в ярость.', 'The pawn took the rook on h8 and went berserk.'),
  rule: copy('Взятие первым действием даёт этой же фигуре ещё одно действие, если после превращения сохранится ярость.', 'Capturing on the first action gives this pawn a second action if it stays berserk after promotion.'),
  action: copy('Превратить в слона', 'Promote to bishop'),
  focus: { square: 'h8', subject: 'piece' },
}
