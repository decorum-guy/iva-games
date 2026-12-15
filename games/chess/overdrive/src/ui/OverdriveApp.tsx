import { useLessonJournal } from '@iva-games/chess-guide/lesson'
import { quickFrame, readQuick } from '../tutorial/quickCourse'
import { TutorialEntry } from '@iva-games/chess-guide/tutorial'
import { ChessCameraControl } from '@iva-games/chess-table/camera'
import { invalidSignedLink } from '@iva-games/chess-guide/invitation'
import { ChessCollectionLink } from '@iva-games/chess-guide/collection-link';
import { OverdriveRules } from './Rules'
import { Component, Suspense, lazy, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { ABILITIES, attackMap, commandKey, createInitialState, isInCheck, legalCommands, opposite, resign, transition, type Action, type ActionMode, type Command, type GameEvent, type GameState, type Side } from '../core'
import { TEACHING_FIXTURES } from '../core/teaching'
import { legacyLessonText } from './legacyLessonText'
import { LEGACY_TEACHING_FIXTURES } from '../core/legacyTeaching'
import { PRESETS } from '../engine/presets'
import { OnlineRoomClient, createOnlineRoom, ensureOnlineGuest, fetchOnlineRoom, joinOnlineRoom, refreshOnlineInvite, type OnlineTransportState } from '../online/client'
import type { OnlineAction, OnlineCommand, RoomSnapshot } from '../online/protocol'
import { clearRoomLocation, lastRoom, onlineLocation, rememberRoom, roomLink } from '../online/location'
import { Board2D } from './Board2D'
import { PieceIcon } from './PieceIcon'
import { abilityDescription, abilityName, lessonText, onlineErrorText, outcomeReason, outcomeText, pieceName, sideName, tr, type Language } from './i18n'
import { checkmateEdge, type FallPlayback } from './finale'
import { sceneTiming, readingDuration, type BoardMotion } from './motion'
import { loadLocalSession, replayLocalActions, loadOverdriveSettings, saveLocalSession, saveOverdriveSettings, type LocalSessionRecord } from './session'
import { useBot } from './useBot'
import { OverdriveAudio } from './audio'
import { canInteractOnline } from './presentation'
import { Capacitors } from './Capacitors'
import { QuickTutorial } from './QuickTutorial'
import { boardTargetKinds } from './boardMarkers'

const Board3D = lazy(()=>import('./Board3D'))
type Panel = 'setup'|'friends'|'rules'|'settings'|'history'|'online'|null
type PlayMode = 'bot'|'local'|'tutorial'|'online'
const administrativeLabel = (command:Command,language:Language) => command.type==='resign'?tr(language,'Сдача','Resignation'):command.type==='agreeDraw'?tr(language,'Ничья по соглашению','Draw by agreement'):tr(language,'Заявление ничьей','Draw claim')
const identity = commandKey
const newRecord = (mode:LocalSessionRecord['mode']='bot',level=4,humanSide:Side='white'):LocalSessionRecord => ({version:1,root:createInitialState(),actions:[],mode,level,humanSide,lessonIndex:0,lessonAck:false})
const targetSquare = (action:Action,state:GameState) => action.to ?? state.pieces.find(p=>p.id===action.targetId)?.square ?? ''

function PlayerRail({state,side,language,name,connected,thinking,tools}:{state:GameState;side:Side;language:Language;name:string;connected?:boolean;thinking?:boolean;tools?:ReactNode}) {
  const form=state.forms[side],piece=form&&state.pieces.find(p=>p.id===form.pieceId)
  return <div className={`od-player-rail ${side} ${state.side===side&&!state.outcome?'active':''}`}>
    <div className="od-player-identity"><span className="od-side-disc"/><div><strong>{name}</strong><small>{thinking?tr(language,'Рассчитывает ход…','Thinking…'):piece?`${pieceName(piece.type,language)} · ${tr(language,'форсаж','overdrive')} ${form.remainingTurns}`:sideName(side,language)}{connected===false&&` · ${tr(language,'не в сети','offline')}`}</small></div></div>
    <div className="od-rail-tools"><Capacitors energy={state.energy[side]} language={language} bank={state.rulesVersion === 'overdrive-v1' ? 5 : 3}/>{tools}</div>
  </div>
}
class SceneBoundary extends Component<{children:ReactNode;onFailure:()=>void},{failed:boolean}> {
  state={failed:false}
  static getDerivedStateFromError(){return {failed:true}}
  componentDidCatch(){this.props.onFailure()}
  render(){return this.state.failed?null:this.props.children}
}
function commandLabel(action:Action,state:GameState,language:Language) {
  const piece=state.pieces.find(p=>p.id===action.pieceId), target=state.pieces.find(p=>p.id===action.targetId)
  if(!piece)return ''
  const title=action.type==='ability'?abilityName(ABILITIES[piece.type],language):pieceName(piece.type,language)
  const destination=action.to??target?.square??piece.square
  return `${title}: ${piece.square} → ${destination}${target?` · ${pieceName(target.type,language)} ${target.square}`:''}${action.promotion?` · ${pieceName(action.promotion,language)}`:''}`
}

export function OverdriveApp() {
  const [initial]=useState(()=>{const saved=loadLocalSession();return saved?{...saved,restored:true}:{record:newRecord(),state:createInitialState(),events:[],restored:false}})
  const [hasStarted,setHasStarted]=useState(initial.restored)
  const [pendingStart,setPendingStart]=useState<LocalSessionRecord|null>(null)
  const [record,setRecord]=useState<LocalSessionRecord>(initial.record)
  const [quickTutorial,setQuickTutorial]=useState(false)
  const course=useLessonJournal('overdrive',quickFrame(),readQuick)
  const [fromCourse,setFromCourse]=useState(false)
  const quickTutorialRef=useRef(false);quickTutorialRef.current=quickTutorial
  const tutorialReturnPanel=useRef<Panel>(null)
  const [localState,setLocalState]=useState(initial.state)
  const [gameId,setGameId]=useState(()=>crypto.randomUUID())
  const [settings,setSettings]=useState(loadOverdriveSettings)
  const language=settings.lang
  const learn=course.resume?tr(language,'Продолжить обучение','Resume tutorial'):tr(language,'Обучение','Tutorial')
  const [mode,setMode]=useState<PlayMode>(initial.record.mode)
  const [panel,setPanel]=useState<Panel>(()=>{
    const linked=onlineLocation(location.hash)
    return linked||invalidSignedLink(location.hash,linked)?'online':initial.restored?null:'setup'
  })
  const [selected,setSelected]=useState<string|null>(null)
  const [power,setPower]=useState<'normal'|'impulse'|'activate'>('normal')
  const [choices,setChoices]=useState<readonly Action[]>([])
  const [flipped,setFlipped]=useState(false)
  const [motion,setMotion]=useState<BoardMotion|null>(null)
  const [locked,setLocked]=useState(false)
  const lockedRef=useRef(false)
  const motionId=useRef(0)
  const arenaReady=useRef(false)
  const [arenaVisible,setArenaVisible]=useState(false)
  const finale=useRef<FallPlayback|null>(null)
  const lastMate=useRef<string|null>(null)
  const onArenaMounted=useCallback((ready:boolean)=>{
    arenaReady.current=ready
    setArenaVisible(ready)
    if(!ready&&finale.current)finale.current.settled=true
  },[])
  const motionTimer=useRef<ReturnType<typeof setTimeout>|null>(null)
  const [notice,setNotice]=useState('')
  const [recentEvents,setRecentEvents]=useState<readonly GameEvent[]>(initial.events)
  const [setupMode,setSetupMode]=useState<'bot'|'local'>('bot')
  const [setupLevel,setSetupLevel]=useState(record.level)
  const [setupSide,setSetupSide]=useState<Side>(record.humanSide)
  const [confirmResign,setConfirmResign]=useState(false)
  const [name,setName]=useState('')
  const [inviteInput,setInviteInput]=useState('')
  const [invite,setInvite]=useState('')
  const [busy,setBusy]=useState(false)
  const [room,setRoom]=useState<RoomSnapshot|null>(null)
  const [onlineDisplay,setOnlineDisplay]=useState<GameState|null>(null)
  const [transport,setTransport]=useState<OnlineTransportState>({status:'idle',pending:false,attempt:0})
  const client=useRef<OnlineRoomClient|null>(null)
  const roomRef=useRef<RoomSnapshot|null>(null)
  const queue=useRef<{snapshot:RoomSnapshot;action:OnlineAction}[]>([])
  const drainRef=useRef<()=>void>(()=>{})
  const displayRef=useRef<GameState|null>(null)
  const displayedGame=useRef<{id:string;revision:number}|null>(null)
  const [audio]=useState(()=>new OverdriveAudio())
  const [systemReduced,setSystemReduced]=useState(()=>matchMedia('(prefers-reduced-motion: reduce)').matches)
  const reduced=settings.reduced??systemReduced
  const state=mode==='online'?(onlineDisplay??localState):localState
  const lessons=record.root.rulesVersion==='overdrive-v1'?LEGACY_TEACHING_FIXTURES:TEACHING_FIXTURES
  const lesson=mode==='tutorial'?lessons[record.lessonIndex]:null
  const lessonCopy=lesson?(record.root.rulesVersion==='overdrive-v1'?legacyLessonText:lessonText)[lesson.id]?.[language]:null
  const stateRef=useRef(state);stateRef.current=state
  const languageRef=useRef(language);languageRef.current=language

  useEffect(()=>{document.documentElement.lang=language;document.title=tr(language,'Форсаж / OVERDRIVE — Chess 2','OVERDRIVE — Chess 2')},[language])
  useEffect(()=>{saveOverdriveSettings(settings)},[settings])
  useLayoutEffect(()=>{audio.setOptions({mute:settings.mute,volume:settings.volume,reducedMotion:reduced})},[settings.mute,settings.volume,audio,reduced])
  useEffect(()=>{const unlock=()=>{void audio.unlock()};document.addEventListener('pointerdown',unlock);document.addEventListener('keydown',unlock);return()=>{document.removeEventListener('pointerdown',unlock);document.removeEventListener('keydown',unlock)}},[audio])
  useEffect(()=>()=>{audio.dispose();client.current?.destroy();if(motionTimer.current)clearTimeout(motionTimer.current)},[audio])
  useEffect(()=>{const query=matchMedia('(prefers-reduced-motion: reduce)');const listener=()=>setSystemReduced(query.matches);query.addEventListener('change',listener);return()=>query.removeEventListener('change',listener)},[])
  useEffect(()=>{if(hasStarted&&!saveLocalSession(record))setNotice(tr(languageRef.current,'Не удалось сохранить партию на устройстве. Освободите место или разрешите хранение данных.','Could not save this game on your device. Free space or enable local storage.'))},[record,hasStarted])
  useEffect(()=>{const escape=(e:KeyboardEvent)=>{if(e.key==='Escape'){setChoices([]);setSelected(null);setPower('normal');setConfirmResign(false);if(pendingStart){setPendingStart(null);return}if(panel!=='setup')setPanel(hasStarted||room?null:'setup')}};document.addEventListener('keydown',escape);return()=>document.removeEventListener('keydown',escape)},[panel,pendingStart,hasStarted,room])
  useEffect(()=>{
    if(!panel&&!choices.length&&!confirmResign&&!pendingStart)return
    const dialogs=document.querySelectorAll<HTMLElement>('.od-overlay [role="dialog"]')
    const dialog=dialogs[dialogs.length-1];if(!dialog)return
    const previous=document.activeElement instanceof HTMLElement?document.activeElement:null
    const controls=()=>Array.from(dialog.querySelectorAll<HTMLElement>('button:not(:disabled),input:not(:disabled),select:not(:disabled),summary,[tabindex="0"]')).filter(element=>element.getClientRects().length>0)
    controls()[0]?.focus({preventScroll:true})
    const trap=(event:KeyboardEvent)=>{if(event.key!=='Tab')return;const items=controls();if(!items.length)return;const first=items[0],last=items[items.length-1];if(event.shiftKey&&(document.activeElement===first||!dialog.contains(document.activeElement))){event.preventDefault();last.focus()}else if(!event.shiftKey&&(document.activeElement===last||!dialog.contains(document.activeElement))){event.preventDefault();first.focus()}}
    dialog.addEventListener('keydown',trap)
    return()=>{dialog.removeEventListener('keydown',trap);if(previous?.isConnected)previous.focus({preventScroll:true})}
  },[panel,choices.length,confirmResign,pendingStart])


  const animate=useCallback((before:GameState,after:GameState,events:readonly GameEvent[],scope:string=gameId)=>{
    const timing=sceneTiming(events,reduced)
    const duration=timing.duration
    const startedAt=performance.now()
    const key=checkmateEdge(scope,before,after,events)
    if(key&&key===lastMate.current)return
    if(motionTimer.current)clearTimeout(motionTimer.current)
    if(key)lastMate.current=key
    finale.current=key&&arenaReady.current&&!document.hidden&&!reduced?{
      key,startsAt:startedAt+timing.result,elapsed:0,previousFrame:null,settled:false,
      onContact:audio.contactPlayer(()=>arenaReady.current&&!document.activeElement?.closest('.od-board-accessible')&&!document.querySelector('.od-overlay')),
    }:null
    lockedRef.current=true;setLocked(true)
    setMotion({id:++motionId.current,before,after,events,startedAt,duration})
    setRecentEvents(events);audio.playEvents(events,before.rulesVersion==='overdrive-v1'?5:3)
    motionTimer.current=setTimeout(()=>{setMotion(null);lockedRef.current=false;setLocked(false);drainRef.current()},duration+readingDuration(events,reduced))
  },[audio,reduced,gameId])
  const resetMotion=useCallback((events:readonly GameEvent[]=[])=>{if(finale.current)finale.current.settled=true;finale.current=null;if(motionTimer.current)clearTimeout(motionTimer.current);motionTimer.current=null;setMotion(null);setLocked(false);lockedRef.current=false;audio.stop();setSelected(null);setPower('normal');setChoices([]);setRecentEvents(events)},[audio])
  useEffect(()=>{
    const visible=()=>{
      if(!document.hidden){drainRef.current();return}
      if(finale.current)finale.current.previousFrame=null
      const snapshot=roomRef.current
      if(!snapshot||!queue.current.length)return
      // Catch up silently to the last authoritative position while hidden.
      queue.current=[];resetMotion(snapshot.game.actions.at(-1)?.events);displayRef.current=snapshot.game.state
      displayedGame.current={id:snapshot.game.id,revision:snapshot.game.revision}
      setOnlineDisplay(snapshot.game.state)
    }
    document.addEventListener('visibilitychange',visible)
    return ()=>document.removeEventListener('visibilitychange',visible)
  },[resetMotion])
  const motionPreference=useRef(reduced)
  useLayoutEffect(()=>{
    if(motionPreference.current===reduced)return
    motionPreference.current=reduced
    if(finale.current)finale.current.settled=true
    if(!lockedRef.current)return
    // A preference change ends the old visual/audio clock without undoing its committed action.
    // Layout cleanup prevents a frame rendered with new durations and old scheduled sound.
    resetMotion(recentEvents);drainRef.current()
  },[reduced,resetMotion,recentEvents])
  const leaveOnline=useCallback(()=>{client.current?.destroy();client.current=null;queue.current=[];roomRef.current=null;displayRef.current=null;displayedGame.current=null;setRoom(null);setOnlineDisplay(null);clearRoomLocation()},[])
  const start=useCallback((next:LocalSessionRecord,nextState=next.root)=>{
    leaveOnline();resetMotion();setHasStarted(true);setRecord(next);setLocalState(nextState);setMode(next.mode);setGameId(crypto.randomUUID());setFlipped(next.mode==='bot'&&next.humanSide==='black');setPanel(null);setNotice('');setConfirmResign(false)
  },[leaveOnline,resetMotion])

  useEffect(()=>{if(panel!=='setup')setFromCourse(false)},[panel])
  const canContinue=mode==='online'?!!room&&!state.outcome:hasStarted&&!localState.outcome
  const requestStart=(next:LocalSessionRecord)=>{
    if((hasStarted&&!localState.outcome&&record.mode!=='tutorial')||canContinue)setPendingStart(next)
    else start(next)
  }

  const applyLocal=useCallback((command:Command)=>{
    if(lockedRef.current)return
    const before=stateRef.current
    if(mode==='tutorial'&&lesson&&(record.lessonAck||identity(command)!==identity(lesson.expected))){setNotice(tr(language,'Попробуйте отмеченный приём из задания.','Try the marked action in this exercise.'));return}
    try {
      const next=transition(before,command)
      setLocalState(next.state);setRecord(old=>({...old,actions:[...old.actions,command],lessonAck:mode==='tutorial'}))
      setSelected(null);setPower('normal');setChoices([]);setNotice('');animate(before,next.state,next.events)
    }catch{setNotice(tr(language,'Этот ход недоступен. Выберите подсвеченную клетку.','This move is unavailable. Choose a highlighted square.'))}
  },[animate,mode,lesson,record.lessonAck,language])
  const botError=useCallback(()=>setNotice(tr(languageRef.current,'Движок не смог завершить расчёт. Откройте меню и продолжите партию.','The engine could not complete its search. Open the menu and resume the game.')),[])
  const thinking=useBot({state:localState,gameId,level:record.level,humanSide:record.humanSide,enabled:hasStarted&&mode==='bot'&&!quickTutorial&&!locked&&!panel&&!choices.length&&!confirmResign&&!localState.outcome,onCommand:applyLocal,onError:botError})

  const drain=useCallback(()=>{
    if(lockedRef.current||document.hidden)return
    const pending=queue.current.shift();if(!pending)return
    const before=displayRef.current??pending.snapshot.game.root
    displayRef.current=pending.snapshot.game.state;setOnlineDisplay(pending.snapshot.game.state)
    displayedGame.current={id:pending.snapshot.game.id,revision:pending.snapshot.game.revision}
    setSelected(null);setPower('normal');setChoices([])
    animate(before,pending.snapshot.game.state,pending.action.events,pending.snapshot.game.id)
  },[animate]);drainRef.current=drain
  const connectRoom=useCallback((snapshot:RoomSnapshot,invitation='')=>{
    leaveOnline();resetMotion(snapshot.game.actions.at(-1)?.events);setMode('online');setRoom(snapshot);roomRef.current=snapshot;displayRef.current=snapshot.game.state;displayedGame.current={id:snapshot.game.id,revision:snapshot.game.revision};setOnlineDisplay(snapshot.game.state);setFlipped(snapshot.you==='black');setInvite(invitation);setPanel(null);setNotice('');rememberRoom(snapshot.id)
    const connection=new OnlineRoomClient(snapshot.id,{
      onTransport:setTransport,
      onError:code=>setNotice(onlineErrorText(code,languageRef.current)),
      onSnapshot:(next,kind,action)=>{
        const previous=roomRef.current
        setRoom(next);roomRef.current=next
        if(previous?.game.id===next.game.id&&previous.game.revision===next.game.revision)return
        if(quickTutorialRef.current){queue.current=[];setRecentEvents(next.game.actions.at(-1)?.events??[]);displayRef.current=next.game.state;displayedGame.current={id:next.game.id,revision:next.game.revision};setOnlineDisplay(next.game.state);setFlipped(next.you==='black');return}
        if(kind==='welcome'||!previous||previous.game.id!==next.game.id||document.hidden){queue.current=[];resetMotion(next.game.actions.at(-1)?.events);displayRef.current=next.game.state;displayedGame.current={id:next.game.id,revision:next.game.revision};setOnlineDisplay(next.game.state);setFlipped(next.you==='black');return}
        if(next.game.revision>previous.game.revision){
          if(action&&next.game.revision===previous.game.revision+1){queue.current.push({snapshot:next,action});drainRef.current()}
          else {queue.current=[];resetMotion(next.game.actions.at(-1)?.events);displayRef.current=next.game.state;displayedGame.current={id:next.game.id,revision:next.game.revision};setOnlineDisplay(next.game.state)}
        }
      },
    });client.current=connection;connection.connect()
  },[leaveOnline,resetMotion])
  const openOnline=async(kind:'create'|'join'|'resume')=>{
    if(busy)return;setBusy(true);setNotice('')
    try{
      await ensureOnlineGuest()
      if(kind==='create'){
        const result=await createOnlineRoom({name:name.trim(),side:setupSide,requestId:crypto.randomUUID()});connectRoom(result.snapshot,result.invite)
      }else if(kind==='join'){
        let parsed=onlineLocation(location.hash)
        if(inviteInput.trim()){try{parsed=onlineLocation(new URL(inviteInput.trim()).hash)}catch{parsed=onlineLocation(inviteInput.trim())}}
        if(!parsed?.invite)throw new Error('inviteInvalid')
        const displayName=name.trim() || tr(language,'Гость','Guest')
        let snapshot:RoomSnapshot
        try { ({snapshot}=await joinOnlineRoom(parsed.roomId,{name:displayName,invite:parsed.invite})) }
        catch(error){if(!error||typeof error!=='object'||!('code' in error)||error.code!=='sameGuest')throw error;({snapshot}=await fetchOnlineRoom(parsed.roomId))}
        connectRoom(snapshot)
      }else{
        const roomId=onlineLocation(location.hash)?.roomId??lastRoom();if(!roomId)throw new Error('roomMissing')
        const result=await fetchOnlineRoom(roomId);connectRoom(result.snapshot)
      }
    }catch(error){setNotice(onlineErrorText(error&&typeof error==='object'&&'code'in error?String(error.code):error instanceof Error?error.message:'serverError',language))}
    finally{setBusy(false)}
  }
  const openedLink=useRef(false)
  useEffect(()=>{
    const linked=onlineLocation(location.hash)
    if(invalidSignedLink(location.hash,linked)){setNotice(onlineErrorText('inviteInvalid',language));return}
    if(!linked||openedLink.current)return
    openedLink.current=true
    void openOnline(linked.invite?'join':'resume')
  },[])
  const sendOnline=(command:OnlineCommand)=>{
    if(!client.current?.send(command))setNotice(tr(language,'Дождитесь синхронизации комнаты.','Wait for the room to synchronise.'))
  }
  const allCommands=useMemo(()=>state.outcome?[]:legalCommands(state),[state])
  const piece=state.pieces.find(p=>p.id===selected)??null
  const hasForm=piece!==null&&state.forms[piece.side]?.pieceId===piece.id
  const actionMode:ActionMode=power==='impulse'&&hasForm?'form':power
  const selectedActions=useMemo(()=>allCommands.filter((c):c is Action=>(c.type==='move'||c.type==='ability')&&c.pieceId===selected&&c.mode===actionMode),[allCommands,selected,actionMode])
  const targets=[...new Set(selectedActions.map(c=>targetSquare(c,state)))]
  const targetKinds=useMemo(()=>boardTargetKinds(state,selectedActions),[state,selectedActions])
  const inputAllowed=(mode==='online'||hasStarted)&&!quickTutorial&&!locked&&!panel&&!confirmResign&&!state.outcome&&!(mode==='bot'&&state.side!==record.humanSide)&&!(mode==='tutorial'&&record.lessonAck)&&(mode!=='online'||canInteractOnline({room,displayedGame:displayedGame.current,side:state.side,transport,queuedActions:queue.current.length}))
  const perform=(command:Command)=>{if(!inputAllowed)return;if(mode==='online'){if(command.type!=='agreeDraw')sendOnline(command)}else applyLocal(command)}
  const onSquare=(square:string)=>{
    if(!inputAllowed)return
    const found=state.pieces.find(p=>p.square===square)
    if(found?.id===selected){setSelected(null);setPower('normal');setChoices([]);return}
    const possible=selectedActions.filter(c=>targetSquare(c,state)===square)
    if(possible.length===1){perform(possible[0]);return}
    if(possible.length>1){setChoices(possible);return}
    if(found?.side===state.side){setSelected(found.id);setPower('normal');setChoices([]);setNotice('')}
    else {setSelected(null);setPower('normal')}
  }
  const nextLesson=()=>{
    const next=record.lessonIndex+1;if(next>=TEACHING_FIXTURES.length)return
    const root=lessons[next].state;resetMotion();setRecord({...record,root,actions:[],lessonIndex:next,lessonAck:false});setLocalState(root);setNotice('')
  }
  const tutorialStart=()=>{
    course.begin()
    setFromCourse(false)
    tutorialReturnPanel.current=panel==='setup'?'setup':null
    resetMotion(mode==='online' ? roomRef.current?.game.actions.at(-1)?.events : recentEvents)
    // An authoritative reply may already be queued behind the current animation.
    // Consume that visual backlog before replacing the board; no room command is sent.
    const current=roomRef.current
    if(mode==='online'&&current){queue.current=[];displayRef.current=current.game.state;displayedGame.current={id:current.game.id,revision:current.game.revision};setOnlineDisplay(current.game.state)}
    setPanel(null);setQuickTutorial(true)
  }
  const undo=()=>{
    if(mode==='online'||mode==='tutorial'||locked)return
    let commands=record.actions.slice(0,-1)
    let rebuilt=replayLocalActions(record.root,commands)
    if(mode==='bot'&&rebuilt.state.side!==record.humanSide&&commands.length){
      commands=commands.slice(0,-1)
      rebuilt=replayLocalActions(record.root,commands)
    }
    resetMotion(rebuilt.events);setGameId(crypto.randomUUID());setLocalState(rebuilt.state);setRecord({...record,actions:commands})
  }
  const replay=useMemo(()=>{
    if(panel!=='history')return []
    if(mode==='online'&&room){let before=room.game.root;return room.game.actions.map(a=>{const label=(a.command.type==='move'||a.command.type==='ability')?commandLabel(a.command,before,language):administrativeLabel(a.command,language);before=transition(before,a.command).state;return {label,side:a.actor}})}
    let before=record.root;return record.actions.map(command=>{const side=before.side;const label=(command.type==='move'||command.type==='ability')?commandLabel(command,before,language):administrativeLabel(command,language);before=transition(before,command).state;return {label,side}})
  },[panel,mode,room,record,language])
  const check=isInCheck(state,state.side)
  const opponent=opposite(state.side)
  const abilityCheck=check&&!isInCheck({
    ...state,energy:{...state.energy,[opponent]:0},forms:{...state.forms,[opponent]:null},
  })
  const kingSquare=abilityCheck?state.pieces.find(p=>p.side===state.side&&p.type==='king')?.square:undefined
  const checkingBishop=kingSquare?state.pieces.find(p=>p.side===opponent&&p.type==='bishop'&&attackMap(state,opponent,p.id).has(kingSquare)):undefined
  const checkHint=checkingBishop
    ?tr(language,'Слон на '+checkingBishop.square+' даёт шах через одну фигуру.',
      'The bishop on '+checkingBishop.square+' gives check through one piece.')
    :abilityCheck?tr(language,'Королю угрожает приём соперника.','An enemy ability is threatening your king.')
    :tr(language,'Защитите короля.','Protect your king.')
  const lastEnergy=recentEvents.find(e=>e.type==='energy')
  const lastAbility=recentEvents.find(e=>e.type==='ability')
  const owner=(side:Side)=>mode==='online'?room?.players[side]?.name??tr(language,'Ожидаем игрока','Waiting for player'):mode==='bot'?(side===record.humanSide?tr(language,'Вы','You'):`${tr(language,'Движок','Engine')} ${record.level}`):sideName(side,language)
  const form=state.forms[state.side]
  const energy=state.energy[state.side]
  const bank=state.rulesVersion === 'overdrive-v1' ? 5 : 3
  const claim=allCommands.find(c=>c.type==='claimDraw')
  const lastSquares=useMemo(()=>recentEvents.flatMap(event=>{
    if(event.type==='move'||event.type==='ability')return [event.from,event.to]
    if(event.type==='capture')return [event.victim.square]
    return []
  }),[recentEvents])
  const boardProps={inputDisabled:mode==='online'&&!inputAllowed,state,selected,targets,targetKinds,lastSquares,focusSquares:lesson&&!record.lessonAck?lesson.focusSquares:[],onSquare,flipped,motion,reduced}
  function recoverBoard() {
    void import('./Board3D').then(module => module.clearPieceModels(), () => {})
    setSettings(current => ({ ...current, view: '2d' }))
  }

  if(quickTutorial)return <QuickTutorial language={language} reduced={reduced} audio={audio}
    journal={course} initialView={settings.view} canReturn={canContinue}
    renderVolume={(props,fallback)=><SceneBoundary onFailure={fallback}><Suspense fallback={null}><Board3D {...props}/></Suspense></SceneBoundary>}
    onSetup={route=>{
      setQuickTutorial(false)
      if(route==='bot'){setFromCourse(true);setSetupMode('bot');setPanel('setup')}
      else setPanel('friends')
    }}
    onLanguage={()=>setSettings({...settings,lang:language==='ru'?'en':'ru'})}
    onClose={resume=>{setQuickTutorial(false);setPanel(resume?null:tutorialReturnPanel.current)}}/>

  return <main className="od-app" data-mode={mode} data-turn={state.turnSerial} data-rules-version={state.rulesVersion} data-locked={locked}>
    <header className="od-header">
      <button className="od-wordmark" onClick={()=>setPanel('setup')} aria-label={tr(language,'Форсаж — меню','Overdrive menu')}><span className="od-emblem"><i/><i/></span>OVERDRIVE<span className="od-brand-family">Chess 2</span></button>
      <div className="od-header-actions">{!panel&&<TutorialEntry resume={course.resume} game="overdrive" language={language} className="od-text-button od-tutorial-entry" onStart={tutorialStart}>{learn}</TutorialEntry>}<button className="od-text-button od-move-book-entry" onClick={()=>setPanel('rules')}>{tr(language,'Приёмы','Move book')}</button><button className="od-icon-button od-sound-toggle" onClick={()=>setSettings({...settings,mute:!settings.mute})} aria-label={settings.mute?tr(language,'Включить звук','Unmute sound'):tr(language,'Выключить звук','Mute sound')} title={settings.mute?tr(language,'Звук выключен','Sound off'):tr(language,'Звук включён','Sound on')}>{settings.mute?<svg viewBox="0 0 24 24"><path d="M3 9h4l5-4v14l-5-4H3zm13 0 5 6m0-6-5 6"/></svg>:<svg viewBox="0 0 24 24"><path d="M3 9h4l5-4v14l-5-4H3zm13-1q5 4 0 8m3-11q8 7 0 14"/></svg>}</button><button className="od-icon-button" onClick={()=>setPanel('settings')} aria-label={tr(language,'Настройки','Settings')}><svg viewBox="0 0 24 24"><path d="M3 6h18M3 12h18M3 18h18m-12-15v6m6 0v6m-8 0v6"/></svg></button><button className="od-secondary od-new-game" onClick={()=>setPanel('setup')}>{tr(language,'Меню','Menu')}</button></div>
    </header>
    <section className="od-game-layout">
      <div className="od-arena-column">
        <PlayerRail state={state} side={flipped?'white':'black'} language={language} name={owner(flipped?'white':'black')} connected={mode==='online'?room?.players[flipped?'white':'black']?.connected:undefined} thinking={thinking&&state.side===(flipped?'white':'black')}/>
        <div aria-disabled={mode==='online'&&!inputAllowed||undefined} className={`od-board-host ${settings.view==='3d'?'is-3d':''}`}
          data-army={settings.view==='3d'&&arenaVisible?'ready':undefined}>
          {settings.view==='3d' && (
            <SceneBoundary onFailure={recoverBoard}>
              <Suspense fallback={null}>
                <Board3D {...boardProps} playback={finale.current} onArenaMounted={onArenaMounted}/>
              </Suspense>
            </SceneBoundary>
          )}
          <Board2D {...boardProps} language={language} accessibleOnly={settings.view==='3d'&&arenaVisible}/>
        </div>
        <PlayerRail state={state} side={flipped?'black':'white'} language={language} name={owner(flipped?'black':'white')} connected={mode==='online'?room?.players[flipped?'black':'white']?.connected:undefined} thinking={thinking&&state.side===(flipped?'black':'white')}
          tools={<div className="od-board-tools">{settings.view === '3d' && <ChessCameraControl ru={language === 'ru'} />}<button onClick={()=>setFlipped(!flipped)} aria-label={tr(language,'Перевернуть доску','Flip board')}><svg viewBox="0 0 24 24"><path d="M4 9a8 8 0 0 1 14-3l2 3m0-6v6h-6M20 15a8 8 0 0 1-14 3l-2-3m0 6v-6h6"/></svg></button><button onClick={()=>setSettings({...settings,view:settings.view==='3d'?'2d':'3d'})}>{settings.view==='3d'?'2D':'3D'}</button></div>}/>
      </div>
      <aside className="od-workbench">
        <div className="od-match-line"><span>{mode==='tutorial'?`${tr(language,'Учебник','Move book')} ${record.lessonIndex+1}/${TEACHING_FIXTURES.length}`:mode==='online'?tr(language,'Сетевая партия','Online game'):mode==='local'?tr(language,'Вдвоём за доской','Two at the board'):tr(language,'Тренировка с движком','Engine practice')}</span><button onClick={()=>setPanel('history')}>{tr(language,'Ходы','Moves')} <b>{Math.floor(state.turnSerial/2)+1}</b></button></div>
        {state.outcome?<div className="od-result" role="status"><span className="od-result-glyph">{state.outcome.winner==='white'?'1:0':state.outcome.winner==='black'?'0:1':'½:½'}</span><h1>{outcomeText(state.outcome,language)}</h1><p>{outcomeReason(state.outcome.reason,language)}</p>{mode==='online'?<><button className="od-primary" onClick={()=>sendOnline({type:'rematch',accept:true})} disabled={room?.rematchVotes.includes(room.you)}>{room?.rematchVotes.includes(room.you)?tr(language,'Ждём реванша','Waiting for rematch'):tr(language,'Реванш','Rematch')}</button><small>{tr(language,'В реванше стороны меняются.','Colours swap in the rematch.')}</small></>:<button className="od-primary" onClick={()=>start(newRecord(record.mode==='tutorial'?'bot':record.mode,record.level,record.humanSide))}>{tr(language,'Сыграть ещё','Play again')}</button>}</div>:
        mode==='online'&&room?.status==='waiting'?<div className="od-lobby"><h1>{tr(language,'Встречаемся за доской','Meet at the board')}</h1><p>{room.players.white&&room.players.black?tr(language,'Оба игрока на месте. Подтвердите готовность.','Both players are here. Confirm you are ready.'):tr(language,'Отправьте приглашение второму игроку.','Send the invitation to the second player.')}</p>{invite&&<><label>{tr(language,'Ссылка на комнату','Room invitation')}<input readOnly value={roomLink(room.id,invite)} onFocus={e=>e.currentTarget.select()}/></label><button className="od-secondary" onClick={()=>{void Promise.resolve().then(()=>navigator.clipboard.writeText(roomLink(room.id,invite))).then(()=>setNotice(tr(language,'Приглашение скопировано.','Invitation copied.'))).catch(()=>setNotice(tr(language,'Выделите ссылку и скопируйте её.','Select and copy the invitation link.')))}}>{tr(language,'Скопировать ссылку','Copy invite link')}</button></>}{!invite&&!(room.players.white&&room.players.black)&&<button className="od-secondary" onClick={()=>{void refreshOnlineInvite(room.id).then(r=>setInvite(r.invite)).catch(()=>setNotice(onlineErrorText('serverError',language)))}}>{tr(language,'Показать приглашение','Show invitation')}</button>}<div className="od-ready-list">{(['white','black']as const).map(side=><span key={side}>{owner(side)}<b>{room.players[side]?.ready?'✓':tr(language,'ожидаем','waiting')}</b></span>)}</div><button className="od-primary" disabled={transport.status!=='connected'||transport.pending} onClick={()=>sendOnline({type:'ready',ready:!room.players[room.you]?.ready})}>{room.players[room.you]?.ready?tr(language,'Отменить готовность','Not ready'):tr(language,'Я готов','I’m ready')}</button></div>:
        <>
          {lessonCopy?<div className="od-lesson"><div className="od-progress-track">{TEACHING_FIXTURES.map((f,i)=><i key={f.id} className={i<=record.lessonIndex?'complete':''}/>)}</div><h1>{lessonCopy[0]}</h1><p>{record.lessonAck?lessonCopy[2]:lessonCopy[1]}</p>{record.lessonAck&&!locked&&(record.lessonIndex<TEACHING_FIXTURES.length-1?<button className="od-primary" onClick={nextLesson}>{tr(language,'Следующий приём','Next exercise')}</button>:<div className="od-finish-lesson"><button className="od-primary" onClick={()=>start({...newRecord('bot',4,'white'),root:state})}>{tr(language,'Продолжить с движком','Continue with the engine')}</button><button className="od-secondary" onClick={()=>start(newRecord('bot',4,'white'))}>{tr(language,'Играть с начала','Play from the start')}</button></div>)}</div>:<div className="od-turn-heading"><span className={`od-turn-indicator ${check?'check':''}`}/><h1>{thinking?tr(language,'Движок думает','Engine thinking'):check?tr(language,'Шах','Check'):`${tr(language,'Ход','To move:')} ${tr(language,state.side==='white'?'белых':'синих',sideName(state.side,language))}`}</h1>{check&&<p className={abilityCheck?'od-ability-check-hint':undefined}>{checkHint}</p>}</div>}
          <div className={`od-piece-control ${piece?'selected':''}`}>
            <div className="od-piece-title">{piece?<><PieceIcon type={piece.type} side={piece.side} active={state.forms[piece.side]?.pieceId === piece.id} size={62}/><div><h2>{pieceName(piece.type,language)} <span>{piece.square}</span></h2><p>{abilityName(ABILITIES[piece.type],language)}</p></div><button className="od-clear-selection" aria-label={tr(language,'Снять выделение','Clear selection')} onClick={()=>{setSelected(null);setPower('normal')}}>×</button></>:<><span className="od-empty-selection"><svg viewBox="0 0 50 50"><path d="M7 18V7h11m14 0h11v11M7 32v11h11m14 0h11V32M25 16v18m-9-9h18"/></svg></span><div><h2>{tr(language,'Выберите фигуру','Choose a piece')}</h2><p>{tr(language,'На доске появятся доступные клетки','The board will show its legal moves')}</p></div></>}</div>
            {piece&&<><div className="od-power-switch" role="group" aria-label={tr(language,'Режим хода','Move mode')}>
              <button aria-pressed={power==='normal'} onClick={()=>setPower('normal')} disabled={!piece||!inputAllowed}><span>{tr(language,'Ход','Move')}</span><b>0</b></button>
              <button aria-pressed={power==='impulse'} onClick={()=>setPower('impulse')} disabled={!piece||!inputAllowed||(!hasForm&&energy<bank)}><span>{hasForm?tr(language,'Приём','Ability'):tr(language,'Импульс','Impulse')}</span><b>{hasForm?'0':bank}</b></button>
              <button aria-pressed={power==='activate'} onClick={()=>setPower('activate')} disabled={!piece||!inputAllowed||energy<bank*2}><span>{tr(language,'Форсаж','Overdrive')}</span><b>{bank*2}</b></button>
            </div>
            <p className="od-ability-description">{power==='normal'?tr(language,'Обычный шахматный ход. Чтобы применить особый приём, выберите импульс.','A normal chess move. Choose Impulse to use this piece’s ability.'):power==='activate'?tr(language,'Эта фигура выполнит ход и получит приём на три своих хода, включая текущий.','This piece acts now and keeps its ability for three of your turns, including this one.'):abilityDescription(ABILITIES[piece.type],language,state.rulesVersion)}</p>
            {piece&&power!=='normal'&&selectedActions.length===0&&<p className="od-inline-hint">{tr(language,'Для этого приёма сейчас нет законной цели.','There is no legal target for this ability right now.')}</p>}
            {hasForm&&<div className="od-form-label">{tr(language,'Форсаж: осталось своих ходов','Overdrive: own turns remaining')} <b>{form?.remainingTurns}</b></div>}
            </>}
          </div>
          {(lastAbility||lastEnergy&&lastEnergy.type==='energy'&&lastEnergy.captureEarned+lastEnergy.checkEarned>0)&&<div className="od-event-strip" aria-live="polite">{lastAbility?<><span className="od-event-mark"/>{abilityName(lastAbility.ability,language)}{lastEnergy&&lastEnergy.type==='energy'&&<small>{lastEnergy.spent?`−${lastEnergy.spent}`:''}{lastEnergy.captureEarned+lastEnergy.checkEarned?` +${lastEnergy.captureEarned+lastEnergy.checkEarned}`:''} {tr(language,'энергии','energy')}</small>}</>:lastEnergy&&lastEnergy.type==='energy'&&(lastEnergy.captureEarned+lastEnergy.checkEarned)>0?<><span className="od-event-mark"/>+{lastEnergy.captureEarned+lastEnergy.checkEarned} {tr(language,'энергии','energy')}</>:null}</div>}
        </>}
        {notice&&<div className="od-notice" role="status">{notice}<button onClick={()=>setNotice('')} aria-label={tr(language,'Закрыть сообщение','Dismiss message')}>×</button></div>}
        {mode==='online'&&transport.status!=='connected'&&<div className="od-connection" role="status"><span/>{transport.status==='replaced'?tr(language,'Управление в другой вкладке','Active in another tab'):tr(language,'Соединяемся с комнатой…','Connecting to the room…')}<button onClick={()=>{if(room)connectRoom(room,invite)}}>{tr(language,'Подключиться','Reconnect')}</button></div>}
        {mode==='online'&&room?.drawOffer&&room.drawOffer.from!==room.you&&<div className="od-draw-offer"><p>{tr(language,'Соперник предлагает ничью.','Your opponent offers a draw.')}</p><button onClick={()=>sendOnline({type:'answerDraw',offerId:room.drawOffer!.id,accept:true})}>{tr(language,'Принять','Accept')}</button><button onClick={()=>sendOnline({type:'answerDraw',offerId:room.drawOffer!.id,accept:false})}>{tr(language,'Играть дальше','Play on')}</button></div>}
        {mode!=='tutorial'&&!state.outcome&&<div className="od-match-actions"><button disabled={locked||record.actions.length===0||mode==='online'} onClick={undo}>{tr(language,'Назад','Undo')}</button>{claim&&<button disabled={!inputAllowed} onClick={()=>perform(claim)}>{tr(language,'Заявить ничью','Claim draw')}</button>}{mode==='online'&&room?.status==='playing'&&<button disabled={!!room.drawOffer||transport.pending} onClick={()=>sendOnline({type:'offerDraw'})}>{tr(language,'Ничья','Offer draw')}</button>}<button onClick={()=>setConfirmResign(true)}>{tr(language,'Сдаться','Resign')}</button></div>}
      </aside>
    </section>
    <footer className="od-footer"><button onClick={()=>setSettings({...settings,lang:language==='ru'?'en':'ru'})}>{language==='ru'?'English':'Русский'}</button></footer>

    {choices.length>0&&<div className="od-overlay"><section className="od-dialog od-command-dialog" role="dialog" aria-modal="true" aria-labelledby="od-choice-title"><button className="od-close" onClick={()=>setChoices([])} aria-label={tr(language,'Отменить выбор','Cancel choice')}>×</button><h2 id="od-choice-title">{choices.some(a=>a.promotion)?tr(language,'Выберите превращение','Choose a promotion'):tr(language,'Уточните приём','Choose the action')}</h2><p>{tr(language,'Все перемещения выполнятся одним ходом.','All movements resolve as one turn.')}</p><div className="od-action-choices">{choices.map((action,i)=><button key={i} onClick={()=>{setChoices([]);perform(action)}}>{action.promotion&&<PieceIcon type={action.promotion} side={state.side}/>}<span>{commandLabel(action,state,language)}</span></button>)}</div></section></div>}
    {confirmResign&&<div className="od-overlay"><section className="od-dialog" role="dialog" aria-modal="true" aria-labelledby="od-resign-title"><h2 id="od-resign-title">{tr(language,'Завершить партию сдачей?','Resign this game?')}</h2><p>{tr(language,'Победа достанется сопернику.','Your opponent will win.')}</p><div className="od-dialog-actions"><button className="od-secondary" onClick={()=>setConfirmResign(false)}>{tr(language,'Продолжить','Keep playing')}</button><button className="od-primary" onClick={()=>{setConfirmResign(false);if(mode==='online')sendOnline({type:'resign'});else {const old=stateRef.current;const own=mode==='bot'?record.humanSide:old.side;const next=resign(old,own);resetMotion();setLocalState(next.state);setRecord({...record,resignedBy:own});animate(old,next.state,next.events)}}}>{tr(language,'Сдаться','Resign')}</button></div></section></div>}
    {panel&&<div className="od-overlay"><section className={`od-dialog od-panel-${panel}`} role="dialog" aria-modal="true" aria-labelledby="od-panel-title">{(panel!=='setup'||hasStarted||room)&&<button className="od-close" onClick={()=>setPanel(hasStarted||room?null:'setup')} aria-label={tr(language,'Закрыть','Close')}>×</button>}
      {panel==='setup'&&<>
        <ChessCollectionLink lang={language} />
        <h1 id="od-panel-title">{tr(language,canContinue?'Продолжить партию':'Новая партия',canContinue?'Continue game':'New game')}</h1>
        {canContinue&&<button className="od-primary od-start" data-testid="continue-game" onClick={()=>setPanel(null)}>{tr(language,'Продолжить','Continue')}</button>}
        <details className="od-new-options" open={!canContinue||fromCourse} key={String(canContinue)}>
          <summary hidden={!canContinue}>{tr(language,'Новая партия','New game')}</summary>
          <div className="od-setup-tabs"><button aria-pressed={setupMode==='bot'} onClick={()=>setSetupMode('bot')}>{tr(language,'С ИИ','With AI')}</button><button aria-pressed={setupMode==='local'} onClick={()=>setSetupMode('local')}>{tr(language,'На одном устройстве','On one device')}</button></div>
          {setupMode==='bot'&&<>
            <label className="od-level-label">{tr(language,'Сложность','Difficulty')}<strong>{setupLevel}<span>/10</span></strong><input type="range" min="1" max="10" value={setupLevel} onChange={e=>setSetupLevel(Number(e.target.value))}/></label>
            <div className="od-level-caption"><span>≈{PRESETS[setupLevel-1].anchor} {tr(language,'Elo Форсажа','Overdrive Elo')}</span></div>
            <details className="od-more-options"><summary>{tr(language,'Ваш цвет','Your side')}</summary>
              <div className="od-side-choice"><span>{tr(language,'Ваша сторона','Your side')}</span><button aria-pressed={setupSide==='white'} onClick={()=>setSetupSide('white')}><i className="white"/>{tr(language,'Белые','White')}</button><button aria-pressed={setupSide==='black'} onClick={()=>setSetupSide('black')}><i className="black"/>{tr(language,'Синие','Blue')}</button></div>
            </details>
          </>}
          <button className={canContinue?'od-secondary od-start':'od-primary od-start'} onClick={()=>requestStart(newRecord(setupMode,setupLevel,setupSide))}>{tr(language,'Начать партию','Start game')}</button>
        </details>
        <div className="od-setup-links">
          <TutorialEntry resume={course.resume} game="overdrive" language={language} onStart={tutorialStart}>{learn}</TutorialEntry>
          <button onClick={()=>setPanel('rules')}>{tr(language,'Правила игры','Game rules')}</button>
          <button data-testid="mode-friend" onClick={()=>setPanel('friends')}>{tr(language,'С другом','With a friend')}</button>
        </div>
      </>}
      {panel==='friends'&&<>
        <h1 id="od-panel-title">{tr(language,'С другом','With a friend')}</h1>
        <div className="od-friend-options"><button className="od-secondary" onClick={()=>requestStart(newRecord('local',setupLevel,setupSide))}>{tr(language,'На одном устройстве','On one device')}</button><button className="od-secondary" onClick={()=>setPanel('online')}>{tr(language,'По сети','Online')}</button></div>
        <button className="od-resume" onClick={()=>setPanel('setup')}>{tr(language,'В меню','Menu')}</button>
      </>}
      {panel==='rules'&&<>
        <h1 id="od-panel-title">{tr(language,'Правила Форсажа','Overdrive rules')}</h1>
        <OverdriveRules language={language} version={state.rulesVersion}/>
        <TutorialEntry resume={course.resume} game="overdrive" language={language} className="od-primary" onStart={tutorialStart}>{course.resume?learn:tr(language,'Попробовать на доске','Try on the board')}</TutorialEntry>
      </>}
      {panel==='settings'&&<><h1 id="od-panel-title">{tr(language,'Настройки','Settings')}</h1><label className="od-setting-row"><span>{tr(language,'Язык','Language')}</span><select value={language} onChange={e=>setSettings({...settings,lang:e.target.value as Language})}><option value="ru">Русский</option><option value="en">English</option></select></label><label className="od-setting-row"><span>{tr(language,'Объёмная доска','3D board')}</span><input type="checkbox" checked={settings.view==='3d'} onChange={e=>setSettings({...settings,view:e.target.checked?'3d':'2d'})}/></label><label className="od-setting-row"><span>{tr(language,'Звук','Sound')}</span><input type="checkbox" checked={!settings.mute} onChange={e=>setSettings({...settings,mute:!e.target.checked})}/></label><label className="od-setting-row"><span>{tr(language,'Громкость','Volume')}</span><input type="range" min="0" max="1" step="0.05" value={settings.volume} onChange={e=>setSettings({...settings,volume:Number(e.target.value)})}/></label><label className="od-setting-row"><span>{tr(language,'Спокойные анимации','Reduced motion')}</span><input type="checkbox" checked={reduced} onChange={e=>setSettings({...settings,reduced:e.target.checked})}/></label><p className="od-settings-note">{tr(language,'Настройки Форсажа независимы от REMORSE.','Overdrive settings are independent of REMORSE.')}</p><button className="od-primary" onClick={()=>setPanel(hasStarted||room?null:'setup')}>{tr(language,hasStarted||room?'Вернуться к доске':'В меню',hasStarted||room?'Return to the board':'Menu')}</button></>}
      {panel==='history'&&<><h1 id="od-panel-title">{tr(language,'История партии','Game history')}</h1><ol className="od-history">{replay.length?replay.map((a,i)=><li key={i}><span>{i+1}</span><i className={a.side}/><p>{a.label}</p></li>):<li>{tr(language,'Первый ход ещё впереди.','The first move is still ahead.')}</li>}</ol><button className="od-primary" onClick={()=>setPanel(hasStarted||room?null:'setup')}>{tr(language,hasStarted||room?'Вернуться к доске':'В меню',hasStarted||room?'Return to the board':'Menu')}</button></>}
      {panel==='online'&&<><h1 id="od-panel-title">{tr(language,'Встретимся за доской','Meet at the board')}</h1><p className="od-dialog-lead">{tr(language,'Создайте комнату и отправьте другу приглашение.','Create a room and send your friend the invitation.')}</p><label className="od-field">{tr(language,'Ваше имя','Your name')}<input maxLength={24} autoComplete="nickname" value={name} onChange={e=>setName(e.target.value)} placeholder={tr(language,'Как вас зовут?','What’s your name?')}/></label><div className="od-side-choice"><span>{tr(language,'Ваша сторона','Your side')}</span><button aria-pressed={setupSide==='white'} onClick={()=>setSetupSide('white')}>{tr(language,'Белые','White')}</button><button aria-pressed={setupSide==='black'} onClick={()=>setSetupSide('black')}>{tr(language,'Синие','Blue')}</button></div><button className="od-primary" disabled={busy||!name.trim()} onClick={()=>void openOnline('create')}>{busy?tr(language,'Соединяемся…','Connecting…'):tr(language,'Создать комнату','Create room')}</button><div className="od-join-section"><label className="od-field">{tr(language,'Уже есть приглашение?','Already have an invitation?')}<input value={inviteInput} onChange={e=>setInviteInput(e.target.value)} placeholder={onlineLocation(location.hash)?.invite?tr(language,'Приглашение из открытой ссылки','Invitation from the opened link'):'https://…'}/></label><button className="od-secondary" disabled={busy||!name.trim()||(!inviteInput.trim()&&!onlineLocation(location.hash)?.invite)} onClick={()=>void openOnline('join')}>{tr(language,'Присоединиться','Join room')}</button></div>{(lastRoom()||onlineLocation(location.hash))&&<button className="od-resume" disabled={busy} onClick={()=>void openOnline('resume')}>{tr(language,'Вернуться в свою комнату','Return to your room')}</button>}{notice&&<div className="od-notice" role="status">{notice}</div>}</>}
    </section></div>}
    {pendingStart&&<div className="od-overlay"><section className="od-dialog" role="dialog" aria-modal="true" aria-labelledby="od-replace-title">
      <h2 id="od-replace-title">{tr(language,'Начать новую партию?','Start a new game?')}</h2>
      <p>{hasStarted&&!localState.outcome?tr(language,'Незаконченная партия на устройстве будет заменена.','The unfinished game on this device will be replaced.'):tr(language,'Вы выйдете из комнаты. Вернуться можно по ссылке.','You will leave this room. You can return with its link.')}</p>
      <div className="od-dialog-actions"><button className="od-secondary" onClick={()=>setPendingStart(null)}>{tr(language,'Отмена','Cancel')}</button><button className="od-primary" onClick={()=>{const next=pendingStart;setPendingStart(null);start(next)}}>{tr(language,'Начать новую','Start new game')}</button></div>
    </section></div>}
  </main>
}
