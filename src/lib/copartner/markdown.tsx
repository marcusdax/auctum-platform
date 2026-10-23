/**
 * Markdown for Copartner answers — headings, paragraphs, bullet and numbered lists (one level of
 * nesting), GFM tables, fenced code, block quotes, rules, **bold**, *emphasis*, `code` and links.
 * Built as React elements: raw HTML is never interpreted (it shows as text), and links are only
 * followed when they are http(s), mailto, or an in-app path.
 */
import type { ReactNode } from "react";
import { Link } from "react-router-dom";

const SAFE_URL = /^(https?:\/\/|mailto:|\/(?!\/))/i;

function inline(text: string, key: string): ReactNode[] {
  const out: ReactNode[] = [];
  const re = /(\[[^\]]+\]\([^)\s]+\)|\*\*[^*]+\*\*|__[^_]+__|\*[^*\s][^*]*\*|`[^`]+`|https?:\/\/[^\s<>)]+)/g;
  let last = 0;
  let n = 0;
  for (const m of text.matchAll(re)) {
    const at = m.index ?? 0;
    if (at > last) out.push(text.slice(last, at));
    const tok = m[0];
    const k = `${key}-${n++}`;
    if (tok.startsWith("[")) {
      const label = tok.slice(1, tok.indexOf("]("));
      const href = tok.slice(tok.indexOf("](") + 2, -1);
      if (!SAFE_URL.test(href)) out.push(label);
      else if (href.startsWith("/")) out.push(<Link key={k} to={href} className="underline">{label}</Link>);
      else out.push(<a key={k} href={href} target="_blank" rel="noopener noreferrer" className="underline">{label}</a>);
    } else if (tok.startsWith("http")) {
      out.push(<a key={k} href={tok} target="_blank" rel="noopener noreferrer" className="break-all underline">{tok}</a>);
    } else if (tok.startsWith("**") || tok.startsWith("__")) out.push(<strong key={k} className="font-semibold">{inline(tok.slice(2, -2), k)}</strong>);
    else if (tok.startsWith("`")) out.push(<code key={k} className="rounded-sm bg-[var(--parchment-deep)] px-1 font-mono text-[0.88em]">{tok.slice(1, -1)}</code>);
    else out.push(<em key={k}>{inline(tok.slice(1, -1), k)}</em>);
    last = at + tok.length;
  }
  if (last < text.length) out.push(text.slice(last));
  return out;
}

const isTableRow = (l: string) => /^\s*\|.*\|\s*$/.test(l);
const isSep = (l: string) => /^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)*\|?\s*$/.test(l);
const cells = (l: string) => l.trim().replace(/^\||\|$/g, "").split("|").map((c) => c.trim());
const bullet = /^(\s*)([-*+]|\d+[.)])\s+(.*)$/;

export function CopartnerMarkdown({ source, className = "" }: { source: string; className?: string }) {
  const lines = source.replace(/\r\n/g, "\n").split("\n");
  const out: ReactNode[] = [];
  let i = 0;
  let k = 0;
  while (i < lines.length) {
    const line = lines[i];
    const key = `b${k++}`;
    if (!line.trim()) {
      i++;
      continue;
    }
    // fenced code
    const fence = line.match(/^\s*```(\w*)/);
    if (fence) {
      const body: string[] = [];
      i++;
      while (i < lines.length && !/^\s*```/.test(lines[i])) body.push(lines[i++]);
      i++;
      out.push(<pre tabIndex={0} key={key} className="overflow-x-auto border border-[var(--hairline)] bg-[var(--parchment-deep)] p-3 font-mono text-[12px] leading-relaxed"><code>{body.join("\n")}</code></pre>);
      continue;
    }
    // heading
    const h = line.match(/^(#{1,4})\s+(.*)$/);
    if (h) {
      const level = h[1].length;
      const cls = level === 1 ? "font-display text-2xl" : level === 2 ? "font-display text-xl" : level === 3 ? "font-mono text-[12px] font-semibold uppercase tracking-[0.14em]" : "font-semibold";
      out.push(<p key={key} role="heading" aria-level={level} className={`${cls} mt-2 text-ink`}>{inline(h[2], key)}</p>);
      i++;
      continue;
    }
    // rule
    if (/^\s*(-{3,}|\*{3,}|_{3,})\s*$/.test(line)) {
      out.push(<hr key={key} className="border-[var(--hairline)]" />);
      i++;
      continue;
    }
    // table
    if (isTableRow(line) && i + 1 < lines.length && isSep(lines[i + 1])) {
      const head = cells(line);
      i += 2;
      const rows: string[][] = [];
      while (i < lines.length && isTableRow(lines[i])) rows.push(cells(lines[i++]));
      out.push(
        <div tabIndex={0} key={key} className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-[13px]">
            <thead>
              <tr>{head.map((c, ci) => <th key={ci} className="border-b border-[var(--hairline)] px-2 py-1.5 font-mono text-[10px] font-semibold uppercase tracking-[0.1em] text-slate">{inline(c, `${key}h${ci}`)}</th>)}</tr>
            </thead>
            <tbody>
              {rows.map((r, ri) => (
                <tr key={ri} className="border-b border-[var(--hairline)] align-top">
                  {head.map((_, ci) => <td key={ci} className="px-2 py-1.5">{inline(r[ci] ?? "", `${key}r${ri}c${ci}`)}</td>)}
                </tr>
              ))}
            </tbody>
          </table>
        </div>,
      );
      continue;
    }
    // block quote
    if (/^\s*>/.test(line)) {
      const body: string[] = [];
      while (i < lines.length && /^\s*>/.test(lines[i])) body.push(lines[i++].replace(/^\s*>\s?/, ""));
      out.push(<blockquote key={key} className="border-l-2 border-[var(--hairline)] pl-3 text-slate">{inline(body.join(" "), key)}</blockquote>);
      continue;
    }
    // lists (one nesting level by indentation)
    if (bullet.test(line)) {
      const items: { text: string; ordered: boolean; sub: { text: string; ordered: boolean }[] }[] = [];
      const ordered = /^\s*\d/.test(line);
      while (i < lines.length && (bullet.test(lines[i]) || (/^\s{2,}\S/.test(lines[i]) && items.length))) {
        const m = lines[i].match(bullet);
        if (m && m[1].length >= 2 && items.length) items[items.length - 1].sub.push({ text: m[3], ordered: /\d/.test(m[2]) });
        else if (m) items.push({ text: m[3], ordered: /\d/.test(m[2]), sub: [] });
        else items[items.length - 1].text += ` ${lines[i].trim()}`;
        i++;
      }
      const Tag = ordered ? "ol" : "ul";
      out.push(
        <Tag key={key} className={`${ordered ? "list-decimal" : "list-disc"} space-y-1 pl-5`}>
          {items.map((it, ii) => (
            <li key={ii}>
              {inline(it.text, `${key}-${ii}`)}
              {it.sub.length > 0 && (
                <ul className="mt-1 list-[circle] space-y-0.5 pl-5">
                  {it.sub.map((sb, si) => <li key={si}>{inline(sb.text, `${key}-${ii}-${si}`)}</li>)}
                </ul>
              )}
            </li>
          ))}
        </Tag>,
      );
      continue;
    }
    // paragraph
    const para: string[] = [];
    while (i < lines.length && lines[i].trim() && !/^(#{1,4})\s/.test(lines[i]) && !bullet.test(lines[i]) && !/^\s*```/.test(lines[i]) && !/^\s*>/.test(lines[i]) && !(isTableRow(lines[i]) && isSep(lines[i + 1] ?? ""))) {
      para.push(lines[i++].trim());
    }
    out.push(<p key={key}>{para.flatMap((l, li) => (li ? [<br key={`${key}br${li}`} />, ...inline(l, `${key}-${li}`)] : inline(l, `${key}-${li}`)))}</p>);
  }
  return <div className={`space-y-3 leading-relaxed ${className}`}>{out}</div>;
}
