/**
 * Vetted lesson renderer (spec §7: body_md is a stored-XSS surface).
 * Builds React elements from a deliberately small markdown subset —
 * paragraphs, `- ` / `1. ` lists, **bold**, *emphasis*, `code`. Raw HTML is
 * never interpreted: it renders as the literal text it is.
 */
import type { ReactNode } from 'react';

function inline(text: string, keyBase: string): ReactNode[] {
  const out: ReactNode[] = [];
  const re = /(\*\*[^*]+\*\*|\*[^*\s][^*]*\*|`[^`]+`)/g;
  let last = 0;
  let n = 0;
  for (const m of text.matchAll(re)) {
    const at = m.index ?? 0;
    if (at > last) out.push(text.slice(last, at));
    const tok = m[0];
    const key = `${keyBase}-${n++}`;
    if (tok.startsWith('**')) out.push(<strong key={key} className="font-semibold text-ink">{tok.slice(2, -2)}</strong>);
    else if (tok.startsWith('`')) out.push(<code key={key} className="font-mono text-[0.9em]">{tok.slice(1, -1)}</code>);
    else out.push(<em key={key}>{tok.slice(1, -1)}</em>);
    last = at + tok.length;
  }
  if (last < text.length) out.push(text.slice(last));
  return out;
}

export function SafeMarkdown({ source, className = '' }: { source: string; className?: string }) {
  const blocks = source.trim().split(/\n{2,}/);
  return (
    <div className={`space-y-4 ${className}`}>
      {blocks.map((block, bi) => {
        const lines = block.split('\n').map((l) => l.trim()).filter(Boolean);
        if (lines.length && lines.every((l) => /^[-*]\s+/.test(l))) {
          return (
            <ul key={bi} className="list-disc space-y-1 pl-5">
              {lines.map((l, li) => <li key={li}>{inline(l.replace(/^[-*]\s+/, ''), `${bi}-${li}`)}</li>)}
            </ul>
          );
        }
        if (lines.length && lines.every((l) => /^\d+\.\s+/.test(l))) {
          return (
            <ol key={bi} className="list-decimal space-y-1 pl-5">
              {lines.map((l, li) => <li key={li}>{inline(l.replace(/^\d+\.\s+/, ''), `${bi}-${li}`)}</li>)}
            </ol>
          );
        }
        return <p key={bi}>{inline(lines.join(' '), String(bi))}</p>;
      })}
    </div>
  );
}
