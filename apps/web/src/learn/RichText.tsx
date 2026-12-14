import type { ReactNode } from 'react';

/**
 * The glossary's tiny markup: 2^256, 2^-256 and g^{ab} become superscripts. Everything else is plain text, so content
 * files stay readable and need no HTML.
 */
const SUPERSCRIPT = /\^(\{[^}]*\}|[-\u2212]?[0-9A-Za-z]+)/g;

export function RichText({ text }: { text: string }) {
  const parts: ReactNode[] = [];
  let last = 0;
  for (const match of text.matchAll(SUPERSCRIPT)) {
    const at = match.index ?? 0;
    if (at > last) parts.push(text.slice(last, at));
    const raw = match[1]!;
    const body = raw.startsWith('{') ? raw.slice(1, -1) : raw.replace(/^-/, '\u2212');
    parts.push(<sup key={at}>{body}</sup>);
    last = at + match[0].length;
  }
  if (last < text.length) parts.push(text.slice(last));
  return <>{parts}</>;
}