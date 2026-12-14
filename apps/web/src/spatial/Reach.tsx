import { useEffect, useMemo, useState } from 'react';
import qrcode from 'qrcode-generator';
import { Glasses, Smartphone, X } from 'lucide-react';
import type { Stage } from './stage';

/** A transparent pixel, for the image AR Quick Look needs inside its link. */
const PIXEL = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=';

/**
 * Where we are: Safari on an iPhone or iPad (AR Quick Look), another iOS browser or an in-app browser (which may not
 * open AR at all), Android (Scene Viewer) or a computer. iPadOS reports itself as a Mac, so touch decides.
 */
type Platform = 'ios' | 'ios-other' | 'android' | 'desktop';
function platform(): Platform {
  const a = document.createElement('a');
  if (a.relList?.supports?.('ar')) return 'ios';
  const ua = navigator.userAgent;
  if (/iPhone|iPad|iPod/i.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1)) return 'ios-other';
  if (/Android/i.test(ua)) return 'android';
  return 'desktop';
}

/**
 * Opens a model in AR Quick Look. Safari only does that for a link with rel="ar" whose one and only child is an image
 * (any other content and it shows a file preview first), so the button builds that link and clicks it, the way
 * Google's model-viewer does.
 */
function quickLook(href: string) {
  const a = document.createElement('a');
  a.setAttribute('rel', 'ar');
  a.setAttribute('href', href);
  const img = document.createElement('img');
  img.src = PIXEL;
  img.alt = '';
  a.appendChild(img);
  a.style.position = 'fixed';
  a.style.left = '-9999px';
  document.body.appendChild(a);
  a.click();
  window.setTimeout(() => a.remove(), 2000);
}

const local = () => /^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname) || location.hostname.endsWith('.localhost');

/** A QR code of this page, drawn as one SVG path. */
function Qr({ text }: { text: string }) {
  const path = useMemo(() => {
    const qr = qrcode(0, 'M');
    qr.addData(text);
    qr.make();
    const n = qr.getModuleCount();
    let d = '';
    for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (qr.isDark(r, c)) d += `M${c + 2} ${r + 2}h1v1h-1z`;
    return { d, size: n + 4 };
  }, [text]);
  return (
    <svg viewBox={`0 0 ${path.size} ${path.size}`} className="size-40 rounded-md bg-white p-1" role="img" aria-label="QR code that opens this page on a phone">
      <path d={path.d} fill="#07080D" />
    </svg>
  );
}

/**
 * View in AR: on an iPhone or iPad, Apple's AR Quick Look; on Android, Google's Scene Viewer; on a computer, a QR code
 * to carry the page to a phone. The models are small files in /models, made by tools/make_models.py.
 */
export function ArButton({ model, title }: { model: string; title: string }) {
  const [where] = useState(platform);
  const [qr, setQr] = useState(false);
  const glb = new URL(`/models/${model}.glb`, location.href).href;
  const cls =
    'hud-label inline-flex items-center gap-2 rounded-full border border-quantum-2/60 bg-quantum-2/10 px-4 py-2 text-quantum-2 transition-colors hover:bg-quantum-2/20';

  if (where === 'ios') {
    return (
      <button type="button" onClick={() => quickLook(`/models/${model}.usdz`)} className={cls}>
        <Smartphone className="size-3.5" aria-hidden="true" />
        View in AR
      </button>
    );
  }
  if (where === 'ios-other') {
    return (
      <span className="inline-flex flex-wrap items-center gap-x-3 gap-y-1">
        <a href={`/models/${model}.usdz`} className={cls}>
          <Smartphone className="size-3.5" aria-hidden="true" />
          View in AR
        </a>
        <span className="font-mono text-[11px] text-text-3">If nothing opens, open this page in Safari.</span>
      </span>
    );
  }
  if (where === 'android') {
    const intent = `intent://arvr.google.com/scene-viewer/1.0?file=${encodeURIComponent(glb)}&mode=ar_preferred&title=${encodeURIComponent(
      title,
    )}#Intent;scheme=https;package=com.google.android.googlequicksearchbox;action=android.intent.action.VIEW;S.browser_fallback_url=${encodeURIComponent(
      location.href,
    )};end;`;
    return (
      <a href={intent} className={cls}>
        <Smartphone className="size-3.5" aria-hidden="true" />
        View in AR
      </a>
    );
  }
  return (
    <span className="relative">
      <button type="button" onClick={() => setQr((v) => !v)} aria-expanded={qr} className={cls}>
        <Smartphone className="size-3.5" aria-hidden="true" />
        View in AR on your phone
      </button>
      {qr && (
        <span className="absolute bottom-full left-0 z-20 mb-3 flex w-72 flex-col gap-3 rounded-xl border border-line bg-surface/95 p-4 text-left shadow-[0_24px_60px_-24px_rgb(0_0_0/0.9)] backdrop-blur-md motion-safe:animate-[nudge-in_0.3s_ease-out_both]">
          <span className="flex items-start justify-between gap-2">
            <span className="text-sm leading-snug text-text-2">
              Scan with your phone&apos;s camera, then tap <span className="text-text">View in AR</span> to place the {title.toLowerCase()} on your
              desk.
            </span>
            <button type="button" onClick={() => setQr(false)} aria-label="Close" className="-mr-1 -mt-1 p-1 text-text-3 hover:text-text">
              <X className="size-3.5" aria-hidden="true" />
            </button>
          </span>
          {local() ? (
            <span className="rounded-md border border-lattice/40 bg-lattice/5 p-3 font-mono text-[11px] leading-relaxed text-lattice">
              This is a local copy, which a phone cannot reach. The code appears on the live site.
            </span>
          ) : (
            <Qr text={location.href} />
          )}
          <span className="font-mono text-[10px] leading-relaxed text-text-3">
            iPhone and iPad: AR Quick Look. Android: Google Scene Viewer (needs ARCore).
          </span>
        </span>
      )}
    </span>
  );
}

/** Enter VR, shown only when this browser can start an immersive VR session (a headset, or its browser). */
export function VrButton({ stage }: { stage: Stage | null }) {
  const [ok, setOk] = useState(false);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    let live = true;
    if (stage) void stage.vrSupported().then((yes) => live && setOk(yes));
    return () => {
      live = false;
    };
  }, [stage]);
  if (!stage) return null;
  if (!ok) {
    return (
      <span className="inline-flex items-center gap-2 font-mono text-[11px] text-text-3" title="Open this page in a VR headset's browser to step inside">
        <Glasses className="size-3.5" aria-hidden="true" />
        VR: open in a headset&apos;s browser
      </span>
    );
  }
  return (
    <button
      type="button"
      disabled={busy}
      onClick={() => {
        setBusy(true);
        void stage.enterVR().finally(() => setBusy(false));
      }}
      className="hud-label inline-flex items-center gap-2 rounded-full border border-quantum/60 bg-quantum/10 px-4 py-2 text-quantum transition-colors hover:bg-quantum/20 disabled:opacity-50"
    >
      <Glasses className="size-3.5" aria-hidden="true" />
      Enter VR
    </button>
  );
}