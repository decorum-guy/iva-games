import { useCallback, useEffect, useRef, useState } from "react";
import type { CSSProperties, FormEvent } from "react";
import { offerTutorialTrade, advanceTutorial, createTutorial, emptyStock, RESOURCES, startTutorialThreat, tutorialFrame } from "@iva-games/district/territorial";
import type { Resource, Stock, TerritoryAction, TerritoryView } from "@iva-games/district/territorial";
import { PlatformError, request } from "./api";
import { retryTradeCommand } from "./territorialTradeRetry";
import { go } from "./navigation";
import { RoomTools } from "./RoomTools";
import { districtBotName } from "./districtCopy";
import { Icon, Modal, useLanguage } from "./ui";
import type { Language, Room } from "./types";
import { TerritorialBoard } from "./TerritorialBoard";
import type { BoardSelection } from "./TerritorialBoard";
import { TerritorialNews, territorialNewsArea } from "./TerritorialNews";
import { TerritorialActions, TerritorialMapActions, ResourceStock } from "./TerritorialActions";
import { ResourceIcon, resourceName } from "./TerritorialResources";
import { stockTotal } from "./territorialTradeDraft";
import { buildTargets, TerritorialBuildTray } from "./TerritorialBuildTray";
import type { BuildChoice } from "./TerritorialBuildTray";
import { contextBuildOptions, territorialBuildAction, TerritorialContextBuild } from "./TerritorialContextBuild";
import { TerritorialHistory, TerritorialResult, TerritorialRoll, TerritorialTurn, blockadeText, historyTitle, playerName } from "./TerritorialFeedback";
import { TerritorialIncomeMotion } from "./TerritorialMotion";
import { TerritorialSettings } from "./TerritorialSettings";
import { useTerritorialPreferences } from "./territorialPreferences";
import { useTerritorialAudio } from "./territorialAudio";
import "./territorial-district.css";
import "./territorial-table-polish.css";
import "./district-table-layout.css";

const colors = ["#ca4e37", "#2867a8", "#79498f", "#2c7954"];
type Pending = { actionId: string; expectedRevision: number; payload: TerritoryAction & { phaseId: string } };
type T = ReturnType<typeof useLanguage>["t"];
type Feedback = { text: string; x: number; y: number };

function actionFeedback(action: TerritoryAction, view: TerritoryView, t: T) {
  switch (action.type) {
    case 'place': case 'settle': return t('Дом построен', 'House built');
    case 'route': return view.map.edges.find(edge => edge.id === action.edgeId)?.kind === 'sea'
      ? t('Морской путь проложен', 'Sea lane built') : t('Дорога построена', 'Road built');
    case 'upgrade': return t('Дом улучшен', 'House upgraded');
    case 'protect': return t('Дом защищён', 'House protected');
    case 'block': return t('Блокада перенесена', 'Blockade moved');
    case 'discard': return t('Карты возвращены в банк', 'Cards returned to the bank');
    case 'bank': return t('Обмен с банком выполнен', 'Bank exchange complete');
    case 'buy-card': return t('Карта куплена', 'Card bought');
    case 'play-card': return t('Карта сыграна', 'Card played');
    case 'offer': return t('Предложение отправлено', 'Offer sent');
    case 'accept': return view.offers.some(offer => offer.id === action.offerId)
      ? t('Согласие отправлено', 'Agreed') : t('Обмен выполнен', 'Trade complete');
    case 'decline': return t('Вы отказались', 'Declined');
    case 'cancel': return t('Предложение снято', 'Offer withdrawn');
    default: return null;
  }
}

export function TerritorialMatch({ room, refresh, resultActions }: { room: Room; resultActions?: React.ReactNode; refresh: () => Promise<void> }) {
  const { t, lang, setLanguage } = useLanguage();
  const offerNotices = {
    'offer-closed': t('Предложение уже закрыто.', 'This offer has closed.'),
    'offer-shortage': t('Для обмена не хватает ресурсов.', 'There are not enough resources to trade.'),
    'offer-changed': t('Ответ изменился. Проверьте предложение.', 'The response changed. Review the offer.'),
  };
  const [resourceFocus, setResourceFocus] = useState<Resource | null>(null);
  const [snapshot, setView] = useState<TerritoryView | null>(null);
  const latest = useRef<TerritoryView | null>(null);
  const [pending, setPending] = useState<Pending | null>(null);
  const [busy, setBusy] = useState(false);
  const sending = useRef(false);
  const loading = useRef(false);
  const [status, setStatus] = useState<"retry" | "changed" | "invalid" | "offer-closed" | "offer-shortage" | "offer-changed" | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [selection, setSelection] = useState<BoardSelection | null>(null);
  const [mapPick, setMapPick] = useState<{ phaseId: string; point?: { x: number; y: number } } | null>(null);
  const [feedback, setFeedback] = useState<(Feedback & { id: number }) | null>(null);
  const feedbackId = useRef(0);
  const actionAnchor = useRef<DOMRectReadOnly | null>(null);
  const [discard, setDiscard] = useState<{ key: string; stock: Stock } | null>(null);
  const [buildChoice, setBuildChoice] = useState<{ kind: BuildChoice; phaseId: string } | null>(null);
  const [newsChoice, setNewsChoice] = useState<{ issue: string; id: string | null } | null>(null);
  const [selectedCouponId, setSelectedCouponId] = useState<string | null>(null);
  const [panel, setPanel] = useState<'actions' | 'history'>('actions');
  const [inspector, setInspector] = useState<'closed' | 'map' | 'tab'>('closed');
  const closeInspector = useCallback(() => setInspector('closed'), []);
  const inspectorTab = useRef<HTMLButtonElement>(null);
  const historyTab = useRef<HTMLButtonElement>(null);
  const panelScroll = useRef<HTMLDivElement>(null);
  const tableRef = useRef<HTMLElement>(null);
  const [help, setHelp] = useState(false);
  const [settings, setSettings] = useState(false);
  const [leave, setLeave] = useState(false);
  const [handDelta, setHandDelta] = useState<Partial<Stock>>({});
  const [handPick, setHandPick] = useState<{ resource: Resource; serial: number } | null>(null);
  const [preferences, setPreferences] = useTerritorialPreferences();
  const audio = useTerritorialAudio(snapshot, preferences.sound);
  const active = useRef(true);
  function showFeedback(text: string, rect: DOMRectReadOnly | null = actionAnchor.current) {
    if (!rect?.width || !rect.height) return;
    const margin = Math.min(118, window.innerWidth / 2);
    setFeedback({ id: ++feedbackId.current, text,
      x: Math.max(margin, Math.min(window.innerWidth - margin, rect.left + rect.width / 2)),
      y: rect.top >= 58 ? rect.top - 5 : rect.bottom + 42 });
  }
  useEffect(() => {
    if (!feedback) return;
    const timer = window.setTimeout(() => setFeedback(null), 1450);
    return () => window.clearTimeout(timer);
  }, [feedback]);
  const accept = useCallback((next: TerritoryView) => {
    const previous = latest.current;
    if (!active.current || previous && (previous.revision > next.revision ||
      previous.revision === next.revision && previous.serverNow > next.serverNow)) return;
    if (previous && next.revision > previous.revision) {
      const delta = Object.fromEntries(Object.entries(next.you.hand).map(([key, count]) => [key, count - previous.you.hand[key as keyof Stock]]));
      if (Object.values(delta).some(Boolean)) setHandDelta(delta);
    }
    latest.current = next;
    setView(next);
    setLoadError(false);
  }, []);
  const load = useCallback(async () => {
    if (loading.current) return;
    loading.current = true;
    try { accept((await request<{ view: TerritoryView }>(`/rooms/${room.roomId}/match`)).view); }
    catch { if (active.current) setLoadError(true); }
    finally { loading.current = false; }
  }, [room.roomId, accept]);
  useEffect(() => {
    active.current = true;
    const poll = () => { if (!latest.current?.outcome && document.visibilityState === "visible") void load(); };
    poll();
    const timer = setInterval(poll, 1100);
    document.addEventListener("visibilitychange", poll);
    window.addEventListener("online", poll);
    return () => { active.current = false; clearInterval(timer); document.removeEventListener("visibilitychange", poll); window.removeEventListener("online", poll); };
  }, [load]);
  useEffect(() => {
    if (!Object.values(handDelta).some(Boolean)) return;
    const timer = setTimeout(() => setHandDelta({}), 5500);
    return () => clearTimeout(timer);
  }, [handDelta]);
  useEffect(() => {
    if (panel === 'actions' && selection) panelScroll.current?.scrollTo({ top: 0 });
  }, [selection, panel]);
  const finished = Boolean(snapshot?.outcome);
  useEffect(() => {
    if (finished) { setPanel('actions'); setInspector('tab'); panelScroll.current?.scrollTo({top:0}); }
  }, [finished]);
  useEffect(() => {
    if (!preferences.shortcuts) return;
    function keydown(event: KeyboardEvent) {
      if (event.altKey || event.ctrlKey || event.metaKey || event.target instanceof Element && event.target.closest('input,textarea,select,[contenteditable=true],dialog')) return;
      if (event.key === 'Escape') { setSelection(null); setSelectedCouponId(null); setBuildChoice(null); setMapPick(null); closeInspector(); }
      if (event.key.toLowerCase() === 'h' || event.key.toLowerCase() === 'р') { event.preventDefault(); setPanel('history'); setInspector('tab'); }
      if (event.key.toLowerCase() === 'g' || event.key.toLowerCase() === 'п') { event.preventDefault(); setPanel('actions'); setInspector('tab'); }
    }
    window.addEventListener('keydown', keydown);
    return () => window.removeEventListener('keydown', keydown);
  }, [preferences.shortcuts, closeInspector]);

  async function submit(command: Pending): Promise<boolean> {
    if (sending.current) return false;
    sending.current = true; setBusy(true); setStatus(null);
    const original = latest.current;
    const anchor = actionAnchor.current;
    let current = command;
    try {
      for (let attempt = 0; attempt < 5; attempt++) {
        try {
          const result = await request<{ view: TerritoryView }>(`/rooms/${room.roomId}/actions`, current);
          accept(result.view); setPending(null);
          if (['home', 'route', 'upgrade', 'block', 'protect'].includes(current.payload.type)) {
            setSelection(null);
            closeInspector();
          }
          const message = actionFeedback(current.payload, result.view, t);
          if (message) showFeedback(message, anchor);
          if (current.payload.type === "play-card") setBuildChoice(null);
          if (current.payload.type === "leave") { go("rooms"); return true; }
          if (result.view.outcome) void refresh().catch(() => {}); else void load();
          return true;
        } catch (error) {
          if (error instanceof PlatformError && error.status === 409 && error.code === "STALE_REVISION" && original && attempt < 4) {
            // Only an explicit rejection permits a refreshed command. Unknown results
            // keep their exact pending bytes and action ID for the ordinary retry.
            const next = (await request<{ view: TerritoryView }>(`/rooms/${room.roomId}/match`)).view;
            accept(next);
            const retry = retryTradeCommand(original, current, latest.current ?? next);
            if (retry) { current = retry; continue; }
          }
          throw error;
        }
      }
      return false;
    } catch (error) {
      if (error instanceof PlatformError && error.status > 0 && error.status < 500) {
        const action = current.payload;
        const offerId = 'offerId' in action ? action.offerId : action.type === 'offer' ? action.parentId : undefined;
        const view = latest.current;
        const offer = view?.offers.find(item => item.id === offerId);
        const replyWindowClosed = offer && view && offer.targetId === view.you.participantId &&
          (action.type !== 'offer' || offer.agreedAt === undefined) && view.serverNow >= (offer.responseDeadlineAt ?? Infinity);
        const offerStatus = offerId && view ? (!offer || view.phaseId !== action.phaseId ||
          replyWindowClosed
          ? 'offer-closed' : action.type === 'accept' && offer.unavailableReason
            ? offer.unavailableReason === 'inactive-pair' ? 'offer-changed' : 'offer-shortage' : 'offer-changed') : null;
        setPending(null);
        setStatus(offerStatus ?? (error.status === 409 ? 'changed' : 'invalid'));
        if (offerStatus) showFeedback(offerNotices[offerStatus], anchor);
        void load();
      } else { setPending(current); setStatus("retry"); }
      return false;
    } finally { sending.current = false; setBusy(false); }
  }
  async function act(action: TerritoryAction): Promise<boolean> {
    if (!latest.current || sending.current || pending) return false;
    return submit({ actionId: crypto.randomUUID(), expectedRevision: latest.current.revision, payload: { ...action, phaseId: latest.current.phaseId } });
  }
  const choose = (target: BoardSelection) => {
    const block = latest.current?.legal.block;
    if (block?.length && (target.kind !== 'tile' || !block.some(option => option.tileId === target.id))) return;
    setSelection(target); setPanel('actions'); setInspector(block?.length ? 'closed' : 'map');
  };
  function showCoupon(id: string) {
    setMapPick(null);
    setBuildChoice(null);
    setSelectedCouponId(id); setPanel('actions'); setInspector('map');
    const first = latest.current?.legal.couponRoutes?.[id]?.[0];
    if (first) setSelection({ kind: 'edge', id: first });
  }

  if (!snapshot) return <section className="territory-match territory-loading">
    <button className="back-link" onClick={() => go("rooms")}>‹ {t("Мои комнаты", "My rooms")}</button>
    {loadError ? <button className="button secondary" onClick={() => void load()}>{t("Загрузить партию", "Load match")}</button> : <span className="spinner" />}
  </section>;
  const view: TerritoryView = { ...snapshot, players: snapshot.players.map(player => player.isBot
    ? { ...player, displayName: districtBotName(player.seatIndex, lang) } : player) };
  const left = view.players.find(player => player.participantId === view.you.participantId)?.left;
  const currentIssue = view.news.at(-1)?.messageId ?? '';
  const hasNewsChoice = newsChoice?.issue === currentIssue;
  const automaticNews = view.threats.at(-1) ?? (view.news.at(-1)?.round === view.round ? view.news.at(-1) : undefined);
  const news = hasNewsChoice ? view.news.find(item => item.messageId === newsChoice.id) ?? view.threats.find(item => item.messageId === newsChoice.id) : automaticNews;
  const selectNews = (id: string | null) => setNewsChoice({ issue: currentIssue, id });
  const buildMode = buildChoice?.phaseId === view.phaseId ? buildChoice.kind : null;
  const buildTray = !view.outcome && !left && !view.phase.startsWith('setup') && !view.you.discard && !view.legal.block.length;
  const discardKey = `${view.matchId}:${view.turn}:${view.you.participantId}`;
  const choosingDiscard = view.you.discard > 0 && !left && !view.outcome;
  const staged = choosingDiscard && discard?.key === discardKey ? discard.stock : emptyStock();
  const shownHand = Object.fromEntries(RESOURCES.map(resource => [resource, view.you.hand[resource] - staged[resource]])) as Stock;
  const actionBusy = busy || Boolean(pending) || loadError || Boolean(left);
  const changeDiscard = (resource: Resource, change: 1 | -1) => {
    if (!choosingDiscard || actionBusy) return;
    setDiscard(previous => {
      const stock = previous?.key === discardKey ? previous.stock : emptyStock();
      const amount = stock[resource] + change;
      if (amount < 0 || amount > view.you.hand[resource] || stockTotal(stock) + change > view.you.discard) return previous;
      return { key: discardKey, stock: { ...stock, [resource]: amount } };
    });
  };
  const buildOptions = buildMode ? buildTargets(view, buildMode) : view.legal.options;
  const candidates = view.legal.block.length ? view.legal.block.map(item => item.tileId) : buildOptions.map(item => item.id);
  const popupOptions = selection && mapPick?.phaseId === view.phaseId
    ? contextBuildOptions(view, selection, mapPick.point, buildOptions, !buildMode) : [];
  const selectBuild = (kind: BuildChoice) => {
    setBuildChoice(buildMode === kind ? null : { kind, phaseId: view.phaseId });
    setMapPick(null);
    setSelection(null); setSelectedCouponId(null);
    panelScroll.current?.scrollTo({ top: 0 });
  };
  const chooseBoard = (target: BoardSelection, point?: { x: number; y: number }) => {
    if (buildMode && (buildMode === 'card' || !candidates.includes(target.id))) {
      showFeedback(buildMode === 'card' ? t('Купите карту в панели стройки', 'Buy the card in the build panel')
        : t('Выберите подсвеченное место', 'Choose a highlighted spot'));
      return;
    }
    setResourceFocus(null);
    choose(target);
    setMapPick({ phaseId: view.phaseId, point });
  };
  const inspectBoard = (target: BoardSelection) => { setBuildChoice(null); setMapPick(null); choose(target); };
  const couponRoads = selectedCouponId ? view.legal.couponRoutes?.[selectedCouponId] ?? [] : [];
  const ownClosed = [...(view.offerHistory ?? [])].reverse()[0];
  const incoming = view.offers.filter(offer => offer.targetId === view.you.participantId);
  const bank = <section className="territory-bank" aria-label={t('Банк ресурсов', 'Resource bank')}>
    <strong>{t('Банк', 'Bank')}</strong><ResourceStock stock={view.bank} lang={lang} showZero/>
  </section>;
  const receipt = [...(view.history ?? [])].reverse().find(entry => !['end','distribution'].includes(entry.kind));
  const mandatory = view.you.discard > 0 || view.legal.block.length > 0;
  const canRoll = view.legal.roll && !left && !view.outcome;
  const canEnd = view.legal.end && !left && !view.outcome;
  const showRoll = Boolean(view.latestRoll || view.lastRoll);
  const classes = 'territory-match territory-map-first district-table-layout' + (preferences.reduceMotion ? ' territory-reduce-motion' : '') + (preferences.compactPanels ? ' territory-compact' : '') + (preferences.highContrast ? ' territory-contrast' : '');
  return <section ref={tableRef} className={classes} style={{ '--table-text-scale': preferences.textSize / 100 } as CSSProperties}
    data-inspector={mandatory ? 'closed' : status ? 'tab' : inspector}
    onClickCapture={event => { actionAnchor.current = (event.target instanceof Element ? event.target.closest('button,[role="button"]') : null)?.getBoundingClientRect() ?? null; }}
    aria-label={t("Территориальная партия Района", "District territorial match")}>
    <header className="territory-top">
      <div className="district-rail-heading">
        <h3 className="territory-sr-only">{t("За столом", "At the table")}</h3>
        <RoomTools inline current={room} lang={lang} game={room.gameId}/>
        <div className="territory-tools">
        <button type="button" className="territory-tool" onClick={() => setHelp(true)}>{t("Правила", "Rules")}</button>
        <button type="button" className="territory-tool" aria-label={t("Настройки", "Settings")} title={t("Настройки", "Settings")} onClick={() => setSettings(true)}><Icon name="settings" size={19}/><span>{t("Настройки", "Settings")}</span></button>
        {!view.outcome && !left && <button type="button" className="territory-concede" onClick={() => setLeave(true)}>{t("Сдаться", "Concede")}</button>}
      </div></div>
      <TerritorialPlayers view={view} lang={lang}/>
    </header>
    <div className="territory-statusbar" data-has-roll={showRoll || view.turn > 0}>
      <TerritorialTurn view={view} lang={lang}/>
      {(showRoll || view.turn > 0) && <TerritorialRoll view={view} lang={lang} onSelect={inspectBoard} bank={bank}/>}
    </div>
    <div className="territory-map-shell">
      <div className="territory-map-title"><button className="back-link" aria-label={t("Комнаты", "Rooms")} onClick={() => go("rooms")}><span className="district-back-icon" aria-hidden="true">‹</span><span className="district-back-label">{t("Комнаты", "Rooms")}</span></button><div><p className="district-table-name">{t("Район", "District")}</p><h2>{view.map.name[lang]}</h2></div></div>
      <TerritorialBoard map={view.map} buildings={view.buildings} routes={view.routes} players={view.players} lang={lang}
        blockedTileId={view.blockedTileId} blockade={view.blockade} selection={selection} onSelect={chooseBoard} candidates={candidates} resourceFocus={resourceFocus}
        tradeControls={view.turn > 0 && !view.outcome && !mandatory}
        rolledTileIds={view.latestRoll?.triggeredTileIds} highlightedRoadIds={couponRoads} newsArea={territorialNewsArea(news)} blockMode={view.legal.block.length > 0} activeEffects={view.activeEffects}
        contextSite={selection?.kind === 'edge' ? popupOptions.find(option => option.kind === 'settle')?.id : undefined}
        contextActions={popupOptions.length > 0 && <TerritorialContextBuild view={view} options={popupOptions} lang={lang} busy={actionBusy}
          onBuild={async option => {
            if (await act(territorialBuildAction(option))) { setMapPick(null); setSelection(null); }
          }}/>} />
      <TerritorialMapActions view={view} lang={lang} selection={selection} busy={actionBusy} onAction={act} handPick={handPick} onFeedback={showFeedback} onOpenTools={closeInspector}
        discardDraft={{ stock: staged, undo: resource => changeDiscard(resource, -1) }}/>
      {resourceFocus && <button type="button" className="district-clear-resource" onClick={() => setResourceFocus(null)}
        aria-label={t('Снять подсветку ресурса', 'Clear resource highlight')}><ResourceIcon resource={resourceFocus}/>{resourceName(resourceFocus, lang)} <Icon name="close" size={14}/></button>}
      {selectedCouponId && <div className="territory-map-filter" role="status"><span>{couponRoads.length ? t(`По купону: ${couponRoads.length} дорог`, `Coupon: ${couponRoads.length} roads`) : t('Сейчас подходящих дорог нет', 'No eligible roads right now')}</span>
        <button type="button" onClick={() => setSelectedCouponId(null)} aria-label={t('Убрать фильтр дорог', 'Clear road filter')}>×</button></div>}
    </div>
    <aside className="territory-inspector">
      <div className="territory-tabs" role="group" aria-label={t('Панель стола', 'Table panel')}>
        <button type="button" ref={inspectorTab} aria-pressed={panel === 'actions'} onClick={() => { setPanel('actions'); setInspector(panel !== 'actions' || inspector !== 'tab' ? 'tab' : 'closed'); }}>{t('Место', 'Location')}{incoming.length > 0 && <b>{incoming.length}</b>}</button>
        <button type="button" ref={historyTab} aria-pressed={panel === 'history'} onClick={() => { setPanel('history'); setInspector(panel !== 'history' || inspector !== 'tab' ? 'tab' : 'closed'); }}>{t('Ходы', 'Turns')}</button>
      </div>
      <div className="territory-panel-scroll" ref={panelScroll} tabIndex={0} aria-label={t('Панель действий и истории', 'Actions and history panel')}>
        <button type="button" className="district-dismiss-inspector" onClick={() => {
          closeInspector();
          (panel === 'history' ? historyTab : inspectorTab).current?.focus();
        }} aria-label={t('Свернуть панель', 'Collapse panel')}><Icon name="close" size={17} /></button>
        {!selection && panel === 'actions' && !view.outcome && <h3 className="district-inspector-heading">{(buildTray ? t('Строительство', 'Construction') : t('На карте', 'On the map'))}</h3>}
        {status && <div className="territory-notice" role="status">{{
          retry: t('Связь прервалась. Ваше действие сохранено для повтора.', 'Connection interrupted. Your action is saved for retry.'),
          changed: t('Стол обновился. Проверьте условия и попробуйте ещё раз.', 'The table changed. Check the terms and try again.'),
          invalid: t('Проверьте выбранное место и ресурсы.', 'Check the selected place and resources.'),
          ...offerNotices,
        }[status]}
          {pending && <button type="button" className="button small secondary" disabled={busy} onClick={() => void submit(pending)}>{t('Повторить', 'Retry')}</button>}</div>}
        {loadError && !status && <p className="territory-notice" role="status">{t('Переподключение…', 'Reconnecting…')}</p>}
        <div hidden={panel !== 'actions'}>
          {buildTray && <TerritorialBuildTray view={view} lang={lang} active={buildMode} selection={selection} onChoose={selectBuild}
            busy={actionBusy} onAction={act} />}
          {view.outcome && <><TerritorialResult view={view} lang={lang}/>{resultActions}</>}
          {left && <p className="territory-notice">{t('Ваше место ведёт бот.', 'A bot is playing your seat.')}</p>}
          {selection?.kind === 'tile' && selection.id === view.blockedTileId && <div className="territory-blockade"><strong>{t('Производство заблокировано', 'Production blocked')}</strong><p>{blockadeText(view.blockade,view,lang)}</p></div>}
          <TerritorialActions view={view} lang={lang} selection={selection} busy={busy || Boolean(pending) || loadError || Boolean(left)} onAction={act}
            selectedCouponId={selectedCouponId} onShowCouponRoutes={showCoupon}/>
          {!selection && !view.outcome && !mandatory && !buildMode && <section className="district-map-key">
            <h4>{t('Найти ресурс', 'Find a resource')}</h4>
            <div>{RESOURCES.map(resource => <button key={resource} type="button" aria-pressed={resourceFocus === resource}
              aria-label={t('Подсветить на карте', 'Highlight on the map') + ' · ' + resourceName(resource, lang)}
              onClick={() => { setResourceFocus(resourceFocus === resource ? null : resource); closeInspector(); }}>
              <ResourceIcon resource={resource}/><span>{resourceName(resource, lang)}</span>
            </button>)}</div>
            <p><b aria-hidden="true">6 <i>•••••</i></b>{t('Чем больше точек под числом, тем чаще гекс даёт ресурс.', 'More dots under a number mean that hex produces more often.')}</p>
          </section>}
          {receipt && !['offer','accept','decline','cancel','offer-closed'].includes(receipt.kind) && <div className="territory-action-receipt"><small>{t('Последнее действие', 'Latest action')} · {playerName(view,receipt.actorId)}</small><strong>{historyTitle(receipt,view,lang)}</strong>
            {receipt.paid && Object.values(receipt.paid).some(Boolean) && <span>{t('Списано: ', 'Paid: ')}<ResourceStock stock={receipt.paid} lang={lang}/></span>}
            {receipt.received && Object.values(receipt.received).some(Boolean) && <span>{t('Получено: ', 'Received: ')}<ResourceStock stock={receipt.received} lang={lang}/></span>}
          </div>}
        </div>
        <div hidden={panel !== 'history'}><TerritorialHistory view={view} lang={lang} onSelect={inspectBoard}/></div>
      </div>
      <TerritorialNews view={view} lang={lang} selectedId={news?.messageId ?? null} onSelect={selectNews} autoOpen={preferences.newsNotices && !view.outcome && !mandatory && view.threats.length > 0} onShowCouponRoutes={showCoupon}/>
    </aside>
    <div className="district-turn-dock">
      <div className="territory-table-resources">
        <section className={'territory-hand' + (choosingDiscard ? ' is-discarding' : '')} aria-label={t('Ваша рука', 'Your hand')}>
          <div className="territory-hand-heading"><strong>{t('Ваша рука', 'Your hand')}</strong><small>{t('Всего', 'Total')} {stockTotal(shownHand)}</small></div>
          <ResourceStock stock={shownHand} lang={lang} showZero appearance="cards" delta={choosingDiscard ? undefined : handDelta}
            pickLabel={choosingDiscard ? t('Выбрать для сброса', 'Set aside') : undefined}
            pickDisabled={choosingDiscard && (actionBusy || stockTotal(staged) >= view.you.discard)}
            onPick={choosingDiscard ? resource => changeDiscard(resource, 1) : view.turn > 0 && !view.outcome && !view.legal.block.length && !left
              ? resource => setHandPick(previous => ({ resource, serial: (previous?.serial ?? 0) + 1 })) : undefined}/>
        </section>
        <div className="territory-bank-by-hand">{bank}</div>
      </div>
      {(canRoll || canEnd) && <button type="button" className="district-turn-action" disabled={actionBusy}
        onClick={() => void act({ type: canRoll ? 'roll' : 'end' })}>
        {canRoll ? t('Бросить кубики', 'Roll dice') : t('Завершить ход', 'End turn')}
        <Icon name="arrow" size={18} />
      </button>}
    </div>
    <TerritorialIncomeMotion view={view} root={tableRef} reduceMotion={preferences.reduceMotion} disconnected={loadError}/>
    <div className="territory-floating-layer" role="status" aria-atomic="true">
      {feedback && <span key={feedback.id} className="territory-floating-text" style={{ left: feedback.x, top: feedback.y }}>{feedback.text}</span>}
    </div>
    <div className="territory-sr-only" aria-live="polite" aria-atomic="true">{preferences.turnNotices && view.you.participantId === view.activeParticipantId ? t('Ваш ход.', 'Your turn.') : ''}
      {preferences.tradeNotices && ownClosed ? historyTradeNotice(ownClosed.status,lang) : ''}</div>
    {settings && <TerritorialSettings view={view} lang={lang} setLanguage={setLanguage} preferences={preferences} onChange={setPreferences}
      onPreview={() => void audio.preview('house')} onClose={() => setSettings(false)}/>}
    {help && <Modal title={t('Как играть', 'How to play')} onClose={() => setHelp(false)}><TerritorialHelp t={t} goal={view.goal}/></Modal>}
    {leave && <Modal title={t('Сдаться в этой партии?', 'Concede this match?')} onClose={() => setLeave(false)}>
      <form onSubmit={(event: FormEvent) => { event.preventDefault(); void act({ type:'leave' }); setLeave(false); }}><button className="button primary" disabled={busy || !!pending}>{t('Сдаться', 'Concede')}</button></form></Modal>}
  </section>;
}

function historyTradeNotice(status: string, lang: Language) {
  if (status === 'accepted') return lang === 'ru' ? 'Обмен исполнен.' : 'Trade completed.';
  if (status === 'declined') return lang === 'ru' ? 'Предложение отклонено.' : 'Offer declined.';
  return lang === 'ru' ? 'Статус предложения изменился.' : 'The offer status changed.';
}

function TerritorialPlayers({ view, lang }: { view: TerritoryView; lang: Language }) {
  const ru = lang === "ru";
  return <ul className="territory-players">
    {view.players.map(player => <li key={player.participantId} data-player-anchor={player.participantId} className={player.participantId === view.activeParticipantId && !view.outcome ? "is-active" : ""}>
      <span className="territory-seat" style={{ background: colors[player.seatIndex] }}>{player.seatIndex + 1}</span>
      <span className="territory-person"><strong title={player.displayName}>{player.displayName}</strong>
        <small title={ru ? `Ресурсы: ${player.handCount} · Путь: ${player.longestRoute} · Карты развития: ${player.cardCount}` : `Resources: ${player.handCount} · Route: ${player.longestRoute} · Development cards: ${player.cardCount}`}>{player.isBot || player.left ? ru ? "Бот · " : "Bot · " : ""}{ru ? "Ресурсы" : "Resources"} {player.handCount}
          {" · "}{ru ? "Путь" : "Route"} {player.longestRoute}{` · ${ru ? "Карты" : "Cards"} ${player.cardCount}`}</small>
        <span className="territory-player-card-count" aria-label={(ru ? 'Карт ресурсов: ' : 'Resource cards: ') + player.handCount}>
          <span aria-hidden="true">▱ {player.handCount}</span>
        </span>
      </span>
      <b className="territory-points">{player.participantId === view.you.participantId ? view.you.points : player.points}<small>/{view.goal}</small></b>
    </li>)}
  </ul>;
}

function TerritorialHelp({ t, goal }: { t: T; goal: number }) {
  return <ol className="territory-help">
    <li>{t("Поставьте два дома и проведите от них дороги. Числа на местности определяют, когда она даст ресурсы.", "Place two homes and connect roads to them. Terrain numbers determine when they produce resources.")}</li>
    <li>{t("В свой ход бросьте кубики. Доход получают все владельцы соседних домов. Семёрка перемещает блокаду и может потребовать сброса.", "Roll on your turn. All owners of neighbouring homes collect income. A seven moves the blockade and may require a discard.")}</li>
    <li>{t("Стройте вдоль своих путей. На море выходят из своего прибрежного дома. Порты улучшают курс банка, а с игроками можно договориться.", "Build along your routes. Sail from a coastal home. Ports improve bank rates, and trades with other players are negotiable.")}</li>
    <li>{t(`Гонка до ${goal} очков. Их дают дома, улучшения, самый длинный путь, патрули и грамоты. При равном максимуме после новости победа совместная.`, `Race to ${goal} points. Score with homes, upgrades, the longest route, patrols and charters. Equal leaders share a win after a news event.`)}</li>
    <li>{t("Круг заканчивается после хода каждого места. Иногда события происходят внезапно. При объявленной угрозе можно защитить выбранный дом.", "A round ends when every seat has played. Some events arrive without warning. When a threat is announced, you can protect a selected building.")}</li>
  </ol>;
}

export function TerritorialPractice() {
  const [lang, setLang] = useState<Language>(() => localStorage.getItem("iva.portal.language") === "en" ? "en" : "ru");
  const t = (ru: string, en: string) => lang === "ru" ? ru : en;
  const [history, setHistory] = useState(() => [createTutorial()]);
  const [selection, setSelection] = useState<BoardSelection | null>(null);
  const [newsId, setNewsId] = useState<string | null>(null);
  const current = history.at(-1)!;
  const frame = tutorialFrame(current);
  const lessonPanel = useRef<HTMLElement>(null);
  useEffect(() => { if (lessonPanel.current) lessonPanel.current.scrollTop = 0; }, [current]);
  const { view, target } = frame;
  const roomId = new URLSearchParams(window.location.search).get("room");
  const lobby = roomId && /^[a-zA-Z0-9-]{1,64}$/.test(roomId) ? `/rooms/${roomId}` : null;
  const back = lobby ?? "/games";
  const threatDrill = history[0].step === "protect";
  const news = view.news.find(item => item.messageId === newsId);
  const threat = frame.step === "protect" ? view.threats.find(item => "zone" in item && item.zone !== undefined) : undefined;
  const eligible = threat && "zone" in threat ? view.map.nodes.filter(node => {
    const house = view.buildings[node.id];
    return house?.ownerId === view.you.participantId && house.level === 2 && (threat.zone === null || node.eventSectorId === threat.zone);
  }).map(node => node.id) : [];
  const candidates = target && target.kind !== "sector" ? [target.id] : news && news.messageId === threat?.messageId ? eligible : [];
  const begin = (threat: boolean) => {
    setNewsId(null);
    setSelection(null);
    setHistory([threat ? startTutorialThreat() : createTutorial()]);
  };
  function advance() {
    if (frame.step === "good-news") setNewsId(view.news.at(-1)!.messageId);
    const id = target?.kind === "sector" ? target.id : selection?.id;
    setHistory(previous => {
      const state = previous.at(-1)!;
      const next = advanceTutorial(state, id);
      return next === state ? previous : [...previous, next];
    });
    setSelection(null);
  }
  const chapterSteps = threatDrill ? ['protect', 'advance-round', 'threat-result'] : ['place', 'opening-road', 'production', 'road', 'trade', 'build', 'good-news', 'tactic', 'score'];
  const chapter = frame.step === 'complete' ? chapterSteps.length : chapterSteps.indexOf(frame.step) + 1;
  useEffect(() => { document.documentElement.lang = lang; }, [lang]);
  const enabled = frame.step === "protect" ? selection?.kind === "node" && eligible.includes(selection.id)
    : !target || target.kind === "sector" || target.id === selection?.id;
  return <main className="territory-match territory-practice district-chart-practice">
    <header className="district-rail-heading"><h2>{t("Тренировка", "Practice")}</h2>
      <div className="territory-tools" role="group" aria-label={t("Язык", "Language")}>{(["ru", "en"] as const).map(item =>
        <button key={item} type="button" className="district-language" aria-pressed={lang === item} onClick={() => { localStorage.setItem("iva.portal.language", item); setLang(item); }}>{item.toUpperCase()}</button>)}</div>
    </header>
    <div className="territory-map-shell">
      <div className="territory-map-title"><a className="back-link" href={back} aria-label={lobby ? t("К комнате", "Room") : t("К играм", "Games")}><span className="district-back-icon" aria-hidden="true">‹</span></a>
        <div><p className="district-table-name">{t("Район", "District")}</p><h2>{view.map.name[lang]}</h2></div>
      </div>
      <TerritorialBoard map={view.map} buildings={view.buildings} routes={view.routes} players={view.players} lang={lang}
        blockedTileId={view.blockedTileId} selection={selection} onSelect={setSelection} candidates={candidates}
        newsArea={territorialNewsArea(news)} />
    </div>
    <article className="territory-lesson" ref={lessonPanel}>
          <div className="district-lesson-progress">
            <span>{t("Шаг", "Step")} {chapter} / {chapterSteps.length}</span>
            <progress value={chapter} max={chapterSteps.length} aria-label={t("Ход тренировки", "Practice progress")} />
          </div>
          <h3 aria-live="polite">{frame.step === "complete" && threatDrill ? t("Защита отработана", "Protection complete") : frame.title[lang]}</h3><p>{frame.body[lang]}</p>
          {frame.step === "trade" && current.negotiation !== "agreed" && <div className="district-lesson-offers">
            {([1, 2] as const).map(grain => <button key={grain} type="button" disabled={grain === 2 && current.negotiation === "declined"}
              onClick={() => setHistory(previous => [...previous, offerTutorialTrade(previous.at(-1)!, grain)])}>
              <span>{t("Предложить Мире", "Offer Mira")}</span>
              <strong>1 {t("руду", "ore")} {t("за", "for")} {grain} {grain === 1 ? t("зерно", "grain") : t("зерна", "grain")}</strong>
            </button>)}
          </div>}
          {frame.step === "complete" ? <>
            <a className="button primary" href={lobby ?? "/games?new=district"}>{frame.button[lang]}</a>
            {!threatDrill && <button className="button secondary" onClick={() => begin(true)}>{t("Приготовиться к угрозе", "Prepare for a threat")}</button>}
          </> : <button className="button primary" disabled={!enabled} onClick={advance}>{frame.button[lang]}</button>}
          <div className="territory-lesson-steps">
            {history.length > 1 && <button className="text-button" onClick={() => { setSelection(null); setNewsId(null); setHistory(history.slice(0, -1)); }}>{t("Назад на шаг", "Previous step")}</button>}
            <button className="text-button" onClick={() => begin(false)}>{t("Сначала", "Restart")}</button>
            <a href={back}>{t("Пропустить", "Skip")}</a>
          </div>
      </article>
      <div className="district-practice-stock">
        {view.latestRoll && <TerritorialRoll view={view} lang={lang} onSelect={setSelection}/>}
        <section className="territory-hand" aria-label={t('Ваша рука', 'Your hand')}>
          <div className="territory-hand-heading"><strong>{t('Ваши ресурсы', 'Your resources')}</strong><small>{stockTotal(view.you.hand)} {t('в руке', 'in hand')}</small></div>
          <ResourceStock stock={view.you.hand} lang={lang} showZero appearance="cards"/>
        </section>
      </div>
      <aside className="territory-practice-news">
        <TerritorialNews practice view={view} lang={lang} selectedId={newsId} onSelect={setNewsId} />
      </aside>
  </main>;
}
