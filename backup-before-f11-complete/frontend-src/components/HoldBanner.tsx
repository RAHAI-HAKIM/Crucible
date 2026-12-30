import type { ReactNode } from 'react';
import { Icon } from '@/design-system';

export interface HoldFact {
  label: ReactNode;
  value: ReactNode;
}

/** The loudest element in the product: a lot on hold (.holdhero). More prominent than any ordinary status (§7.2). */
export function HoldBanner({ word, sub, lotCode, detail, released, facts }: { word: string; sub: ReactNode; lotCode: string; detail: ReactNode; released?: boolean; facts?: HoldFact[] }) {
  return (
    <div className="holdhero" role="status" style={released ? { opacity: 0.55, filter: 'grayscale(.6)' } : undefined}>
      <div className="hh-top">
        <Icon name={released ? 'unlock' : 'hold'} />
        <div>
          <div className="hh-word">{word}</div>
          <div style={{ marginTop: 6, fontWeight: 600, opacity: 0.9 }}>{sub}</div>
        </div>
        <div style={{ textAlign: 'end' }}>
          <div className="hh-id">{lotCode}</div>
          <div style={{ opacity: 0.85, fontSize: 13 }}>{detail}</div>
        </div>
      </div>
      {facts && facts.length > 0 && (
        <div className="hh-b">
          {facts.map((f, i) => (
            <div key={i}>
              <span className="lbl">{f.label}</span>
              <b>{f.value}</b>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
