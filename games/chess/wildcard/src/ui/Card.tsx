import type { CardType } from "../core";
import { CARD_TEXT } from "./text";
import type { Language } from "./text";
export function CardArt({ type }: { type: CardType }) {
  const mark = CARD_TEXT[type].mark;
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
  onClick,
}: {
  type: CardType;
  lang: Language;
  selected?: boolean;
  disabled?: boolean;
  onClick?: () => void;
}) {
  const text = CARD_TEXT[type];
  return (
    <button
      className={`wc-card rarity-${text.rarity}${selected ? " selected" : ""}`}
      aria-pressed={selected}
      disabled={disabled}
      onClick={onClick}
      title={text[lang][1]}
    >
      <span className="card-corner">{text.mark}</span>
      <CardArt type={type} />
      <strong>{text[lang][0]}</strong>
      <small>{text[lang][2]}</small>
    </button>
  );
}
