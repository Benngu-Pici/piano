import { lazy, Suspense, useEffect } from 'react';
import { BrowserRouter, Outlet, Route, Routes } from 'react-router-dom';
import { strings } from '@/content';
import { AppShell } from '@/pages/AppShell';
import { HomePage } from '@/pages/HomePage';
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

export function App() {
  useEffect(() => bindSettingsEffects(), []);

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
                  <Outlet />
                </Suspense>
              </AppShell>
            }
          >
            <Route path="/" element={<HomePage />} />
            <Route path="/drill" element={<ChordDrillPage />} />
            <Route path="/ear" element={<EarDegreePage />} />
            <Route path="/quiz" element={<ProgressionQuizPage />} />
            <Route path="/songs" element={<SongsPage />} />
            <Route path="/songs/:id" element={<SongViewPage />} />
            <Route path="/device" element={<DeviceCheckPage />} />
          </Route>
        </Routes>
      </Suspense>
    </BrowserRouter>
  );
}
