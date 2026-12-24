import { useState } from 'react'
import type { EditableMetadata } from '../lib/exiftool'
import type { FindReplaceOptions, MetadataTemplate } from '../lib/batch'
import { PixelClose, PixelTrash } from './PixelIcons'

export interface BatchApplyRequest {
  enabledFields: Partial<Record<keyof EditableMetadata, boolean>>
  fields: EditableMetadata
  removeGps: boolean
  removeC2pa: boolean
}

interface BatchPanelProps {
  fileCount: number
  editedCount: number
  templates: MetadataTemplate[]
  isRunning: boolean
  progressText: string | null
  batchError: string | null
  onClose: () => void
  onSaveTemplate: (name: string, fields: EditableMetadata) => void
  onDeleteTemplate: (id: string) => void
  onApplyBatch: (req: BatchApplyRequest) => void
  onApplyFindReplace: (options: FindReplaceOptions) => void
  onDownloadZip: (onlyEdited: boolean) => void
}

const ALL_FIELDS: Array<{ key: keyof EditableMetadata; label: string; placeholder: string }> = [
  { key: 'title', label: 'JUDUL', placeholder: 'Biarkan tidak dicentang jika tidak diubah' },
  { key: 'description', label: 'DESKRIPSI', placeholder: 'Keterangan untuk semua file' },
  { key: 'keywords', label: 'KEYWORD (KOMA)', placeholder: 'Contoh: liburan, 2026, bandung' },
  { key: 'creator', label: 'PEMBUAT', placeholder: 'Nama kamu' },
  { key: 'rights', label: 'HAK CIPTA', placeholder: 'Contoh: Copyright 2026 Nama Kamu' },
]

export function BatchPanel({
  fileCount,
  editedCount,
  templates,
  isRunning,
  progressText,
  batchError,
  onClose,
  onSaveTemplate,
  onDeleteTemplate,
  onApplyBatch,
  onApplyFindReplace,
  onDownloadZip,
}: BatchPanelProps) {
  const [tab, setTab] = useState<'batch' | 'replace' | 'zip'>('batch')

  const [fields, setFields] = useState<EditableMetadata>({
    title: '',
    description: '',
    keywords: '',
    creator: '',
    rights: '',
  })
  const [enabledFields, setEnabledFields] = useState<Partial<Record<keyof EditableMetadata, boolean>>>({
    creator: true,
    rights: true,
  })
  const [removeGps, setRemoveGps] = useState(false)
  const [removeC2pa, setRemoveC2pa] = useState(false)
  const [templateName, setTemplateName] = useState('')

  const [findText, setFindText] = useState('')
  const [replaceText, setReplaceText] = useState('')
  const [caseSensitive, setCaseSensitive] = useState(false)
  const [replaceFields, setReplaceFields] = useState<Array<keyof EditableMetadata>>([
    'title',
    'description',
    'keywords',
    'creator',
    'rights',
  ])

  const [onlyEditedZip, setOnlyEditedZip] = useState(true)

  const toggleReplaceField = (key: keyof EditableMetadata) => {
    setReplaceFields((prev) =>
      prev.includes(key) ? prev.filter((item) => item !== key) : [...prev, key],
    )
  }

  const handleLoadTemplate = (tpl: MetadataTemplate) => {
    setFields({ ...tpl.fields })
    setEnabledFields({
      title: tpl.fields.title !== '',
      description: tpl.fields.description !== '',
      keywords: tpl.fields.keywords !== '',
      creator: tpl.fields.creator !== '',
      rights: tpl.fields.rights !== '',
    })
  }

  const handleCreateTemplate = () => {
    const trimmed = templateName.trim()
    if (!trimmed) return
    onSaveTemplate(trimmed, fields)
    setTemplateName('')
  }

  const tabClass = (t: 'batch' | 'replace' | 'zip') =>
    `jrpg-btn inline-flex items-center gap-1.5 text-[9px] font-bold px-2.5 py-1.5 cursor-pointer rounded-none ${
      tab === t
        ? 'bg-[#F4B41A] text-[#121629]'
        : 'bg-[#121629] text-[#F4F4F6] hover:bg-[#1A2238] border-[#F4F4F6]'
    }`

  return (
    <div className="fixed inset-0 z-50 bg-[#090D16]/85 flex items-center justify-center p-3">
      <div className="jrpg-box-gold w-full max-w-xl max-h-[90vh] overflow-y-auto p-4 flex flex-col gap-4 rounded-none">
        <div className="flex items-center justify-between gap-2 border-b-2 border-[#F4F4F6]/30 pb-3">
          <div>
            <h2 className="text-xs font-bold text-[#F4B41A]">
              MASSAL, TEMPLATE &amp; ZIP
            </h2>
            <p className="text-sm text-[#A7B1D1]">
              {fileCount} file dimuat · {editedCount} salinan diedit
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={isRunning}
            className="jrpg-btn bg-[#E63946] hover:bg-[#ff5360] text-[#F4F4F6] p-2 cursor-pointer disabled:opacity-50 rounded-none"
            aria-label="Tutup panel"
          >
            <PixelClose className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={() => setTab('batch')} className={tabClass('batch')}>
            {tab === 'batch' && <span className="jrpg-cursor">▶</span>}
            <span>MASSAL &amp; TEMPLATE</span>
          </button>
          <button type="button" onClick={() => setTab('replace')} className={tabClass('replace')}>
            {tab === 'replace' && <span className="jrpg-cursor">▶</span>}
            <span>CARI &amp; GANTI</span>
          </button>
          <button type="button" onClick={() => setTab('zip')} className={tabClass('zip')}>
            {tab === 'zip' && <span className="jrpg-cursor">▶</span>}
            <span>UNDUH ZIP</span>
          </button>
        </div>

        {isRunning && progressText && (
          <div className="border-2 border-[#3B82F6] bg-[#3B82F6]/20 px-3 py-2 text-sm text-[#F4F4F6] rounded-none">
            {progressText}
          </div>
        )}

        {batchError && (
          <div className="border-2 border-[#E63946] bg-[#E63946]/20 px-3 py-2 text-sm text-[#F4F4F6] break-words rounded-none">
            ERROR: {batchError}
          </div>
        )}

        {tab === 'batch' && (
          <div className="flex flex-col gap-3">
            <div className="border-2 border-[#F4F4F6] bg-[#121629] p-3 flex flex-col gap-2 rounded-none">
              <p className="text-[9px] font-bold text-[#F4B41A]">TEMPLATE TERSIMPAN</p>
              {templates.length === 0 ? (
                <p className="text-sm text-[#A7B1D1]">Belum ada template.</p>
              ) : (
                <div className="flex flex-wrap gap-2">
                  {templates.map((tpl) => (
                    <div
                      key={tpl.id}
                      className="inline-flex items-center gap-1.5 border-2 border-[#F4F4F6] bg-[#1F2A48] px-2 py-1 text-xs rounded-none"
                    >
                      <button
                        type="button"
                        onClick={() => handleLoadTemplate(tpl)}
                        className="text-[#F4B41A] hover:underline cursor-pointer"
                      >
                        {tpl.name}
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteTemplate(tpl.id)}
                        className="text-[#A7B1D1] hover:text-[#E63946] cursor-pointer"
                        aria-label={`Hapus template ${tpl.name}`}
                      >
                        <PixelTrash className="w-3 h-3" />
                      </button>
                    </div>
                  ))}
                </div>
              )}

              <div className="flex gap-2 pt-1">
                <input
                  type="text"
                  value={templateName}
                  onChange={(e) => setTemplateName(e.target.value)}
                  placeholder="Nama template baru..."
                  className="flex-1 rounded-none border-2 border-[#F4F4F6] bg-[#1F2A48] px-2.5 py-1.5 text-sm text-[#F4F4F6] placeholder:text-[#A7B1D1]/60 focus:outline-none focus:border-[#F4B41A]"
                />
                <button
                  type="button"
                  onClick={handleCreateTemplate}
                  disabled={!templateName.trim()}
                  className="jrpg-btn bg-[#3B82F6] hover:bg-[#5b9bff] disabled:opacity-50 text-[#F4F4F6] text-[9px] font-bold px-3 py-1.5 cursor-pointer rounded-none"
                >
                  SIMPAN
                </button>
              </div>
            </div>

            <div className="flex flex-col gap-2">
              {ALL_FIELDS.map(({ key, label, placeholder }) => (
                <div key={key} className="flex flex-col gap-1">
                  <label className="inline-flex items-center gap-2 text-[9px] font-bold text-[#F4F4F6] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={Boolean(enabledFields[key])}
                      onChange={(e) =>
                        setEnabledFields((prev) => ({
                          ...prev,
                          [key]: e.target.checked,
                        }))
                      }
                      className="accent-[#F4B41A] w-4 h-4"
                    />
                    <span>{label}</span>
                  </label>
                  <input
                    type="text"
                    disabled={!enabledFields[key]}
                    value={fields[key]}
                    onChange={(e) =>
                      setFields((prev) => ({ ...prev, [key]: e.target.value }))
                    }
                    placeholder={placeholder}
                    className="w-full rounded-none border-2 border-[#F4F4F6] bg-[#121629] px-3 py-1.5 text-sm text-[#F4F4F6] placeholder:text-[#A7B1D1]/60 disabled:opacity-40 focus:outline-none focus:border-[#F4B41A]"
                  />
                </div>
              ))}
            </div>

            <div className="border-2 border-[#F4F4F6] bg-[#121629] p-3 flex flex-col gap-2 rounded-none">
              <label className="flex items-center gap-2 text-xs text-[#F4F4F6] cursor-pointer">
                <input
                  type="checkbox"
                  checked={removeGps}
                  onChange={(e) => setRemoveGps(e.target.checked)}
                  className="accent-[#F4B41A] w-4 h-4"
                />
                <span>Hapus GPS dari semua file</span>
              </label>
              <label className="flex items-start gap-2 text-xs text-[#E63946] cursor-pointer">
                <input
                  type="checkbox"
                  checked={removeC2pa}
                  onChange={(e) => setRemoveC2pa(e.target.checked)}
                  className="mt-0.5 accent-[#E63946] w-4 h-4"
                />
                <span>Hapus C2PA / JUMBF dari semua file</span>
              </label>
            </div>

            <button
              type="button"
              disabled={isRunning || fileCount === 0}
              onClick={() =>
                onApplyBatch({ enabledFields, fields, removeGps, removeC2pa })
              }
              className="jrpg-btn bg-[#F4B41A] hover:bg-[#ffd15c] disabled:opacity-50 text-[#121629] font-bold text-[10px] px-4 py-2 cursor-pointer rounded-none"
            >
              ▶ TERAPKAN KE SEMUA ({fileCount})
            </button>
          </div>
        )}

        {tab === 'replace' && (
          <div className="flex flex-col gap-3">
            <div className="flex flex-col gap-1">
              <label className="text-[9px] font-bold text-[#F4B41A]">CARI TEKS</label>
              <input
                type="text"
                value={findText}
                onChange={(e) => setFindText(e.target.value)}
                placeholder="Contoh: 2025"
                className="w-full rounded-none border-2 border-[#F4F4F6] bg-[#121629] px-3 py-2 text-sm text-[#F4F4F6] placeholder:text-[#A7B1D1]/60 focus:outline-none focus:border-[#F4B41A]"
              />
            </div>

            <div className="flex flex-col gap-1">
              <label className="text-[9px] font-bold text-[#F4B41A]">GANTI MENJADI</label>
              <input
                type="text"
                value={replaceText}
                onChange={(e) => setReplaceText(e.target.value)}
                placeholder="Contoh: 2026"
                className="w-full rounded-none border-2 border-[#F4F4F6] bg-[#121629] px-3 py-2 text-sm text-[#F4F4F6] placeholder:text-[#A7B1D1]/60 focus:outline-none focus:border-[#F4B41A]"
              />
            </div>

            <label className="flex items-center gap-2 text-xs text-[#F4F4F6] cursor-pointer">
              <input
                type="checkbox"
                checked={caseSensitive}
                onChange={(e) => setCaseSensitive(e.target.checked)}
                className="accent-[#F4B41A] w-4 h-4"
              />
              <span>Sensitif huruf besar/kecil</span>
            </label>

            <div className="flex flex-wrap gap-2">
              {ALL_FIELDS.map(({ key, label }) => (
                <label
                  key={key}
                  className="inline-flex items-center gap-1.5 border-2 border-[#F4F4F6] bg-[#121629] px-2 py-1 text-[9px] font-bold text-[#F4F4F6] cursor-pointer rounded-none"
                >
                  <input
                    type="checkbox"
                    checked={replaceFields.includes(key)}
                    onChange={() => toggleReplaceField(key)}
                    className="accent-[#F4B41A] w-3.5 h-3.5"
                  />
                  <span>{label}</span>
                </label>
              ))}
            </div>

            <button
              type="button"
              disabled={isRunning || fileCount === 0 || !findText || replaceFields.length === 0}
              onClick={() =>
                onApplyFindReplace({
                  find: findText,
                  replace: replaceText,
                  caseSensitive,
                  targetFields: replaceFields,
                })
              }
              className="jrpg-btn bg-[#F4B41A] hover:bg-[#ffd15c] disabled:opacity-50 text-[#121629] font-bold text-[10px] px-4 py-2 cursor-pointer rounded-none"
            >
              ▶ JALANKAN CARI &amp; GANTI
            </button>
          </div>
        )}

        {tab === 'zip' && (
          <div className="flex flex-col gap-3">
            <label className="flex items-start gap-2.5 border-2 border-[#F4F4F6] bg-[#121629] p-3 cursor-pointer rounded-none">
              <input
                type="checkbox"
                checked={onlyEditedZip}
                onChange={(e) => setOnlyEditedZip(e.target.checked)}
                className="mt-1 accent-[#F4B41A] w-4 h-4"
              />
              <div className="flex flex-col gap-0.5">
                <span className="text-[9px] font-bold text-[#F4F4F6]">
                  HANYA SALINAN YANG DIEDIT ({editedCount})
                </span>
                <span className="text-sm text-[#A7B1D1]">
                  Jika tidak dicentang, semua {fileCount} file ikut masuk ZIP.
                </span>
              </div>
            </label>

            <button
              type="button"
              disabled={isRunning || (onlyEditedZip ? editedCount === 0 : fileCount === 0)}
              onClick={() => onDownloadZip(onlyEditedZip)}
              className="jrpg-btn bg-[#2E8B57] hover:bg-[#3aa96a] disabled:opacity-50 text-[#F4F4F6] font-bold text-[10px] px-4 py-2 cursor-pointer rounded-none"
            >
              ▼ BUAT &amp; UNDUH ZIP
            </button>
          </div>
        )}
      </div>
    </div>
  )
}