import { lazy, Suspense, useEffect } from 'react';
import { BrowserRouter, NavLink, Route, Routes } from 'react-router-dom';
import { strings } from '@/content';
import { bindSettingsEffects } from '@/store/effects';
import { useSettings } from '@/store/settings';

// Màn hình thô (feature-dev / midi-audio). AG-Designer sẽ thay bằng src/pages/* ở JOB-002.
const ChordDrillRaw = lazy(() => import('@/features').then((m) => ({ default: m.ChordDrillRaw })));
const EarDegreeRaw = lazy(() => import('@/features').then((m) => ({ default: m.EarDegreeRaw })));
const DeviceCheckRaw = lazy(() => import('@/io').then((m) => ({ default: m.DeviceCheckRaw })));
const UiGalleryPage = lazy(() =>
  import('@/pages/UiGalleryPage').then((m) => ({ default: m.UiGalleryPage })),
);

const NAV = [
  { to: '/', label: strings.nav.home, end: true },
  { to: '/drill', label: strings.nav.drill },
  { to: '/ear', label: strings.nav.ear },
  { to: '/device', label: strings.nav.device },
] as const;

function DeviceRoute() {
  const keyboardFallback = useSettings((s) => s.keyboardFallback);
  const setKeyboardFallback = useSettings((s) => s.setKeyboardFallback);
  return (
    <DeviceCheckRaw
      keyboardFallback={keyboardFallback}
      onKeyboardFallbackChange={setKeyboardFallback}
    />
  );
}

function Home() {
  return (
    <section className="p-8">
      <h1 className="text-4xl font-bold">{strings.app.name}</h1>
    </section>
  );
}

export function App() {
  useEffect(() => bindSettingsEffects(), []);

  return (
    <BrowserRouter>
      <div className="flex min-h-full flex-col">
        <nav
          className="flex gap-4 border-b border-white/10 px-6 py-3"
          aria-label={strings.nav.menu}
        >
          {NAV.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={'end' in item ? item.end : false}
              className={({ isActive }) => (isActive ? 'font-semibold underline' : 'opacity-80')}
            >
              {item.label}
            </NavLink>
          ))}
        </nav>
        <main id="main" className="flex-1">
          <Suspense fallback={<p className="p-8">{strings.common.loading}</p>}>
            <Routes>
              <Route path="/" element={<Home />} />
              <Route path="/drill" element={<ChordDrillRaw />} />
              <Route path="/ear" element={<EarDegreeRaw />} />
              <Route path="/device" element={<DeviceRoute />} />
              <Route path="/ui" element={<UiGalleryPage />} />
            </Routes>
          </Suspense>
        </main>
      </div>
    </BrowserRouter>
  );
}
