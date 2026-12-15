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
    'Для договора нужны печать слона и открытая линия до ладьи.',
    'A contract requires a bishop’s permit and an open line to a rook.'] },
  { id: 'sponsor', label: ['Поручительство', 'Sponsorship'], description: [
    'Можно обойтись без ладьи. За пешку на вакансии поручится свободная пешка с печатью, которая ее защищает.',
    'You can file without a rook. An unhired pawn with a permit can sponsor a pawn it protects on a job square.'] },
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
    e.instant && e.signed.includes(e.move.to) ? t('Живая очередь', 'Waiting list') : '',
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
      <li>{t('Пешка должна сама прийти под защиту слона. Инспектор видит по диагонали и выдаёт пешке разрешение и один талон на переезд ↔. Если подошёл слон, печати не будет.',
        'Move a pawn onto a diagonal guarded by your bishop. The bishop issues a permit and one transfer ticket ↔. Moving the bishop to guard a stationary pawn earns nothing.')}</li>
      <li>{t('Отправьте пешку к вакансии. За талон можно шагнуть вбок на пустую клетку или поменяться местами со своим конём или слоном сразу слева или справа. Сначала выберите пешку. Талон уйдёт, печать останется.',
        'Head for an open job. Spend the ticket to step sideways onto an empty square or swap with a friendly knight or bishop immediately to the left or right. Select the pawn first. It keeps its permit either way.')}</li>
      <li>{t('На предприятии откройте прямую от пешки до своей ладьи. Ладья — окно МФЦ. В конце хода она принимает заявление пешки. Счёт пока прежний.',
        'Once your pawn reaches the job, give your rook a clear line to it along a rank or file. The rook accepts the pawn’s application at the end of your turn. No point yet.')}</li>
      <li>{t('Дождитесь ответа. Если к началу вашего хода пешка на месте и ее видит хотя бы одна ваша ладья, договор подписан. Теперь даже потеря пешки не отнимет очко. На второй вакансии нужна другая пешка.',
        'Wait for one reply. If your pawn is still there and any friendly rook sees it at the start of your turn, the contract is signed. Losing the pawn later costs no points. Fill the second job with a different pawn.')}</li>
    </ol>
    <details open><summary>{t('Пример на доске', 'Worked example')}</summary>
      <p>{t('Сыграйте e4–e5. Через пустое d4 слон c3 видит пешку и выдаёт ей разрешение. После ответа потратьте талон на e5–f5. Если f2, f3 и f4 свободны, ладья f1 принимает заявление.',
        'Play e4–e5. With d4 empty, your c3 bishop sees the pawn and issues a permit. After the reply, spend the ticket on e5–f5. If f2, f3 and f4 are clear, the f1 rook accepts the application.')}</p>
      <p>{t('Конь соперника встал на f4? Окно закрылось. Уберите коня или откройте линию второй ладье и снова переждите один ответ.',
        'Did an enemy knight step onto f4? The office is closed. Remove the knight or open a line from another rook and wait through a fresh reply.')}</p>
    </details>
    <details><summary>{t('Почему опасно брать заявителя?', 'Why is taking an applicant risky?')}</summary>
      <p>{t('Если заявителя взяли, место в живой очереди держат один ход. Сразу возьмите обидчика на том же поле другой пешкой, у которой уже есть разрешение, но ещё нет работы. В «Квартальном плане» после взятия ладья должна видеть вашу пешку. Тогда договор подпишут сразу.',
        'If your applicant is taken, the job is held for one reply. Recapture on that square with another unhired pawn that already had a permit. In Quarterly quota, a friendly rook must see the square. The pawn is hired immediately.')}</p>
      <p>{t('Например, черные взяли вашу пешку на f5. Заберите их фигуру пешкой e4 с печатью. Проверьте, что ладья f1 видит f5. Если печать появилась только при взятии, придется ждать обычный ответ.',
        'For example, Black takes your applicant on f5. Recapture with a permitted pawn on e4. Make sure your f1 rook sees f5. A permit first issued during this capture requires the normal wait.')}</p>
    </details>
    <details><summary>{t('Дополнительный режим «Поручительство»', 'Optional sponsorship mode')}</summary>
      <p>{t('Выберите «Поручительство» в «Новой партии» или «С другом». По-прежнему можно подать заявление через ладью. Можно и без неё, если пешку на вакансии по диагонали защищает своя свободная пешка с печатью. Поручитель заменяет печать и ладью, но не даёт заявителю талон.',
        'Choose Sponsorship in New game or With a friend. You can still file through a rook. Or let an unhired pawn with a permit sponsor the pawn it guards diagonally on a job square. The applicant needs neither a permit nor a rook and gets no ticket from the sponsor.')}</p>
      <p>{t('Ладья не нужна и для живой очереди. Например, b4 с печатью защищает c5. Взятие поручителя на b4 может сорвать заявление. Если взяли заявителя на c5, пешка b4 может тут же ответить взятием и получить договор.',
        'The waiting list also works without a rook. Suppose b4 has a permit and guards c5. Taking the sponsor on b4 may stop the application. Taking the c5 applicant lets b4 recapture immediately and get hired.')}</p>
    </details>
    <details><summary>{t('Что означают отметки?', 'Reading the stamps')}</summary>
      <p>{t('↔ Есть разрешение и талон на переезд. ✓ Разрешение осталось, талон потрачен. … Заявление ждёт ответа. ★ Договор подписан.',
        '↔ Permit and ticket. ✓ Permit kept, ticket spent. … Application awaiting a reply. ★ Contract signed.')}</p>
    </details>
    <details><summary>{t('Шах, превращение и ничья', 'Check, promotion and draws')}</summary>
      <p>{t('Обычные взятия, рокировка, взятие на проходе и превращение действуют. Боковым ходом пешка не бьет. Ни один ход не может оставить своего короля под шахом. При превращении выберите ферзя, ладью, слона или коня. Документы пешки уходят в архив.',
        'Standard captures, castling, en passant and promotion apply. A sideways step cannot capture. Never leave your king in check. Promotion to a queen, rook, bishop or knight retires the pawn’s documents.')}</p>
      <p>{t('Сначала проверяется мат, затем договор из очереди, затем ожидающие заявления. Обычный шах не отменяет договор. Ничья при пате, недостатке материала, третьем повторении с теми же правами и документами, по соглашению или после 50 ходов каждой стороны без взятия и без хода пешкой.',
        'Checkmate comes first, then an instant hire, then pending applications. Check alone does not stop a hire. Draws follow stalemate, insufficient material, threefold repetition with identical rights and paperwork, agreement or 50 moves per side without a pawn move or capture.')}</p>
    </details>
  </section>
}
