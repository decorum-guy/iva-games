import { RulesText, type RuleSection } from '@iva-games/chess-guide';
import { SHADOW_KING_DAMAGE, SHADOW_WAVE_CHANCE, SHADOW_CAP, builderBudget, BUILDER_CAPS, BUILDER_PRICES, DIFFICULTIES, CARD_LIST, UNIT_HP, UNIT_NAMES, type HuntBossId, BOSSES, bossDifficulties, type Language } from '../core';
import { StrikeGuide } from './StrikeGuide';

const sections: Record<Language, RuleSection[]> = {
  ru: [
    { title: 'Как победить', lines: [
      'У босса две шкалы. Урон сначала снимает броню, затем здоровье. Сними всё здоровье босса и сохрани короля. Число раундов не ограничено. У каждой твоей фигуры своё здоровье (HP). При нуле она покидает доску.',
    ] },
    { title: 'Что делать в раунде', lines: [
      'Посмотри намерение босса и подсвеченные клетки. У тебя 3 команды, на «Посвящении» — 4. За одну команду фигура ходит, бьёт или обороняется. Каждая фигура действует один раз за раунд. Оборона даёт ей щит, который поглощает 1 урон и исчезает после ответа босса. Если щит уже сильнее, он сохраняет свою силу.',
      'Точки показывают ходы. Для атаки выбери фигуру, нажми «Удар» и коснись босса. Ферзь с d1 бьёт до d5 включительно. До d6 он может дойти за один ход, если путь и клетка свободны. Ладья бьёт до края доски. Преграды останавливают обе фигуры.',
      'Нажми «Ответ босса», когда готов. Луч попадает в первую фигуру на своей линии, кольцо поражает отмеченные клетки. Огонь обжигает при появлении и ещё раз в начале следующего ответа. После трёх боевых ответов босс берёт передышку. В этот раунд твои фигуры наносят на 1 урон больше.',
    ] },
    { title: 'Фигуры и препятствия', lines: [
      'Ладья ходит по горизонтали и вертикали, слон по диагонали, ферзь совмещает оба способа. Им нужна свободная линия. Король ходит на одну клетку. Конь перепрыгивает фигуры буквой Г; после удара ему нужно выбрать свободную клетку для отхода.',
      'Пешка идёт вперёд на одну клетку. С исходной второй горизонтали первым ходом она может пройти две свободные клетки. Атакует наискосок вперёд. Дойдя до последнего ряда, превращается в ферзя, ладью, слона или коня. Дальность и урон всех шести фигур приведены в таблице ниже.',
    ] },
    { title: 'Карты и фокус', lines: [
      'Начинаешь с тремя картами и 3 очками фокуса. Можно сыграть одну карту за раунд, если хватает фокуса. Выбери карту и, если нужно, цель. Нажми «Применить». В новом раунде получаешь 1 фокус (максимум 5) и одну карту, пока колода не опустеет. Если в руке оказалось шесть карт, сбрось одну.',
      '«Несокрушимый строй» стоит 4 фокуса. Выбери от одной до трёх живых фигур. Можно защитить и короля. У каждой свой щит на 3 урона. После ответа босса щиты исчезнут.',
      '«Королевская гвардия» включает четыре карты короля. «Перевязка» только тушит ожог короля, «Полевой лазарет» лечит его на 2 HP. Выбери от 7 разных карт. Лимиты карт и очков зависят от сложности (16/34, 14/30, 12/27, 10/24). Цена по редкости от 1 до 4 очков. До первого действия можно один раз заменить любые из трёх случайных карт. Если включены карты босса, он получает по карте в раундах 3, 8 и 13. Его приём появится в намерении.',
    ] },
    { title: 'Режимы игры', lines: [
      'В «Охоте» выбери босса и сложность. Игра расставит отряд. В «Конструкторе» ты сам выбираешь и расставляешь фигуры за очки. Король обязателен и бесплатен. Бюджет, цена и предел для каждого типа видны до старта. У Багрового Пульсара доступны «Ветеран» и «Бездна».',
      'В походе предстоят три босса подряд. Между боями армия лечится у костра. В совместной игре два командира делят одну армию, по очереди тратят команды и могут передать команду напарнику. В практике доступны подсказки и редактор позиции. Там по желанию можно ограничить бой 24 раундами.',
    ] },
  ],
  en: [
    { title: 'How to win', lines: ['Bring the boss to zero health and keep your king alive. Take as many rounds as you need. Damage strips armor first, then health. Each of your pieces has its own health (HP) and leaves the board when it reaches zero.'] },
    { title: 'Your round', lines: [
      'Read the boss intention and check the marked squares. You have 3 commands, or 4 on Initiation. Spend one command to move, strike or guard. Each piece acts once per round. Guard gives it a shield that absorbs 1 damage and expires after the boss responds. If the piece already has a stronger shield, it keeps that strength.',
      'Dots show moves. To attack, select a piece, choose Strike, then tap the boss. A queen on d1 can strike as far as d5. She can move to d6 in one turn if the path and destination are clear. A rook can strike to the edge of the board. Neither can strike through a blocker.',
      'Choose Boss response when ready. Each ray stops at its first piece. A ring hits the marked squares. Fire hits when it appears and again at the start of the next response. After three combat responses the boss rests. Your pieces deal 1 extra damage during that round.',
    ] },
    { title: 'Pieces and obstacles', lines: [
      'Rooks move along ranks and files, bishops along diagonals, and queens along either. These pieces need a clear line. A king moves one square. A knight jumps in an L and chooses a free retreat square after a strike.',
      'Pawns move one square forward, or two clear squares on their first move from their starting square on rank two. They strike diagonally forward. On the last rank, promote to a queen, rook, bishop or knight. The table below lists strike ranges and damage for all six pieces.',
    ] },
    { title: 'Cards and focus', lines: [
      'Unbroken Formation costs 4 focus. Choose one to three living pieces, including the king if you wish. Each shield absorbs up to 3 damage and expires after the next boss response.',
      'Royal Guard includes four king cards. Bandage can only clear the king’s burn. Field Hospital can restore up to 2 of his HP. Start with three cards and 3 focus. Play up to one card per round if you can pay its focus cost. Choose a card and, if needed, a target. Press Apply. Each new round grants 1 focus (up to 5) and a card while the deck lasts. Discard one if your hand reaches six.',
      'Choose at least 7 distinct cards. Difficulty sets card and point limits (16/34, 14/30, 12/27, 10/24). Rarity costs 1 to 4 points. Before acting swap any of your three random cards once. If boss cards are enabled, the boss draws one in rounds 3, 8 and 13. Its chosen move appears in the intention.',
    ] },
    { title: 'Game modes', lines: [
      'In Hunt, pick a boss and difficulty to play with a preset army. In the army builder, buy and place your own pieces. The king is required and free. Check your budget, the price and the limit for each piece before starting. Crimson Pulsar offers Veteran and Abyss.',
      'Campaign has three bosses and a healing camp between fights. In co-op, two commanders share an army, alternate commands and can pass a command to their partner. Practice offers hints and a position editor with an optional 24-round challenge.',
    ] },
  ],
};

export function RulesBook({ lang, boss }: { lang: Language; boss: HuntBossId }) {
  const ru = lang === 'ru';
  return <RulesText language={lang} intro={ru ? 'В «Колоссе» твой шахматный отряд сражается с одним боссом. У босса есть броня и здоровье, у отряда — общий запас команд и колода карт.' : 'In Colossus your chess army fights one boss. The boss has armor and health. Your army shares a set of commands and a deck of cards.'} sections={sections[lang]}>
    <p>{ru ? 'Начальное здоровье фигур (HP)' : 'Starting piece health (HP)'} — {(['K','Q','R','B','N','P'] as const).map(type => UNIT_NAMES[type][lang] + ' ' + UNIT_HP[type]).join(', ')}.</p>
    <details className="colossus-rules-cards"><summary>{ru ? 'Теневые пешки' : 'Shadow pawns'}</summary>
      <p>{ru ? 'Все боссы охоты, включая Багрового Пульсара, могут призвать теневых пешек. В обучении Смотритель показывает, как от них увернуться. Перед ответом стрелки показывают, какие клетки по диагонали к первому ряду атакует каждая тень. Стрелки видны даже во время затмения Пульсара. Теневую пешку нельзя взять, занять её клетку или провести через неё дальнобойную фигуру.' : 'Every hunt boss, including Crimson Pulsar, can summon shadow pawns. The Warden teaches you how to dodge them in the tutorial. Before the boss responds, arrows mark the squares each shadow attacks diagonally toward rank one. The arrows stay visible even during Pulsar’s eclipse. You cannot capture a shadow, land on its square or slide through it.'}</p>
      <p>{ru ? `В начале ответа каждая тень забирает одну оставшуюся под стрелкой фигуру независимо от HP, щита и неуязвимости. Если под боем обе диагонали, сначала проверяется сторона a, затем сторона h. Король получает обычный удар на ${SHADOW_KING_DAMAGE} урона. Ему помогают щит и неуязвимость. После ответа тень исчезает, даже если ты увёл все цели.` : `At the start of the response each shadow captures one piece still under an arrow, regardless of health, shields or invulnerability. If both diagonals are occupied it checks the a-file side first. Against the king it deals ${SHADOW_KING_DAMAGE} ordinary damage, which shields and invulnerability can absorb. It vanishes after the response, even if you moved every target away.`}</p>
      <p>{ru ? 'Шанс призыва за раунд и максимум теней' : 'Summon chance per round and maximum shadows'} — {(['initiate','knight','veteran','abyss'] as const).map(level => DIFFICULTIES[level].name[lang] + ' ' + Math.round(SHADOW_WAVE_CHANCE[level] * 100) + '% (' + (ru ? 'до ' : 'up to ') + SHADOW_CAP[level] + ')').join(', ')}.</p>
    </details>
    <StrikeGuide lang={lang}/>
    <details className="colossus-rules-cards"><summary>{ru ? 'Конструктор: цены и ограничения' : 'Army builder prices and limits'}</summary>
      <p>{ru ? 'Король уже на доске. Переставляй его бесплатно на свободную клетку 1–3-го ряда. Ряды 4–8 закрыты для всей армии при расстановке. Пешки начинают на 2–3-м ряду. После старта можно играть по всей доске. Для покупки выбери тип фигуры и подсвеченную клетку. Снятую до боя фигуру можно купить снова за возвращённые очки.' : 'The king starts on the board. Move it for free within ranks 1–3. During setup ranks 4–8 are closed to the entire army. Pawns start on ranks 2–3. The whole board opens for ordinary play after the battle starts. To buy a piece, select its type and a highlighted square. Removing a piece before battle refunds its price.'}</p>
      <p>{ru ? 'Бюджет по сложности' : 'Budget by difficulty'} ({BOSSES[boss].name[lang]}) — {bossDifficulties(boss).map(level => DIFFICULTIES[level].name[lang] + ' ' + builderBudget(boss, level)).join(', ')}.</p>
      <ul>{(['Q','R','B','N','P'] as const).map(type => <li key={type}>{UNIT_NAMES[type][lang]} · {BUILDER_PRICES[type]} {ru ? 'очк., максимум' : 'pts, maximum'} {BUILDER_CAPS[type]}</li>)}</ul>
    </details>
    <details className="colossus-rules-cards"><summary>{ru ? 'Все карты армии' : 'All army cards'} ({CARD_LIST.length})</summary>
      <dl>{CARD_LIST.map(card => <div key={card.id}><dt>{card.name[lang]} · {card.cost} {ru ? 'фок.' : 'focus'}</dt><dd>{card.description[lang]}</dd></div>)}</dl>
    </details>
  </RulesText>;
}
