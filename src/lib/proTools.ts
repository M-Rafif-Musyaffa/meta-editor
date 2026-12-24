import type { EditableMetadata, RawMetadata } from './exiftool'

export type StockPlatform = 'general' | 'adobe' | 'shutterstock'

export interface ValidationItem {
  level: 'ok' | 'warn' | 'error'
  message: string
}

function splitKeywords(raw: string): string[] {
  return raw
    .split(/[,;\n\r]+/)
    .map((k) => k.trim())
    .filter(Boolean)
}

/**
 * 1. Validasi Metadata Per Platform Microstock
 */
export function checkPlatformRules(
  fields: EditableMetadata,
  platform: StockPlatform,
): ValidationItem[] {
  const results: ValidationItem[] = []
  const title = fields.title.trim()
  const desc = fields.description.trim()
  const keywords = splitKeywords(fields.keywords)
  const lowerKw = keywords.map((k) => k.toLowerCase())
  const duplicateCount = lowerKw.length - new Set(lowerKw).size

  if (duplicateCount > 0) {
    results.push({
      level: 'warn',
      message: `Ditemukan ${duplicateCount} keyword duplikat.`,
    })
  }

  if (platform === 'adobe') {
    if (!title) {
      results.push({ level: 'error', message: 'Adobe Stock: Judul wajib diisi.' })
    } else if (title.length > 200) {
      results.push({ level: 'error', message: `Adobe Stock: Judul terlalu panjang (${title.length}/200).` })
    } else if (title.length < 5) {
      results.push({ level: 'warn', message: 'Adobe Stock: Judul terlalu singkat (disarankan 5–10 kata).' })
    } else {
      results.push({ level: 'ok', message: `Adobe Stock: Panjang judul aman (${title.length}/200).` })
    }

    if (keywords.length < 5) {
      results.push({ level: 'error', message: `Adobe Stock: Keyword minimal 5 (saat ini ${keywords.length}).` })
    } else if (keywords.length > 49) {
      results.push({ level: 'error', message: `Adobe Stock: Keyword maksimal 49 (saat ini ${keywords.length}).` })
    } else {
      results.push({ level: 'ok', message: `Adobe Stock: Jumlah keyword ideal (${keywords.length}/49).` })
    }

    if (keywords.length > 0) {
      results.push({
        level: 'ok',
        message: `Prioritas Adobe: Pastikan 5–10 keyword pertama paling relevan (${keywords.slice(0, 5).join(', ')}).`,
      })
    }
  } else if (platform === 'shutterstock') {
    if (!desc && !title) {
      results.push({ level: 'error', message: 'Shutterstock: Deskripsi/Judul wajib diisi.' })
    } else if ((desc || title).length > 200) {
      results.push({
        level: 'error',
        message: `Shutterstock: Deskripsi maksimal 200 karakter (saat ini ${(desc || title).length}).`,
      })
    } else {
      results.push({ level: 'ok', message: 'Shutterstock: Deskripsi memenuhi batas panjang.' })
    }

    if (keywords.length < 7) {
      results.push({ level: 'error', message: `Shutterstock: Keyword minimal 7 (saat ini ${keywords.length}).` })
    } else if (keywords.length > 50) {
      results.push({ level: 'error', message: `Shutterstock: Keyword maksimal 50 (saat ini ${keywords.length}).` })
    } else {
      results.push({ level: 'ok', message: `Shutterstock: Jumlah keyword aman (${keywords.length}/50).` })
    }
  } else {
    if (!title) results.push({ level: 'warn', message: 'Judul masih kosong.' })
    else results.push({ level: 'ok', message: `Judul terisi (${title.length} karakter).` })

    if (!desc) results.push({ level: 'warn', message: 'Deskripsi masih kosong.' })
    else results.push({ level: 'ok', message: `Deskripsi terisi (${desc.length} karakter).` })

    if (keywords.length === 0) results.push({ level: 'warn', message: 'Keyword masih kosong.' })
    else results.push({ level: 'ok', message: `${keywords.length} keyword terdeteksi.` })
  }

  return results
}

/**
 * 2. Export & Import CSV
 */
function escapeCsv(value: string): string {
  const safe = value.replace(/"/g, '""')
  return `"${safe}"`
}

export interface CsvRow {
  filename: string
  title: string
  description: string
  keywords: string
  creator: string
  rights: string
}

export function buildCsv(rows: CsvRow[]): string {
  const header = ['filename', 'title', 'description', 'keywords', 'creator', 'rights']
  const lines = [header.join(',')]
  for (const r of rows) {
    lines.push(
      [
        escapeCsv(r.filename),
        escapeCsv(r.title),
        escapeCsv(r.description),
        escapeCsv(r.keywords),
        escapeCsv(r.creator),
        escapeCsv(r.rights),
      ].join(','),
    )
  }
  return '\uFEFF' + lines.join('\r\n')
}

export function parseCsv(text: string): CsvRow[] {
  const clean = text.replace(/^\uFEFF/, '')
  const rows: string[][] = []
  let currentRow: string[] = []
  let currentCell = ''
  let inQuotes = false

  for (let i = 0; i < clean.length; i += 1) {
    const ch = clean[i]
    const next = clean[i + 1]
    if (inQuotes) {
      if (ch === '"' && next === '"') {
        currentCell += '"'
        i += 1
      } else if (ch === '"') {
        inQuotes = false
      } else {
        currentCell += ch
      }
    } else if (ch === '"') {
      inQuotes = true
    } else if (ch === ',') {
      currentRow.push(currentCell)
      currentCell = ''
    } else if (ch === '\r' || ch === '\n') {
      if (ch === '\r' && next === '\n') i += 1
      currentRow.push(currentCell)
      if (currentRow.some((c) => c.trim().length > 0)) rows.push(currentRow)
      currentRow = []
      currentCell = ''
    } else {
      currentCell += ch
    }
  }
  currentRow.push(currentCell)
  if (currentRow.some((c) => c.trim().length > 0)) rows.push(currentRow)

  if (rows.length < 2) return []
  const headers = rows[0].map((h) => h.trim().toLowerCase())
  const idx = (name: string) => headers.indexOf(name)

  return rows.slice(1).map((cols) => ({
    filename: (cols[idx('filename')] ?? '').trim(),
    title: (cols[idx('title')] ?? '').trim(),
    description: (cols[idx('description')] ?? '').trim(),
    keywords: (cols[idx('keywords')] ?? '').trim(),
    creator: (cols[idx('creator')] ?? '').trim(),
    rights: (cols[idx('rights')] ?? '').trim(),
  }))
}

/**
 * 3. Smart Rename saat Unduh
 */
function slugifyPart(text: string): string {
  return text
    .trim()
    .replace(/[^a-zA-Z0-9\s-_]/g, '')
    .replace(/\s+/g, '_')
    .slice(0, 40)
}

function extractDatePrefix(meta: RawMetadata | null): string {
  const candidates = [
    meta?.['EXIF:DateTimeOriginal'],
    meta?.['DateTimeOriginal'],
    meta?.['QuickTime:CreateDate'],
    meta?.['CreateDate'],
  ]
  for (const raw of candidates) {
    if (typeof raw === 'string') {
      const m = raw.match(/(\d{4})[:\-](\d{2})[:\-](\d{2})/)
      if (m) return `${m[1]}-${m[2]}-${m[3]}`
    }
  }
  const now = new Date()
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`
}

export function buildSmartFilename(
  originalName: string,
  ext: string,
  fields: EditableMetadata,
  meta: RawMetadata | null,
  index = 1,
): string {
  const datePart = extractDatePrefix(meta)
  const baseTitle = fields.title.trim() || originalName.replace(/\.[^.]+$/, '')
  const titlePart = slugifyPart(baseTitle) || 'file'
  const numPart = String(index).padStart(2, '0')
  return `${datePart}_${titlePart}_${numPart}${ext}`
}

/**
 * 4. Argumen ExifTool untuk Pergeseran Waktu (Time Shift)
 */
export function buildTimeShiftArgs(hoursOffset: number): string[] {
  if (!Number.isFinite(hoursOffset) || hoursOffset === 0) return []
  const sign = hoursOffset > 0 ? '+' : '-'
  const absHours = Math.abs(hoursOffset)
  const wholeHours = Math.floor(absHours)
  const minutes = Math.round((absHours - wholeHours) * 60)
  const shift = `0:0:0 ${wholeHours}:${String(minutes).padStart(2, '0')}:00`
  return [
    `-DateTimeOriginal${sign}=${shift}`,
    `-CreateDate${sign}=${shift}`,
    `-ModifyDate${sign}=${shift}`,
  ]
}
