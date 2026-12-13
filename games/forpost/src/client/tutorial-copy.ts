import { BUILDINGS, RULES, TICK_RATE } from '../core/constants'
import type { TutorialProgress } from '../core/types'
import type { Language } from './copy'
import { text } from './copy'

const steps: [string, string][][] = [
  [
    ['Подойдите к первой светлой отметке. Движение — WASD или левый стик.', 'Walk to the first bright marker. Move with WASD or the left stick.'],
    ['Теперь спуститесь ко второй отметке.', 'Now move down to the second marker.'],
    ['Наведитесь на учебного противника справа и выстрелите. Мышь или правый стик задают направление.', 'Aim at the training opponent on the right and fire. Aim with the mouse or right stick.'],
    ['Нажмите R или кнопку патронов и дождитесь полной перезарядки.', 'Press R or the ammo button and wait until reloading finishes.'],
  ],
  [
    ['Выстрелите вправо в отмеченную стену. Она остановит пулю; противник за ней не будет поражён.', 'Fire right into the marked wall. It stops the bullet and protects the opponent behind it.'],
    ['Обойдите стену сверху и подойдите к светлой отметке. Сквозь стену пройти нельзя.', 'Go around the top of the wall to the bright marker. You cannot walk through walls.'],
    ['Примените барьер: Space или кнопка инструмента. Он остановит выстрелы, но пропустит бойцов.', 'Use your barrier: Space or the tool button. It blocks bullets and lets units pass.'],
  ],
  [
    ['Подойдите к отмеченному транспорту и идите рядом с ним. В пределах 4 м ваш боец ускоряет машину.', 'Walk to the marked transport and stay alongside it. Your fighter speeds it up within 4 m.'],
    ['Сопроводите машину к комплексу. Подойдите в круг: учебный противник пока блокирует разгрузку.', 'Escort the vehicle to the complex. Enter the circle: the training opponent is blocking unloading.'],
    ['Устраните учебного противника в круге комплекса. Его присутствие сбрасывает разгрузку.', 'Eliminate the training opponent in the complex circle. Its presence resets unloading.'],
    ['Оставайтесь в круге до доставки. Когда круг свободен три секунды подряд, груз доставлен.', 'Stay in the circle until delivery. Keep the circle clear for three seconds to deliver the cargo.'],
  ],
  [
    [`Откройте тактику. Закажите ретранслятор на L-03 и экстрактор на L-01. Вместе — ${BUILDINGS.relay.cost + BUILDINGS.extractor.cost} ¤.`, `Open tactics. Order a relay on L-03 and an extractor on L-01. Cost: ${BUILDINGS.relay.cost + BUILDINGS.extractor.cost} ¤.`],
    ['Строитель в пути. Ретранслятор подведёт питание к экстрактору.', 'The builder is on the way. The relay will power the extractor.'],
    ['Экстрактор включён. Наблюдайте за личными кредитами: к базовому доходу добавился доход модуля.', 'The extractor is powered. Watch your credits: its income now adds to your base income.'],
  ],
  [
    ['В приоритете питания поднимите батарею выше других потребителей, чтобы она включилась.', 'Move the battery ahead of other consumers in power priority to turn it on.'],
    ['Продайте экстрактор на L-04, чтобы освободить лимит построек. Подтвердите показанный возврат.', 'Sell the extractor on L-04 to free a building slot. Confirm the displayed refund.'],
    [`Постройте генератор на L-04. Цена: ${BUILDINGS.generator.cost} ¤. Дождитесь включения всех модулей.`, `Build a generator on L-04. Cost: ${BUILDINGS.generator.cost} ¤. Wait for all modules to become powered.`],
  ],
  [
    [`Выберите док на L-03 и закажите боевой дрон за ${RULES.droneCost} ¤.`, `Select the dock on L-03 and order a combat drone for ${RULES.droneCost} ¤.`],
    [`Дождитесь производства дрона: ${RULES.droneWorkTicks / TICK_RATE} секунд работающего дока.`, `Wait for the drone: production takes ${RULES.droneWorkTicks / TICK_RATE} seconds at a powered dock.`],
    ['Перейдите в тактику кнопкой внизу или Tab.', 'Enter tactics using the bottom button or Tab.'],
    ['Выберите свой дрон и прикажите «Сопровождать». Дождитесь, пока он приблизится к транспорту.', 'Select your drone and choose “Escort”. Wait for it to reach your transport.'],
    ['Вернитесь к бойцу. Дрон сохранит приказ сопровождения.', 'Switch back to your fighter. The drone will keep escorting.'],
    ['Оставайтесь бойцом вне круга комплекса. Дождитесь, пока ваш дрон сам разгрузит транспорт: ему нужны 3 секунды в круге без противника.', 'Keep your fighter outside the complex circle. Wait for your drone to unload the vehicle on its own: it needs 3 seconds in the circle without an enemy.'],
  ],
  [
    ['Перейдите в тактику, выберите бойца и прикажите «Сопровождать». Оставайтесь в тактике до разгрузки.', 'Enter tactics, select your fighter and choose “Escort”. Wait for its autonomous delivery, then the operation result. Normal delivery and combat rules apply.'],
    ['Машина разгружена. До конца операции удержите преимущество.', 'Cargo delivered. Keep the lead until the operation ends.'],
    ['Операция завершилась без доставки автопилотом. Нажмите «Повторить», затем в тактике прикажите своему бойцу «Сопровождать» и удержите круг разгрузки.', 'The operation ended without an autopilot delivery. Press “Restart”, then order your fighter to “Escort” in tactics and hold the unloading circle.'],
  ],
]
const results: [string, string][] = [
  ['Обе отметки пройдены. Магазин снова полон.', 'Both markers reached. You are fully reloaded.'],
  ['Барьер на месте. Через него можно пройти.', 'Barrier deployed. You can walk through it.'],
  ['Груз доставлен. Вы удержали круг три секунды.', 'Delivered. You held the circle for three seconds.'],
  ['Экстрактор подключён и приносит доход.', 'The extractor is online and earning credits.'],
  ['Питания хватает всем модулям.', 'All modules have power.'],
  ['Дрон доставил груз без вас. Вы свободны для другой задачи.', 'Your drone delivered the cargo independently. You are free to go elsewhere.'],
  ['Отряд выполнил ваш приказ и доставил груз.', 'The squad carried out your order and delivered the cargo.'],
]
export function tutorialInstruction(progress: TutorialProgress, lang: Language, touch = false): string {
  if (progress.completed) return text(lang, ...results[progress.lesson])
  if (touch && progress.lesson === 0) {
    if (progress.stage === 0) return text(lang, 'Левым стиком ведите бойца вправо к светлой метке.', 'Use the left stick to walk right to the bright marker.')
    if (progress.stage === 2) return text(lang, 'Потяните правый стик к мишени и удерживайте для выстрела.', 'Push the right stick towards the target and hold to fire.')
    if (progress.stage === 3) return text(lang, 'Нажмите на патроны и дождитесь перезарядки.', 'Tap the ammo button and wait for the reload.')
  }
  return text(lang, ...(steps[progress.lesson]?.[progress.stage] ?? steps[progress.lesson]?.[0] ?? ['', '']))
}
