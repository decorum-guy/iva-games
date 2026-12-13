import type { CSSProperties } from 'react'
import { cities, edges, lines } from './data'
import { mapX, mapY } from './labels'
import type { RailView } from './rules'
import type { View } from '../table'

// On the fleet tab, identify owned upgrades directly on the static network.
// A proposed express is still just a line. Only existing upgrades get pins.
export function Network({
  d,
  path,
  seats,
  l,
}: {
  d: RailView
  path: number[]
  seats: View['seats']
  l: 0 | 1
}) {
  const pin = (a: number, b: number, owner: number, key: number) => {
    const stop = a === b
    const location = cities[a][l] + (stop ? '' : ' – ' + cities[b][l])
    const label =
      (stop ? (l ? 'Station' : 'Вокзал') : l ? 'Express' : 'Экспресс') +
      ' · ' +
      location +
      ' · ' +
      seats[owner].name
    return (
      <i
        role="img"
        aria-label={label}
        key={(stop ? 's' : 'e') + key}
        className="nl-pin"
        data-stop={stop ? key : undefined}
        data-line={stop ? undefined : key}
        style={
          {
            '--company': lines[owner],
            left: (mapX(a) + mapX(b)) / 2 + '%',
            top: (mapY(a) + mapY(b)) / 2 + '%',
          } as CSSProperties
        }
      />
    )
  }
  return (
    <>
      {d.stations.map((owner, j) => owner >= 0 && !path.includes(j) && pin(j, j, owner, j))}
      {edges.map(({ a, b }, j) => (d.fast[j] && d.owner[j] >= 0 ? pin(a, b, d.owner[j], j) : null))}
    </>
  )
}
