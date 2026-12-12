export const series = {
  "hungry-house": {
    "name": [
      "Голодный дом",
      "Hungry House"
    ],
    "min": 2,
    "max": 4,
    "rounds": 9
  },
  "carry-on": {
    "name": [
      "Ручная кладь",
      "Carry On"
    ],
    "min": 3,
    "max": 6,
    "rounds": 8
  },
  "first-line": {
    "name": [
      "Первая линия",
      "Seafront"
    ],
    "min": 3,
    "max": 6,
    "rounds": 8
  },
  "on-air": {
    "name": [
      "Мы в эфире!",
      "On Air!"
    ],
    "min": 3,
    "max": 5,
    "rounds": 8
  },
  "fine-print": {
    "name": [
      "Мелкий шрифт",
      "Fine Print"
    ],
    "min": 4,
    "max": 8,
    "rounds": 8
  }
} as const
export type Id = keyof typeof series
export const isParty=(id:string):id is Id=>Object.hasOwn(series,id)
export const ids=Object.keys(series) as Id[]
