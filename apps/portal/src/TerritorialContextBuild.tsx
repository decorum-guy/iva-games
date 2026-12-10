import { BuildIllustration } from './DistrictCartography';
import { RESOURCES } from '@iva-games/district/territorial';
import type { TerritoryAction, TerritoryOption, TerritoryView } from '@iva-games/district/territorial';
import type { BoardSelection } from './TerritorialBoard';
import { ResourceStock, resourceName } from './TerritorialResources';
import { missingStock, stockTotal } from './territorialTradeDraft';

export function contextBuildOptions(view: TerritoryView, selection: BoardSelection, point: { x: number; y: number } | undefined,
  options: TerritoryOption[], includeNeighbour: boolean): TerritoryOption[] {
  if (selection.kind === 'tile') return [];
  if (selection.kind === 'node') return options.filter(option => option.kind !== 'route' && option.id === selection.id);
  const routes = options.filter(option => option.kind === 'route' && option.id === selection.id);
  if (!includeNeighbour) return routes;
  const edge = view.map.edges.find(item => item.id === selection.id);
  if (!edge) return routes;
  const sites = view.map.nodes.filter(node => node.id === edge.a || node.id === edge.b);
  if (point) sites.sort((a, b) => Math.hypot(a.x - point.x, a.y - point.y) - Math.hypot(b.x - point.x, b.y - point.y));
  const house = sites.map(node => options.find(option => option.kind === 'settle' && option.id === node.id)).find(Boolean);
  return house ? [...routes, house] : routes;
}

export function territorialBuildAction(option: TerritoryOption): TerritoryAction {
  return option.kind === 'route' ? { type: 'route', edgeId: option.id } : { type: option.kind, nodeId: option.id };
}

export function TerritorialContextBuild({ view, options, lang, busy, onBuild }: {
  view: TerritoryView; options: TerritoryOption[]; lang: 'ru' | 'en'; busy: boolean; onBuild: (option: TerritoryOption) => void;
}) {
  const t = (ru: string, en: string) => lang === 'ru' ? ru : en;
  return <div className="tb-context-options" role="group" aria-label={t('Строить здесь', 'Build here')}>
    {options.map(option => {
      const sea = option.kind === 'route' && view.map.edges.find(edge => edge.id === option.id)?.kind === 'sea';
      const name = option.kind === 'route' ? sea ? t('Проложить путь здесь', 'Open sea lane here') : t('Построить дорогу здесь', 'Build road here')
        : option.kind === 'upgrade' ? t('Улучшить этот дом', 'Upgrade this house') : t('Построить дом здесь', 'Build house here');
      const shortage = missingStock(view.you.hand, option.cost);
      const missing = RESOURCES.filter(resource => shortage[resource]).map(resource => `${resourceName(resource, lang)} ${shortage[resource]}`);
      const title = missing.length ? `${name}. ${t('Не хватает', 'Missing')} ${missing.join(', ')}` : name;
      return <button key={`${option.kind}:${option.id}`} type="button" className="tb-context-action"
        data-build-kind={option.kind} data-build-target={option.id} aria-label={name} aria-description={title} title={title}
        disabled={busy || missing.length > 0} onClick={() => onBuild(option)}>
        <BuildIllustration kind={option.kind === 'route' ? sea ? 'sea' : 'land' : option.kind === 'upgrade' ? 'upgrade' : 'settle'}/>
        {stockTotal(option.cost) > 0 && <ResourceStock stock={option.cost} lang={lang}/>}
      </button>;
    })}
  </div>;
}
