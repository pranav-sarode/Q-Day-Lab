import { useEffect, useState } from 'react';
import { Shield, ShieldAlert, ShieldCheck } from 'lucide-react';

/**
 * The TLS key exchange your browser negotiated with this site, as Cloudflare reports it.
 *
 * Every host Cloudflare serves, *.pages.dev included, answers /cdn-cgi/trace with plain key=value lines, one of them
 * kex= (X25519MLKEM768 for a post-quantum hybrid, X25519 for a browser without one). The endpoint is not formally
 * documented, so anything unexpected counts as unknown. Off Cloudflare, on localhost for example, the request just
 * returns the app's own page, which has no kex line. The response also holds your IP address: only kex is read, and
 * nothing leaves the browser.
 */
export type Kex = { state: 'checking' } | { state: 'unknown' } | { state: 'known'; name: string; pq: boolean };

export function parseTrace(text: string): Map<string, string> {
  const fields = new Map<string, string>();
  for (const line of text.split('\n')) {
    const at = line.indexOf('=');
    if (at > 0) fields.set(line.slice(0, at).trim(), line.slice(at + 1).trim());
  }
  return fields;
}

/** Hybrids with ML-KEM, or its draft Kyber, are post-quantum. Everything else Cloudflare reports is classical. */
export const isPostQuantum = (name: string) => /mlkem|kyber/i.test(name);

let request: Promise<Kex> | null = null;

/** One request per page load, shared by every badge. */
function lookUp(): Promise<Kex> {
  request ??= fetch('/cdn-cgi/trace', { cache: 'no-store' })
    .then((response) => (response.ok ? response.text() : ''))
    .then((text): Kex => {
      const name = parseTrace(text).get('kex');
      return name && /^[A-Za-z0-9_-]{2,40}$/.test(name) ? { state: 'known', name, pq: isPostQuantum(name) } : { state: 'unknown' };
    })
    .catch((): Kex => ({ state: 'unknown' }));
  return request;
}

export function useKex(): Kex {
  const [kex, setKex] = useState<Kex>({ state: 'checking' });
  useEffect(() => {
    let live = true;
    void lookUp().then((next) => {
      if (live) setKex(next);
    });
    return () => {
      live = false;
    };
  }, []);
  return kex;
}

/** The header badge: your own connection to this site, as a shield that lights up green for a post-quantum hybrid. */
export function TlsBadge() {
  const kex = useKex();
  const tone = kex.state !== 'known' ? 'text-text-3' : kex.pq ? 'text-pass' : 'text-lattice';
  const short = kex.state === 'checking' ? 'checking' : kex.state === 'unknown' ? 'live site' : kex.pq ? 'post-quantum' : 'classical';
  const title =
    kex.state === 'known'
      ? kex.pq
        ? `Your browser and this site agreed on keys with ${kex.name}, a post-quantum hybrid like lane 2 in Room 00.`
        : `Your browser and this site agreed on keys with ${kex.name}, which a large quantum computer could break.`
      : 'On the live site this shows the key exchange your browser negotiated, as Cloudflare reports it.';
  const Icon = kex.state === 'known' && !kex.pq ? ShieldAlert : kex.state === 'known' ? ShieldCheck : Shield;
  return (
    <span
      title={title}
      className={`group relative hidden h-8 shrink-0 items-center gap-1.5 rounded-full px-3 leading-none md:flex ${
        kex.state === 'known' && kex.pq ? 'bg-pass/10 shadow-[0_0_16px_-4px_rgb(94_227_161/0.7)]' : ''
      }`}
    >
      <Icon className={`size-3.5 ${tone}`} aria-hidden="true" />
      <span className="font-mono text-[11px] tracking-[0.06em] text-text-2">
        <span className="text-text-3">TLS </span>
        <span className={tone}>{short}</span>
        {kex.state === 'known' && <span className="hidden text-text-3 2xl:inline"> &middot; {kex.name}</span>}
      </span>
      <span className="sr-only">. {title}</span>
    </span>
  );
}

/** The same answer, inline in a sentence. */
export function KexValue() {
  const kex = useKex();
  if (kex.state === 'checking') return <span className="text-text-3">checking&hellip;</span>;
  if (kex.state === 'unknown') return <span className="text-text-3">shown on the live site</span>;
  return (
    <span className={`font-mono ${kex.pq ? 'text-pass' : 'text-lattice'}`}>
      {kex.name}
      {kex.pq ? '' : ', classical'}
    </span>
  );
}