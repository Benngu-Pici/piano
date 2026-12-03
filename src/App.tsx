import { lazy, Suspense, useEffect } from 'react';
import { BrowserRouter, Route, Routes } from 'react-router-dom';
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
const UiGalleryPage = lazy(() =>
  import('@/pages/UiGalleryPage').then((m) => ({ default: m.UiGalleryPage })),
);

export function App() {
  useEffect(() => bindSettingsEffects(), []);

  return (
    <BrowserRouter>
      <AppShell>
        <Suspense fallback={<p className="p-8">{strings.common.loading}</p>}>
          <Routes>
            <Route path="/" element={<HomePage />} />
            <Route path="/drill" element={<ChordDrillPage />} />
            <Route path="/ear" element={<EarDegreePage />} />
            <Route path="/device" element={<DeviceCheckPage />} />
            <Route path="/ui" element={<UiGalleryPage />} />
          </Routes>
        </Suspense>
      </AppShell>
    </BrowserRouter>
  );
}
