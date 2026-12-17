import type { ReactNode } from 'react';
import { copy } from './i18n';
import { UNIT_NAMES, UNIT_STRIKES, type Action, type Language } from '../core';
import { PieceIcon } from './PieceIcon';
import { LESSONS, type LessonGuidance } from './tutorial';
import { routes, wardenFrame, type Route, type WardenFrame, type replayWarden } from './warden';

interface Props {
  lang: Language;
  frame: WardenFrame;
  interrupted?: WardenFrame;
  course: ReturnType<typeof replayWarden>;
  guidance: LessonGuidance;
  navigation: ReactNode;
  promote: (move: Action) => void;
  cancelPromotion: () => void;
  advance: (frame: WardenFrame) => void;
  next: () => void;
  start: (route: Route) => void;
  canReturn: boolean;
}

export function WardenTutor({ lang, frame, interrupted, course, guidance, navigation, promote, cancelPromotion, advance, next, start, canReturn }: Props) {
  const { index, fire, moves, route, example, compare } = frame;
  const { done, game, stuck, budget } = course;
  const c = copy[lang];
  const t = (ru: string, en: string) => lang === 'ru' ? ru : en;
  const last = index === LESSONS.length - 1;
  let title = LESSONS[index].title[lang];
  let message = done ? LESSONS[index].done[lang] : guidance.text[lang];
  const show = (choice: WardenFrame['example']) => advance({ ...frame, example: choice });
  const switchRoute = (choice: WardenFrame['route']) => advance({
    ...wardenFrame(index, fire, moves), route: choice,
  });
  const allModes = <button type="button" onClick={() => switchRoute('list')}>{t('Режимы', 'Modes')}</button>;
  let options: ReactNode;
  const button = (label: string, choice: WardenFrame['example']) =>
    <button type="button" onClick={() => show(choice)}>{label}</button>;

  if (frame.choice.length) {
    title = c.promote;
    message = t('У новой фигуры останется 2 очка здоровья. Кто с c8 одним ударом отнимет у Смотрителя последние 4 очка?',
      'The new piece will keep 2 health. Who can deal all 4 remaining damage to the Warden from c8 in one strike?');
    options = <div role="group" aria-label={title} className="promotion-choices"
      onKeyDown={event => { if (event.key === 'Escape') { event.preventDefault(); cancelPromotion(); } }}>
      {frame.choice.map((action, i) => action.type === 'move' && action.promotion &&
        <button type="button" key={action.promotion} autoFocus={i === 0} onClick={() => promote(action)}>
          <PieceIcon kind={action.promotion}/><span>{UNIT_NAMES[action.promotion][lang]}</span>
        </button>)}
    </div>;
  } else if (route === 'list') {
    title = t('Выберите испытание', 'Choose a challenge');
    message = t('Короткие примеры с Каменным Регентом на уровне «Рыцарь». Ваша партия останется на месте.', 'Try a short example against the Stone Regent on Knight difficulty. Your game stays safe.');
    options = <>
      {routes.map(mode => <button key={mode} type="button" onClick={() => switchRoute(mode)}>{c[mode]}</button>)}
      {interrupted && <button type="button" onClick={() => advance(interrupted)}>{t('К уроку', 'Back to lesson')}</button>}
    </>;
  } else if (route) {
    title = c[route];
    if (route === 'hunt') {
      message = example === 'wait'
        ? t('Начался раунд 25. Регент шагнул вперёд и выбил пешку на e2. Бой продолжается, но ладья уже не видит босса на своём ряду.', 'Round 25 begins. The Regent stepped forward and took the pawn on e2. The fight continues, but the rook has lost its clear shot.')
        : example ? t('Победа. Ладья достала Регента по шестой горизонтали и сняла последние 3 очка здоровья.', 'Victory. The rook reached the Regent along the sixth rank for the last 3 damage.')
          : t('У Регента осталось 3 HP. Ладья на a6 может добить его по прямой. Что изменится, если дать боссу ответить?', 'The Regent has 3 HP left. Your rook on a6 has a clear shot to finish him. What happens if you let him respond?');
      if (!example) options = <>{button(t('Удар ладьёй', 'Rook strike'), 'strike')}{button(t('Передать ход', 'End round'), 'wait')}</>;
    } else if (route === 'practice') {
      message = example === 'strike' ? t('Броня упала с 4 до 0. Все 3 очка здоровья уцелели. Вернитесь и повторите без брони.', 'Armor fell from 4 to 0. All 3 health points remain. Go back and repeat without armor.')
        : example ? t('Без брони одного удара хватило. В редакторе практики можно менять здоровье и расстановку или включить лимит раундов. Рекордов здесь нет.', 'One strike was enough without armor. In Practice you can edit health and placement or set a round limit. It does not count towards records.')
          : t('Тот же удар при разной броне. В «Практике» вы сами задаёте условия. Сравните результат с бронёй и без неё.', 'Same strike, different armor. Practice lets you set up the fight. Compare the rook’s hit with and without armor.');
      if (!example) options = <>{button(t('Удар по броне', 'Strike armor'), 'strike')}{button(t('Убрать броню и ударить', 'Remove armor and strike'), 'edit')}</>;
    } else if (route === 'campaign') {
      if (!example) {
        message = t('Три боя одной армией. В первом потеряли коня, у ферзя одно очко здоровья. Добейте Регента ладьёй, чтобы разбить лагерь.', 'Three battles, one army. You lost a knight and the queen is down to 1 health. Finish the Regent with the rook to make camp.');
        options = button(t('Удар ладьёй', 'Rook strike'), 'camp');
      } else if (example === 'camp') {
        message = t('В лагере король вернёт до 4 очков, остальные выжившие до 2. Можно ещё вылечить ферзя или вернуть коня. Кого возьмёте к Шпилю?', 'Camp restores up to 4 health to the king and 2 to each survivor. Add extra healing for the queen or bring the knight back for the Spire.');
        options = <>{button(t('Вернуть коня', 'Revive knight'), 'revive')}{button(t('Вылечить ферзя', 'Heal queen'), 'heal')}</>;
      } else {
        message = example === 'heal' ? t('Второй бой. У ферзя все 6 очков здоровья. Конь выбыл. За Шпилем ждёт Архивариус.', 'Second battle. The queen has all 6 health, but the knight is gone. The Archivist awaits beyond the Spire.')
          : t('Второй бой. Конь вернулся с одним очком здоровья, у ферзя теперь 3. За Шпилем ждёт Архивариус.', 'Second battle. The knight returns with 1 health. The queen now has 3. The Archivist awaits beyond the Spire.');
      }
    } else if (route === 'builder') {
      message = example
        ? t('Осталось ' + budget + ' из 17. Расставляйте армию на первых трёх горизонталях. Пешки начинают со второй или третьей.',
          budget + ' of 17 left. Deploy on the first three ranks. Pawns start on the second or third.')
        : t('Соберите свою армию. Король бесплатный. С ладьёй за 4 останется 13 из 17. Оставите её или замените ферзём за 6?', 'Build your own army. The king is free. The rook costs 4, leaving 13 of 17. Keep it or take a queen for 6 instead?');
      if (!example) options = <>{button(t('Оставить ладью', 'Keep rook'), 'rook')}{button(t('Выбрать ферзя', 'Choose queen'), 'queen')}</>;
    } else {
      message = example === 'transfer'
        ? t('Теперь командует Б. Передача сохранила все три команды. На двоих у вас один король, берегите его.', 'B is in command. Passing kept all three commands. You share one king. Protect him together.')
        : example ? t('Король получил щит. Осталось две команды, очередь Б. В чётных раундах начинает Б.', 'The king gained a shield. Two commands left, B to act. B leads in even rounds.')
          : t('Два командира делят армию. В первом раунде очередь А, Б, А. Король под началом А. Защитите его или передайте команду напарнику.', 'Two players split the army. Round one goes A, B, A. Player A controls the king. Guard him or pass the command to B.');
      if (!example) options = <>{button(t('Защитить короля', 'Guard king'), 'guard')}{button(t('Передать команду', 'Pass command'), 'transfer')}</>;
    }
    options = <>{options ?? <button type="button" className="primary-button" onClick={() => start(route)}>{t('К настройке игры', 'Set up game')}</button>}{allModes}</>;
  } else if (compare) {
    message = index === 0 ? t('Оставили короля на месте. Тень сняла 3 очка, луч ещё 2. Осталось 15 из 20. Вернитесь и сохраните все пять.', 'Standing still cost 3 health to the shadow and 2 to the ray. Only 15 of 20 left. Go back and save all five.')
      : index === 4 ? t('Два удара по одному очку. Без щита пешка погибла. Вернитесь и дайте ей защиту.', 'Two hits for 1 each. Without a shield the pawn fell. Go back and give it cover.')
        : t('Без обета луч снял 2 очка здоровья короля. Вернитесь и испытайте карту.', 'Without the vow the ray took 2 health from the king. Go back and try the card.');
  } else if (stuck) {
    message = game.boss.hp === 1
      ? t('Конь нанёс 2 урона и ещё 1 за передышку. Смотритель выжил. Найдите фигуру, которая бьёт сильнее.', 'The knight dealt 2 plus 1 during recovery. The Warden survived. Look for a stronger attacker.')
      : t('Ладья бьёт только по прямой. С этой клетки до босса она не достаёт. Найдите другую фигуру.', 'The rook only strikes along ranks and files. It cannot reach the boss from here. Pick another piece.');
    options = <button type="button" onClick={() => advance(wardenFrame(index))}>{t('Другой выбор', 'Try again')}</button>;
  } else if (done) {
    if (index === 3 && !fire) message = t('Пешка погибла, зато луч остановился. У короля все 20 очков. Сравним с огнём на тех же полях.', 'The pawn fell but stopped the ray. The king still has all 20 health. Try fire on the same board.');
    const finish = canReturn ? t('Вернуться к партии', 'Return to game') : t('К выбору игры', 'Choose game');
    options = <>{last && allModes}
      <button type="button" className="primary-button" onClick={next}>
        {last ? finish : index === 3 && !fire ? c.compareFire : c.nextLesson}
      </button></>;
  } else {
    if (!moves.length && !frame.selectedCard && [0, 4, 5].includes(index)) {
      const label = index === 0 ? t('А если остаться?', 'What if I stay?')
        : index === 4 ? t('Без щита', 'Without a shield') : t('Без карты', 'Without the card');
      options = <>{index === 0 && allModes}
        <button type="button" onClick={() => advance({ ...wardenFrame(index), compare: true })}>{label}</button></>;
    }
    if (frame.pendingAttack.length) message = t('Удар выбран. Коснитесь точки, куда конь отскочит с цели. Команда сработает целиком.', 'Target locked. Tap a dot to land after the strike. Both jumps use one command.');
    else if (frame.miss) {
      message = index === 0 ? t('Под ударом и линия e, и диагонали тени. Сначала выберите короля, затем точку вне обеих угроз.', 'Avoid the e-file and the shadow’s diagonals. Select the king first, then a dot outside both threats.')
        : index === 1 && moves.length === 1 ? t(`Ферзь бьёт на ${UNIT_STRIKES.Q.range} клетки по свободной прямой или диагонали. Отсюда он достаёт до Смотрителя. Выберите «Удар».`, `The queen can strike up to ${UNIT_STRIKES.Q.range} squares along a clear rank, file or diagonal. The Warden is in range. Choose Strike.`)
          : t('Здесь это не сработает. ', 'That won’t work here. ') + message;
    } else if (frame.selectedCard) {
      message = frame.cardTargets.length ? t('Король выбран. Нажмите «Применить». Вы потратите 5 очков фокуса и сохраните все три команды.', 'King selected. Choose Apply to spend 5 focus and keep all three commands.')
        : t('За раунд можно сыграть одну карту. Коснитесь короля, чтобы защитить его от двух ответов босса.', 'You can play one card per round. Tap the king to protect him through the next two boss responses.');
    } else if (last && !moves.length) {
      if (frame.hint) message = t('Проведите пешку на последнюю горизонталь. Выберите фигуру, которая бьёт по диагонали на 3 урона по цели без брони.', 'Promote the pawn. Look for a piece that deals 3 damage diagonally against an unarmored target.');
      else options = <button type="button" onClick={() => advance({ ...frame, hint: true })}>{t('Подсказка', 'Hint')}</button>;
    }
  }

  return <section className="tutorial-banner">
    <div className="warden-message" role="status" aria-atomic="true">
      <h3>{!route && <small>{index + 1}/{LESSONS.length} · </small>}{title}</h3>
      <p>{message}</p>
    </div>
    {options && <div className="warden-options">{options}</div>}
    {navigation}
  </section>;
}
