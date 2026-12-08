import { useId, useState } from 'react';
import { COSTS, RESOURCES } from '@iva-games/district/territorial';
import type { Stock, TerritoryAction, TerritoryOption, TerritoryView } from '@iva-games/district/territorial';
import type { BoardSelection } from './TerritorialBoard';
import { ResourceStock } from './TerritorialResources';
import { missingStock, stockTotal } from './territorialTradeDraft';

export type BuildChoice = 'land' | 'sea' | 'settle' | 'upgrade' | 'card';
const choices: { id: BuildChoice; label: { ru: string; en: string }; glyph: string }[] = [
  { id: 'land', label: { ru: 'Дорога', en: 'Road' }, glyph: '╱' },
  { id: 'sea', label: { ru: 'Морской путь', en: 'Sea lane' }, glyph: '≈' },
  { id: 'settle', label: { ru: 'Дом', en: 'House' }, glyph: '⌂' },
  { id: 'upgrade', label: { ru: 'Улучшить', en: 'Upgrade' }, glyph: '⌂⁺' },
  { id: 'card', label: { ru: 'Карта развития', en: 'Dev card' }, glyph: '▤' },
];

export function buildTargets(view: TerritoryView, kind: BuildChoice): TerritoryOption[] {
  if (kind === 'card') return [];
  if (kind === 'settle' || kind === 'upgrade') return view.legal.options.filter(option => option.kind === kind);
  const edges = new Set(view.map.edges.filter(edge => edge.kind === kind).map(edge => edge.id));
  return view.legal.options.filter(option => option.kind === 'route' && edges.has(option.id));
}

function buildPrice(view: TerritoryView, kind: BuildChoice, options: TerritoryOption[], selection: BoardSelection | null) {
  const base = (view.rules?.costs ?? COSTS)[kind === 'settle' ? 'build' : kind];
  if (kind === 'card') return { cost: view.legal.buyCard ?? view.legal.buyCardPricing?.total ?? base, varies: false };
  const selected = options.find(option => option.id === selection?.id);
  if (selected) return { cost: selected.cost, varies: false };
  const first = options[0]?.cost;
  const varies = !!first && options.some(option => RESOURCES.some(resource => option.cost[resource] !== first[resource]));
  return { cost: first && !varies ? first : base, varies };
}

export function TerritorialBuildTray({ view, lang, active, selection, busy, onChoose, onAction }: {
  view: TerritoryView;
  lang: 'ru' | 'en';
  active: BuildChoice | null;
  selection: BoardSelection | null;
  busy: boolean;
  onChoose: (kind: BuildChoice) => void;
  onAction: (action: TerritoryAction) => Promise<boolean>;
}) {
  const id = useId();
  const [hover, setHover] = useState<BuildChoice | null>(null);
  const t = (ru: string, en: string) => lang === 'ru' ? ru : en;
  const options = Object.fromEntries(choices.map(choice => [choice.id, buildTargets(view, choice.id)])) as Record<BuildChoice, TerritoryOption[]>;
  const affordable = (cost: Partial<Stock>) => !stockTotal(missingStock(view.you.hand, cost));
  const affordChoice = (kind: BuildChoice) => kind === 'card' ? !!view.legal.buyCard && affordable(view.legal.buyCard)
    : options[kind].some(option => affordable(option.cost));
  const details = (kind: BuildChoice) => {
    const { cost, varies } = buildPrice(view, kind, options[kind], selection);
    const shortage = missingStock(view.you.hand, cost);
    return <>
      <div className="ta-build-price-row"><strong>{varies ? t('Базовая цена', 'Base cost') : t('Цена', 'Cost')}</strong>
        {stockTotal(cost) ? <ResourceStock stock={cost} lang={lang} /> : <span>{t('Бесплатно', 'Free')}</span>}</div>
      {stockTotal(shortage) > 0 && <div className="ta-build-price-row ta-short"><strong>{t('Не хватает', 'Missing')}</strong>
        <ResourceStock stock={shortage} lang={lang} /></div>}
      {varies && <small>{t('Точная цена зависит от места.', 'The exact cost depends on the location.')}</small>}
    </>;
  };
  const hint = active && (view.activeParticipantId !== view.you.participantId ? t('Можно в свой ход.', 'Available on your turn.')
    : view.phase === 'roll' ? t('Сначала бросьте кубики.', 'Roll the dice first.')
      : active === 'card' ? !view.cardsAvailable && t('Колода закончилась.', 'The deck is empty.')
        : options[active].length ? !selection && t('Выберите подсвеченное место.', 'Choose a highlighted spot.')
          : t('Подходящих мест сейчас нет.', 'No suitable spots right now.'));
  return <section className="ta-build-tray" aria-label={t('Строительство и карты', 'Build and buy')}>
    <div className="ta-build-buttons">
      {choices.map(choice => <button key={choice.id} type="button" aria-pressed={active === choice.id}
        aria-describedby={hover === choice.id && hover !== active ? id : undefined} data-affordable={affordChoice(choice.id)}
        onPointerEnter={event => { if (event.pointerType === 'mouse') setHover(choice.id); }} onPointerLeave={() => setHover(null)}
        onFocus={event => { if (event.currentTarget.matches(':focus-visible')) setHover(choice.id); }} onBlur={() => setHover(null)}
        onClick={() => { setHover(null); onChoose(choice.id); }}>
        <span className="ta-build-glyph" aria-hidden="true">{choice.glyph}</span>{choice.label[lang]}
      </button>)}
    </div>
    {hover && hover !== active && <div className="ta-build-cost ta-build-tooltip" role="tooltip" id={id}>{details(hover)}</div>}
    {active && <div className="ta-build-cost">
      {!selection && details(active)}
      {hint && <small role="status">{hint}</small>}
      {active === 'card' && view.legal.buyCard && <button className="ta-primary" type="button"
        disabled={busy || !affordChoice(active)} onClick={() => void onAction({ type: 'buy-card' })}>
        {t('Купить карту', 'Buy a card')}
      </button>}
    </div>}
  </section>;
}
