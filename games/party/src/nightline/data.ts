import { w, join } from '../table'
export const cities = [
  w('Маяк', 'Beacon'),
  w('Бюро', 'Bureau'),
  w('Шёпот', 'Whisper'),
  w('Парус', 'Sail'),
  w('Грань', 'Brink'),
  w('Вальс', 'Waltz'),
  w('Отлив', 'Ebb'),
  w('Форт', 'Fort'),
  w('Фарфор', 'China'),
  w('Полночь', 'Midnight'),
  w('Арка', 'Arch'),
  w('Мыс', 'Cape'),
  w('Отель', 'Hotel'),
  w('Уют', 'Haven'),
  w('Мираж', 'Mirage'),
  w('Кварц', 'Quartz'),
  w('Туман', 'Mist'),
  w('Купол', 'Dome'),
  w('Иней', 'Frost'),
]
export const goods = [w('Чай', 'Tea'), w('Почта', 'Mail'), w('Сталь', 'Steel')]
export const goodsColor = ['#96e598', '#ffbb81', '#88ceff']
export const lines = ['#ffba51', '#36f3df', '#ff687a', '#bea0ff']
export const positions = [3, 4, 5, 4, 3].flatMap((len, row) =>
  Array.from({ length: len }, (_, col) => ({ x: col - (len - 1) / 2, y: row - 2 })),
)
export const edges = positions.flatMap(({ x, y }, a) =>
  positions.flatMap((p, b) => {
    const dx = Math.abs(p.x - x),
      dy = p.y - y
    if (b <= a || !((dx === 1 && !dy) || (dy === 1 && dx === 0.5))) return []
    const cost = a === 9 || b === 9 ? 6 : ((a * 7 + b * 9) % 3) + 3
    return [{ a, b, cost }]
  }),
)
export const adjacent = positions.map((_, j) =>
  edges.flatMap(({ a, b }, k) => (a === j || b === j ? [{ city: a === j ? b : a, k }] : [])),
)
export const seasons = [w('Весна', 'Spring'), w('Лето', 'Summer'), w('Осень', 'Autumn'), w('Зима', 'Winter')]
export const trophies = [
  w('Разные города', 'Distinct destinations'),
  w('Свои ветки', 'Owned lines'),
  w('Сданные заказы', 'Orders filled'),
  w('Вокзалы и экспрессы', 'Stations + expresses'),
]
export const orders = [
  { name: w('Завтрак в конверте', 'Breakfast by mail'), need: [1, 1, 0], value: 11 },
  { name: w('Письмо из чугуна', 'Cast-iron letter'), need: [0, 1, 1], value: 11 },
  { name: w('Несгибаемый чай', 'Iron tea'), need: [1, 0, 1], value: 11 },
  { name: w('Всё включено', 'All inclusive'), need: [1, 1, 1], value: 19 },
  { name: w('Вечное чаепитие', 'Endless tea'), need: [3, 0, 0], value: 14 },
  { name: w('Письма в никуда', 'Dead letters'), need: [0, 3, 0], value: 14 },
  { name: w('Век металла', 'Age of steel'), need: [0, 0, 3], value: 14 },
]
export const cargo = (amounts: number[]) =>
  join(
    amounts.flatMap((n, j) => (n ? [join([goods[j], w('×' + n)], '')] : [])),
    ' + ',
  )
export const events = [
  w('Попутный ветер · дальность +1', 'Tailwind · range +1'),
  w('Стройка века · пути дешевле на 2', 'Boom · tracks cost 2 less'),
  w('Курорт · за чай +4', 'Spa · tea pays +4'),
  w('Ночная почта · за письма +4', 'Postal rush · mail pays +4'),
  w('Мосты · за сталь +4', 'Bridges · steel pays +4'),
  w('Час пик · удвоена плата за проезд', 'Rush hour · tolls doubled'),
  w('Ярмарка · за любой заказ +4', 'Fair · all orders pay 4 extra'),
  w('Экспедиция · новый город +4', 'Expedition · new stop pays 4 extra'),
]
