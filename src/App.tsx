import { lazy, Suspense, useEffect } from 'react';
import { BrowserRouter, Link, Outlet, Route, Routes, useLocation } from 'react-router-dom';
import { strings } from '@/content';
import { AppShell } from '@/pages/AppShell';
import { HomePage } from '@/pages/HomePage';
import { syncConfig } from '@/features/sync/config';
import { bindSettingsEffects } from '@/store/effects';

const ChordDrillPage = lazy(() =>
  import('@/pages/ChordDrillPage').then((m) => ({ default: m.ChordDrillPage })),
);
const EarDegreePage = lazy(() =>
  import('@/pages/EarDegreePage').then((m) => ({ default: m.EarDegreePage })),
);
const DeviceCheckPage = lazy(() =>
  import('@/pages/DeviceCheckPage').then((m) => ({ default: m.DeviceCheckPage })),
);
const ProgressionQuizPage = lazy(() =>
  import('@/pages/ProgressionQuizPage').then((m) => ({ default: m.ProgressionQuizPage })),
);
const SongsPage = lazy(() => import('@/pages/SongsPage').then((m) => ({ default: m.SongsPage })));
const SongViewPage = lazy(() =>
  import('@/pages/SongViewPage').then((m) => ({ default: m.SongViewPage })),
);
const UiGalleryPage = lazy(() =>
  import('@/pages/UiGalleryPage').then((m) => ({ default: m.UiGalleryPage })),
);
const MelodyEchoPage = lazy(() =>
  import('@/pages/MelodyEchoPage').then((m) => ({ default: m.MelodyEchoPage })),
);
const TodayPage = lazy(() => import('@/pages/TodayPage').then((m) => ({ default: m.TodayPage })));
const CheckpointPage = lazy(() =>
  import('@/pages/CheckpointPage').then((m) => ({ default: m.CheckpointPage })),
);
const SongProtocolPage = lazy(() =>
  import('@/pages/SongProtocolPage').then((m) => ({ default: m.SongProtocolPage })),
);
const SettingsPage = lazy(() =>
  import('@/pages/SettingsPage').then((m) => ({ default: m.SettingsPage })),
);
const LessonBookPage = lazy(() =>
  import('@/pages/LessonBookPage').then((m) => ({ default: m.LessonBookPage })),
);

function PracticeReturn() {
  const { search, pathname } = useLocation();
  const params = new URLSearchParams(search);
  const checkpoint = params.get('checkpoint');
  if (checkpoint && /^[1-9]$/.test(checkpoint)) {
    return (
      <Link
        className="mb-4 inline-block text-sm text-primary-text underline"
        to={`/checkpoint?week=${checkpoint}`}
      >
        ← {strings.checkpoint.title}
      </Link>
    );
  }
  if (pathname !== '/today' && params.has('plan') && params.has('block')) {
    return (
      <Link className="mb-4 inline-block text-sm text-primary-text underline" to="/today">
        ← {strings.today.title}
      </Link>
    );
  }
  return null;
}

export function App() {
  useEffect(() => bindSettingsEffects(), []);
  useEffect(() => {
    if (!syncConfig) return;
    let disposed = false;
    let stop: (() => void) | undefined;
    void import('@/features/sync/cloud').then(({ startCloudSync }) => {
      if (!disposed) stop = startCloudSync();
    });
    return () => {
      disposed = true;
      stop?.();
    };
  }, []);

  return (
    <BrowserRouter basename={import.meta.env.BASE_URL.replace(/\/$/, '') || '/'}>
      <Suspense fallback={<p className="p-8">{strings.common.loading}</p>}>
        <Routes>
          {/* Gallery tự dựng AppShell khi preview → để ngoài shell tránh 2 sidebar. */}
          <Route path="/ui" element={<UiGalleryPage />} />
          <Route
            element={
              <AppShell>
                <Suspense fallback={<p className="p-8">{strings.common.loading}</p>}>
                  <PracticeReturn />
                  <Outlet />
                </Suspense>
              </AppShell>
            }
          >
            <Route path="/" element={<HomePage />} />
            <Route path="/drill" element={<ChordDrillPage />} />
            <Route path="/ear" element={<EarDegreePage />} />
            <Route path="/quiz" element={<ProgressionQuizPage />} />
            <Route path="/melody" element={<MelodyEchoPage />} />
            <Route path="/today" element={<TodayPage />} />
            <Route path="/checkpoint" element={<CheckpointPage />} />
            <Route path="/protocol" element={<SongProtocolPage />} />
            <Route path="/settings" element={<SettingsPage />} />
            <Route path="/lessons" element={<LessonBookPage />} />
            <Route path="/songs" element={<SongsPage />} />
            <Route path="/songs/:id" element={<SongViewPage />} />
            <Route path="/device" element={<DeviceCheckPage />} />
          </Route>
        </Routes>
      </Suspense>
    </BrowserRouter>
  );
}
