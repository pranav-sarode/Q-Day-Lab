import { type ReactNode, useEffect, useState } from 'react';
import { Check, ChevronRight, Copy } from 'lucide-react';

/** One of the repository's Qiskit scripts, loaded only when someone opens the code. */
export type QiskitScript = { path: string; note: string; load: () => Promise<{ default: string }> };

const KEYWORDS = new Set([
  'and', 'as', 'assert', 'break', 'class', 'continue', 'def', 'del', 'elif', 'else', 'except', 'False', 'finally', 'for',
  'from', 'global', 'if', 'import', 'in', 'is', 'lambda', 'None', 'nonlocal', 'not', 'or', 'pass', 'raise', 'return',
  'True', 'try', 'while', 'with', 'yield',
]);
const TOKEN = /("""[\s\S]*?"""|'''[\s\S]*?'''|[rbf]?"(?:[^"\\\n]|\\.)*"|[rbf]?'(?:[^'\\\n]|\\.)*'|#[^\n]*|\b\d[\d_]*(?:\.\d+)?(?:e[+-]?\d+)?\b|\b[A-Za-z_]\w*\b)/g;

/** A light Python highlighter: strings, comments, numbers, keywords, and the names after def and class. */
function highlight(code: string): ReactNode[] {
  const out: ReactNode[] = [];
  let last = 0;
  let previous = '';
  for (const match of code.matchAll(TOKEN)) {
    const token = match[0];
    const at = match.index ?? 0;
    if (at > last) out.push(code.slice(last, at));
    const first = token[0]!;
    let className = '';
    if (first === '#') className = 'text-text-3 italic';
    else if (first === '"' || first === "'" || (/^[rbf]["']/.test(token))) className = 'text-pass/90';
    else if (/^\d/.test(token)) className = 'text-quantum-2';
    else if (KEYWORDS.has(token)) className = 'text-quantum';
    else if (previous === 'def' || previous === 'class') className = 'text-lattice';
    out.push(className ? (
      <span key={at} className={className}>
        {token}
      </span>
    ) : (
      token
    ));
    if (/^\w+$/.test(token)) previous = token;
    last = at + token.length;
  }
  if (last < code.length) out.push(code.slice(last));
  return out;
}

/**
 * "Qiskit inside": the exact scripts that produced a panel's numbers and drawings, as they are in the repository,
 * behind a disclosure so they cost nothing until opened.
 */
export function QiskitSource({ files, title = 'Show the Qiskit code' }: { files: QiskitScript[]; title?: string }) {
  const [open, setOpen] = useState(false);
  const [index, setIndex] = useState(0);
  const [sources, setSources] = useState<Record<string, string>>({});
  const [failed, setFailed] = useState(false);
  const [copied, setCopied] = useState(false);
  const file = files[index]!;
  const code = sources[file.path];

  useEffect(() => {
    if (!open || code !== undefined) return;
    let live = true;
    file
      .load()
      .then((m) => live && setSources((s) => ({ ...s, [file.path]: m.default.replace(/\r\n/g, '\n') })))
      .catch(() => live && setFailed(true));
    return () => {
      live = false;
    };
  }, [open, file, code]);

  async function copy() {
    if (code === undefined) return;
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      /* The browser refused; the code is still there to select by hand. */
    }
  }

  const lines = code === undefined ? 0 : code.trimEnd().split('\n').length;
  return (
    <details className="group mt-3 border border-line bg-ink/60 text-left" onToggle={(e) => setOpen((e.currentTarget as HTMLDetailsElement).open)}>
      <summary className="hud-label flex cursor-pointer list-none items-center gap-2 px-3 py-2.5 text-quantum-2 transition-colors hover:bg-elevated/60 [&::-webkit-details-marker]:hidden">
        <ChevronRight className="size-3.5 shrink-0 transition-transform group-open:rotate-90" aria-hidden="true" />
        <span>Qiskit inside &middot; {title}</span>
        <span className="ml-auto hidden font-mono text-[10px] normal-case tracking-normal text-text-3 sm:inline">
          {files.length === 1 ? files[0]!.path : `${files.length} scripts`}
        </span>
      </summary>
      <div className="border-t border-line p-3">
        {files.length > 1 && (
          <div className="mb-3 flex flex-wrap gap-1.5" role="group" aria-label="Script">
            {files.map((f, i) => (
              <button
                key={f.path}
                type="button"
                aria-pressed={i === index}
                onClick={() => setIndex(i)}
                className="border border-line px-2.5 py-1 font-mono text-[11px] text-text-3 transition-colors hover:text-text aria-pressed:border-quantum-2/70 aria-pressed:bg-quantum-2/10 aria-pressed:text-quantum-2"
              >
                {f.path.split('/').pop()}
              </button>
            ))}
          </div>
        )}
        <div className="flex flex-wrap items-start justify-between gap-3">
          <p className="max-w-3xl text-xs leading-relaxed text-text-2">
            <span className="font-mono text-text">{file.path}</span>
            {lines > 0 && <span className="font-mono text-text-3"> &middot; {lines} lines</span>}. {file.note}
          </p>
          <button
            type="button"
            onClick={copy}
            disabled={code === undefined}
            className="hud-label inline-flex shrink-0 items-center gap-1.5 border border-line px-2.5 py-1 text-text-2 transition-colors hover:text-text disabled:opacity-40"
          >
            {copied ? <Check className="size-3.5 text-pass" aria-hidden="true" /> : <Copy className="size-3.5" aria-hidden="true" />}
            {copied ? 'Copied' : 'Copy'}
          </button>
        </div>
        <pre
          tabIndex={0}
          aria-label={`Source of ${file.path}`}
          className="mt-3 max-h-[28rem] overflow-auto border border-line bg-ink p-3 font-mono text-[11px] leading-relaxed text-text-2"
        >
          <code>{code === undefined ? (failed ? 'The script could not be loaded.' : 'Loading the script\u2026') : highlight(code)}</code>
        </pre>
        <p className="mt-2 font-mono text-[10px] leading-relaxed text-text-3">
          Run it from the repository root: python {file.path}. This is the file as it is in the repository; the page reads its output.
        </p>
      </div>
    </details>
  );
}