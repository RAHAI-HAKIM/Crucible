import type { CSSProperties, ReactNode } from 'react';

const ARABIC = /[؀-ۿݐ-ݿࢠ-ࣿ]/;
/** a word that reads left to right: Latin letters or digits (codes, references, French or English titles) */
const LTR_WORD = /[A-Za-z0-9À-ɏ]/;

/**
 * Letter-by-letter entrance for short headings only (page titles, dashboard title, confirmations).
 * Screen readers get the plain text once; the animated glyphs are aria-hidden. Words never break
 * mid-word, and Arabic (cursive) animates word by word so letters stay joined. With reduced motion
 * the text is shown immediately (see `.split` in the motion layer).
 *
 * Each glyph is its own inline box, and inline boxes follow the page direction. So consecutive left-to-right
 * words (with the punctuation between them) are grouped in one `dir="ltr"` span: on an RTL page their letters
 * and their word order stay left to right, while the run keeps its place in the Arabic sentence. On an LTR page
 * the span changes nothing.
 */
export function SplitText({ text, delay = 0 }: { text: string; delay?: number }) {
  const words = text.split(/(\s+)/);
  const glyphs = text.replace(/\s+/g, '').length || 1;
  // keep the whole title under ~0.75 s regardless of length
  const step = Math.max(6, Math.min(14, Math.round(300 / glyphs)));
  let i = 0;
  const word = (w: string, wi: number): ReactNode => {
    if (/^\s+$/.test(w)) return ' ';
    if (ARABIC.test(w)) {
      const el = <span key={wi} className="split-w"><span className="split-c" style={{ '--i': i } as CSSProperties}>{w}</span></span>;
      i += Math.max(1, Math.round(w.length / 2));
      return el;
    }
    return (
      <span key={wi} className="split-w">
        {Array.from(w).map((ch, ci) => <span key={ci} className="split-c" style={{ '--i': i++ } as CSSProperties}>{ch}</span>)}
      </span>
    );
  };
  // group runs: a left-to-right word starts or continues a run; neutral tokens (·, —, :) and spaces join it only
  // when another left-to-right word follows before any Arabic word
  const kind = (w: string) => (/^\s*$/.test(w) ? 'space' : ARABIC.test(w) ? 'ar' : LTR_WORD.test(w) ? 'ltr' : 'neutral');
  const out: ReactNode[] = [];
  let k = 0;
  while (k < words.length) {
    if (kind(words[k]!) !== 'ltr') {
      out.push(word(words[k]!, k));
      k++;
      continue;
    }
    let end = k; // last left-to-right word of the run
    for (let j = k + 1; j < words.length; j++) {
      const kj = kind(words[j]!);
      if (kj === 'ar') break;
      if (kj === 'ltr') end = j;
    }
    const run: ReactNode[] = [];
    for (let j = k; j <= end; j++) run.push(word(words[j]!, j));
    out.push(<span key={`r${k}`} className="split-r" dir="ltr">{run}</span>);
    k = end + 1;
  }
  return (
    <>
      <span className="visually-hidden">{text}</span>
      <span className="split" aria-hidden style={{ '--step': `${step}ms`, '--d0': `${delay}ms` } as CSSProperties}>
        {out}
      </span>
    </>
  );
}
