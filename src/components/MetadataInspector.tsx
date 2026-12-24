import { useEffect, useMemo, useState } from 'react'
import {
  buildJsonReport,
  buildTextReport,
  detectSensitiveData,
  parseCustomArgs,
} from '../lib/advancedTools'
import {
  extractEditableMetadata,
  getC2paTags,
  getGpsTags,
  groupMetadata,
} from '../lib/exiftool'
import type { EditableMetadata, RawMetadata } from '../lib/exiftool'
import {
  analyzeC2pa,
  buildMetadataSummary,
  GROUP_DESCRIPTIONS,
} from '../lib/metadataSummary'
import { buildTimeShiftArgs, checkPlatformRules } from '../lib/proTools'
import type { StockPlatform } from '../lib/proTools'
import { formatBytes } from '../types/media'
import type { MediaItem } from '../types/media'
import { HistogramCanvas } from './HistogramCanvas'
import { PixelShield, PixelSliders, PixelTrash } from './PixelIcons'

type InspectorTab = 'summary' | 'c2pa' | 'edit' | 'diff' | 'tools' | 'all'

export interface SaveOptions {
  removeGps: boolean
  removeC2pa: boolean
  scrubAll?: boolean
  socialClean?: boolean
  customArgs?: string[]
}

interface MetadataInspectorProps {
  item: MediaItem
  originalMeta: RawMetadata | null
  editedMeta: RawMetadata | null
  editedFile: File | null
  isLoading: boolean
  isSaving: boolean
  error: string | null
  saveError: string | null
  clipboardMeta: EditableMetadata | null
  onRetry: () => void
  onSave: (fields: EditableMetadata, options: SaveOptions) => void
  onReset: () => void
  onDownload: () => void
  onDownloadSmart: (fields: EditableMetadata) => void
  onCopyMeta: (fields: EditableMetadata) => void
}

const FIELD_LABELS: Array<{
  key: keyof EditableMetadata
  label: string
  placeholder: string
  multiline?: boolean
}> = [
  { key: 'title', label: 'JUDUL', placeholder: 'Contoh: Matahari Terbenam di Pantai' },
  {
    key: 'description',
    label: 'DESKRIPSI',
    placeholder: 'Keterangan singkat foto atau video...',
    multiline: true,
  },
  {
    key: 'keywords',
    label: 'KEYWORD (KOMA)',
    placeholder: 'Contoh: alam, pantai, senja, indonesia',
  },
  { key: 'creator', label: 'PEMBUAT / AUTHOR', placeholder: 'Nama kamu' },
  { key: 'rights', label: 'HAK CIPTA', placeholder: 'Contoh: Copyright 2026 Nama Kamu' },
]

function cleanKeywords(raw: string): string {
  const parts = raw
    .split(/[,;\n\r]+/)
    .map((item) => item.trim().toLowerCase())
    .filter((item) => item.length > 0)
  const unique = Array.from(new Set(parts))
  unique.sort((a, b) => a.localeCompare(b))
  return unique.join(', ')
}

function countKeywords(raw: string): number {
  return raw
    .split(/[,;\n\r]+/)
    .map((item) => item.trim())
    .filter((item) => item.length > 0).length
}

function calculatePrivacyHp(gpsCount: number, sensitiveCount: number): number {
  let score = 100
  if (gpsCount > 0) score -= 45
  score -= Math.min(55, sensitiveCount * 10)
  return Math.max(0, Math.min(100, score))
}

function calculateSeoMp(
  form: EditableMetadata,
  checks: Array<{ level: 'ok' | 'warn' | 'error' | string }>,
): number {
  let score = 0
  if (form.title.trim().length > 0) score += 25
  if (form.description.trim().length > 0) score += 20
  const kwCount = countKeywords(form.keywords)
  if (kwCount >= 15) score += 35
  else if (kwCount >= 5) score += 20
  else if (kwCount > 0) score += 10
  if (form.creator.trim().length > 0) score += 10
  if (form.rights.trim().length > 0) score += 10

  const penalty = checks.filter((c) => c.level === 'warn' || c.level === 'error').length * 5
  return Math.max(0, Math.min(100, score - penalty))
}

export function MetadataInspector({
  item,
  originalMeta,
  editedMeta,
  editedFile,
  isLoading,
  isSaving,
  error,
  saveError,
  clipboardMeta,
  onRetry,
  onSave,
  onReset,
  onDownload,
  onDownloadSmart,
  onCopyMeta,
}: MetadataInspectorProps) {
  const [activeTab, setActiveTab] = useState<InspectorTab>('summary')
  const [filterQuery, setFilterQuery] = useState('')
  const [removeGps, setRemoveGps] = useState(false)
  const [removeC2pa, setRemoveC2pa] = useState(false)
  const [socialClean, setSocialClean] = useState(false)
  const [customArgsRaw, setCustomArgsRaw] = useState('')
  const [platform, setPlatform] = useState<StockPlatform>('adobe')
  const [timeShiftHours, setTimeShiftHours] = useState<string>('0')

  const currentMeta = editedMeta ?? originalMeta

  const initialForm = useMemo<EditableMetadata>(
    () =>
      currentMeta
        ? extractEditableMetadata(currentMeta)
        : { title: '', description: '', keywords: '', creator: '', rights: '' },
    [currentMeta],
  )

  const [form, setForm] = useState<EditableMetadata>(initialForm)

  useEffect(() => {
    setForm(initialForm)
    setRemoveGps(false)
    setRemoveC2pa(false)
    setSocialClean(false)
    setCustomArgsRaw('')
    setTimeShiftHours('0')
  }, [item.id, initialForm])

  const originalForm = useMemo<EditableMetadata>(
    () =>
      originalMeta
        ? extractEditableMetadata(originalMeta)
        : { title: '', description: '', keywords: '', creator: '', rights: '' },
    [originalMeta],
  )

  const summary = useMemo(
    () => (currentMeta ? buildMetadataSummary(currentMeta) : { sections: [], gpsLink: null }),
    [currentMeta],
  )
  const c2paAnalysis = useMemo(
    () => (currentMeta ? analyzeC2pa(currentMeta) : null),
    [currentMeta],
  )
  const sensitiveFindings = useMemo(
    () => (currentMeta ? detectSensitiveData(currentMeta) : []),
    [currentMeta],
  )
  const microstockChecks = useMemo(
    () => checkPlatformRules(form, platform),
    [form, platform],
  )

  const gpsTags = useMemo(() => (currentMeta ? getGpsTags(currentMeta) : []), [currentMeta])
  const c2paTags = useMemo(() => (currentMeta ? getC2paTags(currentMeta) : []), [currentMeta])
  const originalGpsCount = useMemo(
    () => (originalMeta ? getGpsTags(originalMeta).length : 0),
    [originalMeta],
  )
  const originalC2paCount = useMemo(
    () => (originalMeta ? getC2paTags(originalMeta).length : 0),
    [originalMeta],
  )

  const keywordCount = useMemo(() => countKeywords(form.keywords), [form.keywords])

  const privacyHp = useMemo(
    () => calculatePrivacyHp(gpsTags.length, sensitiveFindings.length),
    [gpsTags.length, sensitiveFindings.length],
  )

  const seoMp = useMemo(
    () => calculateSeoMp(form, microstockChecks),
    [form, microstockChecks],
  )

  const handleCleanKeywords = () => {
    setForm((prev) => ({ ...prev, keywords: cleanKeywords(prev.keywords) }))
  }

  const grouped = useMemo(() => {
    if (!currentMeta) return []
    const allGroups = groupMetadata(currentMeta)
    const q = filterQuery.trim().toLowerCase()

    return Object.entries(allGroups)
      .map(([groupName, entries]) => {
        const filtered = q
          ? entries.filter(
              ([tag, val]) =>
                groupName.toLowerCase().includes(q) ||
                tag.toLowerCase().includes(q) ||
                val.toLowerCase().includes(q),
            )
          : entries
        return [groupName, filtered] as const
      })
      .filter(([, entries]) => entries.length > 0)
      .sort(([a], [b]) => a.localeCompare(b))
  }, [currentMeta, filterQuery])

  const totalTags = currentMeta
    ? Object.keys(currentMeta).filter((k) => k !== 'SourceFile').length
    : 0

  const diffRows = useMemo(() => {
    const compareTarget = editedMeta ? extractEditableMetadata(editedMeta) : form
    return FIELD_LABELS.map(({ key, label }) => ({
      label,
      before: originalForm[key],
      after: compareTarget[key],
      changed: originalForm[key] !== compareTarget[key],
    }))
  }, [editedMeta, form, originalForm])

  const changedCount = diffRows.filter((r) => r.changed).length

  const exportReport = (format: 'txt' | 'json') => {
    if (!currentMeta) return
    const content =
      format === 'txt'
        ? buildTextReport(item.name, currentMeta)
        : buildJsonReport(item.name, currentMeta)
    const blob = new Blob([content], {
      type: format === 'txt' ? 'text/plain;charset=utf-8' : 'application/json;charset=utf-8',
    })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = `${item.name}.metadata.${format}`
    document.body.appendChild(link)
    link.click()
    link.remove()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
  }

  const handleScrubAll = () => {
    const confirmed = window.confirm(
      `Hapus SEMUA metadata (-all=) dari salinan "${item.name}"?\n\nFile asli tetap aman, tapi semua EXIF, IPTC, XMP, komentar, dan GPS di salinan akan dibersihkan.`,
    )
    if (!confirmed) return
    const customArgs = parseCustomArgs(customArgsRaw)
    onSave(form, {
      removeGps: false,
      removeC2pa: false,
      scrubAll: true,
      customArgs,
    })
  }

  const handleSocialPreset = () => {
    const customArgs = parseCustomArgs(customArgsRaw)
    onSave(form, {
      removeGps: true,
      removeC2pa: false,
      socialClean: true,
      customArgs,
    })
  }

  // Shortcut Keyboard: 1-6 pindah tab, Ctrl+S simpan salinan
  useEffect(() => {
    const tabOrder: InspectorTab[] = ['summary', 'c2pa', 'edit', 'diff', 'tools', 'all']
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
        e.preventDefault()
        if (!isSaving && currentMeta) {
          onSave(form, {
            removeGps,
            removeC2pa,
            socialClean,
            customArgs: parseCustomArgs(customArgsRaw),
          })
        }
        return
      }

      const target = e.target as HTMLElement | null
      const isTyping =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.isContentEditable)
      if (isTyping) return

      const digit = Number(e.key)
      if (digit >= 1 && digit <= tabOrder.length) {
        setActiveTab(tabOrder[digit - 1])
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [isSaving, currentMeta, form, removeGps, removeC2pa, socialClean, customArgsRaw, onSave])

  const tabClass = (tab: InspectorTab) =>
    `jrpg-btn inline-flex items-center gap-1.5 text-[9px] font-bold px-2.5 py-1.5 cursor-pointer rounded-none ${
      activeTab === tab
        ? 'bg-[#F4B41A] text-[#121629]'
        : 'bg-[#121629] text-[#F4F4F6] hover:bg-[#1A2238] hover:text-[#F4B41A] border-[#F4F4F6]'
    }`

  const renderTabButton = (tab: InspectorTab, label: string) => (
    <button type="button" onClick={() => setActiveTab(tab)} className={tabClass(tab)}>
      {activeTab === tab && <span className="jrpg-cursor">▶</span>}
      <span>{label}</span>
    </button>
  )

  return (
    <section className="jrpg-box p-4 flex flex-col gap-4 md:h-[calc(100vh-80px)] md:overflow-y-auto rounded-none">
      {/* Header status file + pratinjau */}
      <div className="grid grid-cols-1 lg:grid-cols-[240px_1fr] gap-4 items-start">
        <div className="border-4 border-[#F4F4F6] bg-[#090D16] overflow-hidden flex items-center justify-center aspect-video lg:aspect-[4/3] shadow-[4px_4px_0px_0px_#090D16] rounded-none">
          {item.kind === 'video' ? (
            <video
              key={item.previewUrl}
              src={item.previewUrl}
              controls
              playsInline
              className="w-full h-full object-contain bg-black"
            />
          ) : (
            <img
              key={item.previewUrl}
              src={item.previewUrl}
              alt={`Pratinjau ${item.name}`}
              className="w-full h-full object-contain"
            />
          )}
        </div>

        <div className="flex flex-col gap-2 min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[9px] font-bold px-2 py-1 bg-[#3B82F6] text-[#F4F4F6] border-2 border-[#090D16] shadow-[2px_2px_0px_0px_#090D16] rounded-none">
              {item.ext.replace('.', '').toUpperCase()} · {item.kind === 'video' ? 'VIDEO' : 'FOTO'}
            </span>
            <span className="text-[9px] font-bold px-2 py-1 bg-[#121629] text-[#F4F4F6] border-2 border-[#F4F4F6] rounded-none">
              ASLI: {formatBytes(item.size)}
            </span>
            {editedFile && (
              <span className="text-[9px] font-bold px-2 py-1 bg-[#2E8B57] text-[#F4F4F6] border-2 border-[#090D16] shadow-[2px_2px_0px_0px_#090D16] rounded-none">
                SALINAN: {formatBytes(editedFile.size)}
              </span>
            )}
            {currentMeta && (
              <span className="text-[9px] font-bold px-2 py-1 bg-[#121629] text-[#F4B41A] border-2 border-[#F4B41A] rounded-none">
                {totalTags} TAG
              </span>
            )}
          </div>

          <h2 className="text-xs font-bold text-[#F4F4F6] break-all pt-0.5">
            {item.name}
          </h2>

          {currentMeta && (
            <div className="flex flex-wrap gap-2 pt-1">
              {gpsTags.length > 0 && (
                <div className="inline-flex items-center gap-1.5 text-[9px] font-bold px-2 py-1 border-2 border-[#090D16] bg-[#E63946] text-[#F4F4F6] shadow-[2px_2px_0px_0px_#090D16] rounded-none">
                  <span>! GPS ({gpsTags.length} TAG)</span>
                </div>
              )}
              {c2paTags.length > 0 ? (
                <button
                  type="button"
                  onClick={() => setActiveTab('c2pa')}
                  className="jrpg-btn inline-flex items-center gap-1.5 text-[9px] font-bold px-2 py-1 bg-[#3B82F6] hover:bg-[#5b9bff] text-[#F4F4F6] cursor-pointer rounded-none"
                >
                  <span>C2PA ({c2paTags.length}) · ANALISIS</span>
                </button>
              ) : (
                <div className="inline-flex items-center gap-1.5 text-[9px] font-bold px-2 py-1 border-2 border-[#F4F4F6]/50 bg-[#121629] text-[#A7B1D1] rounded-none">
                  <PixelShield className="w-3 h-3 text-[#2E8B57]" />
                  <span>C2PA: KOSONG</span>
                </div>
              )}
              {editedFile && (
                <div className="inline-flex items-center gap-1.5 text-[9px] font-bold px-2 py-1 border-2 border-[#2E8B57] bg-[#2E8B57]/20 text-[#F4F4F6] rounded-none">
                  <span>OK: SALINAN SIAP</span>
                </div>
              )}
            </div>
          )}

          {/* Bar Status JRPG: Privasi (HP) & SEO (MP) */}
          {currentMeta && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1 max-w-xl">
              <div className="border-2 border-[#F4F4F6] bg-[#121629] px-2.5 py-1.5 shadow-[2px_2px_0px_0px_#090D16] rounded-none">
                <div className="flex items-center justify-between text-[9px] font-bold mb-1">
                  <span className="text-[#F4F4F6]">HP PRIVASI</span>
                  <span
                    className={
                      privacyHp >= 80
                        ? 'text-[#2E8B57]'
                        : privacyHp >= 45
                          ? 'text-[#F4B41A]'
                          : 'text-[#E63946]'
                    }
                  >
                    {privacyHp}/100
                  </span>
                </div>
                <div className="w-full h-3 border-2 border-[#F4F4F6] bg-[#090D16] p-0.5 rounded-none">
                  <div
                    className={`h-full transition-all duration-300 ${
                      privacyHp >= 80
                        ? 'bg-[#2E8B57]'
                        : privacyHp >= 45
                          ? 'bg-[#F4B41A]'
                          : 'bg-[#E63946]'
                    }`}
                    style={{ width: `${privacyHp}%` }}
                  />
                </div>
              </div>

              <div className="border-2 border-[#F4F4F6] bg-[#121629] px-2.5 py-1.5 shadow-[2px_2px_0px_0px_#090D16] rounded-none">
                <div className="flex items-center justify-between text-[9px] font-bold mb-1">
                  <span className="text-[#F4F4F6]">MP SEO</span>
                  <span className="text-[#3B82F6]">{seoMp}/100</span>
                </div>
                <div className="w-full h-3 border-2 border-[#F4F4F6] bg-[#090D16] p-0.5 rounded-none">
                  <div
                    className="h-full bg-[#3B82F6] transition-all duration-300"
                    style={{ width: `${seoMp}%` }}
                  />
                </div>
              </div>
            </div>
          )}

          {editedFile && (
            <div className="flex flex-wrap gap-2 pt-1">
              <button
                type="button"
                onClick={onDownload}
                className="jrpg-btn inline-flex items-center gap-2 bg-[#2E8B57] hover:bg-[#3aa96a] text-[#F4F4F6] font-bold text-[10px] px-3 py-2 cursor-pointer rounded-none"
              >
                <span>▼ UNDUH SALINAN</span>
              </button>
              <button
                type="button"
                onClick={() => onDownloadSmart(form)}
                className="jrpg-btn inline-flex items-center gap-2 bg-[#3B82F6] hover:bg-[#5b9bff] text-[#F4F4F6] font-bold text-[10px] px-3 py-2 cursor-pointer rounded-none"
              >
                <span>▼ SMART RENAME</span>
              </button>
              <button
                type="button"
                onClick={onReset}
                disabled={isSaving}
                className="jrpg-btn inline-flex items-center gap-2 bg-[#121629] hover:bg-[#1A2238] disabled:opacity-50 text-[#F4F4F6] border-[#F4F4F6] font-bold text-[10px] px-3 py-2 cursor-pointer rounded-none"
              >
                <span>↺ RESET KE ASLI</span>
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Tab Navigasi */}
      <div className="border-t-2 border-[#F4F4F6]/40 pt-3 flex flex-wrap gap-2">
        {renderTabButton('summary', 'RINGKASAN')}
        {renderTabButton('c2pa', `C2PA (${c2paTags.length})`)}
        {renderTabButton('edit', 'EDIT')}
        {renderTabButton('diff', `DIFF (${changedCount})`)}
        {renderTabButton('tools', 'ANALISIS & EKSPOR')}
        {renderTabButton('all', `SEMUA (${totalTags})`)}
      </div>

      {/* Loading / Error */}
      {isLoading && (
        <div className="border-2 border-[#F4B41A] bg-[#121629] p-6 flex flex-col items-center justify-center gap-2 text-center shadow-[4px_4px_0px_0px_#090D16] rounded-none">
          <PixelSliders className="w-6 h-6 text-[#F4B41A]" />
          <p className="text-[10px] font-bold text-[#F4B41A]">MEMBACA METADATA...</p>
          <div className="w-48 h-4 border-2 border-[#F4F4F6] bg-[#1F2A48] p-0.5 rounded-none">
            <div className="h-full w-2/3 bg-[#3B82F6] animate-pulse" />
          </div>
          <p className="text-xs text-[#A7B1D1]">
            Pemuatan pertama ExifTool WASM (~25 MB), mohon tunggu.
          </p>
        </div>
      )}

      {error && !isLoading && (
        <div className="border-2 border-[#E63946] bg-[#E63946]/20 p-4 flex flex-col gap-3 shadow-[4px_4px_0px_0px_#090D16] rounded-none">
          <p className="text-sm text-[#F4F4F6] break-words">ERROR: {error}</p>
          <div>
            <button
              type="button"
              onClick={onRetry}
              className="jrpg-btn bg-[#E63946] hover:bg-[#ff5360] text-[#F4F4F6] text-[10px] font-bold px-3 py-1.5 cursor-pointer rounded-none"
            >
              COBA LAGI
            </button>
          </div>
        </div>
      )}

      {/* TAB 1: RINGKASAN */}
      {currentMeta && !isLoading && !error && activeTab === 'summary' && (
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-3 pb-2">
          {summary.sections.map((section) => (
            <div
              key={section.title}
              className="border-2 border-[#F4F4F6] bg-[#121629] p-3 flex flex-col gap-2 shadow-[3px_3px_0px_0px_#090D16] rounded-none"
            >
              <div className="flex items-center justify-between gap-2 border-b-2 border-[#F4F4F6]/30 pb-1.5">
                <h3 className="text-[10px] font-bold text-[#F4B41A]">
                  {section.title.toUpperCase()}
                </h3>
                {section.title === 'Lokasi GPS' && summary.gpsLink && (
                  <a
                    href={summary.gpsLink}
                    target="_blank"
                    rel="noreferrer"
                    className="jrpg-btn bg-[#E63946] text-[#F4F4F6] text-[8px] font-bold px-2 py-0.5 rounded-none"
                  >
                    CEK PETA ↗
                  </a>
                )}
              </div>
              <dl className="flex flex-col gap-1.5">
                {section.items.map((entry) => (
                  <div
                    key={entry.label}
                    className="grid grid-cols-[120px_1fr] gap-2 text-sm"
                  >
                    <dt className="text-[#A7B1D1]">{entry.label}</dt>
                    <dd className="text-[#F4F4F6] break-words">{entry.value}</dd>
                  </div>
                ))}
              </dl>
            </div>
          ))}
        </div>
      )}

      {/* TAB 2: ANALISIS C2PA */}
      {currentMeta && c2paAnalysis && !isLoading && !error && activeTab === 'c2pa' && (
        <div className="flex flex-col gap-3 pb-2">
          {!c2paAnalysis.detected ? (
            <div className="border-2 border-[#F4F4F6] bg-[#121629] p-5 flex flex-col items-center justify-center text-center gap-2 shadow-[3px_3px_0px_0px_#090D16] rounded-none">
              <PixelShield className="w-6 h-6 text-[#2E8B57]" />
              <p className="text-[10px] font-bold text-[#F4B41A]">
                TIDAK ADA METADATA C2PA
              </p>
              <p className="text-sm text-[#A7B1D1] max-w-md">
                File ini tidak menyimpan manifest JUMBF atau tanda tangan asal-usul C2PA.
              </p>
            </div>
          ) : (
            <>
              <div className="border-2 border-[#3B82F6] bg-[#3B82F6]/20 p-3 text-sm text-[#F4F4F6] shadow-[3px_3px_0px_0px_#090D16] rounded-none">
                Ditemukan <strong>{c2paAnalysis.tagCount} tag C2PA / JUMBF</strong>. ExifTool hanya membaca isi tag (belum memverifikasi tanda tangan kriptografi penuh).
              </div>

              <div className="grid grid-cols-1 xl:grid-cols-2 gap-3">
                <div className="border-2 border-[#F4F4F6] bg-[#121629] p-3 flex flex-col gap-1.5 shadow-[3px_3px_0px_0px_#090D16] rounded-none">
                  <h3 className="text-[10px] font-bold text-[#F4B41A]">ASAL MEDIA</h3>
                  {c2paAnalysis.sourceTypes.length === 0 ? (
                    <p className="text-sm text-[#A7B1D1]">Tidak tercatat.</p>
                  ) : (
                    c2paAnalysis.sourceTypes.map((src) => (
                      <div key={src.raw} className="text-sm flex flex-col gap-0.5">
                        <span className="text-[#F4F4F6] font-semibold">{src.label}</span>
                        <span className="text-[#A7B1D1] text-xs break-all">{src.raw}</span>
                      </div>
                    ))
                  )}
                </div>

                <div className="border-2 border-[#F4F4F6] bg-[#121629] p-3 flex flex-col gap-1.5 shadow-[3px_3px_0px_0px_#090D16] rounded-none">
                  <h3 className="text-[10px] font-bold text-[#F4B41A]">GENERATOR</h3>
                  {c2paAnalysis.generators.length === 0 ? (
                    <p className="text-sm text-[#A7B1D1]">Tidak tercatat.</p>
                  ) : (
                    <ul className="flex flex-col gap-1 text-sm text-[#F4F4F6]">
                      {c2paAnalysis.generators.map((g) => (
                        <li key={g} className="break-words">{g}</li>
                      ))}
                    </ul>
                  )}
                </div>

                <div className="border-2 border-[#F4F4F6] bg-[#121629] p-3 flex flex-col gap-1.5 shadow-[3px_3px_0px_0px_#090D16] rounded-none">
                  <h3 className="text-[10px] font-bold text-[#F4B41A]">RIWAYAT AKSI</h3>
                  {c2paAnalysis.actions.length === 0 ? (
                    <p className="text-sm text-[#A7B1D1]">Tidak ada aksi tercatat.</p>
                  ) : (
                    <ul className="flex flex-col gap-1 text-sm">
                      {c2paAnalysis.actions.map((act) => (
                        <li key={act.raw} className="flex flex-col">
                          <span className="text-[#F4F4F6]">{act.label}</span>
                          <span className="text-[#A7B1D1] text-xs">{act.raw}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>

                <div className="border-2 border-[#F4F4F6] bg-[#121629] p-3 flex flex-col gap-1.5 shadow-[3px_3px_0px_0px_#090D16] rounded-none">
                  <h3 className="text-[10px] font-bold text-[#F4B41A]">PENERBIT</h3>
                  {c2paAnalysis.issuers.length === 0 ? (
                    <p className="text-sm text-[#A7B1D1]">Tidak tercatat.</p>
                  ) : (
                    <ul className="flex flex-col gap-1 text-sm text-[#F4F4F6]">
                      {c2paAnalysis.issuers.map((iss) => (
                        <li key={iss} className="break-words">{iss}</li>
                      ))}
                    </ul>
                  )}
                </div>
              </div>

              <div className="border-2 border-[#F4F4F6] bg-[#121629] overflow-hidden shadow-[3px_3px_0px_0px_#090D16] rounded-none">
                <div className="px-3 py-2 bg-[#1A2238] border-b-2 border-[#F4F4F6] flex items-center justify-between">
                  <span className="text-[9px] font-bold text-[#F4B41A]">
                    TAG C2PA / JUMBF MENTAH
                  </span>
                  <span className="text-xs text-[#A7B1D1]">{c2paAnalysis.rawEntries.length}</span>
                </div>
                <div className="divide-y-2 divide-[#1F2A48] max-h-64 overflow-y-auto">
                  {c2paAnalysis.rawEntries.map(([key, val], idx) => (
                    <div
                      key={`${key}-${idx}`}
                      className="px-3 py-2 grid grid-cols-1 sm:grid-cols-[210px_1fr] gap-1 sm:gap-3 text-sm"
                    >
                      <span className="text-[#F4B41A] break-all">{key}</span>
                      <span className="text-[#F4F4F6] break-words whitespace-pre-wrap">{val}</span>
                    </div>
                  ))}
                </div>
              </div>
            </>
          )}
        </div>
      )}

      {/* TAB 3: EDIT METADATA */}
      {currentMeta && !isLoading && !error && activeTab === 'edit' && (
        <form
          onSubmit={(e) => {
            e.preventDefault()
            onSave(form, {
              removeGps,
              removeC2pa,
              socialClean,
              customArgs: parseCustomArgs(customArgsRaw),
            })
          }}
          className="flex flex-col gap-3 pb-2"
        >
          {/* Salin / Tempel Metadata Antar File */}
          <div className="flex flex-wrap items-center gap-2 border-2 border-[#F4F4F6]/40 bg-[#121629] p-2.5 rounded-none">
            <button
              type="button"
              onClick={() => onCopyMeta(form)}
              className="jrpg-btn bg-[#3B82F6] hover:bg-[#5b9bff] text-[#F4F4F6] text-[9px] font-bold px-2.5 py-1.5 cursor-pointer rounded-none"
            >
              SALIN METADATA FILE INI
            </button>
            <button
              type="button"
              disabled={!clipboardMeta}
              onClick={() => clipboardMeta && setForm({ ...clipboardMeta })}
              className="jrpg-btn bg-[#2E8B57] hover:bg-[#3aa96a] disabled:opacity-40 text-[#F4F4F6] text-[9px] font-bold px-2.5 py-1.5 cursor-pointer rounded-none"
            >
              TEMPEL DARI REFERENSI
            </button>
          </div>

          {FIELD_LABELS.map(({ key, label, placeholder, multiline }) => (
            <div key={key} className="flex flex-col gap-1">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="text-[9px] font-bold text-[#F4B41A]">
                  {key === 'keywords' ? `${label} (${keywordCount})` : label}
                </label>
                {key === 'keywords' && (
                  <button
                    type="button"
                    onClick={handleCleanKeywords}
                    disabled={!form.keywords.trim()}
                    className="jrpg-btn bg-[#2E8B57] hover:bg-[#3aa96a] disabled:opacity-40 text-[#F4F4F6] text-[8px] font-bold px-2 py-1 cursor-pointer rounded-none"
                  >
                    RAPIKAN: A-Z · LOWER · UNIK
                  </button>
                )}
              </div>
              {multiline ? (
                <textarea
                  rows={3}
                  value={form[key]}
                  onChange={(e) => setForm((prev) => ({ ...prev, [key]: e.target.value }))}
                  placeholder={placeholder}
                  className="w-full rounded-none border-2 border-[#F4F4F6] bg-[#121629] px-3 py-2 text-sm text-[#F4F4F6] placeholder:text-[#A7B1D1]/60 focus:outline-none focus:border-[#F4B41A] resize-y"
                />
              ) : (
                <input
                  type="text"
                  value={form[key]}
                  onChange={(e) => setForm((prev) => ({ ...prev, [key]: e.target.value }))}
                  placeholder={placeholder}
                  className="w-full rounded-none border-2 border-[#F4F4F6] bg-[#121629] px-3 py-2 text-sm text-[#F4F4F6] placeholder:text-[#A7B1D1]/60 focus:outline-none focus:border-[#F4B41A]"
                />
              )}
            </div>
          ))}

          {/* Opsi Privasi & Preset */}
          <div className="border-2 border-[#F4F4F6] bg-[#121629] p-3 flex flex-col gap-2.5 shadow-[3px_3px_0px_0px_#090D16] rounded-none">
            <label className="flex items-start gap-2.5 cursor-pointer">
              <input
                type="checkbox"
                checked={socialClean}
                onChange={(e) => setSocialClean(e.target.checked)}
                className="mt-1 accent-[#3B82F6] w-4 h-4"
              />
              <div className="flex flex-col gap-0.5">
                <span className="text-[9px] font-bold text-[#3B82F6]">
                  PRESET: SIAP UPLOAD MEDSOS
                </span>
                <span className="text-xs text-[#A7B1D1]">
                  Hapus GPS, nomor seri kamera/lensa, nama pemilik, dan jejak software. Resolusi &amp; profil warna tetap utuh.
                </span>
              </div>
            </label>

            <label className="flex items-start gap-2.5 cursor-pointer border-t-2 border-[#1F2A48] pt-2.5">
              <input
                type="checkbox"
                checked={removeGps}
                onChange={(e) => setRemoveGps(e.target.checked)}
                disabled={socialClean}
                className="mt-1 accent-[#F4B41A] w-4 h-4 disabled:opacity-40"
              />
              <div className="flex flex-col gap-0.5">
                <span className="text-[9px] font-bold text-[#F4F4F6]">
                  HAPUS GPS (-GPS:all=)
                </span>
                <span className="text-xs text-[#A7B1D1]">
                  {gpsTags.length > 0
                    ? `Ditemukan ${gpsTags.length} tag GPS.`
                    : 'Tidak ada GPS, tetap aman dicentang.'}
                </span>
              </div>
            </label>

            <label className="flex items-start gap-2.5 cursor-pointer border-t-2 border-[#1F2A48] pt-2.5">
              <input
                type="checkbox"
                checked={removeC2pa}
                onChange={(e) => setRemoveC2pa(e.target.checked)}
                className="mt-1 accent-[#E63946] w-4 h-4"
              />
              <div className="flex flex-col gap-0.5">
                <span className="text-[9px] font-bold text-[#E63946]">
                  HAPUS C2PA (-JUMBF:all=)
                </span>
                <span className="text-xs text-[#F4F4F6]">
                  Menghapus tanda tangan digital / bukti asal-usul file.
                </span>
              </div>
            </label>
          </div>

          {/* Input Perintah ExifTool Kustom */}
          <div className="border-2 border-[#F4F4F6]/60 bg-[#121629] p-3 flex flex-col gap-1.5 shadow-[3px_3px_0px_0px_#090D16] rounded-none">
            <label className="text-[9px] font-bold text-[#A7B1D1]">
              PERINTAH EXIFTOOL KUSTOM (OPSIONAL)
            </label>
            <input
              type="text"
              value={customArgsRaw}
              onChange={(e) => setCustomArgsRaw(e.target.value)}
              placeholder='Contoh: -Orientation=1 "-Comment=Halo Dunia"'
              className="w-full rounded-none border-2 border-[#F4F4F6]/70 bg-[#1F2A48] px-3 py-2 text-sm text-[#F4F4F6] placeholder:text-[#A7B1D1]/50 focus:outline-none focus:border-[#F4B41A] font-mono"
            />
            <span className="text-xs text-[#A7B1D1]">
              Untuk pengguna mahir. Dipisahkan spasi, gunakan tanda kutip jika ada spasi di nilai.
            </span>
          </div>

          {/* Time Shift */}
          <div className="border-2 border-[#F4F4F6]/60 bg-[#121629] p-3 flex flex-wrap items-center gap-2 shadow-[3px_3px_0px_0px_#090D16] rounded-none">
            <label className="text-[9px] font-bold text-[#F4B41A]">
              TIME SHIFT (JAM):
            </label>
            <input
              type="number"
              step="0.5"
              value={timeShiftHours}
              onChange={(e) => setTimeShiftHours(e.target.value)}
              className="w-24 rounded-none border-2 border-[#F4F4F6] bg-[#1F2A48] px-2 py-1 text-sm text-[#F4F4F6] focus:outline-none focus:border-[#F4B41A]"
            />
            <button
              type="button"
              disabled={isSaving || Number(timeShiftHours) === 0}
              onClick={() => {
                const shiftArgs = buildTimeShiftArgs(Number(timeShiftHours))
                const customArgs = [...parseCustomArgs(customArgsRaw), ...shiftArgs]
                onSave(form, { removeGps, removeC2pa, socialClean, customArgs })
              }}
              className="jrpg-btn bg-[#F4B41A] hover:bg-[#ffd15c] disabled:opacity-40 text-[#121629] text-[9px] font-bold px-3 py-1.5 cursor-pointer rounded-none"
            >
              TERAPKAN GESER WAKTU
            </button>
            <span className="text-xs text-[#A7B1D1]">
              Contoh: <code>1</code> (+1 jam) atau <code>-2</code> (-2 jam).
            </span>
          </div>

          {saveError && (
            <div className="border-2 border-[#E63946] bg-[#E63946]/20 p-3 text-sm text-[#F4F4F6] rounded-none">
              ERROR: {saveError}
            </div>
          )}

          <div className="flex flex-wrap items-center gap-2 pt-1">
            <button
              type="submit"
              disabled={isSaving}
              className="jrpg-btn inline-flex items-center gap-2 bg-[#F4B41A] hover:bg-[#ffd15c] disabled:opacity-60 text-[#121629] font-bold text-[10px] px-4 py-2 cursor-pointer rounded-none"
            >
              <span>{isSaving ? 'MENYIMPAN...' : '▶ TERAPKAN KE SALINAN'}</span>
            </button>

            <button
              type="button"
              disabled={isSaving}
              onClick={handleSocialPreset}
              className="jrpg-btn inline-flex items-center gap-2 bg-[#3B82F6] hover:bg-[#5b9bff] disabled:opacity-60 text-[#F4F4F6] font-bold text-[10px] px-3 py-2 cursor-pointer rounded-none"
            >
              <PixelShield className="w-3.5 h-3.5" />
              <span>SIAP MEDSOS</span>
            </button>

            <button
              type="button"
              disabled={isSaving}
              onClick={handleScrubAll}
              className="jrpg-btn inline-flex items-center gap-2 bg-[#E63946] hover:bg-[#ff5360] disabled:opacity-60 text-[#F4F4F6] font-bold text-[10px] px-3 py-2 cursor-pointer rounded-none"
            >
              <PixelTrash className="w-3.5 h-3.5" />
              <span>SCRUB ALL</span>
            </button>

            {editedFile && (
              <button
                type="button"
                disabled={isSaving}
                onClick={onReset}
                className="jrpg-btn inline-flex items-center gap-2 bg-[#121629] hover:bg-[#1A2238] disabled:opacity-60 text-[#F4F4F6] border-[#F4F4F6] font-bold text-[10px] px-3 py-2 cursor-pointer rounded-none"
              >
                <span>↺ RESET KE ASLI</span>
              </button>
            )}
          </div>
          <span className="text-xs text-[#A7B1D1]">
            Semua perubahan hanya ditulis ke salinan. File asli di komputermu tetap aman.
          </span>
        </form>
      )}

      {/* TAB 4: BANDINGKAN */}
      {currentMeta && !isLoading && !error && activeTab === 'diff' && (
        <div className="border-2 border-[#F4F4F6] bg-[#121629] overflow-hidden shadow-[3px_3px_0px_0px_#090D16] rounded-none">
          <div className="grid grid-cols-3 bg-[#1A2238] border-b-2 border-[#F4F4F6] px-3 py-2 text-[9px] font-bold text-[#F4B41A]">
            <span>FIELD</span>
            <span>ASLI</span>
            <span>{editedMeta ? 'SALINAN' : 'DRAFT'}</span>
          </div>
          <div className="divide-y-2 divide-[#1F2A48]">
            {diffRows.map((row) => (
              <div
                key={row.label}
                className={`grid grid-cols-3 gap-2 px-3 py-2 text-sm ${
                  row.changed ? 'bg-[#F4B41A]/15' : ''
                }`}
              >
                <span className="font-bold text-[#F4F4F6]">{row.label}</span>
                <span className="text-[#A7B1D1] break-words">{row.before || '(kosong)'}</span>
                <span className={`break-words ${row.changed ? 'text-[#F4B41A] font-bold' : 'text-[#A7B1D1]'}`}>
                  {row.after || '(kosong)'}
                </span>
              </div>
            ))}
            <div className="grid grid-cols-3 gap-2 px-3 py-2 text-sm">
              <span className="font-bold text-[#F4F4F6]">TAG GPS</span>
              <span className="text-[#A7B1D1]">{originalGpsCount}</span>
              <span className="text-[#F4F4F6]">{gpsTags.length}</span>
            </div>
            <div className="grid grid-cols-3 gap-2 px-3 py-2 text-sm">
              <span className="font-bold text-[#F4F4F6]">TAG C2PA</span>
              <span className="text-[#A7B1D1]">{originalC2paCount}</span>
              <span className="text-[#F4F4F6]">{c2paTags.length}</span>
            </div>
          </div>
        </div>
      )}

      {/* TAB 5: ANALISIS MICROSTOCK, HISTOGRAM, DATA SENSITIF & EKSPOR */}
      {currentMeta && !isLoading && !error && activeTab === 'tools' && (
        <div className="flex flex-col gap-3 pb-2">
          <div className="border-2 border-[#F4F4F6] bg-[#121629] p-3 flex flex-col gap-2 shadow-[3px_3px_0px_0px_#090D16] rounded-none">
            <h3 className="text-[10px] font-bold text-[#F4B41A]">CEK MICROSTOCK</h3>
            <div className="flex flex-wrap items-center gap-2 pb-1">
              {(['adobe', 'shutterstock', 'general'] as StockPlatform[]).map((p) => (
                <button
                  key={p}
                  type="button"
                  onClick={() => setPlatform(p)}
                  className={`jrpg-btn text-[9px] font-bold px-2.5 py-1 cursor-pointer rounded-none ${
                    platform === p
                      ? 'bg-[#F4B41A] text-[#121629]'
                      : 'bg-[#1F2A48] text-[#F4F4F6] border-[#F4F4F6]'
                  }`}
                >
                  {p === 'adobe' ? 'ADOBE STOCK' : p === 'shutterstock' ? 'SHUTTERSTOCK' : 'UMUM'}
                </button>
              ))}
            </div>
            <ul className="flex flex-col gap-1.5">
              {microstockChecks.map((chk, idx) => (
                <li
                  key={idx}
                  className={`text-sm px-2.5 py-1.5 border-2 rounded-none ${
                    chk.level === 'ok'
                      ? 'border-[#2E8B57] bg-[#2E8B57]/20 text-[#F4F4F6]'
                      : chk.level === 'warn'
                        ? 'border-[#F4B41A] bg-[#F4B41A]/15 text-[#F4F4F6]'
                        : 'border-[#E63946] bg-[#E63946]/20 text-[#F4F4F6]'
                  }`}
                >
                  {chk.level === 'ok' ? '[OK] ' : chk.level === 'warn' ? '[WARN] ' : '[ERR] '}
                  {chk.message}
                </li>
              ))}
            </ul>
          </div>

          <HistogramCanvas imageUrl={item.previewUrl} isVideo={item.kind === 'video'} />

          <div className="border-2 border-[#F4F4F6] bg-[#121629] p-3 flex flex-col gap-2 shadow-[3px_3px_0px_0px_#090D16] rounded-none">
            <h3 className="text-[10px] font-bold text-[#E63946]">
              DATA SENSITIF ({sensitiveFindings.length})
            </h3>
            {sensitiveFindings.length === 0 ? (
              <p className="text-sm text-[#2E8B57]">Aman — tidak ditemukan tag sensitif umum.</p>
            ) : (
              <div className="max-h-48 overflow-y-auto divide-y-2 divide-[#1F2A48]">
                {sensitiveFindings.map((f, idx) => (
                  <div key={`${f.key}-${idx}`} className="py-1.5 text-sm flex flex-col gap-0.5">
                    <span className="text-[#F4B41A] text-xs font-bold">
                      [{f.category}] {f.key}
                    </span>
                    <span className="text-[#F4F4F6] break-words">{f.value}</span>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="border-2 border-[#F4F4F6] bg-[#121629] p-3 flex flex-wrap items-center gap-2 shadow-[3px_3px_0px_0px_#090D16] rounded-none">
            <span className="text-[10px] font-bold text-[#F4B41A] mr-2">EKSPOR LAPORAN:</span>
            <button
              type="button"
              onClick={() => exportReport('txt')}
              className="jrpg-btn bg-[#3B82F6] hover:bg-[#5b9bff] text-[#F4F4F6] text-[9px] font-bold px-3 py-1.5 cursor-pointer rounded-none"
            >
              ▼ .TXT
            </button>
            <button
              type="button"
              onClick={() => exportReport('json')}
              className="jrpg-btn bg-[#2E8B57] hover:bg-[#3aa96a] text-[#F4F4F6] text-[9px] font-bold px-3 py-1.5 cursor-pointer rounded-none"
            >
              ▼ .JSON
            </button>
          </div>
        </div>
      )}

      {/* TAB 6: SEMUA TAG */}
      {currentMeta && !isLoading && !error && activeTab === 'all' && (
        <div className="flex flex-col gap-3 pb-2">
          <input
            type="text"
            value={filterQuery}
            onChange={(e) => setFilterQuery(e.target.value)}
            placeholder="Cari tag atau nilai..."
            className="w-full sm:w-72 rounded-none border-2 border-[#F4F4F6] bg-[#121629] px-3 py-2 text-sm text-[#F4F4F6] placeholder:text-[#A7B1D1]/60 focus:outline-none focus:border-[#F4B41A]"
          />

          {grouped.length === 0 ? (
            <p className="text-sm text-[#A7B1D1] text-center py-6">
              Tidak ada tag cocok dengan &ldquo;{filterQuery}&rdquo;.
            </p>
          ) : (
            grouped.map(([groupName, entries]) => (
              <div
                key={groupName}
                className="border-2 border-[#F4F4F6] bg-[#121629] overflow-hidden shadow-[3px_3px_0px_0px_#090D16] rounded-none"
              >
                <div className="px-3 py-2 bg-[#1A2238] border-b-2 border-[#F4F4F6] flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-[10px] font-bold text-[#F4B41A]">{groupName}</span>
                    {GROUP_DESCRIPTIONS[groupName] && (
                      <span className="text-xs text-[#A7B1D1]">{GROUP_DESCRIPTIONS[groupName]}</span>
                    )}
                  </div>
                  <span className="text-xs text-[#F4F4F6]">{entries.length}</span>
                </div>
                <div className="divide-y-2 divide-[#1F2A48]">
                  {entries.map(([tag, val], idx) => (
                    <div
                      key={`${groupName}-${tag}-${idx}`}
                      className="px-3 py-2 grid grid-cols-1 sm:grid-cols-[200px_1fr] gap-1 sm:gap-3 text-sm"
                    >
                      <span className="text-[#A7B1D1] break-all">{tag}</span>
                      <span className="text-[#F4F4F6] break-words whitespace-pre-wrap">
                        {val || '(kosong)'}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            ))
          )}
        </div>
      )}
    </section>
  )
}
