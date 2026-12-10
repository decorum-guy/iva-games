import './collection-link.css';

export function ChessCollectionLink({ lang }: { lang: 'ru' | 'en' }) {
  return <a className="chess-collection-link" href="/">
    <svg aria-hidden="true" viewBox="0 0 16 16" width="14" height="14">
      <path d="m9.5 3.5-4.5 4.5 4.5 4.5" fill="none" stroke="currentColor" strokeWidth="1.6" />
    </svg>
    {lang === 'ru' ? 'Все шахматы' : 'All chess games'}
  </a>;
}
