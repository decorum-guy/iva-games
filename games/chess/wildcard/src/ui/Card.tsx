import type { CardType } from "../core";
import { CARD_TEXT, RARITIES, tr } from "./text";
import type { Language } from "./text";
export function CardArt({ type }: { type: CardType }) {
  const { mark, rarity } = CARD_TEXT[type];
  return (
    <svg viewBox="0 0 100 95" aria-hidden="true">
      <g fill="none" stroke="currentColor" strokeWidth=".7">
        <path d="M50 4 91 47 50 90 9 47z" />
        <ellipse cx="50" cy="47" rx="30" ry="35" />
        <path d="M17 12h12M23 6v12M71 82h12M77 76v12M8 47h12M80 47h12" />
        <circle cx="50" cy="47" r="24" />
        {Array.from({ length: 12 }, (_, i) => (
          <path key={i} d="M50 6v5" transform={`rotate(${i * 30} 50 47)`} />
        ))}
      </g>
      {rarity > 0 && (
        <g fill="none" stroke="currentColor" strokeWidth={rarity === 3 ? 1.35 : 0.95}>
          {[0, 90, 180, 270].map(angle => (
            <g key={angle} transform={`rotate(${angle} 50 47)`}>
              <path d="M42 13 Q46 11 50 5 Q54 11 58 13" />
              {rarity >= 2 && <path d="M33 17 Q34 8 42 11 Q39 17 33 17 M67 17 Q66 8 58 11 Q61 17 67 17" />}
              {rarity === 3 && <path d="M27 23 Q23 12 32 10 Q30 16 35 18 M73 23 Q77 12 68 10 Q70 16 65 18 M47 10 L50 3 L53 10 L50 13 Z" />}
            </g>
          ))}
        </g>
      )}
      <text
        x="50"
        y="61"
        textAnchor="middle"
        fontSize="42"
        fontFamily="Georgia,serif"
        fill="currentColor"
      >
        {mark}
      </text>
    </svg>
  );
}
export function PlayingCard({
  type,
  lang,
  selected,
  disabled,
  lessonTarget,
  unavailable,
  onClick,
}: {
  type: CardType;
  lang: Language;
  selected?: boolean;
  disabled?: boolean;
  lessonTarget?: boolean;
  unavailable?: boolean;
  onClick?: () => void;
}) {
  const text = CARD_TEXT[type];
  return (
    <button
      className={`wc-card rarity-${text.rarity}${selected ? " selected" : ""}${lessonTarget ? " lesson-target" : ""}${unavailable ? " unavailable" : ""}`}
      aria-label={[text[lang][0], RARITIES[lang][text.rarity], text[lang][2], unavailable && tr(lang, "пока нет целей", "no targets yet")].filter(Boolean).join(" · ")}
      aria-pressed={selected}
      disabled={disabled}
      onClick={onClick}
      title={text[lang][1]}
    >
      <span className="card-corner" aria-hidden="true">{text.mark}</span>
      {unavailable && <span className="no-targets-label">{tr(lang, "Нет целей", "No targets")}</span>}
      <CardArt type={type} />
      <strong>{text[lang][0]}</strong>
      <small>{text[lang][2]}</small>
    </button>
  );
}
