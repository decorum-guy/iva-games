import type { ReactNode } from 'react';
import './rules.css';

export interface RuleSection {
  title: string;
  lines: readonly string[];
}

export function RulesText({ intro, sections, children }: {
  intro: string;
  sections: readonly RuleSection[];
  children?: ReactNode;
}) {
  return <article className="iva-chess-rules">
    <p className="iva-chess-rules-intro">{intro}</p>
    {sections.map(section => <section key={section.title}>
      <h3>{section.title}</h3>
      {section.lines.map(line => <p key={line}>{line}</p>)}
    </section>)}
    {children}
  </article>;
}
