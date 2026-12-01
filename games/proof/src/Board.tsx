import { lazy, Suspense, useState } from 'react';
import { aim, coord, danger, forms, limit, moves, ready, remainingMark } from './rules';
import type { Role, State } from './rules';
import { chapterNames, evidence, goal, tr } from './text';
import type { Lang } from './text';
import { Icon } from './Icons';
const Pieces=lazy(()=>import('./Pieces'));

interface Props {s:State; lang:Lang; still:boolean; locked:boolean; sandbox:boolean; play:(who:Role,to:number)=>void}
export default function Board({s,lang,still,locked,sandbox,play}:Props){
  const [role,setRole]=useState<Role>('ruta'),[models,modelsVisible]=useState(false),[notice,setNotice]=useState('');
  const t=(ru:string,en:string)=>lang==='ru'?ru:en, f=forms[s.chapter], choices=moves(s,role), dangerCells=danger(s);
  function select(who:Role){setRole(who);setNotice('');}
  const roleName=(who:Role)=>who==='ruta'?t('Рута','Ruta'):t('Лев','Lev');
  function squareInfo(n:number){
    const who:Role|null=s.pieces.ruta===n?'ruta':s.pieces.lev===n?'lev':null;
    const mark=remainingMark(s,n),block=s.blocks.find(b=>b.at===n),wall=f.stops.includes(n);
    const label=who?roleName(who):mark?tr(lang,evidence[mark]):block?t('Клякса','Blot')+' '+aim(s,block):wall?t('Переборка','Divider'):n===f.press?t('Пресс','Press'):'';
    return {who,mark,block,wall,label} as const;
  }
  function tap(n:number){
    if(locked)return;
    const {who,mark,label}=squareInfo(n);
    if(who){select(who);return;}
    if(choices.includes(n)){setNotice('');play(role,n);return;}
    setNotice((label?label+'. ':'')+(mark?t('Сюда нужно прийти фигурой.','Land here with a piece.'):t('Сюда нет хода выбранной фигурой.','The selected piece cannot reach this square.')));
  }
  const last=s.last;
  const feedback=notice || (last?.hit ? t('Краска попала на фигуру. Листов потеряно: ','Ink hit a piece. Sheets lost: ')+last.hit
    :last?.mark?tr(lang,evidence[last.mark])+' · '+t('в наборе','in the form')
    :last?.lifted?t('Клякса снята. Эта линия чиста.','Blot lifted. That line is clear.'):'');
  return <section className="pf-battle">
    <div className="pf-table">
      <div className="pf-bed-head"><span>{t('Наборная рама','Composing frame')}</span><span>{['I','II','III'][s.chapter]} / III</span></div>
      <div className="pf-bed"><div className="pf-files" aria-hidden="true">{'ABCDE'.split('').map(v=><span key={v}>{v}</span>)}</div>
        <div className="pf-ranks" aria-hidden="true">{[5,4,3,2,1].map(v=><span key={v}>{v}</span>)}</div>
        <div className={'pf-grid '+(models?'pf-has-models':'')} role="group" aria-label={t('Тактическая доска','Tactical board')}>
          {Array.from({length:25},(_,n)=>{
            const {who,mark,block,wall,label}=squareInfo(n),legal=choices.includes(n),threat=dangerCells.has(n),target=!!mark || n===f.press && ready(s);
            const classes=['pf-cell',n%2?'pf-dark':'',legal?'pf-legal':'',who?'pf-occupied':'',who===role?'pf-selected':'',target?'pf-target':'',threat?'pf-threat':'',wall?'pf-wall':'',block?'pf-enemy':'',n===f.press?'pf-press':''].join(' ');
            return <button type="button" className={classes} key={n} aria-label={[coord(n),label,legal?t('можно пойти','legal move'):'',threat?t('под ударом','threatened'):''].filter(Boolean).join(' · ')} onClick={()=>tap(n)}
              onKeyDown={e=>{const offset=({ArrowUp:-5,ArrowDown:5,ArrowLeft:-1,ArrowRight:1} as Record<string,number>)[e.key];if(offset!==undefined){e.preventDefault();const next=n+offset;if(next>=0&&next<25 && (Math.abs(offset)===5||Math.floor(n/5)===Math.floor(next/5)))e.currentTarget.parentElement?.querySelector<HTMLButtonElement>('[data-cell="'+next+'"]')?.focus();}}} data-cell={n}>
              {wall && <span className="pf-divider"><Icon id="wall"/></span>}
              {block && <span className="pf-blot"><Icon id="block"/><b>{aim(s,block)}</b></span>}
              {mark && <span className="pf-token"><Icon id={mark}/></span>}
              {n===f.press && <span className="pf-handle"><Icon id="press"/></span>}
              {who && <span className="pf-piece"><Icon id={who==='ruta'?'rook':'knight'}/></span>}
              {legal && <i className="pf-pip"/>}
              {s.last?.to===n && <span key={s.turn} className="pf-landing"/>}
            </button>;
          })}
          <Suspense fallback={null}><Pieces state={s} still={still} onVisible={modelsVisible}/></Suspense>
          {s.phase==='proof' && <div className="pf-impression"><Icon id="press"/></div>}
        </div>
      </div>
      <div className="pf-bed-foot"><span>{t('Ходов осталось','Turns left')} <b>{Math.max(0,limit(s)-s.turn)}</b></span><span><Icon id="paper"/> {t('Листы','Sheets')} <b>{s.sheets}</b></span></div>
    </div>
    <aside className="pf-instructions">
      <div className="pf-kicker">{sandbox?t('Учебный оттиск','Practice proof'):t('Форма','Form')+' 0'+(s.chapter+1)}</div>
      <h1>{tr(lang,chapterNames[s.chapter])}</h1>
      <p className="pf-objective"><Icon id={ready(s)?'press':s.chapter===0?'thumb':s.chapter===1?'laundry':'seal'}/>{tr(lang,goal(s))}</p>
      <div className="pf-tools" aria-label={t('Выберите фигуру','Select a piece')}>{(['ruta','lev'] as Role[]).filter(w=>s.pieces[w]!==null).map(w=><button type="button" key={w} aria-pressed={role===w} onClick={()=>select(w)}><Icon id={w==='ruta'?'rook':'knight'}/>{roleName(w)}</button>)}</div>
      <p className="pf-movement">{role==='ruta'?t('Рута ходит как ладья, по прямой. Точки показывают доступные клетки.','Ruta moves in straight lines like a rook. Dots show where she can land.'):t('Лев прыгает буквой Г, как конь. Он перескакивает через переборки.','Lev jumps in an L like a knight. He can clear dividers.')}</p>
      <div className="pf-legend"><span><i/> {t('Удар после хода','Strike after your move')}</span><span><Icon id="block"/> {t('Возьмите кляксу, чтобы снять удар','Capture a blot to stop its strike')}</span></div>
      <div className="pf-feedback" role="status">{feedback}</div>
    </aside>
  </section>;
}
