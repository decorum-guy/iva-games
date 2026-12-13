import '@fontsource-variable/manrope';
import './styles.css';
import { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { LanguageContext } from './ui';
import { CatalogueFrame, ChessCollection } from './Catalogue';

type Language = 'ru' | 'en';

function readLanguage(): Language {
  try { return localStorage.getItem('iva.portal.language') === 'en' ? 'en' : 'ru'; }
  catch { return 'ru'; }
}

function ChessHome() {
  const [lang, setLang] = useState<Language>(readLanguage);
  const t = (ru: string, en: string) => lang === 'ru' ? ru : en;

  useEffect(() => {
    document.documentElement.lang = lang;
    document.title = t('Шахматы — Iva Games', 'Chess — Iva Games');
    try { localStorage.setItem('iva.portal.language', lang); } catch { /* The page still works without storage. */ }
  }, [lang]);

  return <LanguageContext.Provider value={{ lang, t, setLanguage: setLang }}>
    <CatalogueFrame page="chess" user={null} portalOrigin={import.meta.env.VITE_IVA_LOCAL_PAIR === "yes" ? "http://127.0.0.1:46521" : "https://iva-games.pro"}>
      <div className="library-page">
        <div className="library-heading"><h1>{t('Шахматы', 'Chess')}</h1></div>
        <ChessCollection standalone />
      </div>
    </CatalogueFrame>
  </LanguageContext.Provider>;
}

// Existing REMORSE invitation/resume links used the root URL with a fragment.
// Fragments never reach the server, so move them without exposing the invite.
const oldRoom = new URLSearchParams(window.location.hash.slice(1)).get('room');
if (oldRoom && /^[A-Za-z0-9_-]{8,100}$/.test(oldRoom)) {
  window.location.replace(`/remorse/${window.location.search}${window.location.hash}`);
} else {
  createRoot(document.getElementById('root')!).render(<ChessHome />);
}
