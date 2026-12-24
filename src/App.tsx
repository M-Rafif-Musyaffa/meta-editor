import { useCallback, useEffect, useRef, useState } from 'react'
import { BatchPanel } from './components/BatchPanel'
import type { BatchApplyRequest } from './components/BatchPanel'
import { MetadataInspector } from './components/MetadataInspector'
import type { SaveOptions } from './components/MetadataInspector'
import { PixelLayers, PixelShield, PixelSliders, PixelTrash } from './components/PixelIcons'
import {
  applyFindReplace,
  createZipBlob,
  loadTemplates,
  saveTemplates,
} from './lib/batch'
import type { FindReplaceOptions, MetadataTemplate } from './lib/batch'
import { extractEditableMetadata, readAllMetadata, writeFileMetadata } from './lib/exiftool'
import type { EditableMetadata, RawMetadata } from './lib/exiftool'
import { buildCsv, buildSmartFilename, parseCsv } from './lib/proTools'
import { formatBytes } from './types/media'
import type { MediaItem } from './types/media'

const GITHUB_URL = 'https://github.com/M-Rafif-Musyaffa/meta-editor'

const IMAGE_EXTENSIONS = new Set([
  '.jpg',
  '.jpeg',
  '.png',
  '.webp',
  '.gif',
  '.tif',
  '.tiff',
  '.avif',
  '.heic',
  '.heif',
  '.bmp',
  '.dng',
  '.cr2',
  '.nef',
  '.arw',
])

const VIDEO_EXTENSIONS = new Set([
  '.mp4',
  '.mov',
  '.mkv',
  '.avi',
  '.webm',
  '.m4v',
  '.3gp',
])

function getExtension(filename: string): string {
  const idx = filename.lastIndexOf('.')
  return idx >= 0 ? filename.slice(idx).toLowerCase() : ''
}

function classifyFile(file: File): 'image' | 'video' | null {
  const ext = getExtension(file.name)
  if (IMAGE_EXTENSIONS.has(ext)) return 'image'
  if (VIDEO_EXTENSIONS.has(ext)) return 'video'
  if (file.type.startsWith('image/')) return 'image'
  if (file.type.startsWith('video/')) return 'video'
  return null
}

function makeItemId(file: File): string {
  return `${file.name}-${file.size}-${file.lastModified}-${Math.random().toString(36).slice(2, 8)}`
}

type ToastTone = 'ok' | 'info' | 'error'

export function App() {
  const [items, setItems] = useState<MediaItem[]>([])
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [isDragging, setIsDragging] = useState(false)
  const [uploadNotice, setUploadNotice] = useState<string | null>(null)

  const [metaCache, setMetaCache] = useState<Record<string, RawMetadata>>({})
  const [editedFiles, setEditedFiles] = useState<Record<string, File>>({})
  const [editedMetaCache, setEditedMetaCache] = useState<Record<string, RawMetadata>>({})

  const [loadingId, setLoadingId] = useState<string | null>(null)
  const [savingId, setSavingId] = useState<string | null>(null)
  const [metaErrors, setMetaErrors] = useState<Record<string, string>>({})
  const [saveErrors, setSaveErrors] = useState<Record<string, string>>({})

  // State Batch & ZIP
  const [showBatch, setShowBatch] = useState(false)
  const [templates, setTemplates] = useState<MetadataTemplate[]>(() => loadTemplates())
  const [isBatchRunning, setIsBatchRunning] = useState(false)
  const [batchProgress, setBatchProgress] = useState<string | null>(null)
  const [batchError, setBatchError] = useState<string | null>(null)

  // State Copy / Clone Metadata Antar File
  const [clipboardMeta, setClipboardMeta] = useState<EditableMetadata | null>(null)

  // State Toast JRPG
  const [toast, setToast] = useState<{ message: string; tone: ToastTone } | null>(null)
  const toastTimerRef = useRef<number | null>(null)

  const showToast = useCallback((message: string, tone: ToastTone = 'ok') => {
    setToast({ message, tone })
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current)
    toastTimerRef.current = window.setTimeout(() => setToast(null), 3000)
  }, [])

  const fileInputRef = useRef<HTMLInputElement>(null)
  const csvInputRef = useRef<HTMLInputElement>(null)
  const itemsRef = useRef<MediaItem[]>([])
  itemsRef.current = items

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current)
      for (const item of itemsRef.current) {
        URL.revokeObjectURL(item.previewUrl)
      }
    }
  }, [])

  // Peringatan sebelum tidak sengaja refresh / tutup tab
  useEffect(() => {
    if (Object.keys(editedFiles).length === 0) return

    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault()
      e.returnValue = ''
    }

    window.addEventListener('beforeunload', handleBeforeUnload)
    return () => window.removeEventListener('beforeunload', handleBeforeUnload)
  }, [editedFiles])

  // Navigasi Keyboard (Gamepad Style): ↑ / ↓ untuk pindah file
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null
      const isTyping =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.isContentEditable)
      if (isTyping || showBatch || items.length === 0) return

      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault()
        const idx = items.findIndex((i) => i.id === selectedId)
        if (e.key === 'ArrowDown') {
          const nextIdx = idx < 0 ? 0 : (idx + 1) % items.length
          setSelectedId(items[nextIdx].id)
        } else {
          const prevIdx = idx < 0 ? items.length - 1 : (idx - 1 + items.length) % items.length
          setSelectedId(items[prevIdx].id)
        }
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [items, selectedId, showBatch])

  const selectedItem = items.find((i) => i.id === selectedId) ?? null

  const loadMetadata = useCallback(async (item: MediaItem) => {
    setLoadingId(item.id)
    setMetaErrors((prev) => {
      if (!prev[item.id]) return prev
      const next = { ...prev }
      delete next[item.id]
      return next
    })
    try {
      const data = await readAllMetadata(item.file)
      setMetaCache((prev) => ({ ...prev, [item.id]: data }))
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err)
      setMetaErrors((prev) => ({ ...prev, [item.id]: message }))
    } finally {
      setLoadingId((prev) => (prev === item.id ? null : prev))
    }
  }, [])

  useEffect(() => {
    if (!selectedItem) return
    if (metaCache[selectedItem.id] || metaErrors[selectedItem.id] || loadingId === selectedItem.id) {
      return
    }
    void loadMetadata(selectedItem)
  }, [selectedItem, metaCache, metaErrors, loadingId, loadMetadata])

  const handleFiles = (fileList: FileList | File[]) => {
    const incoming = Array.from(fileList)
    if (incoming.length === 0) return

    const validItems: MediaItem[] = []
    const rejectedNames: string[] = []

    for (const file of incoming) {
      const kind = classifyFile(file)
      if (!kind) {
        rejectedNames.push(file.name)
        continue
      }
      const ext = getExtension(file.name) || (kind === 'video' ? '.mp4' : '.jpg')
      validItems.push({
        id: makeItemId(file),
        file,
        name: file.name,
        size: file.size,
        ext,
        kind,
        previewUrl: URL.createObjectURL(file),
      })
    }

    if (rejectedNames.length > 0) {
      setUploadNotice(`Format tidak didukung (dilewati): ${rejectedNames.join(', ')}`)
    } else {
      setUploadNotice(null)
    }

    if (validItems.length > 0) {
      setItems((prev) => [...prev, ...validItems])
      setSelectedId((prev) => prev ?? validItems[0].id)
      showToast(`${validItems.length} file ditambahkan ke daftar`, 'info')
    }
  }

  const triggerDownload = (blob: Blob, filename: string) => {
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = filename
    document.body.appendChild(link)
    link.click()
    link.remove()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
  }

  const handleRemoveItem = (id: string) => {
    setItems((prev) => {
      const target = prev.find((item) => item.id === id)
      if (target) URL.revokeObjectURL(target.previewUrl)
      const next = prev.filter((item) => item.id !== id)
      if (selectedId === id) setSelectedId(next[0]?.id ?? null)
      return next
    })
    const stripKey = <T,>(rec: Record<string, T>) => {
      const next = { ...rec }
      delete next[id]
      return next
    }
    setMetaCache(stripKey)
    setEditedFiles(stripKey)
    setEditedMetaCache(stripKey)
    setMetaErrors(stripKey)
    setSaveErrors(stripKey)
  }

  const handleClearAll = () => {
    for (const item of items) URL.revokeObjectURL(item.previewUrl)
    setItems([])
    setSelectedId(null)
    setMetaCache({})
    setEditedFiles({})
    setEditedMetaCache({})
    setMetaErrors({})
    setSaveErrors({})
    setUploadNotice(null)
    showToast('Daftar file dikosongkan', 'info')
  }

  const handleSave = async (
    item: MediaItem,
    fields: EditableMetadata,
    options: SaveOptions,
  ) => {
    setSavingId(item.id)
    setSaveErrors((prev) => {
      if (!prev[item.id]) return prev
      const next = { ...prev }
      delete next[item.id]
      return next
    })
    try {
      const sourceFile = editedFiles[item.id] ?? item.file
      const newFile = await writeFileMetadata(sourceFile, {
        fields,
        removeGps: options.removeGps,
        removeC2pa: options.removeC2pa,
        scrubAll: options.scrubAll,
        socialClean: options.socialClean,
        customArgs: options.customArgs,
      })
      const updatedMeta = await readAllMetadata(newFile)
      setEditedFiles((prev) => ({ ...prev, [item.id]: newFile }))
      setEditedMetaCache((prev) => ({ ...prev, [item.id]: updatedMeta }))
      showToast(
        options.scrubAll
          ? `Semua metadata dibersihkan: ${item.name}`
          : options.socialClean
            ? `Preset Siap Medsos diterapkan: ${item.name}`
            : `Salinan tersimpan: ${item.name}`,
        'ok',
      )
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err)
      setSaveErrors((prev) => ({ ...prev, [item.id]: message }))
      showToast('Gagal menyimpan metadata', 'error')
    } finally {
      setSavingId((prev) => (prev === item.id ? null : prev))
    }
  }

  const handleReset = (item: MediaItem) => {
    const stripKey = <T,>(rec: Record<string, T>) => {
      const next = { ...rec }
      delete next[item.id]
      return next
    }
    setEditedFiles(stripKey)
    setEditedMetaCache(stripKey)
    setSaveErrors(stripKey)
    showToast(`Dikembalikan ke asli: ${item.name}`, 'info')
  }

  const handleDownload = (item: MediaItem) => {
    const fileToDownload = editedFiles[item.id]
    if (!fileToDownload) return
    triggerDownload(fileToDownload, `edited_${item.name}`)
    showToast(`Mengunduh edited_${item.name}`, 'ok')
  }

  const handleDownloadSmart = (item: MediaItem, fields: EditableMetadata) => {
    const fileToDownload = editedFiles[item.id] ?? item.file
    const idx = Math.max(1, items.findIndex((i) => i.id === item.id) + 1)
    const meta = editedMetaCache[item.id] ?? metaCache[item.id] ?? null
    const smartName = buildSmartFilename(item.name, item.ext, fields, meta, idx)
    triggerDownload(fileToDownload, smartName)
    showToast(`Mengunduh ${smartName}`, 'ok')
  }

  // Handler Export & Import CSV (Microstock)
  const handleExportCsv = async () => {
    if (items.length === 0) return
    try {
      const rows = []
      for (const item of items) {
        const meta =
          editedMetaCache[item.id] ??
          metaCache[item.id] ??
          (await readAllMetadata(editedFiles[item.id] ?? item.file))
        const f = extractEditableMetadata(meta)
        rows.push({ filename: item.name, ...f })
      }
      const blob = new Blob([buildCsv(rows)], { type: 'text/csv;charset=utf-8' })
      triggerDownload(blob, 'meta-editor-microstock.csv')
      showToast(`CSV diekspor (${rows.length} baris)`, 'ok')
    } catch {
      showToast('Gagal mengekspor file CSV', 'error')
    }
  }

  const handleImportCsv = async (file: File) => {
    try {
      const text = await file.text()
      const rows = parseCsv(text)
      if (rows.length === 0) {
        showToast('CSV kosong atau header tidak valid', 'error')
        return
      }
      let updatedCount = 0
      for (const row of rows) {
        const target = items.find(
          (i) => i.name.toLowerCase() === row.filename.toLowerCase(),
        )
        if (!target) continue
        const sourceFile = editedFiles[target.id] ?? target.file
        const newFile = await writeFileMetadata(sourceFile, {
          fields: {
            title: row.title,
            description: row.description,
            keywords: row.keywords,
            creator: row.creator,
            rights: row.rights,
          },
          removeGps: false,
          removeC2pa: false,
        })
        const updatedMeta = await readAllMetadata(newFile)
        setEditedFiles((prev) => ({ ...prev, [target.id]: newFile }))
        setEditedMetaCache((prev) => ({ ...prev, [target.id]: updatedMeta }))
        updatedCount += 1
      }
      showToast(`Impor CSV selesai: ${updatedCount} file diperbarui`, 'ok')
    } catch {
      showToast('Gagal mengimpor file CSV', 'error')
    }
  }

  // Handler Batch, Template, Cari & Ganti, ZIP
  const handleSaveTemplate = (name: string, fields: EditableMetadata) => {
    const next = [...templates, { id: `tpl-${Date.now()}`, name, fields: { ...fields } }]
    setTemplates(next)
    saveTemplates(next)
    showToast(`Template "${name}" disimpan`, 'ok')
  }

  const handleDeleteTemplate = (id: string) => {
    const next = templates.filter((t) => t.id !== id)
    setTemplates(next)
    saveTemplates(next)
    showToast('Template dihapus', 'info')
  }

  const handleApplyBatch = async (req: BatchApplyRequest) => {
    setIsBatchRunning(true)
    setBatchError(null)
    try {
      for (let i = 0; i < items.length; i += 1) {
        const item = items[i]
        setBatchProgress(`Memproses ${i + 1}/${items.length}: ${item.name}...`)
        const currentMeta =
          editedMetaCache[item.id] ??
          metaCache[item.id] ??
          (await readAllMetadata(editedFiles[item.id] ?? item.file))
        const merged = extractEditableMetadata(currentMeta)
        const keys: Array<keyof EditableMetadata> = [
          'title',
          'description',
          'keywords',
          'creator',
          'rights',
        ]
        for (const key of keys) {
          if (req.enabledFields[key]) merged[key] = req.fields[key]
        }
        const sourceFile = editedFiles[item.id] ?? item.file
        const newFile = await writeFileMetadata(sourceFile, {
          fields: merged,
          removeGps: req.removeGps,
          removeC2pa: req.removeC2pa,
        })
        const updatedMeta = await readAllMetadata(newFile)
        setMetaCache((prev) => (prev[item.id] ? prev : { ...prev, [item.id]: currentMeta }))
        setEditedFiles((prev) => ({ ...prev, [item.id]: newFile }))
        setEditedMetaCache((prev) => ({ ...prev, [item.id]: updatedMeta }))
      }
      setBatchProgress(`Selesai menerapkan ke ${items.length} file!`)
      showToast(`Batch selesai (${items.length} file)`, 'ok')
    } catch (err) {
      setBatchError(err instanceof Error ? err.message : String(err))
      showToast('Proses batch gagal', 'error')
    } finally {
      setIsBatchRunning(false)
    }
  }

  const handleApplyFindReplace = async (options: FindReplaceOptions) => {
    setIsBatchRunning(true)
    setBatchError(null)
    let modifiedCount = 0
    try {
      for (let i = 0; i < items.length; i += 1) {
        const item = items[i]
        setBatchProgress(`Memeriksa ${i + 1}/${items.length}: ${item.name}...`)
        const currentMeta =
          editedMetaCache[item.id] ??
          metaCache[item.id] ??
          (await readAllMetadata(editedFiles[item.id] ?? item.file))
        const currentFields = extractEditableMetadata(currentMeta)
        const { updated, changed } = applyFindReplace(currentFields, options)
        if (!changed) continue
        const sourceFile = editedFiles[item.id] ?? item.file
        const newFile = await writeFileMetadata(sourceFile, {
          fields: updated,
          removeGps: false,
          removeC2pa: false,
        })
        const updatedMeta = await readAllMetadata(newFile)
        setMetaCache((prev) => (prev[item.id] ? prev : { ...prev, [item.id]: currentMeta }))
        setEditedFiles((prev) => ({ ...prev, [item.id]: newFile }))
        setEditedMetaCache((prev) => ({ ...prev, [item.id]: updatedMeta }))
        modifiedCount += 1
      }
      setBatchProgress(`Selesai: ${modifiedCount} dari ${items.length} file berubah.`)
      showToast(`${modifiedCount} file diperbarui`, 'ok')
    } catch (err) {
      setBatchError(err instanceof Error ? err.message : String(err))
      showToast('Cari & ganti gagal', 'error')
    } finally {
      setIsBatchRunning(false)
    }
  }

  const handleDownloadZip = async (onlyEdited: boolean) => {
    setIsBatchRunning(true)
    setBatchError(null)
    try {
      const targetFiles = items
        .map((item) => editedFiles[item.id] ?? (onlyEdited ? null : item.file))
        .filter((file): file is File => file !== null)
      if (targetFiles.length === 0) {
        setBatchError('Tidak ada file yang siap dikemas ke ZIP.')
        return
      }
      setBatchProgress(`Mengemas ${targetFiles.length} file ke ZIP...`)
      const zipBlob = await createZipBlob(targetFiles)
      triggerDownload(zipBlob, 'meta-editor-hasil.zip')
      setBatchProgress(`ZIP berisi ${targetFiles.length} file berhasil diunduh.`)
      showToast(`ZIP diunduh (${targetFiles.length} file)`, 'ok')
    } catch (err) {
      setBatchError(err instanceof Error ? err.message : String(err))
      showToast('Gagal membuat ZIP', 'error')
    } finally {
      setIsBatchRunning(false)
    }
  }

  const editedCount = Object.keys(editedFiles).length

  return (
    <div
      className="min-h-screen bg-[#090D16] text-[#F4F4F6] flex flex-col"
      onDragOver={(e) => {
        e.preventDefault()
        setIsDragging(true)
      }}
      onDragLeave={(e) => {
        if (e.currentTarget === e.target) setIsDragging(false)
      }}
      onDrop={(e) => {
        e.preventDefault()
        setIsDragging(false)
        handleFiles(e.dataTransfer.files)
      }}
    >
      {/* Header Utama */}
      <header className="border-b-4 border-[#F4F4F6] bg-[#121629] px-4 py-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <img
            src="/favicon.svg"
            alt="Logo Meta Editor"
            className="w-8 h-8 border-2 border-[#F4B41A] bg-[#090D16] rounded-none"
          />
          <div className="flex flex-col">
            <h1 className="text-xs sm:text-sm font-bold text-[#F4B41A] tracking-wide">
              META EDITOR
            </h1>
            <span className="text-[9px] text-[#A7B1D1]">
              JRPG EDITION · 100% LOKAL &amp; OFFLINE
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={items.length === 0}
            onClick={() => void handleExportCsv()}
            className="jrpg-btn bg-[#2E8B57] hover:bg-[#3aa96a] disabled:opacity-40 text-[#F4F4F6] font-bold text-[10px] px-3 py-2 cursor-pointer rounded-none"
          >
            CSV ↓
          </button>

          <button
            type="button"
            disabled={items.length === 0}
            onClick={() => csvInputRef.current?.click()}
            className="jrpg-btn bg-[#1F2A48] hover:bg-[#1A2238] disabled:opacity-40 text-[#F4B41A] border-[#F4B41A] font-bold text-[10px] px-3 py-2 cursor-pointer rounded-none"
          >
            CSV ↑
          </button>

          <button
            type="button"
            onClick={() => {
              setBatchError(null)
              setBatchProgress(null)
              setShowBatch(true)
            }}
            className="jrpg-btn inline-flex items-center gap-1.5 bg-[#3B82F6] hover:bg-[#5b9bff] text-[#F4F4F6] font-bold text-[10px] px-3 py-2 cursor-pointer rounded-none"
          >
            <PixelLayers className="w-3.5 h-3.5" />
            <span>MASSAL &amp; ZIP</span>
          </button>

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="jrpg-btn bg-[#F4B41A] hover:bg-[#ffd15c] text-[#121629] font-bold text-[10px] px-3 py-2 cursor-pointer rounded-none"
          >
            + PILIH FILE
          </button>

          {items.length > 0 && (
            <button
              type="button"
              onClick={handleClearAll}
              className="jrpg-btn inline-flex items-center gap-1.5 bg-[#E63946] hover:bg-[#ff5360] text-[#F4F4F6] font-bold text-[10px] px-3 py-2 cursor-pointer rounded-none"
            >
              <PixelTrash className="w-3.5 h-3.5" />
              <span>HAPUS</span>
            </button>
          )}

          <input
            ref={csvInputRef}
            type="file"
            accept=".csv,text/csv"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0]
              if (f) void handleImportCsv(f)
              e.target.value = ''
            }}
          />
          <input
            ref={fileInputRef}
            type="file"
            multiple
            accept="image/*,video/*"
            className="hidden"
            onChange={(e) => {
              if (e.target.files) handleFiles(e.target.files)
              e.target.value = ''
            }}
          />
        </div>
      </header>

      {/* Peringatan Format Tidak Didukung */}
      {uploadNotice && (
        <div className="mx-4 mt-3 border-2 border-[#E63946] bg-[#E63946]/20 px-3 py-2 flex items-center justify-between gap-3 text-xs text-[#F4F4F6] shadow-[3px_3px_0px_0px_#090D16] rounded-none">
          <span>! {uploadNotice}</span>
          <button
            type="button"
            onClick={() => setUploadNotice(null)}
            className="text-[10px] font-bold text-[#F4B41A] cursor-pointer"
          >
            TUTUP
          </button>
        </div>
      )}

      {/* Konten Utama */}
      <main className="flex-1 p-4 grid grid-cols-1 md:grid-cols-[290px_1fr] gap-4 items-start">
        <aside className="jrpg-box p-3 flex flex-col gap-3 md:max-h-[calc(100vh-110px)] md:overflow-y-auto rounded-none">
          <div className="flex items-center justify-between border-b-2 border-[#F4F4F6]/30 pb-2">
            <span className="text-[10px] font-bold text-[#F4B41A]">
              DAFTAR FILE ({items.length})
            </span>
            <PixelSliders className="w-4 h-4 text-[#A7B1D1]" />
          </div>

          {items.length === 0 ? (
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className={`border-2 border-dashed p-5 text-center flex flex-col items-center gap-2 cursor-pointer transition-colors rounded-none ${
                isDragging
                  ? 'border-[#F4B41A] bg-[#F4B41A]/15'
                  : 'border-[#F4F4F6]/50 bg-[#121629] hover:border-[#F4B41A]'
              }`}
            >
              <PixelShield className="w-6 h-6 text-[#3B82F6]" />
              <span className="text-[9px] font-bold text-[#F4F4F6]">
                DRAG &amp; DROP FILE
              </span>
              <span className="text-xs text-[#A7B1D1]">
                Atau klik untuk memilih foto / video
              </span>
            </button>
          ) : (
            <ul className="flex flex-col gap-2">
              {items.map((item) => {
                const isActive = item.id === selectedId
                const isEdited = Boolean(editedFiles[item.id])
                return (
                  <li
                    key={item.id}
                    className={`border-2 flex items-center gap-2 p-2 shadow-[2px_2px_0px_0px_#090D16] rounded-none ${
                      isActive
                        ? 'border-[#F4B41A] bg-[#1A2238]'
                        : 'border-[#F4F4F6]/50 bg-[#121629] hover:border-[#F4F4F6]'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => setSelectedId(item.id)}
                      className="flex-1 min-w-0 flex items-center gap-2 text-left cursor-pointer"
                    >
                      <span className="text-[10px] text-[#F4B41A] w-3 shrink-0">
                        {isActive ? <span className="jrpg-cursor">▶</span> : ''}
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="text-[10px] font-bold text-[#F4F4F6] truncate">
                          {item.name}
                        </p>
                        <div className="flex items-center gap-2 text-[9px] text-[#A7B1D1] pt-0.5">
                          <span>{item.ext.replace('.', '').toUpperCase()}</span>
                          <span>·</span>
                          <span>{formatBytes(item.size)}</span>
                          {isEdited && (
                            <span className="text-[#2E8B57] font-bold">OK</span>
                          )}
                        </div>
                      </div>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleRemoveItem(item.id)}
                      aria-label={`Hapus ${item.name}`}
                      className="p-1 text-[#E63946] hover:text-[#ff6b76] cursor-pointer shrink-0"
                    >
                      <PixelTrash className="w-3.5 h-3.5" />
                    </button>
                  </li>
                )
              })}
            </ul>
          )}
        </aside>

        {selectedItem ? (
          <MetadataInspector
            item={selectedItem}
            originalMeta={metaCache[selectedItem.id] ?? null}
            editedMeta={editedMetaCache[selectedItem.id] ?? null}
            editedFile={editedFiles[selectedItem.id] ?? null}
            isLoading={loadingId === selectedItem.id}
            isSaving={savingId === selectedItem.id}
            error={metaErrors[selectedItem.id] ?? null}
            saveError={saveErrors[selectedItem.id] ?? null}
            clipboardMeta={clipboardMeta}
            onRetry={() => void loadMetadata(selectedItem)}
            onSave={(fields, options) => void handleSave(selectedItem, fields, options)}
            onReset={() => handleReset(selectedItem)}
            onDownload={() => handleDownload(selectedItem)}
            onDownloadSmart={(fields) => handleDownloadSmart(selectedItem, fields)}
            onCopyMeta={(fields) => {
              setClipboardMeta({ ...fields })
              showToast('Metadata disalin ke clipboard aplikasi', 'info')
            }}
          />
        ) : (
          <section className="jrpg-box p-8 flex flex-col items-center justify-center text-center gap-3 min-h-[320px] rounded-none">
            <PixelShield className="w-8 h-8 text-[#F4B41A]" />
            <h2 className="text-xs font-bold text-[#F4B41A]">
              SIAP MEMERIKSA METADATA
            </h2>
            <p className="text-sm text-[#A7B1D1] max-w-md">
              Masukkan foto atau video untuk membaca, menganalisis C2PA/GPS, mengedit metadata, dan membersihkan jejak digital secara lokal di browser.
            </p>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="jrpg-btn bg-[#3B82F6] hover:bg-[#5b9bff] text-[#F4F4F6] font-bold text-[10px] px-4 py-2 cursor-pointer rounded-none mt-1"
            >
              + PILIH FOTO / VIDEO
            </button>
          </section>
        )}
      </main>

      {/* Modal Massal & ZIP */}
      {showBatch && (
        <BatchPanel
          fileCount={items.length}
          editedCount={editedCount}
          templates={templates}
          isRunning={isBatchRunning}
          progressText={batchProgress}
          batchError={batchError}
          onClose={() => setShowBatch(false)}
          onSaveTemplate={handleSaveTemplate}
          onDeleteTemplate={handleDeleteTemplate}
          onApplyBatch={(req) => void handleApplyBatch(req)}
          onApplyFindReplace={(opts) => void handleApplyFindReplace(opts)}
          onDownloadZip={(onlyEdited) => void handleDownloadZip(onlyEdited)}
        />
      )}

      {/* Notifikasi Toast JRPG */}
      {toast && (
        <div
          role="status"
          className={`fixed bottom-4 right-4 z-50 border-2 px-3 py-2 text-[10px] font-bold shadow-[4px_4px_0px_0px_#090D16] rounded-none ${
            toast.tone === 'ok'
              ? 'border-[#F4B41A] bg-[#2E8B57] text-[#F4F4F6]'
              : toast.tone === 'error'
                ? 'border-[#F4F4F6] bg-[#E63946] text-[#F4F4F6]'
                : 'border-[#F4B41A] bg-[#1F2A48] text-[#F4F4F6]'
          }`}
        >
          ▶ {toast.message}
        </div>
      )}

      {/* Footer Tanda Pengenal */}
      <footer className="mt-2 border-t-2 border-[#F4F4F6]/30 bg-[#121629] px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-[9px] text-[#A7B1D1]">
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-bold text-[#F4B41A]">META EDITOR v0.3.0</span>
          <span>·</span>
          <span>100% LOKAL &amp; OFFLINE</span>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span className="hidden sm:inline text-[#A7B1D1]/70">
            ↑↓ FILE · 1-6 TAB · CTRL+S SIMPAN
          </span>
          <a
            href={GITHUB_URL}
            target="_blank"
            rel="noreferrer"
            className="jrpg-btn bg-[#3B82F6] hover:bg-[#5b9bff] text-[#F4F4F6] font-bold text-[9px] px-2.5 py-1 rounded-none"
          >
            GITHUB ↗
          </a>
          <span>BY</span>
          <span className="font-bold text-[#F4F4F6] border-2 border-[#F4B41A] bg-[#090D16] px-2 py-0.5">
            Rafif Musyaffa
          </span>
        </div>
      </footer>
    </div>
  )
}

export default App
