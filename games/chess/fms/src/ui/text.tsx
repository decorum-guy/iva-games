import { Bishop, Knight, Pawn, Rook, Queen, King, name } from '@chess-2/engine-sdk/geometry'
import type { L10n } from '@iva-games/chess-table/controls'
import type { End, Entry, Profile } from '../core/rules'

const names = {
  [Pawn]: ['Пешка', 'Pawn'], [Knight]: ['Конь', 'Knight'], [Bishop]: ['Слон', 'Bishop'],
  [Rook]: ['Ладья', 'Rook'], [Queen]: ['Ферзь','Queen'], [King]: ['Король', 'King'],
} as const
export function pieceName(piece: number, t: L10n) {
  const [ru,en] = names[Math.abs(piece) as keyof typeof names]
  return t(ru,en)
}
export const matchProfiles = [
  { id: 'standard', label: ['Квартальный план', 'Quarterly quota'], description: [
    'Пешке нужны разрешение слона и открытая линия до ладьи. Обмен и живая очередь действуют.',
    'A pawn needs a bishop’s permit and an open line to a rook. Swaps and the waiting list are active.'] },
  { id: 'sponsor', label: ['Поручительство', 'Sponsorship'], description: [
    'Дополнительно можно оформить пешку через другую пешку с разрешением, которая защищает ее по диагонали. Ладья в этом случае не нужна.',
    'An extra route to a job. A permitted pawn can sponsor a pawn it protects diagonally, even without a rook.'] },
] as const satisfies readonly {
  id: Profile; label: readonly [string,string]; description: readonly [string,string]
}[]
export function endText(end: End, t: L10n) {
  switch (end.reason) {
    case 'mate': return t('Мат. Начальник управления освобожден от должности.', 'Checkmate. The director has been relieved of duty.')
    case 'plan': return t('Оба договора подписаны. Квартальная премия начислена!', 'Both contracts signed. Quarterly bonus approved!')
    case 'stalemate': return t('Пат. Нет законных ходов.', 'Stalemate. No legal moves.')
    case 'material': return t('Недостаточно фигур для победы.', 'Insufficient material to win.')
    case 'repetition': return t('Одна и та же позиция повторилась трижды.', 'The same position occurred three times.')
    case 'quiet': return t('По 50 ходов без взятия и хода пешкой.', 'Fifty moves each without a capture or pawn move.')
    case 'agreement': return t('Ничья по соглашению.', 'Draw by agreement.')
    case 'resign': return t('Соперник подал заявление об отставке.', 'Your opponent has tendered their resignation.')
  }
}
export function eventText(e: Entry, t: L10n) {
  return [
    e.transfer === 'swap' ? t('Обмен местами', 'Swap') : e.transfer ? t('Переезд', 'Transfer') : '',
    Math.abs(e.captured) === Pawn ? t('Депортация пешки','Pawn deported') : '',
    e.issued ? t('Разрешение выдано', 'Permit issued') : '',
    e.instant ? t('Без очереди', 'Priority hire') : '',
    ...e.signed.map(at => t('Договор на ', 'Hired on ') + name(at)),
    ...e.blocked.map(at => t('Прием прерван на ', 'Filing stopped on ') + name(at)),
    ...e.filed.map(at => t('Заявление на ', 'Filed on ') + name(at)),
  ].filter(Boolean).join(' · ')
}

export function RuleBook({ t }: {t: L10n}) {
  return <section className="fms-book">
    <h3>{t('Как выиграть','How to win')}</h3>
    <p>{t('Поставьте мат или устройте на работу двух разных пешек. У белых стройка c5 и завод f5, у черных стройка f4 и завод c4. Светлые таблички обозначают вакансии белых, темные — черных.',
      'Checkmate or get two different pawns hired. White has a building site on c5 and a factory on f5. Black has a site on f4 and a factory on c4. The light and dark plates show who can fill each job.')}</p>
    <h3>{t('От пешки до сотрудника','From pawn to employee')}</h3>
    <ol>
      <li>{t('Сходите пешкой под защиту своего слона. На свободной диагонали слон выдаст ей разрешение и один переезд ↔. Если к пешке подошел сам слон, печати пока нет.',
        'Move a pawn to a square guarded by your bishop. A clear diagonal gives it a permit and one transfer ↔. Moving the bishop to guard a stationary pawn does not issue a permit.')}</li>
      <li>{t('Приведите ее на свою вакансию. С разрешением можно один раз шагнуть влево или вправо на соседнее пустое поле либо поменяться с соседним своим конем или слоном по горизонтали. Нажмите сначала пешку. Оба варианта тратят один и тот же переезд.',
        'Reach your job square. Once per permitted pawn, step sideways one square into empty space or swap with your own knight or bishop immediately left or right. Select the pawn first. Both choices use the same transfer.')}</li>
      <li>{t('Откройте своей ладье прямую линию к пешке. В конце вашего хода заявление подается само. Счет пока прежний.',
        'Give your rook a clear line along a rank or file to that pawn. The application is filed automatically at the end of your turn. No point yet.')}</li>
      <li>{t('Дождитесь ответа. Если к началу вашего хода пешка на месте и ее видит хотя бы одна ваша ладья, договор подписан. Теперь даже потеря пешки не отнимет очко. На второй вакансии нужна другая пешка.',
        'Wait for one reply. If your pawn is still there and any friendly rook sees it at the start of your turn, the contract is signed. Losing the pawn later costs no points. Fill the second job with a different pawn.')}</li>
    </ol>
    <details open><summary>{t('Пример на доске', 'Worked example')}</summary>
      <p>{t('Слон c3, ладья f1 и пешка e4. Сыграйте e4–e5. Через пустое d4 слон видит пешку и дает разрешение. После ответа переведите ее с e5 на f5. Если f2, f3 и f4 свободны, ладья принимает заявление.',
        'Bishop c3, rook f1, pawn e4. Play e4–e5. Through the empty d4 square your bishop sees the pawn and issues a permit. After a reply, transfer e5–f5. If f2, f3 and f4 are clear, the rook files the application.')}</p>
      <p>{t('Конь соперника встал на f4? Окно закрылось. Уберите коня или откройте линию второй ладье и снова переждите один ответ.',
        'Did an enemy knight step onto f4? The office is closed. Remove the knight or open a line from another rook and wait through a fresh reply.')}</p>
    </details>
    <details><summary>{t('Почему опасно брать заявителя?', 'Why is taking an applicant risky?')}</summary>
      <p>{t('Живая очередь действует ровно один ответ. Если соперник взял пешку с поданным заявлением, сразу заберите его фигуру другой пешкой, у которой уже есть разрешение. Под защитой своей ладьи она получит договор мгновенно.',
        'The waiting list lasts for one reply. If your applicant is taken, immediately recapture on that job square with another pawn that already has a permit. With rook support it is hired instantly.')}</p>
      <p>{t('Например, черные взяли вашу пешку на f5. Заберите их фигуру пешкой e4 с печатью. Проверьте, что ладья f1 видит f5. Если печать появилась только при взятии, придется ждать обычный ответ.',
        'For example, Black takes your applicant on f5. Recapture with a permitted pawn on e4. Make sure your f1 rook sees f5. A permit first issued during this capture requires the normal wait.')}</p>
    </details>
    <details><summary>{t('Дополнительный режим «Поручительство»', 'Optional sponsorship mode')}</summary>
      <p>{t('Включается до партии в «Правилах партии». У пешки на вакансии есть второй путь. Если ее защищает другая ваша еще не трудоустроенная пешка с разрешением, она может поручиться за нее. Тогда достаточно одной печати у задней пешки. Ладья не нужна.',
        'Select this under Game rules before starting. An unhired friendly pawn with a permit can sponsor the pawn it protects on a job square. Only the rear pawn needs a permit. No rook is required for this route.')}</p>
      <p>{t('Пример — b4 с разрешением защищает c5. Чтобы сорвать заявку, соперник может взять b4. Если он берет заявителя на c5, пешка b4 сразу отвечает взятием и получает договор даже без ладьи.',
        'Example — b4 has a permit and protects c5. Taking b4 may stop the application. Taking the c5 applicant lets b4 recapture immediately and get hired even without a rook.')}</p>
    </details>
    <details><summary>{t('Что означают отметки?', 'Reading the stamps')}</summary>
      <p>{t('↔ Разрешение с переездом. ✓ Разрешение осталось, переезд использован. … Ожидается ответ. ★ Договор подписан. При выборе пешки видно, может ли она еще переехать.',
        '↔ Permit with transfer available. ✓ Permit with transfer used. … Awaiting a reply. ★ Hired. Select a pawn to check its remaining transfer.')}</p>
    </details>
    <details><summary>{t('Шах, превращение и ничья', 'Check, promotion and draws')}</summary>
      <p>{t('Обычные взятия, рокировка, взятие на проходе и превращение действуют. Боковым ходом пешка не бьет. Ни один ход не может оставить своего короля под шахом. При превращении выберите ферзя, ладью, слона или коня. Документы пешки уходят в архив.',
        'Standard captures, castling, en passant and promotion apply. A sideways step cannot capture. Never leave your king in check. Promotion to a queen, rook, bishop or knight retires the pawn’s documents.')}</p>
      <p>{t('Сначала проверяется мат, затем договор из очереди, затем ожидающие заявления. Обычный шах не отменяет договор. Ничья при пате, недостатке материала, третьем повторении с теми же правами и документами, по соглашению или после 50 ходов каждой стороны без взятия и без хода пешкой.',
        'Checkmate comes first, then an instant hire, then pending applications. Check alone does not stop a hire. Draws follow stalemate, insufficient material, threefold repetition with identical rights and paperwork, agreement or 50 moves per side without a pawn move or capture.')}</p>
    </details>
  </section>
}
