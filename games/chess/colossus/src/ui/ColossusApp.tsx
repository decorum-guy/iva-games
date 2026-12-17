import { LessonNav, useLessonField, useLessonJournal } from '@iva-games/chess-guide/lesson';
import { readWarden, replayWarden, routeOptions, wardenFrame, type Route } from './warden';
import { WardenTutor } from './WardenTutor';
import { TutorialEntry } from '@iva-games/chess-guide/tutorial';
import { ChessCameraControl } from '@iva-games/chess-table/camera'
import { eclipseAnnounced } from '../core/eclipse';
import { Component,useCallback,useEffect,useMemo,useRef,useState } from 'react';
import type { ReactNode } from 'react';
import {
 boardForecast,bodyDistance,UNIT_STRIKES,PULSAR_PHASES,pulsarPhase,BOSSES,BOSS_CARDS,BOSS_CARD_LIST,CAMPAIGN_BOSSES,CARDS,DIFFICULTIES,UNIT_NAMES,applyAction,bossCells,createGame,
 editPractice,getActiveActor,getLeader,legalActions,legalCardActions,previewResponse,squareName,undoGame
} from '../core';
import type { Action,Actor,CardId,CreateOptions,GameState,Language,Seat } from '../core';
import { ColossusOnlineClient } from '../online/client';
import type { RoomSnapshot } from '../online/protocol';
import { Board2D } from './Board2D';
import { Board3D, LessonBoard3D } from './Board3D';
import { Card } from './Card';
import { BattleHand } from './BattleHand';
import { PieceIcon } from './PieceIcon';
import { Setup } from './Setup';
import { Modal } from './Modal';
import { RulesBook } from './RulesBook';
import { ShadowIntent } from './ShadowIntent';
import { HuntGuide } from './HuntGuide';
import { downloadLocalRecovery,openLocalRun,PRACTICE,SAVE,BUILDER_SAVE,slotKeys,saveLocalRun } from './localSaves';
import type { SaveKind, SavedRun } from './localSaves';
import { PracticeEditor } from './PracticeEditor';
import { LESSONS,lessonGuidance,isLessonActionAllowed } from './tutorial';
import { copy,errorText } from './i18n';
import { setSoundEnabled,soundForEvents,soundForTransition,stopSounds,unlockSounds } from './audio';
import { describeAction,useHint } from './useHint';
import { bestHuntResults,retainResultRecords } from './records';
import type { ResultRecord } from './records';
import './colossus.css';
import './experience.css';
import './warden.css';
import './battle.css';
import { DamageKey, lossReason, lossText } from './Damage';

const SETTINGS='colossus.settings.v1',RECORDS='colossus.records.v1',TUTORIAL='colossus.tutorial.v1',ROOM='colossus.room.v1';
interface Preferences {lang:Language;view:'3d'|'2d';sound:boolean;reduced:boolean;theme:'ivory'|'jade'|'bronze'}
const rememberRoom=(id:string)=>{try{localStorage.setItem(ROOM,JSON.stringify(id));}catch{/* A valid server session does not depend on local storage. */}};
const read=<T,>(key:string,fallback:T):T=>{try{return JSON.parse(localStorage.getItem(key)??'null')??fallback;}catch{return fallback;}};
function loadRecords():ResultRecord[]{
 const entries=read<unknown>(RECORDS,[]);if(!Array.isArray(entries))return [];
 return entries.filter((r):r is ResultRecord=>!!r&&typeof r==='object'&&Object.hasOwn(BOSSES,r.boss)&&Object.hasOwn(DIFFICULTIES,r.difficulty)&&typeof r.id==='string'&&[r.round,r.lost,r.kingHp,r.armyHp].every(x=>typeof x==='number'&&Number.isFinite(x))&&typeof r.coop==='boolean'&&typeof r.cards==='boolean'&&typeof r.assisted==='boolean'&&['hunt','campaign','practice','builder'].includes(r.mode)).map(r=>({...r,rulesVersion:typeof r.rulesVersion==='string'?r.rulesVersion:undefined,seed:r.seed===null?null:typeof r.seed==='number'&&Number.isFinite(r.seed)?r.seed:undefined}));
}
function preferences():Preferences{const raw=read<Partial<Preferences>>(SETTINGS,{});return{lang:raw.lang==='en'?'en':'ru',view:raw.view==='2d'?'2d':'3d',sound:raw.sound!==false,reduced:raw.reduced??matchMedia('(prefers-reduced-motion: reduce)').matches,theme:raw.theme==='jade'||raw.theme==='bronze'?raw.theme:'ivory'};}
class SceneBoundary extends Component<{children:ReactNode;fallback:ReactNode},{failed:boolean}>{
 state={failed:false};static getDerivedStateFromError(){return{failed:true};}render(){return this.state.failed?this.props.fallback:this.props.children;}
}
function Meter({value,max,type,label}:{value:number;max:number;type:string;label:string}){return <div className={'boss-meter '+type}><span className="meter-label">{label}</span><div className="meter-track" role="meter" aria-label={label} aria-valuemin={0} aria-valuemax={max} aria-valuenow={value}><i style={{width:(max?100*value/max:0)+'%'}}/></div><b>{value}<small>/{max}</small></b></div>}
const sameTargets=(a:string[]=[],b:string[]=[])=>a.length===b.length&&a.every(x=>b.includes(x));

export default function ColossusApp(){
 const [stored]=useState(()=>({normal:openLocalRun(SAVE),practice:openLocalRun(PRACTICE),builder:openLocalRun(BUILDER_SAVE)}));
 const [saveNotices,setSaveNotices]=useState(()=>({normal:stored.normal.notice,practice:stored.practice.notice,builder:stored.builder.notice}));
 const lastSlot=read<SaveKind>('colossus.active-slot.v1','normal');
 const saved=(lastSlot==='builder'?stored.builder.saved:null)??stored.normal.saved??stored.practice.saved??stored.builder.saved;const [prefs,setPrefs]=useState(preferences);const lang=prefs.lang,c=copy[lang];
 const [liveGame,setGame]=useState<GameState>(()=>saved?.state??createGame({seed:crypto.randomUUID(),bossCards:true}));
 const [options,setOptions]=useState<CreateOptions>(saved?.options??{boss:'regent',difficulty:'knight',mode:'hunt',budgetDeck:true,bossCards:true});
 const [attempt,setAttempt]=useState(saved?.attemptId??crypto.randomUUID());const [setup,setSetup]=useState(true);
 const [hasStarted,setHasStarted]=useState(!!saved);const localRun=useRef<SavedRun|null>(stored.normal.saved);const practiceRun=useRef<SavedRun|null>(stored.practice.saved);const builderRun=useRef<SavedRun|null>(stored.builder.saved);const lessonRoom=useRef<RoomSnapshot|null>(null);
 const journal = useLessonJournal('colossus', wardenFrame(), readWarden);
 const [studying, setStudying] = useState(false);
 const [tutorialRoute, setTutorialRoute] = useState<Route | null>(null);
 const frame = journal.frame;
 const course = useMemo(() => studying ? replayWarden(frame) : null, [studying, frame]);
 const game = course?.game ?? liveGame;
 const lesson = studying ? frame.index : null;
 const lessonDone = course?.blocked ?? false;
 const fireComparison = studying && frame.fire;
 const [tutorialDone,setTutorialDone]=useState(()=>read<boolean>(TUTORIAL,false)===true);
 const [inspectShadow,setInspectShadow]=useState(false);
 const [endEarly,setEndEarly]=useState(false);
 const [selected,setSelected]=useLessonField(journal,studying,'selected',null);
 const [actionMode,setActionMode]=useLessonField(journal,studying,'actionMode','move');
 const [selectedCard,setSelectedCard]=useLessonField(journal,studying,'selectedCard',null);
 const [cardTargets,setCardTargets]=useLessonField(journal,studying,'cardTargets',[]);
 const [cardTo,setCardTo]=useState<number|null>(null);
 const [cardStep,setCardStep]=useState<number|null>(null);
 const [pendingAttack,setPendingAttack]=useLessonField(journal,studying,'pendingAttack',[]);
 const [choice,setChoice]=useLessonField(journal,studying,'choice',[]);
 const [history,setHistory]=useState<GameState[]>([]);const [localSeat,setLocalSeat]=useState<Seat>(()=>saved&&getActiveActor(saved.state)==='B'?'B':'A');
 const [error,setError]=useState('');const [busy,setBusy]=useState(false);const [panel,setPanel]=useState<'rules'|'settings'|'records'|'boss-cards'|'editor'|'online'|null>(null);
 const [records,setRecords]=useState<ResultRecord[]>(loadRecords);const [snapshot,setSnapshot]=useState<RoomSnapshot|null>(null);
 const [inviteLink,setInviteLink]=useState('');const [copied,setCopied]=useState(false);
 const client=useRef<ColossusOnlineClient|null>(null);const gameRef=useRef(game);gameRef.current=game;
 const lastNetworkGame=useRef(-1);const lastRoomSnapshot=useRef<RoomSnapshot|null>(null);const [intentOpen,setIntentOpen]=useLessonField(journal,studying,'intentOpen',false);
 const actor:Actor=snapshot?snapshot.you:game.coop?localSeat:'solo';
 const paused=!!snapshot?.paused;const active=getActiveActor(game);const leader=getLeader(game);
 const clearSelection=useCallback(()=>{setEndEarly(false);setInspectShadow(false);setSelected(null);setSelectedCard(null);setCardTargets([]);setCardTo(null);setCardStep(null);setPendingAttack([]);setChoice([]);},[]);
 const adopt=useCallback((incoming:RoomSnapshot)=>{const connection=client.current;if(!connection)return;const current=connection.snapshot;if(!current||current.id!==incoming.id)return;const s=current.revision>incoming.revision?current:incoming;const previous=lastRoomSnapshot.current;if(previous?.id===s.id&&previous.revision>s.revision)return;lastRoomSnapshot.current=s;setSnapshot(s);if(s.state.revision!==lastNetworkGame.current){lastNetworkGame.current=s.state.revision;setGame(s.state);if(previous?.id===s.id)soundForTransition(previous.state,s.state,`room/${s.id}/${s.state.revision}`);clearSelection();}setBusy(false);},[clearSelection]);
 const disconnect=useCallback(()=>{client.current?.stop();client.current=null;setSnapshot(null);lastNetworkGame.current=-1;lastRoomSnapshot.current=null;setInviteLink('');setCopied(false);try{localStorage.removeItem(ROOM);}catch{/* local storage can be unavailable */}const url=new URL(location.href);url.searchParams.delete('room');url.searchParams.delete('invite');window.history.replaceState({},'',url.pathname+url.search+url.hash);},[]);
 useEffect(()=>{setSoundEnabled(prefs.sound);try{localStorage.setItem(SETTINGS,JSON.stringify(prefs));}catch{/* preferences still work for this session */}},[prefs]);
 useEffect(()=>{
  if(!hasStarted||snapshot||lesson!==null||!game.secret)return;
  const save={state:game,options,attemptId:attempt};
  const slot = game.mode==='practice'?'practice':game.mode==='builder'?'builder':'normal';
  (slot==='practice'?practiceRun:slot==='builder'?builderRun:localRun).current=save;
  try {
   if(saveLocalRun(slotKeys[slot],save)){
    setSaveNotices(old=>({...old,[slot]:{damaged:false,archived:true}}));
   }
   localStorage.setItem('colossus.active-slot.v1',JSON.stringify(slot));
  } catch {setError(c.saveError);}
 },[game,options,attempt,snapshot,lesson,c.saveError,hasStarted]);
 useEffect(()=>{if(!game.outcome||lesson!==null||game.mode==='tutorial')return;const id=snapshot?.id??attempt;setRecords(old=>{if(old.some(r=>r.id===id))return old;const record:ResultRecord={id,boss:game.boss.id==='sentinel'?'regent':game.boss.id,difficulty:game.difficulty,mode:game.mode==='tutorial'?'hunt':game.mode,coop:game.coop,cards:game.bossCardsEnabled,round:game.round,lost:game.units.filter(u=>u.hp<=0).length,kingHp:game.units.find(u=>u.type==='K')?.hp??0,armyHp:game.units.filter(u=>u.type!=='K').reduce((n,u)=>n+u.hp,0),winner:game.outcome!.winner,assisted:game.assisted,rulesVersion:game.version,seed:game.secret?.runSeed??null,...(game.mode==='campaign'&&game.outcome!.winner==='army'?{campaignBosses:[...CAMPAIGN_BOSSES]}:{})};const result=retainResultRecords([record,...old]);try{localStorage.setItem(RECORDS,JSON.stringify(result));}catch{/* result stays visible */}return result;});},[game,attempt,snapshot?.id,lesson]);
 useEffect(()=>{const onPageHide=()=>client.current?.stop();window.addEventListener('pagehide',onPageHide);return()=>{window.removeEventListener('pagehide',onPageHide);client.current?.stop();};},[]);
 useEffect(()=>{const query=new URLSearchParams(location.search);const room=query.get('room');const invitation=query.get('invite');const previous=read<string|null>(ROOM,null);
 if((query.has('room')||query.has('invite'))&&(!room||!/^[a-zA-Z0-9_-]{8,100}$/.test(room)||query.has('invite')&&!invitation)){
   setError(errorText({code:'inviteInvalid'},lang));return;
 }
 if(!room&&!previous)return;const connection=new ColossusOnlineClient();client.current=connection;setBusy(true);
 const joinLinked=async(id:string,token:string)=>{
   try{return await connection.join(id,token,lang==='ru'?'Командир':'Commander')}
   catch(error){if(!(error instanceof Error)||error.message!=='sameGuest'&&(!('code' in error)||error.code!=='sameGuest'))throw error;return connection.load(id)}
 };
 const work=room&&invitation?joinLinked(room,invitation):connection.load(room??previous!);
 void work.then(s=>{adopt(s);setSetup(false);connection.start(adopt,e=>setError(errorText(e,lang)));rememberRoom(s.id);historyReplaceRoom(s.id);}).catch(e=>{setError(errorText(e,lang));setBusy(false);connection.stop(false);client.current=null;});
 // Reconnect once; changing language does not create or join another room.
 },[]);
 const guidance=useMemo(()=>lesson===null?null:lessonGuidance(lesson,game,fireComparison),[lesson,game,fireComparison]);
 const allActions=useMemo(()=>guidance?(lessonDone?[]:guidance.actions):legalActions(game,undefined,actor),[game,actor,guidance,lessonDone]);
 const unitActions=useMemo(()=>selected?allActions.filter(a=>'unitId' in a&&a.unitId===selected):[],[allActions,selected]);
 const cardActions=useMemo(()=>selectedCard?(guidance?allActions:legalCardActions(game,selectedCard,actor)).filter((a):a is Extract<Action,{type:'card'}>=>a.type==='card'&&a.cardId===selectedCard):[],[game,selectedCard,actor,allActions,guidance]);
 const eclipse=eclipseAnnounced(game);
 const revealedEclipse=game.events.find(e=>e.type==='eclipse');
 const actual=useMemo(()=>boardForecast(game),[game]);
 const lethalReply=actual.lethal;
 const validCard=cardActions.filter(a=>sameTargets(a.targets,cardTargets)&&(CARDS[selectedCard!]?.target==='move'?a.to===cardTo:true)&&(CARDS[selectedCard!]?.target==='intent'?a.step===cardStep:true));
 const planned=validCard[0];
 const previewState=useMemo(()=>planned?applyAction(game,planned,actor):game,[game,actor,planned]);
 const forecast=useMemo(()=>previewState.phase==='army'&&!previewState.mustDiscard?previewResponse(previewState):null,[previewState]);
 const prices=useMemo(()=>{
   if(previewState!==game)return boardForecast(previewState);
   if(pendingAttack.length)return boardForecast(game,pendingAttack,actor);
   if(selectedCard&&CARDS[selectedCard].target==='move'&&cardTargets.length)return boardForecast(game,cardActions.filter(a=>sameTargets(a.targets,cardTargets)),actor);
   if(!selectedCard&&actionMode==='move'&&unitActions.length)return boardForecast(game,unitActions.filter(a=>a.type==='move'),actor);
   return actual;
 },[game,previewState,actor,pendingAttack,selectedCard,cardTargets,cardActions,actionMode,unitActions,actual]);
 const targetSquares=useMemo(()=>{
  if(pendingAttack.length)return pendingAttack.flatMap(a=>a.retreat===undefined?[]:[a.retreat]);
  if(selectedCard){if(CARDS[selectedCard].target==='move'&&cardTargets.length)return cardActions.filter(a=>sameTargets(a.targets,cardTargets)).flatMap(a=>a.to===undefined?[]:[a.to]);return cardActions.filter(a=>cardTargets.length===CARDS[selectedCard].maxTargets || cardTargets.every(id=>a.targets?.includes(id))).flatMap(a=>(a.targets??[]).map(id=>game.units.find(u=>u.id===id)?.square).filter((s):s is number=>s!==null&&s!==undefined));}
  return actionMode==='move'?unitActions.filter((a):a is Extract<Action,{type:'move'}>=>a.type==='move').map(a=>a.to):[];
 },[pendingAttack,selectedCard,cardTargets,cardActions,game.units,actionMode,unitActions]);
 const attackTargets=pendingAttack.length?[]:cardActions.length&&selectedCard&&CARDS[selectedCard].target==='boss'?bossCells(game.boss):actionMode==='attack'&&!selectedCard?unitActions.filter((a):a is Extract<Action,{type:'attack'}>=>a.type==='attack').map(a=>a.target):[];
 const currentUnit=game.units.find(u=>u.id===selected);
 const selectedDefinition=selectedCard?CARDS[selectedCard]:null;
 let cardUnavailable=c.unavailable as string;
 if(game.cardPlayed)cardUnavailable=c.cardUsed;
 else if(selectedDefinition&&game.focus<selectedDefinition.cost)cardUnavailable=c.insufficient;
 else if(actor!==leader)cardUnavailable=c.partnerTurn;
 else if(selectedCard==='king-renewal')cardUnavailable=lang==='ru'?'Король полностью здоров':'The king is at full health';
 else if(selectedCard==='king-aegis')cardUnavailable=lang==='ru'?'Щит уже полный, ожога нет':'Full shield and no burn';
 else if((selectedCard==='king-flight'||selectedCard==='king-relay')&&game.units.find(u=>u.type==='K')?.activated)cardUnavailable=lang==='ru'?'Король уже действовал':'The king has already acted';
 else if(selectedCard==='king-relay')cardUnavailable=lang==='ru'?'Рядом нет готовой фигуры для обмена':'No ready officer in reach';
 else if(selectedCard==='king-flight')cardUnavailable=lang==='ru'?'У короля нет свободного пути':'No clear path for the king';
 const formationSize=selectedCard==='formation'?cardActions.reduce((size,a)=>Math.max(size,a.targets?.length??0),0):0;
 let cardHint=c.chooseCardTarget as string;
 if(!cardActions.length)cardHint=cardUnavailable;
 else if(formationSize>1&&!cardTargets.length)cardHint=lang==='ru'?`Выберите 1–${formationSize} фигуры`:`Choose 1–${formationSize} pieces`;
 else if(validCard.length&&cardTargets.length<formationSize)
   cardHint=lang==='ru'?'Добавьте цель или примените':'Add a target or press Apply';
 else if(validCard.length)cardHint=(cardTo!==null?squareName(cardTo)+' · ':'')+c.applyCard;
 else if(selectedDefinition?.target==='intent')cardHint=c.chooseAttack;
 else if(selectedDefinition?.target==='move'&&cardTargets.length)cardHint=c.chooseCardSquare;
 const unusedPieces=game.units.filter(unit=>unit.hp>0&&!unit.activated).length;
 const counterorderSurplus=selectedCard==='counterorder'&&cardActions.length>0&&unusedPieces<=game.commands;
 const canStrike=unitActions.some(action=>action.type==='attack');
 const guardDescription=currentUnit&&currentUnit.shield>1
   ? (lang==='ru'?`У фигуры уже есть щит ${currentUnit.shield}. Оборона его не усилит.`:`This piece already has ${currentUnit.shield} shield. Guard will keep its current shield.`)
   : c.guardEffect;
 const noCommandHint=allActions.some(action=>action.type==='card')?c.noCommands:c.responseReady;
 let unitUnavailable: string|null=null;
 if(currentUnit&&lesson===null) {
   if(currentUnit.activated)unitUnavailable=c.actedThisRound;
   else if(game.commands===0)unitUnavailable=noCommandHint;
   else if(game.coop&&!unitActions.length)unitUnavailable=c.partnerTurn;
 }
 const lastCard=game.events.find(event=>event.type==='card')?.cardId;
 const idleHint=inspectShadow?c.shadowAdvice:game.commands===0?noCommandHint:lastCard==='counterorder'?c.extraCommandSpent:c.choosePiece;
 const selectionHint=lessonDone?(course?.done?c.correct:''):guidance?.actions.length&&guidance.actions.every(action=>action.type==='end')?c.responseReady:pendingAttack.length?c.chooseRetreat:selectedCard?cardHint:selected?actionMode==='move'?c.chooseSquare:c.chooseTarget:idleHint;
 const isInteractive=!busy&&!paused&&game.phase==='army'&&!game.mustDiscard&&!setup&&!lessonDone&&(!studying||!choice.length);
 const hintEnabled=!studying&&game.mode==='practice'&&!game.coop&&!snapshot&&!setup&&game.phase==='army'&&!game.mustDiscard;
 const hint=useHint(game,hintEnabled,()=>setGame(old=>({...old,assisted:true})));
 function restoreLessonRoom(){
  const previous=lessonRoom.current;
  if(!previous)return false;
  lessonRoom.current=null;
  setSnapshot(previous);
  setGame(previous.state);
  lastNetworkGame.current=-1;
  lastRoomSnapshot.current=null;
  return true;
 }
 function menu(){
  stopSounds();client.current?.stop();setPanel(null);hint.cancel();setError('');
  if(studying){
   setStudying(false);
   restoreLessonRoom();
  } else {
   clearSelection();
   setTutorialRoute(null);
  }
  setSetup(true);
 }
 async function resume(slot:SaveKind='normal'){
  unlockSounds();hint.cancel();
  if(snapshot&&slot===(snapshot.state.mode==='builder'?'builder':'normal')&&client.current){setBusy(true);try{lastNetworkGame.current=-1;lastRoomSnapshot.current=null;adopt(await client.current.load(snapshot.id));setSetup(false);client.current.start(adopt,e=>setError(errorText(e,lang)));}catch(e){setError(errorText(e,lang));}finally{setBusy(false);}}
  else{const previous=slot==='practice'?practiceRun.current:slot==='builder'?builderRun.current:localRun.current;if(previous){if(snapshot)disconnect();setGame(previous.state);setOptions(previous.options);setAttempt(previous.attemptId);setHasStarted(true);setHistory([]);setLocalSeat(getActiveActor(previous.state)==='B'?'B':'A');clearSelection();setSetup(false);}}
 }

 function historyReplaceRoom(id:string){const u=new URL(location.href);u.search='';u.searchParams.set('room',id);window.history.replaceState({},'',u.pathname+u.search);}
 function localAdopt(next:GameState,action:Action){
  const before=gameRef.current;
  setHistory(old=>action.type!=='redraw'&&next.round===before.round&&next.campaignIndex===before.campaignIndex&&next.phase==='army'&&before.phase==='army'?[...old,before].slice(-30):[]);
  setGame(next);soundForEvents(next.events,{before,after:next,key:`${attempt}/${next.revision}`});clearSelection();
  if(game.coop){const endConsent=next.consents.end.length===1||next.consents.surrender.length===1;setLocalSeat(endConsent?(localSeat==='A'?'B':'A'):(getActiveActor(next)==='B'?'B':'A'));}
 }
 async function dispatch(action:Action){
  if(busy||paused)return;setError('');
  if(lesson!==null){
   if(lessonDone||!isLessonActionAllowed(lesson,game,action,fireComparison))return;
   const after=applyAction(game,action);
   soundForEvents(after.events,{before:game,after,key:'study/'+crypto.randomUUID()});
   journal.advance({...wardenFrame(lesson,fireComparison,[...frame.moves,action]),hint:frame.hint});
   return;
  }
  if(action.type==='surrender'&&!window.confirm(c.surrenderConfirm))return;
  setBusy(true);
  try{if(snapshot&&client.current){const result=await client.current.action(action);adopt(result.snapshot);}else localAdopt(applyAction(game,action,actor),action);}
  catch(e){setError(errorText(e,lang));}finally{setBusy(false);}
 }
 function chooseActions(actions:Action[]){const promotion=actions.some(a=>a.type==='move'&&a.promotion||a.type==='card'&&a.promotions);if(actions.length===1&&!promotion)void dispatch(actions[0]);else if(actions.length>0){if(studying)journal.advance({...frame,choice:actions});else setChoice(actions);}}
 function clickSquare(sq:number){
  if(!isInteractive)return;
  if(studying&&frame.miss)journal.edit({miss:false});
  if(pendingAttack.length){const picks=pendingAttack.filter(a=>a.retreat===sq);if(!picks.length&&studying)journal.edit({miss:true});else chooseActions(picks);return;}
  const unit=game.units.find(u=>u.square===sq);
  if(selectedCard){
   if(unit&&(targetSquares.includes(sq)||cardTargets.includes(unit.id))&&cardActions.some(a=>a.targets?.includes(unit.id))){const max=CARDS[selectedCard].maxTargets;setCardTargets(old=>old.includes(unit.id)?old.filter(x=>x!==unit.id):max===1?[unit.id]:old.length<max?[...old,unit.id]:[...old.slice(1),unit.id]);setCardTo(null);return;}
   if(CARDS[selectedCard].target==='move'&&cardTargets.length&&targetSquares.includes(sq))setCardTo(sq);
   else if(studying)journal.edit({miss:true});
   return;
  }
  if(actionMode==='attack'&&attackTargets.includes(sq)){
   const actions=unitActions.filter((a):a is Extract<Action,{type:'attack'}>=>a.type==='attack'&&a.target===sq);
   if(actions.some(a=>a.retreat!==undefined)){if(studying)journal.advance({...frame,pendingAttack:actions,miss:false});else setPendingAttack(actions);}else chooseActions(actions);
   return;
  }
  if(actionMode==='move'&&targetSquares.includes(sq)){chooseActions(unitActions.filter(a=>a.type==='move'&&a.to===sq));return;}
  if(!guidance&&game.shadowPawns?.includes(sq)){clearSelection();setInspectShadow(true);return;}
  if(unit){setInspectShadow(false);const available=allActions.filter(a=>'unitId' in a&&a.unitId===unit.id);if(guidance&&!available.length){journal.edit({miss:true});return;}setSelected(unit.id);setActionMode(available.some(a=>a.type==='attack')&&!available.some(a=>a.type==='move')?'attack':'move');setPendingAttack([]);}
  else if(studying)journal.edit({miss:true});
 }
 function selectCard(id:CardId){if(studying){if(!isInteractive||id!=='marble-vow'||game.cardPlayed)return;journal.edit({miss:false});}setInspectShadow(false);setSelected(null);setPendingAttack([]);setSelectedCard(old=>old===id?null:id);setCardTargets([]);setCardTo(null);setCardStep(null);setError('');setIntentOpen(false);}
 async function start(opts:CreateOptions,network=false){
  stopSounds();unlockSounds();setError('');setBusy(true);hint.cancel();disconnect();clearSelection();setHistory([]);setHasStarted(false);
  const nextOptions={...opts,seed:crypto.randomUUID()};setOptions(nextOptions);setAttempt(crypto.randomUUID());
  try{
   if(network){const connection=new ColossusOnlineClient();client.current=connection;const response=await connection.create(lang==='ru'?'Командир A':'Commander A',{boss:opts.boss,difficulty:opts.difficulty,mode:opts.mode==='builder'?'builder':opts.mode==='campaign'?'campaign':'hunt',deployment:opts.deployment,budgetDeck:opts.budgetDeck,deck:opts.deck,bossCards:opts.bossCards,formation:opts.formation});
    const u=new URL(location.href);u.search='';u.searchParams.set('room',response.snapshot.id);u.searchParams.set('invite',response.invite);setInviteLink(u.toString());adopt(response.snapshot);setSetup(false);connection.start(adopt,e=>setError(errorText(e,lang)));rememberRoom(response.snapshot.id);historyReplaceRoom(response.snapshot.id);setPanel('online');
   }else{setGame(createGame(nextOptions));setHasStarted(true);setLocalSeat('A');setSetup(false);window.history.replaceState({},'',location.pathname);}
  }catch(e){setError(errorText(e,lang));setSetup(true);}finally{setBusy(false);}
 }
 async function join(link:string,name:string){
  unlockSounds();setError('');setBusy(true);hint.cancel();disconnect();setHasStarted(false);try{const u=new URL(link,location.href);const id=u.searchParams.get('room'),token=u.searchParams.get('invite');if(!id||!token)throw new Error('invite');const connection=new ColossusOnlineClient();client.current=connection;const state=await connection.join(id,token,name);adopt(state);setSetup(false);connection.start(adopt,e=>setError(errorText(e,lang)));rememberRoom(id);historyReplaceRoom(id);}catch(e){setError(errorText(e,lang));}finally{setBusy(false);}
 }
 function downloadSave(slot:SaveKind){
  try {if(downloadLocalRecovery(slotKeys[slot]))return;}
  catch {/* A blocked download uses the same recovery message. */}
  setError(c.downloadSaveError);
 }
 async function networkCommand(command:Parameters<ColossusOnlineClient['send']>[0]){
  if(!client.current)return;setBusy(true);setError('');try{adopt((await client.current.send(command)).snapshot);}catch(e){setError(errorText(e,lang));}finally{setBusy(false);}
 }
 function beginLesson(){
  if(studying){setPanel(null);return;}
  stopSounds();unlockSounds();hint.cancel();
  if(snapshot){
   lessonRoom.current=snapshot;
   client.current?.stop(false);
   setSnapshot(null);
  }
  journal.begin();
  setStudying(true);setSetup(false);setTutorialRoute(null);
  setEndEarly(false);setInspectShadow(false);setCardTo(null);setCardStep(null);setPanel(null);setError('');
 }
 function changeStudy(change:()=>void){
  hint.cancel();stopSounds();setPanel(null);setError('');change();
 }
 function nextLesson(){
  if(lesson===null)return;
  if(lesson===3&&!fireComparison){changeStudy(()=>journal.advance(wardenFrame(3,true)));return;}
  if(lesson<LESSONS.length-1){changeStudy(()=>journal.advance(wardenFrame(lesson+1)));return;}
  changeStudy(journal.finish);
  setTutorialDone(true);
  try{localStorage.setItem(TUTORIAL,'true');}catch{/* tutorial completion remains in session */}
  if(lessonRoom.current||!hasStarted)menu();
  else setStudying(false);
 }
 const lessonAction = !studying ? undefined : lessonDone || choice.length ? 'review'
   : lesson === 5 && !game.cardPlayed ? 'card' : 'command';
 const lessonNav = studying && <LessonNav game="colossus" ru={lang==='ru'} failed={journal.failed}
   back={journal.canBack?()=>changeStudy(journal.back):undefined}
   restart={()=>changeStudy(journal.restart)} leave={menu}/>;
 function undo(){if(lesson!==null||snapshot||game.coop)return;const previous=history.at(-1);if(!previous)return;stopSounds();try{setGame(undoGame(game,previous));setHistory(old=>old.slice(0,-1));clearSelection();}catch(e){setError(errorText(e,lang));}}
 function retry(){stopSounds();unlockSounds();hint.cancel();if(snapshot){void start({boss:game.boss.id==='sentinel'?'regent':game.boss.id,difficulty:game.difficulty,mode:game.mode==='tutorial'?'hunt':game.mode,budgetDeck:game.budgetDeck,deck:game.selectedDeck,bossCards:game.bossCardsEnabled,formation:game.mode==='hunt'&&game.boss.id==='pulsar'?game.formation:undefined,deployment:game.deployment,coop:true},true);return;}disconnect();setHasStarted(true);setGame(createGame(options));setAttempt(crypto.randomUUID());setHistory([]);setSetup(false);clearSelection();setError('');}
 const lastShadowCaptures = game.events.filter(e => e.key === 'shadow-capture' && e.from !== undefined);
 // Only the paired lesson diagrams need their custom labels and leader lines.
 const lessonBadges=studying && (frame.route ? frame.route!=='list' : lesson!==null && lesson>=3);
 const boardProps={state:game,lang,selected,targets:targetSquares,attackTargets,onSquare:clickSquare,preview:forecast,losses:prices.cells,lessonBadges,guideSquares:lessonDone||lesson===6&&!frame.hint?[]:pendingAttack.length?targetSquares:guidance?.focusSquares??[],selectedTargets:[...cardTargets.flatMap(id=>{const square=game.units.find(unit=>unit.id===id)?.square;return square===null||square===undefined?[]:[square];}),...(cardTo===null?[]:[cardTo])],reducedMotion:prefs.reduced,theme:prefs.theme,disabled:!isInteractive};
 const wins=records.filter(r=>r.winner==='army'&&!r.assisted&&(r.mode==='hunt'||r.mode==='campaign'));const life=game.units.find(u=>u.type==='K')!;
 const resultTitle=game.outcome?.winner==='army'?(game.mode==='campaign'?c.campaignComplete:c.victory):game.outcome?.reason==='limit'?c.limit:c.defeat;
 const upcoming=[3,8,13].find(r=>r>game.round);
 const networkRecovery=snapshot&&<div className="mandatory-network-controls">
  {snapshot.paused&&<p>{snapshot.status==='waiting'?c.waitingPartner:c.onlinePaused}</p>}
  {snapshot.paused&&!snapshot.canTakeover&&snapshot.takeoverAt!==null&&<small>{c.takeoverAfter} {Math.max(0,Math.ceil((snapshot.takeoverAt-snapshot.serverTime)/1000))} {c.seconds}</small>}
  {snapshot.canTakeover&&<button type="button" className="primary-button" disabled={busy} onClick={()=>void networkCommand({type:'takeover'})}>{c.takeover}</button>}
  {snapshot.returnRequested&&snapshot.state.control===snapshot.you&&<button type="button" className="secondary-button" disabled={busy} onClick={()=>void networkCommand({type:'restore-control',accept:true})}>{c.acceptReturn}</button>}
  {snapshot.state.control!=='shared'&&snapshot.state.control!==snapshot.you&&<button type="button" className="secondary-button" disabled={busy||!!snapshot.returnRequested} onClick={()=>void networkCommand({type:'request-return'})}>{snapshot.returnRequested?c.pending:c.returnControl}</button>}
  <button type="button" className="secondary-button" onClick={menu}>{c.menu}</button>
 </div>;
 const bestHunts=bestHuntResults(records,false),assistedHunts=bestHuntResults(records,true);
 const recordCard=(r:ResultRecord)=><article key={r.id}><b>{BOSSES[r.boss].name[lang]}</b><span>{DIFFICULTIES[r.difficulty].name[lang]} · {r.mode==='campaign'?c.campaign:r.mode==='builder'?c.builder:r.mode==='practice'?c.practice:c.hunt} · {r.coop?c.coop:c.solo} · {r.cards?c.bossCardsOn:c.bossCardsOff}{r.assisted?' · '+c.training:''}</span><span>{r.winner==='army'?c.victory:c.defeat} · {c.round} {r.round} · {c.losses} {r.lost} · ♔ {r.kingHp} HP · {c.army} {r.armyHp} HP</span></article>;
 const unitBadge=currentUnit&&<span className="selected-piece"><PieceIcon kind={currentUnit.type}/><b>{UNIT_NAMES[currentUnit.type][lang]}</b><small>{currentUnit.hp}/{currentUnit.maxHp} HP</small></span>;
 const queenDistance=currentUnit?.type==='Q'&&currentUnit.square!==null&&lesson===null?bodyDistance(game.boss,currentUnit.square):null;
 const unitReadout=currentUnit&&<details key={currentUnit.id} className="unit-information">
   <summary>{unitBadge}<small>{queenDistance!==null?(lang==='ru'?'Удар ≤ ':'Strike ≤ ')+UNIT_STRIKES.Q.range:currentUnit.burn?(lang==='ru'?'Ожог ':'Burn ')+currentUnit.burn:null}</small><span aria-hidden="true">ⓘ</span></summary>
   <div>
     {lesson===null&&!canStrike&&!unitUnavailable&&<small className="queen-reach">{c.noStrike}</small>}
     <small className="queen-reach">{c.guard} · {guardDescription}</small>
     {currentUnit.type==='R'&&<small className="queen-reach">{lang==='ru'?'Удар по свободной прямой до края доски.':'Strike to the edge along a clear rank or file.'}</small>}
     {queenDistance!==null&&<small className="queen-reach">{lang==='ru'?`До босса: ${queenDistance}. Удар: до ${UNIT_STRIKES.Q.range} по свободной прямой или диагонали.`:`Boss distance: ${queenDistance}. Strike: up to ${UNIT_STRIKES.Q.range} along a clear rank, file or diagonal.`}</small>}
     {currentUnit.burn&&<small className="queen-reach">{lang==='ru'?`Ожог · ещё ${currentUnit.burn} отв. По 1 урону перед атакой. «Перевязка» снимает ожог.`:`Burn · ${currentUnit.burn} responses left. Take 1 damage before the attack. Bandage clears burn.`}</small>}
   </div>
 </details>;
 const viewToggle=<div className="board-view-toggle"><button type="button" onClick={()=>setPrefs(old=>({...old,view:old.view==='3d'?'2d':'3d'}))}>{prefs.view==='3d'?c.view2d:c.view3d}</button></div>;
 const Board = prefs.view === '2d' ? Board2D : studying ? LessonBoard3D : Board3D;
 const board=<SceneBoundary key={prefs.view} fallback={<><div className="scene-fallback-note" role="status">{c.fallback3d}</div><Board2D {...boardProps}/></>}><Board {...boardProps}/></SceneBoundary>;

 return <div className={'colossus-app '+(prefs.reduced?'reduce-motion ':'')+(setup?'':'in-battle ')+'theme-'+prefs.theme} data-game="colossus" onPointerDownCapture={setup?undefined:unlockSounds} onKeyDownCapture={setup?undefined:unlockSounds}>
 <header className="top-rail"><button type="button" className="wordmark" onClick={menu}>COLOSSUS<span>Iva Games</span></button>{!setup&&<button type="button" className="intent-mobile-toggle" aria-expanded={intentOpen} aria-controls="boss-intent-details" aria-label={c.intent+' · '+game.intent.name[lang]+(game.shadowPawns?.length?' · '+(lang==='ru'?'Тени':'Shadows')+' ×'+game.shadowPawns.length:'')} onClick={()=>setIntentOpen(x=>!x)}><span className="intent-compact-name" aria-hidden="true">{lang==='ru'?'Замысел':'Intent'}</span><span className="intent-preview">{c.intent}<b> · {eclipse?(lang==='ru'?'Затмение · ':'Eclipse · '):''}{game.intent.name[lang]}</b></span>{Boolean(game.shadowPawns?.length) && <small className="shadow-badge"><span>{lang==='ru'?'Тени':'Shadows'}</span><i aria-hidden="true">♟</i> ×{game.shadowPawns!.length}</small>}<span>{intentOpen?'−':'+'}</span></button>}<div className="top-tools">
 {!setup&&studying&&viewToggle}
 {!setup&&!studying&&<button type="button" onClick={menu}>{c.menu}</button>}
 <button type="button" onClick={()=>setPanel('rules')} aria-label={c.help}>{setup ? c.help : '?'}</button>
 <button type="button" onClick={()=>{setSoundEnabled(!prefs.sound);unlockSounds();setPrefs(old=>({...old,sound:!old.sound}));}} aria-label={prefs.sound?c.sound:c.muted} aria-pressed={prefs.sound}>{prefs.sound?'♪':'♩'}</button>
 <button type="button" onClick={()=>setPanel('settings')} aria-label={c.settings}>⚙</button>
 <button type="button" className="language-switch" onClick={()=>setPrefs(old=>({...old,lang:old.lang==='ru'?'en':'ru'}))}>{lang==='ru'?'EN':'RU'}</button>
 </div></header>
 {setup?<Setup lang={lang} resumeLesson={journal.resume} initial={tutorialRoute?routeOptions(tutorialRoute):snapshot?.state.mode==='builder'?{...options,mode:'builder',coop:true,boss:snapshot.state.boss.id==='sentinel'?'regent':snapshot.state.boss.id,difficulty:snapshot.state.difficulty,deployment:snapshot.state.deployment}:options} records={records} tutorialDone={tutorialDone} hasSave={!!localRun.current||!!snapshot&&snapshot.state.mode!=='builder'} hasBuilder={!!builderRun.current||snapshot?.state.mode==='builder'} builderFinished={(snapshot?.state.mode==='builder'?snapshot.state:builderRun.current?.state)?.phase==='finished'} hasPractice={!!practiceRun.current} saveFinished={(snapshot&&snapshot.state.mode!=='builder'?snapshot.state:localRun.current?.state)?.phase==='finished'} hasUnfinishedLocalSave={!!localRun.current&&localRun.current.state.phase!=='finished'} practiceFinished={practiceRun.current?.state.phase==='finished'} reducedMotion={prefs.reduced} saveNotices={saveNotices} onDownloadSave={downloadSave} onContinue={practice=>void resume(practice)} onStart={(o,n)=>void start(o,n)} onTutorial={beginLesson} onJoin={(l,n)=>void join(l,n)} busy={busy} error={error}/>:
 <main className={'battle-layout'+(lesson!==null?' is-tutorial':'')} data-lesson-action={lessonAction} data-side-health={!lessonBadges||undefined}
   data-lesson-example={studying && frame.route !== 'list' ? frame.route : undefined}
   data-lesson-line={lesson === null || frame.route || lesson < 3 ? undefined : lesson === 6 ? 'promotion' : 'e'}>
 <section className="arena-column">
 <div className="boss-status"><div className="boss-heading"><div><span className="mode-caption">{lesson!==null?c.tutorial:game.mode==='campaign'?c.campaign+' '+(game.campaignIndex+1)+'/'+CAMPAIGN_BOSSES.length:game.mode==='builder'?c.builder+(game.coop?' · '+(snapshot?c.online:c.coop):''):snapshot?c.online:game.coop?c.coop:game.mode==='practice'?c.practice:c.hunt} · {DIFFICULTIES[game.difficulty].name[lang]}</span><h1>{BOSSES[game.boss.id].name[lang]}</h1>{game.boss.id==='pulsar'&&<small className="pulsar-phase" aria-live="polite">{lang==='ru'?'Фаза':'Phase'} {pulsarPhase(game.boss)+1}/4 · {PULSAR_PHASES[pulsarPhase(game.boss)][lang]}</small>}</div>{prefs.view === '3d' && <ChessCameraControl ru={lang === 'ru'} />}<div className="round-counter"><span>{c.round}</span><b>{game.round}</b></div></div>
 <div className="boss-bars"><Meter value={game.boss.armor} max={game.boss.maxArmor} type="armour" label={c.armour}/><Meter value={game.boss.hp} max={game.boss.maxHp} type="health" label={c.health}/></div></div>
 <div className="arena-surface">{board}{!studying&&viewToggle}
 {game.phase==='finished'&&lesson===null&&<div className="result-overlay" role="status"><span className="result-seal">{game.outcome?.winner==='army'?'✦':'◇'}</span><h2>{resultTitle}</h2><p>{game.outcome?.winner==='army'?c.armySaved:game.outcome?.reason==='king-dead'?c.kingFell:''}</p><div className="result-numbers"><span>{c.round}: {game.round}</span><span>{c.losses}: {game.units.filter(u=>u.hp<=0).length}</span><span>♔ {life.hp} HP</span></div><p className="result-category">{game.mode==='builder'?c.builder+' · ':''}{game.bossCardsEnabled?c.bossCardsOn:c.bossCardsOff}{game.assisted||game.mode==='practice'?' · '+c.training:''}</p><div><button type="button" className="primary-button" onClick={retry}>{c.retry}</button><button type="button" className="secondary-button" onClick={menu}>{c.newHunt}</button></div></div>}
 </div>
 {game.mode==='practice'&&lesson===null&&<div className="practice-tools">
 <button type="button" onClick={()=>{setIntentOpen(false);setPanel('editor');}}>{c.editor}</button>
 {hintEnabled&&<div className="hint-panel"><button type="button" disabled={hint.thinking||busy} onClick={()=>{setIntentOpen(false);hint.request();}} title={c.hintAssisted}>{hint.thinking?c.hintThinking:c.hint}</button>
 {(hint.thinking||hint.action||hint.failed)&&<div className="hint-answer" role="status">{hint.action&&<><p>{describeAction(hint.action,game,lang)}</p><small>{c.hintScope}</small></>}{hint.failed&&<p>{c.hintUnavailable}</p>}<small>{c.hintAssisted}</small>
 {hint.action&&<button type="button" onClick={()=>{if(hint.action)void dispatch(hint.action);}}>{c.apply}</button>}<button type="button" onClick={hint.cancel}>{c.cancel}</button></div>}</div>}
 </div>}
 <div className="command-bar"><div className="command-resource"><span>{c.commands}</span><div aria-label={game.commands+' '+c.commands}>{Array.from({length:Math.max(DIFFICULTIES[game.difficulty].commands,game.commands)},(_,i)=><i key={i} className={i<game.commands?'full':''}/>)}</div></div>
 <div className="selection-controls">
   {pendingAttack.length?<div className="target-instruction" role="status">{c.chooseRetreat}<button type="button" onClick={()=>studying?changeStudy(journal.back):setPendingAttack([])}>{c.cancel}</button></div>:currentUnit ? <>
     {unitReadout}
     {unitUnavailable ? <span className="selection-hint" role="status">{unitUnavailable}</span> :
       <div className="piece-actions">
         <button type="button" className={actionMode==='move'?'active':''} disabled={!isInteractive||!unitActions.some(a=>a.type==='move')}
           onClick={()=>{setActionMode('move');setPendingAttack([]);}}>{c.move}</button>
         <button type="button" className={actionMode==='attack'?'active':''} aria-label={c.attack}
           title={!canStrike?c.noStrike:undefined} disabled={!isInteractive||!canStrike} onClick={()=>setActionMode('attack')}>
           {c.attack}{lesson===null&&!canStrike&&<small>{c.outOfRange}</small>}
         </button>
         <button type="button" aria-label={c.guard} aria-description={guardDescription} title={guardDescription}
           disabled={!isInteractive||!unitActions.some(a=>a.type==='guard')} onClick={()=>void dispatch({type:'guard',unitId:currentUnit.id})}>
           {c.guard}<small>{currentUnit.shield>1?c.shield+' '+currentUnit.shield:c.guardValue}</small>
         </button>
       </div>}
   </> : <span className="selection-hint" role="status">{selectionHint}</span>}
 </div>
 <button type="button" className="end-button" disabled={busy||paused||!allActions.some(a=>a.type==='end')} onClick={()=>{
   if(lesson===null&&!lethalReply&&game.commands>0&&(!game.coop||game.control!=='shared'))setEndEarly(true);
   else void dispatch({type:'end'});
 }}>{c.end}</button></div>
 {game.coop&&!studying&&<div className="coop-bar"><span>{c.commander} {active} · {snapshot?(actor===active?c.yourTurn:c.partnerTurn):c.localCoop}</span>{!snapshot&&<div className="segmented">{(['A','B'] as const).map(seat=><button type="button" className={actor===seat?'active':''} key={seat} onClick={()=>{setLocalSeat(seat);clearSelection();}}>{seat}</button>)}</div>}<button type="button" disabled={!allActions.some(a=>a.type==='transfer')||busy||paused} onClick={()=>void dispatch({type:'transfer'})}>{c.transfer}</button>{(game.consents.end.length===1||game.consents.surrender.length===1)&&<b>{game.consents.end.length===1&&game.consents.end[0]!==actor?c.confirmResponse:c.consent}</b>}</div>}
 </section>
 <aside className={'intent-column '+(intentOpen?'expanded':'')}>

 <div className="intent-content" id="boss-intent-details"><div className="section-heading"><h2>{c.intent}</h2><span className={game.intent.rest?'rest-mark':'intent-mark'}>{game.intent.rest?'◇':'⌁'}</span></div><h3 className="intent-name">{game.intent.name[lang]}</h3>
 {lastShadowCaptures.length > 0 && <p className="shadow-resolution" role="status">{lang==='ru'?'Тень забрала':'Captured by shadow'} · {lastShadowCaptures.map(event => {
   const unit = game.units.find(u => u.id === event.unitId);
   return (unit ? UNIT_NAMES[unit.type][lang] + ' ' : '') + squareName(event.from!);
 }).join(', ')}</p>}
 {game.mode==='practice'&&game.roundLimit!==null&&<p className="rest-copy">
   {lang==='ru'?`Цель тренировки — победить до конца раунда ${game.roundLimit}.`:`Practice goal: win by the end of round ${game.roundLimit}.`}
 </p>}
 <ShadowIntent squares={game.shadowPawns ?? []} lang={lang}/>
 {eclipse&&<p className="rest-copy" role="status">{lang==='ru'?'Затмение. Перед прыжком Пульсар ударит от своей клетки крестом или по диагоналям на 3 клетки. Импульс снимает до 2 HP и оставляет минимум 1. Щит поглощает урон.':'Eclipse. Before the leap, the Pulsar sends a pulse up to 3 squares from its current square, along ranks and files or diagonals. It deals up to 2 damage and leaves at least 1 HP. Shields absorb damage.'}</p>}
 {revealedEclipse&&<p className="rest-copy" role="status">{lang==='ru'?'Затмение прошло':'Eclipse resolved'} · {revealedEclipse.key==='diagonal'?(lang==='ru'?'диагонали':'diagonals'):(lang==='ru'?'крест':'cross')} · {squareName(revealedEclipse.from!)}</p>}
 {game.intent.rest?<p className="rest-copy">{c.restHint}</p>:<ol className="intent-steps">{game.intent.steps.map((step,index)=><li key={index} className={(game.intent.cancelledStep===index?'cancelled ':'')+(forecast?.blockedSteps.includes(index)?'blocked':'')}>
 <button type="button" disabled={selectedCard!=='disrupt'||!cardActions.some(a=>a.step===index)} className={cardStep===index?'chosen':''} onClick={()=>{setCardStep(index);setIntentOpen(false);}}><span className={'step-symbol '+step.kind}>{step.kind==='move'?'→':step.kind==='fire'?'≈':step.kind==='area'?'◇':'→'}</span><span><b>{step.label[lang]}</b><small>{step.kind==='move'?(step.path??[]).map(squareName).join(' → ')+(step.damage?' · '+step.damage+(lang==='ru'?' урона':' damage'):''):step.damage+' '+(lang==='ru'?'урона':'damage')}{step.ignites && (lang==='ru'?' · ожог на 2 ответа':' · burns for 2 responses')}{step.requires!==undefined?' · '+(lang==='ru'?'после движения':'after movement'):''}</small></span>{previewState.intent.cancelledStep===index&&<i>×</i>}</button>
 </li>)}</ol>}
 {game.intent.bossCard&&<div className="announced-card"><span>{c.bossCards}</span><Card card={BOSS_CARDS[game.intent.bossCard]} lang={lang} onClick={()=>setPanel('boss-cards')}/></div>}
 <div className="forecast"><h3>{c.forecast}{eclipse?(lang==='ru'?' · оба варианта затмения':' · both eclipse paths'):''}</h3>
   {Object.values(prices.pieces).some(v=>v?.hpLost.max)?<div className="forecast-pieces">{previewState.units.map(u=>{
     const loss=prices.pieces[u.id];
     if(!loss?.hpLost.max)return null;
     const overkill=loss.max>loss.hpLost.max||loss.min>loss.hpLost.min;
     const amount=overkill?lossText(loss)+(lang==='ru'?' урона · ':' damage · '):'';
     return <span key={u.id} title={lossReason(loss,lang)} className={loss.hpLost.min>=u.hp?'fatal':''}><PieceIcon kind={u.type}/>{squareName(u.square!)} <b>{loss.captured?(lang==='ru'?'Взятие':'Capture'):amount+'−'+lossText(loss.hpLost)+' HP'}</b>{loss.hpLost.min>=u.hp&&<i>×</i>}</span>;
   })}</div>:<p>{c.noDamage}</p>}
   <DamageKey cells={prices.cells} lang={lang} projected={!!planned}/>
 </div>
 {game.bossCardsEnabled&&<button type="button" className="boss-deck-peek" onClick={()=>setPanel('boss-cards')}><span className="tiny-card-fan"><i/><i/><i/></span><span><b>{c.bossCards}</b><small>{upcoming?c.nextDraw+': '+upcoming:c.allDrawn}</small></span></button>}
 <div className="army-strip" aria-label={c.health}>{game.units.map(u=><button type="button" key={u.id} className={(u.hp<=0?'fallen ':'')+(u.activated?'spent':'')} disabled={u.hp<=0||studying&&(!isInteractive||!allActions.some(a=>'unitId' in a&&a.unitId===u.id))} onClick={()=>{setIntentOpen(false);if(studying&&u.square!==null){clickSquare(u.square);return;}setInspectShadow(false);setSelected(u.id);setSelectedCard(null);setActionMode('move');}} aria-label={UNIT_NAMES[u.type][lang]+' '+u.hp+' HP'}><PieceIcon kind={u.type}/><span>{u.hp}</span></button>)}</div>

 <div className="battle-extra"><button type="button" disabled={lesson!==null||!history.length||!!snapshot||game.coop} onClick={undo}>{c.undo}</button>{game.mode==='practice'&&lesson===null&&<><button type="button" onClick={retry}>{c.reset}</button></>}<button type="button" onClick={()=>void dispatch({type:'surrender'})} disabled={studying||game.phase!=='army'||busy||paused}>{c.surrender}</button></div>
 </div></aside>
 <section className="hand-section" hidden={lesson!==null&&lesson!==5}>
   <BattleHand onRedraw={game.canRedraw && actor===leader && !busy && !paused ? cards=>void dispatch({type:'redraw',cards}) : undefined} state={game} lang={lang} actions={allActions} selected={game.mustDiscard?null:selectedCard} onSelect={selectCard}
     onApply={()=>chooseActions(validCard)} disabled={!validCard.length||busy||paused}
     onCancel={()=>{setSelectedCard(null);setCardTargets([]);setCardTo(null);setCardStep(null);}}>
     {selectedCard==='disrupt'&&!!cardActions.length&&<select aria-label={c.chooseAttack} value={cardStep??''} onChange={e=>setCardStep(e.target.value===''?null:Number(e.target.value))}>
       <option value="">{c.chooseAttack}</option>
       {cardActions.map(a=><option key={a.step} value={a.step}>{game.intent.steps[a.step!].label[lang]}</option>)}
     </select>}
     {cardTargets.length>0&&<span>{cardTargets.map(id=>{const u=game.units.find(x=>x.id===id)!;return UNIT_NAMES[u.type][lang]+' '+squareName(u.square!);}).join(', ')}{cardTo!==null?' → '+squareName(cardTo):''}</span>}
     {!cardActions.length&&<small className="card-unavailable-reason">{cardUnavailable}</small>}
     {counterorderSurplus&&<small className="card-unavailable-reason">{c.readyCovered}</small>}
   </BattleHand>
 </section>
 {course&&guidance&&<WardenTutor lang={lang} frame={frame} course={course} guidance={guidance}
  interrupted={frame.route === 'list' ? journal.findPrevious(step => !step.route) : undefined}
  navigation={lessonNav} promote={action=>void dispatch(action)} cancelPromotion={()=>changeStudy(journal.back)}
  advance={next=>changeStudy(()=>journal.advance(next))} next={nextLesson}
  canReturn={hasStarted&&!lessonRoom.current}
  start={route=>{setTutorialRoute(route);menu();}}/>}
 {snapshot&&(snapshot.paused||snapshot.returnRequested||snapshot.restoreScheduled||snapshot.state.control!=='shared')&&<div className="online-banner" role="status"><b>{snapshot.status==='waiting'?c.waitingPartner:snapshot.paused?c.partnerAway:snapshot.restoreScheduled?c.returnNext:c.soloControl+' · '+snapshot.state.control}</b>{snapshot.status==='waiting'&&<button type="button" onClick={()=>setPanel('online')}>{c.invitation}</button>}{snapshot.canTakeover&&<button type="button" onClick={()=>void networkCommand({type:'takeover'})}>{c.takeover}</button>}{snapshot.returnRequested&&snapshot.state.control===snapshot.you&&<button type="button" onClick={()=>void networkCommand({type:'restore-control',accept:true})}>{c.acceptReturn}</button>}{snapshot.state.control!=='shared'&&snapshot.state.control!==snapshot.you&&<button type="button" onClick={()=>void networkCommand({type:'request-return'})}>{c.returnControl}</button>}</div>}
 </main>}
 {error&&<div className="toast" role="alert"><span>{error}</span>{client.current?.hasPendingCommand()&&<button type="button" onClick={()=>{setBusy(true);void client.current!.retryPending().then(r=>{adopt(r.snapshot);setError('');}).catch(e=>setError(errorText(e,lang))).finally(()=>setBusy(false));}}>{c.retrySend}</button>}<button type="button" onClick={()=>setError('')} aria-label={c.close}>×</button></div>}
 {!setup&&endEarly&&<Modal title={c.endEarly} onClose={()=>setEndEarly(false)} className="end-round-modal">
   <p><strong>{c.unusedCommands} · {game.commands}</strong><br/>{c.earlyEffect}</p>
   <div className="end-round-actions"><button type="button" className="secondary-button" onClick={()=>setEndEarly(false)}>{c.keepPlaying}</button><button type="button" className="primary-button" onClick={()=>{setEndEarly(false);void dispatch({type:'end'});}}>{c.end}</button></div>
 </Modal>}
 {!setup&&game.mustDiscard&&<Modal title={c.discard} dismissible={false} onClose={()=>{}}><p>{actor===leader?c.discardPrompt:c.partnerTurn+' · '+c.commander+' '+leader}</p>{networkRecovery}<div className="card-collection">{game.hand.map(id=><Card key={id} card={CARDS[id]} lang={lang} unavailable={actor!==leader||paused} onClick={actor===leader&&!paused?()=>void dispatch({type:'discard',cardId:id}):undefined}/>)}</div></Modal>}
 {!setup&&!studying&&(game.phase==='promotion'||choice.length>0)&&<Modal title={c.promote} dismissible={game.phase!=='promotion'} onClose={()=>setChoice([])}><p>{actor===active?c.promotionHp:c.partnerTurn+' · '+c.commander+' '+active}</p>{networkRecovery}<div className="promotion-choices">{(choice.length?choice:allActions.filter(a=>a.type==='promote')).map((action,i)=>{const kind=action.type==='move'||action.type==='promote'?action.promotion:action.type==='card'?Object.values(action.promotions??{})[0]:undefined;return <button type="button" key={i} onClick={()=>{setChoice([]);void dispatch(action);}}>{kind&&<PieceIcon kind={kind}/>}<span>{kind?UNIT_NAMES[kind][lang]:c.apply}</span></button>})}</div></Modal>}
 {!setup&&!studying&&game.phase==='camp'&&<Modal title={c.camp} dismissible={false} onClose={()=>{}}><p>{actor===active?c.campText:c.partnerTurn+' · '+c.commander+' '+active}</p>{networkRecovery}<div className="camp-army">{game.units.map(u=><span key={u.id} className={u.hp<=0?'fallen':''}><PieceIcon kind={u.type}/>{u.hp}/{u.maxHp}</span>)}</div><div className="camp-choices">{allActions.filter((a):a is Extract<Action,{type:'camp'}>=>a.type==='camp').map((a,i)=><button type="button" key={i} className="secondary-button" onClick={()=>void dispatch(a)}>{a.reviveId?c.revive+' · '+UNIT_NAMES[game.units.find(u=>u.id===a.reviveId)!.type][lang]:a.healId?c.heal+' · '+UNIT_NAMES[game.units.find(u=>u.id===a.healId)!.type][lang]:c.leaveCamp}</button>)}</div></Modal>}
 {panel&&<Modal title={panel==='boss-cards'?c.catalog:panel==='online'?c.invitation:panel==='editor'?c.editor:c[panel==='rules'?'help':panel]} onClose={()=>setPanel(null)} className={panel==='boss-cards'?'boss-catalog-modal':''}>
 {panel==='rules'&&<><RulesBook lang={lang} boss={game.boss.id === 'sentinel' ? 'regent' : game.boss.id}/><HuntGuide state={game} lang={lang}/>{game.boss.id==='pulsar' && <p>{lang==='ru'?'Разлом Пульсара оставляет на фигуре ожог. Перед каждым из двух следующих ответов босса он снимает 1 щит или 1 HP. Он действует и после отхода, даже в передышку. «Перевязка» тушит ожог. Щит 2 в момент попадания или неуязвимость защищают от поджога.':'Pulsar rifts burn a piece for the next two boss responses, even if it moves or the boss rests. Each ember consumes 1 shield or 1 HP before the attack. Bandage extinguishes it. Two shield at impact or invulnerability prevent ignition.'}</p>}{!studying&&<TutorialEntry resume={journal.resume} game="colossus" language={lang} className="primary-button" disabled={busy || client.current?.hasPendingCommand()} onStart={beginLesson}>{journal.resume?(lang==='ru'?'Продолжить обучение':'Resume tutorial'):c.learnAgain}</TutorialEntry>}</>}
 {panel==='boss-cards'&&<><p>{c.bossCardRule}</p><div className="boss-card-catalog bestiary-cards">{BOSS_CARD_LIST.filter(card=>card.boss===game.boss.id).map(card=><Card key={card.id} card={card} lang={lang} selected={game.intent.bossCard===card.id} status={game.intent.bossCard===card.id?c.intent:game.bossDiscard.includes(card.id)?c.usedCard:game.bossHand.includes(card.id)?c.waitingCard:c.future}/>)}</div></>}
 {panel==='settings'&&<div className="settings-list"><label className="check-row"><input type="checkbox" checked={prefs.sound} onChange={e=>{setSoundEnabled(e.target.checked);unlockSounds();setPrefs(old=>({...old,sound:e.target.checked}));}}/>{c.sound}</label><label className="check-row"><input type="checkbox" checked={prefs.reduced} onChange={e=>setPrefs(old=>({...old,reduced:e.target.checked}))}/>{c.reduced}</label><div className="segmented"><button type="button" className={prefs.view==='3d'?'active':''} onClick={()=>setPrefs(old=>({...old,view:'3d'}))}>3D</button><button type="button" className={prefs.view==='2d'?'active':''} onClick={()=>setPrefs(old=>({...old,view:'2d'}))}>2D</button></div>{prefs.view === '3d' && !setup && <ChessCameraControl ru={lang === 'ru'} />}<label className="field-label">{c.themeAll}<select value={prefs.theme} onChange={e=>setPrefs(old=>({...old,theme:e.target.value as Preferences['theme']}))}><option value="ivory">{c.ivory}</option><option value="jade" disabled={wins.length<1}>{c.jade} · 1 {lang==='ru'?'победа':'victory'}</option><option value="bronze" disabled={!wins.some(r=>r.mode==='campaign')&&new Set(wins.map(r=>r.boss)).size<3}>{c.bronze} · 3 {lang==='ru'?'босса':'bosses'}</option></select></label><button type="button" className="secondary-button" onClick={()=>setPanel('records')}>{c.records}</button>{snapshot&&<button type="button" className="secondary-button" onClick={()=>setPanel('online')}>{c.room}</button>}</div>}
 {panel==='records'&&<div className="records-list"><h3>{c.bestHunts}</h3><p>{c.rankingRule}</p>{bestHunts.length?bestHunts.map(recordCard):<p>{c.noRecords}</p>}{assistedHunts.length>0&&<><h3>{c.assistedHunts}</h3>{assistedHunts.map(recordCard)}</>}<details className="record-history" open={!bestHunts.length&&!assistedHunts.length}><summary>{c.history} · {records.length}</summary><div>{records.map(recordCard)}</div></details></div>}
 {panel==='editor'&&<PracticeEditor state={game} lang={lang} error={error} onApply={patch=>{try{const edited=editPractice(game,patch);stopSounds();setGame(edited);setHistory([]);clearSelection();setPanel(null);setError('');}catch(e){setError(errorText(e,lang));}}}/>}
 {panel==='online'&&<div className="online-controls">{snapshot&&<p>{c.room} · {snapshot.id.slice(0,8)} · {c.commander} {snapshot.you}</p>}<p>{snapshot?.players.A?.name} & {snapshot?.players.B?.name??c.waitingPartner}</p><input readOnly value={inviteLink} aria-label={c.invitation}/><button type="button" className="primary-button" onClick={()=>{void(async()=>{try{let link=inviteLink;if(!link&&client.current&&snapshot){const token=await client.current.invite();const u=new URL(location.href);u.search='';u.searchParams.set('room',snapshot.id);u.searchParams.set('invite',token);link=u.toString();setInviteLink(link);}await navigator.clipboard.writeText(link);setCopied(true);}catch(e){setError(errorText(e,lang));}})();}}>{copied?c.copied:c.copyLink}</button><button type="button" className="secondary-button" onClick={menu}>{c.retire}</button></div>}
 </Modal>}
 </div>
}
