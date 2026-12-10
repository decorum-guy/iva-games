import { useId, type ReactNode } from 'react';
import './rules.css';

export interface RuleSection {
  title: string;
  lines: readonly string[];
}

export function RulesText({ language, intro, sections, children }: {
  language: 'ru' | 'en';
  intro: string;
  sections: readonly RuleSection[];
  children?: ReactNode;
}) {
  const bookId = useId();
  const jumpLabel = language === 'ru' ? 'Перейти к разделу' : 'Jump to a section';
  return <article className="iva-chess-rules">
    <p className="iva-chess-rules-intro">{intro}</p>
    {sections.length >= 4 && <select className="iva-chess-rules-jump" aria-label={jumpLabel} value="" onChange={event => {
      const heading = document.getElementById(event.currentTarget.value);
      heading?.focus({ preventScroll: true });
      heading?.scrollIntoView({ block: 'start' });
    }}>
      <option value="" disabled>{jumpLabel}</option>
      {sections.map((section, index) => <option key={section.title} value={bookId + '-' + index}>{section.title}</option>)}
    </select>}
    {sections.map((section, index) => <section key={section.title}>
      <h3 tabIndex={-1} id={bookId + '-' + index}>{section.title}</h3>
      {section.lines.map(line => <p key={line}>{line}</p>)}
    </section>)}
    {children}
  </article>;
}
