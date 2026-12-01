import { builderPulsarStyle, BOSSES, formationClue, pulsarStyle, styleDescription } from '../core';
import type { GameState, Language } from '../core';

export function HuntGuide({ state, lang }: { state: GameState; lang: Language }) {
  if (state.mode !== 'builder' && (state.mode !== 'hunt' || !state.formation)) return null;
  const ru = lang === 'ru';
  return <section>
    <h3>{BOSSES[state.boss.id].name[lang]}</h3>
    {(state.mode !== 'builder' || state.boss.id === 'pulsar') && <p>{formationClue[state.boss.id][lang]}</p>}
    {state.boss.id === 'pulsar' && <>
      <p>{styleDescription[state.deployment ? builderPulsarStyle(state.deployment) : pulsarStyle(state.formation ?? [])][lang]}</p>
      <p>{ru
        ? 'В раунде 7 произойдёт затмение. До основного удара Пульсар заденет клетки в пределах трёх по кресту или диагоналям. Направление откроется при ударе. Импульс снимает до 2 HP и сам по себе оставляет минимум 1 HP.'
        : 'An eclipse occurs in round 7. Before its main attack the Pulsar hits up to three squares out along a cross or diagonals. The direction is revealed on impact. The pulse deals up to 2 damage and leaves at least 1 HP on its own.'}</p>
      <p>{ru
        ? 'Сбей броню — Пульсар оставит огонь при отрыве. На половине здоровья появится корона радиусом три клетки. На четверти добавится вспышка в двух клетках от места приземления. Новая фаза действует со следующего намерения.'
        : 'Break the armor and the Pulsar leaves fire on takeoff. At half health the corona reaches three squares. At quarter health another flash hits two squares from the landing site. The new phase takes effect with the next intention.'}</p>
    </>}
  </section>;
}
