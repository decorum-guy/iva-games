import { useId } from "react";
import { DISCARD_THRESHOLD, LIMITS, NEWS_EFFECTS, TURN_SECONDS, VICTORY_POINTS, newsProfiles, territoryMaps } from "@iva-games/district/territorial";
import type { NewsEffects, NewsPreset, Resource, TerritoryMap } from "@iva-games/district/territorial";
import { useLanguage } from "./ui";
import type { Room } from "./types";
import "./territorial-district.css";

export function districtPreset(value: unknown): NewsPreset {
  return typeof value === "string" && Object.hasOwn(newsProfiles, value) ? value as NewsPreset : "medium";
}

export function districtNewsEffects(value: unknown): NewsEffects {
  return NEWS_EFFECTS.includes(value as NewsEffects) ? value as NewsEffects : 'all';
}

const effectLabel = { all: ['Бонусы и помехи', 'Bonuses and setbacks'], bonuses: ['Только бонусы', 'Bonuses only'],
  setbacks: ['Только помехи', 'Setbacks only'], off: ['Без событий', 'Events off'] } as const;
export const newsEffectName = (effect: NewsEffects, lang: 'ru' | 'en') => effectLabel[effect][lang === 'ru' ? 0 : 1];

const terrainColours: Record<Resource | "bare", string> = {
  wood: "#527b54", brick: "#bb7051", grain: "#ddbb64", wool: "#91b576", ore: "#84939d", bare: "#d1b68e",
};
function MapThumbnail({ map }: { map: TerritoryMap }) {
  const nodes = new Map(map.nodes.map(node => [node.id, node]));
  const points = map.nodes;
  const margin = 22;
  const left = Math.min(...points.map(node => node.x)) - margin;
  const top = Math.min(...points.map(node => node.y)) - margin;
  const width = Math.max(...points.map(node => node.x)) + margin - left;
  const height = Math.max(...points.map(node => node.y)) + margin - top;
  return <svg className="territorial-map-thumb" viewBox={`${left} ${top} ${width} ${height}`} aria-hidden="true" focusable="false">
    {map.edges.filter(edge => edge.kind === "sea").map(edge => {
      const a = nodes.get(edge.a)!, b = nodes.get(edge.b)!;
      return <line key={edge.id} x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke="#568890" strokeWidth="3" strokeDasharray="6 5" />;
    })}
    {map.tiles.map(tile => <polygon key={tile.id} points={tile.nodeIds.map(id => {
      const point = nodes.get(id)!;
      return `${point.x},${point.y}`;
    }).join(" ")} fill={terrainColours[tile.resource ?? "bare"]} stroke="#f6f6e8" strokeWidth="1.5" strokeLinejoin="round" />)}
  </svg>;
}

const mapKey = (map: TerritoryMap) => `${map.id}@${map.version}`;

export function TerritorialMapPicker({ map, setMap }: { map: TerritoryMap; setMap: (map: TerritoryMap) => void }) {
  const { lang, t } = useLanguage();
  const group = useId();
  return <fieldset className="district-map-picker island-picker territorial-map-picker">
    <legend>{t("Карта района", "District map")}</legend>
    <div className="district-map-cards territorial-map-cards">
      {territoryMaps.map(item => <label className="district-map-card" key={mapKey(item)}>
        <input type="radio" name={group} value={item.id} checked={mapKey(map) === mapKey(item)}
          onChange={() => setMap(item)} aria-label={item.name[lang]} />
        <MapThumbnail map={item} />
        <strong>{item.name[lang]}</strong>
        <small>{t(`Гексы: ${item.tiles.length}`, `${item.tiles.length} hexes`)}</small>
      </label>)}
    </div>
  </fieldset>;
}

export function TerritorialNewsSettings({ preset, setPreset, effects, setEffects }: {
  preset: NewsPreset; setPreset: (preset: NewsPreset) => void;
  effects: NewsEffects; setEffects: (effects: NewsEffects) => void;
}) {
  const { lang, t } = useLanguage();
  return <details className="territorial-news-settings">
    <summary>{t("Новости района", "District news")} · {newsEffectName(effects, lang)}</summary>
    <label>{t('Бонусы и помехи', 'Bonuses and setbacks')}
      <select aria-label={t('Бонусы и помехи', 'Bonuses and setbacks')} value={effects} onChange={event => setEffects(districtNewsEffects(event.target.value))}>
        {NEWS_EFFECTS.map(effect => <option key={effect} value={effect}>{newsEffectName(effect, lang)}</option>)}
      </select>
    </label>
    <label>{t("Новости района", "District news")}
      <select aria-label={t("Новости района", "District news")} value={preset} disabled={effects === 'off'} onChange={event => setPreset(districtPreset(event.target.value))}>
        {Object.values(newsProfiles).map(item => <option key={item.id} value={item.id}>{item.name[lang]}</option>)}
      </select>
    </label>
    {effects === 'all' && <p className="form-note">{newsProfiles[preset].summary[lang]}</p>}
  </details>;
}

export function districtRoomRules(settings: Room["settings"] = {}) {
  return {
    discardFrom: typeof settings.discardFrom === "number" ? settings.discardFrom : DISCARD_THRESHOLD.default,
    pointsToWin: typeof settings.pointsToWin === "number" ? settings.pointsToWin : LIMITS.target,
    turnSeconds: typeof settings.turnSeconds === "number" ? settings.turnSeconds : LIMITS.turnMs / 1000,
  };
}

type RoomRules = ReturnType<typeof districtRoomRules>;

export function TerritorialRoomRules({ rules, setRules, rollerOnly = true }: { rules: RoomRules; setRules: (value: RoomRules) => void; rollerOnly?: boolean }) {
  const { t } = useLanguage();
  return <div className="territory-room-rule-fields">
    <label>{t("Порог сброса на семёрке", "Discard threshold on seven")}
    <select value={rules.discardFrom} onChange={event => setRules({ ...rules, discardFrom: Number(event.target.value) })}>
      {Array.from({ length: DISCARD_THRESHOLD.max - DISCARD_THRESHOLD.min + 1 }, (_, index) => DISCARD_THRESHOLD.min + index)
        .map(count => <option key={count} value={count}>{t("Больше", "More than")} {count - 1}</option>)}
    </select>
    <small>{rollerOnly ? t("Сбрасывает только бросивший игрок.", "Only the player who rolled discards.") : t("Сбрасывают все игроки выше порога.", "All players above the threshold discard.")}</small>
    </label>
    <label>{t("Цель партии", "Victory points")}
      <select value={rules.pointsToWin} onChange={event => setRules({ ...rules, pointsToWin: Number(event.target.value) })}>
        {VICTORY_POINTS.map(points => <option key={points} value={points}>{points}</option>)}
      </select>
    </label>
    <label>{t("Время на ход", "Turn time")}
      <select value={rules.turnSeconds} onChange={event => setRules({ ...rules, turnSeconds: Number(event.target.value) })}>
        {TURN_SECONDS.map(seconds => <option key={seconds} value={seconds}>{seconds} {t("сек.", "sec")}</option>)}
      </select>
    </label>
  </div>;
}

export const practiceLink = (roomId?: string) => "/district-training" + (roomId ? "?room=" + encodeURIComponent(roomId) : "");
export function TerritorialLobby({ room }: { room: Room }) {
  const { t, lang } = useLanguage();
  const map = territoryMaps.find(item => item.id === room.settings.mapId && item.version === room.settings.mapVersion) ?? territoryMaps[0];
  const preset = newsProfiles[districtPreset(room.settings.newsPreset)];
  const effects = districtNewsEffects(room.settings.newsEffects);
  const rules = districtRoomRules(room.settings);
  return <div className="territory-lobby">
    <div><small>{t("Параметры для всех", "Rules for everyone")}</small><strong>{room.members.length} / {room.capacity} {t("мест", "seats")}</strong></div>
    <div className="territory-lobby-map"><MapThumbnail map={map} /><div><small>{t("Карта", "Map")}</small><strong>{map.name[lang]}</strong></div></div>
    <div><small>{t("Новости района", "District news")}</small><strong>{newsEffectName(effects, lang)}{effects !== 'off' && ` · ${preset.name[lang]}`}</strong></div>
    <div><small>{t("Боты", "Bots")}</small><strong>{room.members.filter(member => member.controller.kind === "bot").length}</strong></div>
    <div><small>{t("Цель / таймер", "Goal / timer")}</small><strong>{rules.pointsToWin} {t("очков", "points")} / {rules.turnSeconds} {t("сек.", "sec")}</strong></div>
    <div><small>{t("Сброс при семёрке", "Discard on seven")}</small><strong>{room.settings.discardScope === "roller" ? t("У бросившего", "Roller with") : t("У всех с рукой", "Everyone with")} {t("больше", "over")} {rules.discardFrom - 1} {t("карт", "cards")}</strong></div>
  </div>;
}
