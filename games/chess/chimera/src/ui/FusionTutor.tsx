import { LessonNav, type useLessonJournal } from '@iva-games/chess-guide/lesson'
import { inCheck, square, squareName, type Kind, type Move } from '../core'
import { lessons, type FusionFrame, type fusionStep } from './tutorial'

type Props = {
  lang:'ru'|'en'
  names:Record<Kind,{ru:string;en:string}>
  journal:ReturnType<typeof useLessonJournal<FusionFrame>>
  step:ReturnType<typeof fusionStep>
  options:Move[]
  choose:(move:Move)=>void
  leave:()=>void
  play:()=>void
}
export function FusionTutor({lang,names,journal,step,options,choose,leave,play}:Props) {
  const {frame,edit,advance,back} = journal
  const {index,selected,operation='move',componentId,promoting,hint,wrong,flipped} = frame
  const {state,move,solved,escape} = step
  const unit = selected === undefined ? null : state.board[selected]
  const lesson = lessons[index]
  const ru=lang==='ru'
  const t=(a:string,b:string)=>ru?a:b
  const last = index===lessons.length-1
  const ready = unit && selected===square(lesson.from)
  function message() {
    if (solved) return t(...lesson.result)
    if (frame.escape && escape) return t('Король ушёл на ','The king escaped to ')+squareName(escape.to)+
      t('. Попробуй закрыть оба выхода и дать шах одновременно.', '. Cover both exits while giving check.')
    if (move) {
      if (last && state.result?.reason==='stalemate') return t('Пат. У короля нет хода, но нет и шаха. Это ничья. Попробуй подключить слона к атаке.',
        'Stalemate. The king has no move but isn’t in check. That’s a draw. Try bringing the bishop into the attack.')
      if (last) return inCheck(state,'black')
        ? t('Шах есть, но у короля остался выход. Посмотри, куда он уйдёт.',
          'That gives check, but the king has an escape. See where it goes.')
        : t('Король пока в безопасности. Посмотри, какое поле осталось свободным.',
          'The king is still safe. See which square is open.')
      if (index===5 && move.promotion) return move.promotion==='Q'
        ? t('Ферзь даёт шах, но не умеет прыгать и не входит в пару. Попробуй другое превращение.',
          'The queen gives check but can neither jump nor fuse. Try another promotion.')
        : t('Эта фигура может стать частью химеры. Но перепрыгивать фигуры умеет только конь.',
          'This piece can fuse, but only the knight can jump over other pieces.')
      if (index===2 && move.kind==='move' && move.to===square('f7')) return t(
        'Слон взят, но конь ушёл вместе с ладьёй и больше не защищает g6. Попробуй разделить пару.',
        'You took the bishop, but the knight went with the rook. It no longer guards g6. Try splitting first.')
      if (index===1 && move.kind==='split') return t(
        'Пара разделилась. Без коня ладья не перепрыгнет пешки. Попробуй обычный ход всей химеры.',
        'You split the pair. Without its knight the rook can’t jump. Try moving the chimera as one.')
      return t('Ход законный. Задача ещё не решена. ', 'Legal move. You still have a task. ')+t(...lesson.hint)
    }
    if (promoting) return t('Кто перепрыгнет заслон и сможет соединиться с ладьёй?',
      'Which piece can jump past a blockade and later fuse with a rook?')
    if (index===4 && wrong && operation==='move') return t(
      'Если обе части уйдут на f4, ладья e8 увидит короля. Оставь защитника на e2. Выбери «Разделить».',
      'If both parts go to f4, the e8 rook will see your king. Choose Split to leave a defender on e2.')
    if (wrong || hint) return t(...lesson.hint)
    if (ready && operation==='split' && lesson.component) {
      const carrying = unit.components.find(c=>c.id===componentId)
      if (carrying?.kind !== lesson.component) return index===4
        ? t('Сейчас уйдёт ладья. Выбери коня, чтобы она осталась прикрывать короля.',
            'The rook would move. Choose the knight to leave the rook guarding your king.')
        : t('Конь не достаёт до слона. Какая часть может взять по прямой?',
            'The knight can’t reach the bishop. Which part can capture along a file?')
      return index===4 ? t('Теперь уйдёт конь, а ладья останется на линии короля. Доставь коня на f4.',
        'The knight will leave and the rook will stay on the king’s file. Send the knight to f4.') :
        t('Ладья может взять слона по прямой. Конь останется охранять g6.',
          'The rook can take the bishop along the file. The knight will keep guarding g6.')
    }
    if (ready && index===0 && operation==='fuse') return t(
      'Выбери коня со знаком «+». Ладья займёт его поле вместе с ним. Так соединяются ладьи, кони и слоны.',
      'Pick the knight marked +. The rook will share its square. Rooks, knights and bishops can fuse this way.')
    return t(...lesson.goal)
  }
  const ops = (['move','fuse','split'] as const).filter(op=>options.some(m=>m.kind===op))
  const navBack = journal.canBack ? back : selected!==undefined || hint || wrong
    ? () => edit({selected:undefined,operation:undefined,componentId:undefined,hint:undefined,wrong:undefined}) : undefined
  return <aside className="action-rail fusion-tutor" data-step={index+1} data-solved={solved}>
    <h2><small>{index+1}/{lessons.length}</small> {t(...lesson.title)}</h2>
    <p role="status">{message()}</p>
    {!move && !promoting && <div className="fusion-options">
      {ops.length>1 && ops.map(op=><button key={op} aria-pressed={operation===op}
        onClick={()=>edit({operation:op,wrong:false})}>
        {op==='move'?t('Ходить','Move'):op==='split'?t('Разделить','Split'):t('Соединить','Fuse')}
      </button>)}
      <button onClick={()=>edit({hint:!hint,wrong:false})}>{hint ? t('К задаче','Task') : t('Подсказка','Hint')}</button>
    </div>}
    {!move && !promoting && operation==='split' && unit && <div className="fusion-options">
      {unit.components.map(c=><button key={c.id} aria-pressed={c.id===componentId}
        onClick={()=>edit({componentId:c.id,wrong:false})}>{names[c.kind][lang]}</button>)}
    </div>}
    {promoting && <div className="fusion-options">
      {options.filter(m=>m.promotion).map(m=>
        <button key={m.promotion} onClick={()=>choose(m)}>{names[m.promotion!][lang]}</button>)}
    </div>}
    {move && !solved && <div className="fusion-options">
      {escape && !frame.escape && <button onClick={()=>advance({...frame,escape:true})}>
        {t('Ответ чёрных','Black’s reply')}</button>}
      <button onClick={back}>{frame.escape?t('К результату','Review'):t('Попробовать иначе','Try again')}</button>
    </div>}
    {solved && !last && <button className="primary" onClick={()=>advance({index:index+1,flipped})}>
      {index<2?t('Показать ответ чёрных','Show Black’s reply'):t('Новый пример','New position')}
    </button>}
    {solved && last && <div className="fusion-options">
      <button className="primary" onClick={play}>{t('С компьютером','Play the engine')}</button>
      <button onClick={()=>{journal.finish();leave()}}>{t('Закончить обучение','Finish tutorial')}</button>
    </div>}
    <LessonNav game="chimera" ru={ru} failed={journal.failed} restart={journal.restart} back={navBack} leave={leave}/>
  </aside>
}
