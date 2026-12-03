import { BrowserRouter, Link, Route, Routes } from 'react-router-dom';

function Home() {
  return (
    <main className="p-8">
      <h1 className="text-4xl font-bold">PianoEar</h1>
      <p className="mt-2 text-slate-400">Đang dựng…</p>
      <Link className="underline" to="/">
        Trang chủ
      </Link>
    </main>
  );
}

export function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<Home />} />
      </Routes>
    </BrowserRouter>
  );
}
