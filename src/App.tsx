import { FolderOpen, ShieldCheck, SlidersHorizontal } from 'lucide-react'

function App() {
  return (
    <div className="min-h-screen bg-surface-bg text-gray-100 flex flex-col">
      <header className="h-12 px-4 border-b border-surface-border bg-surface-panel flex items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <SlidersHorizontal className="w-4 h-4 text-accent shrink-0" />
          <h1 className="text-sm font-semibold tracking-tight">Meta Editor</h1>
          <span className="text-[11px] px-1.5 py-0.5 rounded bg-accent/10 text-accent border border-accent/30">
            EXIF · IPTC · XMP
          </span>
        </div>

        <div className="flex items-center gap-1.5 text-xs text-gray-400">
          <ShieldCheck className="w-4 h-4 text-accent shrink-0" />
          <span className="hidden sm:inline">Diproses 100% di perangkat</span>
        </div>
      </header>

      <main className="flex-1 grid grid-cols-1 md:grid-cols-[320px_1fr] gap-3 p-3">
        <aside className="rounded-xl border border-surface-border bg-surface-panel p-4 flex flex-col gap-3">
          <div className="flex items-center justify-between">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-gray-400">
              Daftar File
            </h2>
            <span className="text-xs text-gray-500">0 file</span>
          </div>

          <div className="flex-1 min-h-40 rounded-lg border border-dashed border-surface-border flex flex-col items-center justify-center text-center p-4 gap-2">
            <FolderOpen className="w-6 h-6 text-accent/80" />
            <p className="text-xs text-gray-300">Belum ada file dipilih</p>
            <p className="text-[11px] text-gray-500">
              Mendukung JPG, PNG, TIFF, MP4, dan MOV
            </p>
          </div>
        </aside>

        <section className="rounded-xl border border-surface-border bg-surface-panel p-4 flex flex-col items-center justify-center text-center gap-2 min-h-60">
          <SlidersHorizontal className="w-7 h-7 text-accent/80" />
          <h2 className="text-sm font-semibold text-gray-100">Panel Editor</h2>
          <p className="text-xs text-gray-400 max-w-sm">
            Kerangka awal proyek berhasil dibuat. Di Tahap 3 kita akan membuktikan
            baca dan tulis metadata dulu sebelum mengisi panel ini dengan fitur lengkap.
          </p>
        </section>
      </main>
    </div>
  )
}

export default App