import { useRef, useState } from 'react'
import type { ChangeEvent, DragEvent } from 'react'
import { ACCEPT_ATTR, formatBytes } from '../types/media'
import type { MediaItem } from '../types/media'
import { PixelClose, PixelImage, PixelTrash, PixelUpload, PixelVideo } from './PixelIcons'

interface FileSidebarProps {
  items: MediaItem[]
  selectedId: string | null
  notice: string | null
  onAddFiles: (files: FileList | File[]) => void
  onSelect: (id: string) => void
  onRemove: (id: string) => void
  onClearAll: () => void
}

export function FileSidebar({
  items,
  selectedId,
  notice,
  onAddFiles,
  onSelect,
  onRemove,
  onClearAll,
}: FileSidebarProps) {
  const inputRef = useRef<HTMLInputElement>(null)
  const [isDragging, setIsDragging] = useState(false)

  const handleDragOver = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault()
    if (!isDragging) setIsDragging(true)
  }

  const handleDragLeave = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault()
    if (e.currentTarget === e.target) {
      setIsDragging(false)
    }
  }

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault()
    setIsDragging(false)
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      onAddFiles(e.dataTransfer.files)
    }
  }

  const handleInputChange = (e: ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) {
      onAddFiles(e.target.files)
      e.target.value = ''
    }
  }

  return (
    <aside className="jrpg-box p-3 flex flex-col gap-3 min-h-[260px] md:h-[calc(100vh-80px)] rounded-none">
      <div className="flex items-center justify-between gap-2 border-b-2 border-[#F4F4F6]/30 pb-2">
        <h2 className="text-[10px] font-bold uppercase tracking-wider text-[#F4B41A]">
          DAFTAR FILE
        </h2>
        <div className="flex items-center gap-2">
          <span className="text-xs font-mono text-[#A7B1D1]">{items.length}</span>
          {items.length > 0 && (
            <button
              type="button"
              onClick={onClearAll}
              className="jrpg-btn bg-[#E63946] hover:bg-[#ff5360] text-[#F4F4F6] text-[9px] px-2 py-1 flex items-center gap-1 cursor-pointer rounded-none"
              title="Hapus semua file dari daftar"
            >
              <PixelTrash className="w-3 h-3" />
              <span>HAPUS</span>
            </button>
          )}
        </div>
      </div>

      <input
        ref={inputRef}
        type="file"
        multiple
        accept={ACCEPT_ATTR}
        onChange={handleInputChange}
        className="hidden"
      />

      <div
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
        onClick={() => inputRef.current?.click()}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault()
            inputRef.current?.click()
          }
        }}
        className={`rounded-none border-2 border-dashed p-3 text-center cursor-pointer flex flex-col items-center justify-center gap-1.5 shadow-[4px_4px_0px_0px_#090D16] active:translate-x-[2px] active:translate-y-[2px] active:shadow-none transition-none ${
          isDragging
            ? 'border-[#F4B41A] bg-[#F4B41A]/20'
            : 'border-[#F4F4F6] bg-[#121629] hover:border-[#F4B41A] hover:bg-[#1A2238]'
        }`}
      >
        <PixelUpload className="w-6 h-6 text-[#F4B41A]" />
        <p className="text-sm font-semibold text-[#F4F4F6]">
          Tarik file ke sini / klik pilih
        </p>
        <p className="text-xs text-[#A7B1D1]">
          JPG · PNG · TIFF · MP4 · MOV
        </p>
      </div>

      {notice && (
        <div className="rounded-none border-2 border-[#E63946] bg-[#E63946]/20 px-2.5 py-1.5 text-xs text-[#F4F4F6] shadow-[2px_2px_0px_0px_#090D16]">
          {notice}
        </div>
      )}

      {items.length === 0 ? (
        <div className="flex-1 flex items-center justify-center text-center text-sm text-[#A7B1D1] px-3">
          Belum ada file. File asli tetap aman di perangkatmu.
        </div>
      ) : (
        <ul className="flex-1 overflow-y-auto flex flex-col gap-2 pr-1">
          {items.map((item) => {
            const isSelected = item.id === selectedId
            return (
              <li
                key={item.id}
                onClick={() => onSelect(item.id)}
                className={`group rounded-none border-2 px-2.5 py-2 flex items-center gap-2 cursor-pointer transition-none shadow-[3px_3px_0px_0px_#090D16] active:translate-x-[2px] active:translate-y-[2px] active:shadow-none ${
                  isSelected
                    ? 'border-[#F4B41A] bg-[#1A2238] text-[#F4F4F6]'
                    : 'border-[#F4F4F6]/40 bg-[#121629] hover:border-[#F4B41A] text-[#A7B1D1]'
                }`}
              >
                <span className="text-[#F4B41A] text-[10px] w-3 shrink-0 font-bold">
                  {isSelected ? <span className="jrpg-cursor">▶</span> : ''}
                </span>

                <div className="w-8 h-8 rounded-none bg-[#1F2A48] border-2 border-[#F4F4F6] flex items-center justify-center shrink-0">
                  {item.kind === 'video' ? (
                    <PixelVideo className="w-4 h-4 text-[#F4B41A]" />
                  ) : (
                    <PixelImage className="w-4 h-4 text-[#3B82F6]" />
                  )}
                </div>

                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium truncate text-[#F4F4F6]" title={item.name}>
                    {item.name}
                  </p>
                  <p className="text-xs text-[#A7B1D1]">
                    {item.ext.replace('.', '').toUpperCase()} · {formatBytes(item.size)}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation()
                    onRemove(item.id)
                  }}
                  aria-label={`Hapus ${item.name} dari daftar`}
                  className="p-1.5 rounded-none border-2 border-transparent hover:border-[#E63946] hover:bg-[#E63946] text-[#A7B1D1] hover:text-[#F4F4F6] transition-none cursor-pointer"
                >
                  <PixelClose className="w-3 h-3" />
                </button>
              </li>
            )
          })}
        </ul>
      )}
    </aside>
  )
}