import { Suspense, lazy } from 'react';
import { BrowserRouter, Link, Route, Routes } from 'react-router';
import Shell from './components/Shell';
import { LevelProvider } from './learn/level';
import Landing from './pages/Landing';
import RoomPage from './pages/RoomPage';
import { ROOMS, type Room } from './rooms';

// Rooms with an engine load only when someone opens them; the Proof Room alone carries 2 MB of NIST vectors.
const ProofRoom = lazy(() => import('./pages/ProofRoom'));
const GlassBox = lazy(() => import('./pages/GlassBox'));
const ShorLab = lazy(() => import('./pages/ShorLab'));
const LatticeLab = lazy(() => import('./pages/LatticeLab'));
const AttackLab = lazy(() => import('./pages/AttackLab'));
const GroverPage = lazy(() => import('./pages/GroverPage'));
const GlossaryPage = lazy(() => import('./pages/GlossaryPage'));
const NotebookPage = lazy(() => import('./pages/NotebookPage'));
const PlaygroundPage = lazy(() => import('./pages/PlaygroundPage'));
const SpatialPage = lazy(() => import('./pages/SpatialPage'));
const VersusPage = lazy(() => import('./pages/VersusPage'));

function roomElement(room: Room) {
  if (room.slug === 'attack') {
    return (
      <Suspense fallback={<Loading text="Loading the attack" />}>
        <AttackLab room={room} />
      </Suspense>
    );
  }
  if (room.slug === 'shor') {
    return (
      <Suspense fallback={<Loading text="Loading the simulator" />}>
        <ShorLab room={room} />
      </Suspense>
    );
  }
  if (room.slug === 'lattice') {
    return (
      <Suspense fallback={<Loading text="Loading the lattice" />}>
        <LatticeLab room={room} />
      </Suspense>
    );
  }
  if (room.slug === 'proof') {
    return (
      <Suspense fallback={<Loading text="Loading NIST's test vectors" />}>
        <ProofRoom room={room} />
      </Suspense>
    );
  }
  if (room.slug === 'kyber') {
    return (
      <Suspense fallback={<Loading text="Loading ML-KEM-768" />}>
        <GlassBox room={room} />
      </Suspense>
    );
  }
  return <RoomPage room={room} />;
}

export default function App() {
  return (
    <BrowserRouter>
      <LevelProvider>
      <Routes>
        <Route element={<Shell />}>
          <Route index element={<Landing />} />
          <Route
            path="grover"
            element={
              <Suspense fallback={<Loading text="Loading Grover" />}>
                <GroverPage />
              </Suspense>
            }
          />
          <Route
            path="glossary"
            element={
              <Suspense fallback={<Loading text="Loading the glossary" />}>
                <GlossaryPage />
              </Suspense>
            }
          />
          <Route
            path="notebook"
            element={
              <Suspense fallback={<Loading text="Opening your notebook" />}>
                <NotebookPage />
              </Suspense>
            }
          />
          <Route
            path="playground"
            element={
              <Suspense fallback={<Loading text="Loading the playground" />}>
                <PlaygroundPage />
              </Suspense>
            }
          />
          <Route
            path="spatial"
            element={
              <Suspense fallback={<Loading text="Loading the spatial lab" />}>
                <SpatialPage />
              </Suspense>
            }
          />
          <Route
            path="versus"
            element={
              <Suspense fallback={<Loading text="Loading Shor vs noise" />}>
                <VersusPage />
              </Suspense>
            }
          />
          {ROOMS.slice(1).map((room) => (
            <Route key={room.code} path={room.slug} element={roomElement(room)} />
          ))}
          <Route path="*" element={<NotFound />} />
        </Route>
      </Routes>
      </LevelProvider>
    </BrowserRouter>
  );
}

function Loading({ text }: { text: string }) {
  return (
    <main className="flex flex-1 items-center justify-center lg:h-[calc(100dvh_-_var(--chrome-h))]">
      <p className="hud-label text-text-3 motion-safe:animate-pulse">{text}&hellip;</p>
    </main>
  );
}

function NotFound() {
  return (
    <main className="mx-auto w-full max-w-6xl flex-1 px-6 py-20">
      <p className="hud-label text-break">Not found</p>
      <h1 className="mt-4 font-display text-5xl tracking-tight">Lost in Hilbert space.</h1>
      <Link to="/" className="hud-label mt-8 inline-block text-quantum-2 hover:text-text">
        Back to room 00
      </Link>
    </main>
  );
}