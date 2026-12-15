import { LessonNav, type useLessonJournal } from '@iva-games/chess-guide/lesson'
import { type EchoFrame, type Phase, echoLesson } from './lesson'
import { name } from '../core/position'
import { tokens } from '../core/echo'

interface Props {
  ru: boolean
  journal: ReturnType<typeof useLessonJournal<EchoFrame>>
  current: ReturnType<typeof echoLesson>
  go: (phase: Phase, chosen?: string) => void
  leave: () => void
  play: () => void
  practice?: () => void
}

export function EchoTutor({ru, journal, current, go, leave, play, practice}: Props) {
  const {phase, hint, chosen, error, selected} = journal.frame
  const {board, replacing, pending, attack, escaped} = current
  const t = (a: string, b: string) => ru ? a : b
  const rescued = phase === 'test' && !attack
  const text = {
    open: t('Белые хотят занять центр и выпустить слона f1. Продвиньте пешку перед королём сразу на два поля.',
      'White wants the centre and a way out for the f1 bishop. Push the king’s pawn two squares.'),
    reply: t('Слон теперь видит c4. Чёрные тоже хотят центр и могут остановить нашу пешку своей. Посмотрите, где они встретятся.',
      'The bishop can now reach c4. Black wants the centre too. See how a pawn can stop yours.'),
    pair: t('Пешки упёрлись друг в друга. Теперь есть пара для эха — ваш ход и ответ чёрных. Загляните в прошлое. Просмотр бесплатный.',
      'The pawns block each other. Your move and Black’s reply form a pair. Use Play echo to look back for free.'),
    replace: t('Обе пешки вернулись. Зачёркнуты ходы, которые исчезнут вместе. Попробуйте занять центр другой пешкой, чтобы открыть слона c1.',
      'Both pawns are home. The crossed-out moves will disappear together. Take the centre with a different pawn to free the c1 bishop.'),
    preview: t('Новый ход открывает слона c1. Оба жетона пока у белых. Подтвердите замену за один жетон или вернитесь к выбору.',
      'The c1 bishop has a way out. White still has both tokens. Confirm to spend one, or try another move.'),
    paid: t('У белых остался один жетон. Пешка на d4, а чёрная снова на e7. Чёрные видят замену и вправе ответить иначе.',
      'White has one token left. The pawn stands on d4 and Black’s pawn is back on e7. Black sees the change and can reply differently.'),
    counter: t('Теперь чёрные преградили путь на d5. После замены был лишь один обычный ход. Для следующего эха нужны два подряд.',
      'Black blocks the way on d5. Only one ordinary move has followed the replacement. Echo needs two in a row.'),
    check: t('Новая позиция. Вы за чёрных, оба жетона целы. Ферзь взял f7 под защитой слона c4. Обычной защиты от шаха нет. Как вернуть пешку?',
      'New position. You have Black and two tokens. The queen took f7, guarded by the c4 bishop. No ordinary move stops check. How can you bring the pawn back?'),
    rescue: t('Ферзь снова на h5. В прошлый раз конь напал на него, но не закрыл путь к f7. Замените ход коня так, чтобы ферзь не смог взять пешку.',
      'The queen is back on h5. The knight attacked her but left the path to f7 open. Replace the knight move so the queen can’t take the pawn.'),
    review: t('Проверьте диагональ от ферзя к королю. После подтверждения белые смогут ответить, а сразу сыграть ещё одно эхо не получится.',
      'Check the diagonal from queen to king. Once you confirm, White can reply. You won’t be able to play another echo immediately.'),
    test: attack ? t('Ферзь всё ещё видит f7. Проверьте, остался ли у короля ответ, если белые повторят взятие.',
      'The queen still has a path to f7. If White repeats the capture, will your king have a defence?') :
      t('Пешка g6 перекрыла диагональ и напала на ферзя. За свой 8-й и 16-й ход вы получите по жетону. Замены не в счёт.',
        'Your pawn on g6 blocks the diagonal and attacks the queen. You earn a token on your 8th and 16th moves. Replacements don’t count.'),
    answer: escaped ? t('На шах есть ответ, но пешка потеряна. Попробуйте сохранить её и закрыть саму диагональ.',
      'You can answer check, but the pawn is gone. Can you save it by blocking the diagonal?') :
      t('Мат. Между заменой и шахом был всего один обычный ход. Даже с жетоном эхо недоступно. Попробуйте закрыть диагональ.',
        'Checkmate. There’s only one ordinary move since the replacement. Your last token can’t help yet. Try blocking the diagonal.'),
  }
  const task = error === 'repeat'
    ? t('Этот ход уже был. Эхо требует другого хода. Оба жетона пока на месте.',
      'That was the original move. Echo requires a different one. You still have both tokens.')
    : phase === 'rescue' && (hint || error)
      ? t('Между h5 и f7 одно поле — g6. Какая пешка может занять его?', 'Only g6 lies between h5 and f7. Which pawn can reach it?')
      : error ? (phase === 'open' ? t('Откройте диагональ f1–c4. Дорогу закрывает пешка e2. Ей нужно на e4.',
          'Clear the f1–c4 diagonal. Move the e2 pawn to e4.') :
          t('Чтобы слон c1 вышел, освободите d2. Пешка оттуда за один ход дойдёт до центра на d4.',
            'Clear d2 for the bishop. That pawn can reach the centre on d4 in one move.')) : text[phase]
  return <>
    <h2>{rescued ? t('Пешка f7 спасена', 'Your f7 pawn is safe') : ['check','rescue','review','test','answer'].includes(phase)
      ? t('Спасти пешку от ферзя', 'Save the f7 pawn') : t('Кто займёт центр?', 'Who takes the centre?')}</h2>
    <p className="instruction" role="status">{task}</p>
    {replacing && <div className="erase">
      <small>{t('Снимаем вместе', 'Take back together')}</small>
      {board.window.map(({move}, i) => <s key={i}>{name(move.from)}–{name(move.to)}</s>)}
    </div>}
    {phase === 'reply' && <button className="primary" onClick={() => go('pair')}>{t('Показать ответ чёрных','Show Black’s reply')}</button>}
    {(phase === 'pair' || phase === 'check') && <button className="echo-action" onClick={() => go(phase === 'pair' ? 'replace' : 'rescue')}>
      <span className="coin"/>{t('Сыграть эхо','Play echo')} <strong>{tokens(board, board.pos.turn)}</strong>
    </button>}
    {pending && <button className="primary" onClick={() => go(phase === 'preview' ? 'paid' : 'test',chosen)}>
      {t('Подтвердить эхо','Confirm echo')} · {name(pending.from)}–{name(pending.to)}
    </button>}
    {phase === 'paid' && <button className="primary" onClick={() => go('counter')}>{t('Новый ответ чёрных','Black’s new reply')}</button>}
    {phase === 'counter' && <button className="primary" onClick={() => go('check')}>{t('Сыграть за чёрных','Play as Black')}</button>}
    {phase === 'rescue' && <button onClick={() => journal.edit({hint:!hint,error:undefined})}>{hint ? t('К задаче','Task') : t('Подсказка','Hint')}</button>}
    {phase === 'test' && attack && <button className="primary" onClick={() => go('answer',chosen)}>{t('Белые берут f7','White takes f7')}</button>}
    {phase === 'answer' && <button onClick={() => go('rescue')}>{t('Выбрать другую защиту','Try another defence')}</button>}
    {rescued && <>
      <div className="lesson-starts">
        <button className="primary" onClick={play}>{t('Новая партия','New game')}</button>
        {practice && <button onClick={practice}>{t('Тренировка с d4','Practise from d4')}</button>}
      </div>
      <button onClick={() => {journal.finish();leave()}}>{t('Завершить обучение','Finish tutorial')}</button>
    </>}
    <LessonNav game="echo" ru={ru} failed={journal.failed} restart={journal.restart} leave={leave}
      back={journal.canBack ? journal.back : selected !== undefined || error ? () => journal.edit({selected:undefined,error:undefined}) : undefined}/>
  </>
}
