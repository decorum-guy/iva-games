import { goods, cargo } from './data'
type Lang = 0 | 1
const icons = [
  new URL('./icons/tea.webp', import.meta.url).href,
  new URL('./icons/mail.webp', import.meta.url).href,
  new URL('./icons/steel.webp', import.meta.url).href,
]
export function CargoIcon({ kind, l, labelled = false }: { kind: number; l: Lang; labelled?: boolean }) {
  const name = goods[kind][l]
  return (
    <img
      className="nl-cargo"
      src={icons[kind]}
      alt={labelled ? '' : name}
      title={name}
      width="26"
      height="26"
      draggable={false}
    />
  )
}
export function Load({ counts, l, names = false }: { counts: number[]; l: Lang; names?: boolean | 'wide' }) {
  return (
    <span className="nl-load" title={cargo(counts)[l]}>
      {counts.map(
        (n, j) =>
          n > 0 && (
            <span key={j}>
              <CargoIcon kind={j} l={l} labelled={names === true} />
              {names === 'wide' ? (
                <span className="nl-cargo-name" aria-hidden>
                  {goods[j][l]}
                </span>
              ) : (
                names && goods[j][l]
              )}
              {n > 1 && ' ×' + n}
            </span>
          ),
      )}
    </span>
  )
}
