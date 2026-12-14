import {
  type KeyboardEvent,
  type ReactNode,
  createContext,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { Check, ChevronDown, SlidersHorizontal } from 'lucide-react';

/**
 * How much the lab explains: Simple (everyday pictures), Standard (pictures plus the precise version) or Expert
 * (precise terms plus the extra detail). The choice is remembered in this browser only, and set on <html data-level>
 * so styles can follow it too.
 */
export type Level = 'simple' | 'standard' | 'expert';

export const LEVELS: { id: Level; label: string; hint: string }[] = [
  { id: 'simple', label: 'Simple', hint: 'Everyday pictures, no jargon' },
  { id: 'standard', label: 'Standard', hint: 'Pictures plus the precise version' },
  { id: 'expert', label: 'Expert', hint: 'Precise terms and the extra detail' },
];

const STORAGE_KEY = 'qday:level';

function readLevel(): Level {
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (stored === 'simple' || stored === 'standard' || stored === 'expert') return stored;
  } catch {
    // Storage can be blocked; the default still works.
  }
  return 'standard';
}

type LevelState = { level: Level; setLevel: (level: Level) => void };

const LevelContext = createContext<LevelState>({ level: 'standard', setLevel: () => {} });

export function LevelProvider({ children }: { children: ReactNode }) {
  const [level, setLevelState] = useState<Level>(readLevel);

  const setLevel = useCallback((next: Level) => {
    setLevelState(next);
    try {
      localStorage.setItem(STORAGE_KEY, next);
    } catch {
      // Not remembered, but still applied.
    }
  }, []);

  useEffect(() => {
    document.documentElement.dataset.level = level;
  }, [level]);

  const value = useMemo(() => ({ level, setLevel }), [level, setLevel]);
  return <LevelContext.Provider value={value}>{children}</LevelContext.Provider>;
}

export function useLevel(): LevelState {
  return useContext(LevelContext);
}

/** Simple / Standard / Expert, as a radio group: arrow keys move between the three. A lit thumb slides to the choice. */
export function LevelSwitch({ compact = false }: { compact?: boolean }) {
  const { level, setLevel } = useLevel();
  const groupRef = useRef<HTMLDivElement>(null);
  const [thumb, setThumb] = useState<{ left: number; width: number } | null>(null);

  useLayoutEffect(() => {
    const group = groupRef.current;
    if (!group) return;
    const place = () => {
      const on = group.querySelector<HTMLButtonElement>('[aria-checked="true"]');
      if (on) setThumb({ left: on.offsetLeft, width: on.offsetWidth });
    };
    place();
    const ro = new ResizeObserver(place);
    ro.observe(group);
    return () => ro.disconnect();
  }, [level]);

  function onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    const at = LEVELS.findIndex((l) => l.id === level);
    let next = at;
    if (event.key === 'ArrowRight' || event.key === 'ArrowDown') next = (at + 1) % LEVELS.length;
    else if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') next = (at + LEVELS.length - 1) % LEVELS.length;
    else return;
    event.preventDefault();
    setLevel(LEVELS[next]!.id);
    const target = event.currentTarget.querySelectorAll<HTMLButtonElement>('[role="radio"]')[next];
    target?.focus();
  }

  return (
    <div className="flex items-center gap-2">
      {!compact && <span className="hud-label hidden text-text-3 2xl:inline">Explain</span>}
      <div
        ref={groupRef}
        role="radiogroup"
        aria-label="How much to explain"
        onKeyDown={onKeyDown}
        className="relative flex rounded-full border border-line bg-ink/60 p-0.5"
      >
        {thumb && (
          <span
            aria-hidden="true"
            className="absolute inset-y-0.5 rounded-full bg-gradient-to-r from-quantum/35 to-quantum-2/25 shadow-[0_0_14px_-2px_rgb(139_124_255/0.65),inset_0_0_0_1px_rgb(139_124_255/0.55)] transition-[left,width] duration-300 ease-[cubic-bezier(0.2,0.8,0.2,1)] motion-reduce:transition-none"
            style={{ left: thumb.left, width: thumb.width }}
          />
        )}
        {LEVELS.map((option) => {
          const checked = option.id === level;
          return (
            <button
              key={option.id}
              type="button"
              role="radio"
              aria-checked={checked}
              tabIndex={checked ? 0 : -1}
              title={option.hint}
              onClick={() => setLevel(option.id)}
              className={`relative rounded-full px-2.5 py-0.5 font-mono text-[11px] tracking-[0.06em] transition-colors ${
                checked ? 'text-text' : 'text-text-3 hover:text-text-2'
              }`}
            >
              {option.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}

/**
 * The header's level picker: one small button, "Level: Standard", that opens the three levels with what each means.
 * A menu of radio items: arrow keys move, Enter or a click picks, Escape or a click outside closes.
 */
export function LevelMenu() {
  const { level, setLevel } = useLevel();
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const current = LEVELS.find((l) => l.id === level) ?? LEVELS[1]!;

  useEffect(() => {
    if (!open) return;
    menuRef.current?.querySelector<HTMLButtonElement>('[aria-checked="true"]')?.focus();
    const onDown = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    };
    const onKey = (event: globalThis.KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      event.stopPropagation();
      setOpen(false);
      buttonRef.current?.focus();
    };
    document.addEventListener('pointerdown', onDown);
    document.addEventListener('keydown', onKey, true);
    return () => {
      document.removeEventListener('pointerdown', onDown);
      document.removeEventListener('keydown', onKey, true);
    };
  }, [open]);

  function onMenuKey(event: KeyboardEvent<HTMLDivElement>) {
    const items = [...(menuRef.current?.querySelectorAll<HTMLButtonElement>('[role="menuitemradio"]') ?? [])];
    const at = items.indexOf(document.activeElement as HTMLButtonElement);
    if (event.key === 'ArrowDown') items[(at + 1) % items.length]?.focus();
    else if (event.key === 'ArrowUp') items[(at + items.length - 1) % items.length]?.focus();
    else if (event.key === 'Home') items[0]?.focus();
    else if (event.key === 'End') items[items.length - 1]?.focus();
    else if (event.key === 'Tab') setOpen(false);
    else return;
    if (event.key !== 'Tab') event.preventDefault();
  }

  return (
    <div ref={rootRef} className="relative">
      <button
        ref={buttonRef}
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        title="Explanation level: how much the lab explains"
        onClick={() => setOpen((o) => !o)}
        className={`group flex h-8 items-center gap-2 rounded-full px-3 transition-colors ${
          open ? 'bg-elevated text-text' : 'text-text-2 hover:bg-elevated/80 hover:text-text'
        }`}
      >
        <SlidersHorizontal className="size-3.5 text-quantum" aria-hidden="true" />
        <span className="font-mono text-[11px] uppercase leading-none tracking-[0.12em] text-text-3">Level</span>
        <span className="font-mono text-[11px] leading-none text-text">{current.label}</span>
        <ChevronDown
          className={`size-3.5 text-text-3 transition-transform duration-200 motion-reduce:transition-none ${open ? 'rotate-180' : ''}`}
          aria-hidden="true"
        />
      </button>
      {open && (
        <div
          ref={menuRef}
          role="menu"
          aria-label="Explanation level"
          onKeyDown={onMenuKey}
          className="absolute right-0 top-full z-[70] mt-2.5 w-72 rounded-2xl border border-line bg-surface/95 p-1.5 shadow-[0_24px_60px_-20px_rgb(0_0_0/0.9),0_0_0_1px_rgb(139_124_255/0.12)] backdrop-blur-xl motion-safe:animate-[nudge-in_0.18s_ease-out_both]"
        >
          <p className="px-3 pb-1.5 pt-2 font-mono text-[10px] uppercase tracking-[0.16em] text-text-3">Explanation level</p>
          {LEVELS.map((option) => {
            const checked = option.id === level;
            return (
              <button
                key={option.id}
                type="button"
                role="menuitemradio"
                aria-checked={checked}
                onClick={() => {
                  setLevel(option.id);
                  setOpen(false);
                  buttonRef.current?.focus();
                }}
                className={`flex w-full items-start gap-3 rounded-xl px-3 py-2.5 text-left outline-none transition-colors hover:bg-elevated focus-visible:bg-elevated ${
                  checked ? 'bg-quantum/10' : ''
                }`}
              >
                <span aria-hidden="true" className="mt-0.5 grid size-4 shrink-0 place-items-center">
                  {checked && <Check className="size-4 text-quantum-2" />}
                </span>
                <span className="flex flex-col gap-0.5">
                  <span className={`text-sm ${checked ? 'text-text' : 'text-text-2'}`}>{option.label}</span>
                  <span className="text-xs leading-snug text-text-3">{option.hint}</span>
                </span>
              </button>
            );
          })}
          <p className="px-3 pb-2 pt-1.5 text-[11px] leading-snug text-text-3">Changes the word cards and every &ldquo;Understand it&rdquo; section.</p>
        </div>
      )}
    </div>
  );
}