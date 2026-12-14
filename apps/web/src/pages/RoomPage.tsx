import type { Room } from '../rooms';
import { Instrument } from '../components/Instrument';

export default function RoomPage({ room }: { room: Room }) {
  return (
    <main className="flex flex-col lg:h-[calc(100dvh_-_var(--chrome-h))]">
      <Instrument
        steps={room.steps}
        edge={room.edge}
        controls={
          <p className="text-sm leading-relaxed text-text-3">
            The {room.name} inputs arrive with its engine.
          </p>
        }
        readout={
          <p className="text-sm leading-relaxed text-text-3">
            Every value in this panel will be computed live by the engine. Nothing here is decorative.
          </p>
        }
        stage={
          <>
            <Crosshair />
            <div className="absolute left-6 top-5 max-w-md">
              <p className={`hud-label ${room.accent}`}>Room {room.code}</p>
              <h1 className="mt-2 font-display text-5xl tracking-tight">{room.name}</h1>
              <p className="mt-3 text-sm leading-relaxed text-text-2">{room.tagline}</p>
            </div>
          </>
        }
      />
    </main>
  );
}

function Crosshair() {
  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-0">
      <div className="absolute inset-x-0 top-1/2 h-px bg-line" />
      <div className="absolute inset-y-0 left-1/2 w-px bg-line" />
      <div className="absolute left-1/2 top-1/2 size-16 -translate-x-1/2 -translate-y-1/2 rounded-full border border-line" />
      <p className="hud-label absolute bottom-4 right-5 text-text-3">Stage &middot; awaiting engine</p>
    </div>
  );
}