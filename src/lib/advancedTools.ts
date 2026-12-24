import { formatMetaValue } from './exiftool'
import type { EditableMetadata, RawMetadata } from './exiftool'

export interface SensitiveFinding {
  category: 'GPS' | 'Perangkat / Serial' | 'Identitas Pemilik' | 'Software / Riwayat'
  key: string
  value: string
}

export interface MicrostockCheckResult {
  level: 'ok' | 'warn' | 'error'
  message: string
}

export function detectSensitiveData(meta: RawMetadata): SensitiveFinding[] {
  const findings: SensitiveFinding[] = []

  for (const [key, rawValue] of Object.entries(meta)) {
    if (key === 'SourceFile') continue
    const value = formatMetaValue(rawValue).trim()
    if (!value) continue

    const lower = key.toLowerCase()

    if (lower.includes('gps')) {
      findings.push({ category: 'GPS', key, value })
    } else if (lower.includes('serialnumber') || lower.includes('internalserial')) {
      findings.push({ category: 'Perangkat / Serial', key, value })
    } else if (
      lower.includes('ownername') ||
      lower.includes('artist') ||
      lower.includes('creator') ||
      lower.includes('by-line') ||
      lower.includes('author')
    ) {
      findings.push({ category: 'Identitas Pemilik', key, value })
    } else if (
      lower.includes('software') ||
      lower.includes('creatortool') ||
      lower.includes('historysoftwareagent')
    ) {
      findings.push({ category: 'Software / Riwayat', key, value })
    }
  }

  return findings
}

export function checkMicrostock(fields: EditableMetadata): MicrostockCheckResult[] {
  const results: MicrostockCheckResult[] = []
  const titleLen = fields.title.trim().length
  const descLen = fields.description.trim().length
  const keywords = fields.keywords
    .split(',')
    .map((k) => k.trim())
    .filter(Boolean)

  // Cek Judul
  if (titleLen === 0) {
    results.push({ level: 'error', message: 'Judul masih kosong.' })
  } else if (titleLen < 10) {
    results.push({ level: 'warn', message: `Judul terlalu pendek (${titleLen} karakter). Disarankan minimal 10 karakter.` })
  } else if (titleLen > 200) {
    results.push({ level: 'error', message: `Judul terlalu panjang (${titleLen} karakter). Batas umum microstock adalah 200 karakter.` })
  } else {
    results.push({ level: 'ok', message: `Panjang judul ideal (${titleLen} karakter).` })
  }

  // Cek Deskripsi
  if (descLen === 0) {
    results.push({ level: 'warn', message: 'Deskripsi masih kosong (opsional, tapi membantu SEO).' })
  } else if (descLen > 500) {
    results.push({ level: 'warn', message: `Deskripsi cukup panjang (${descLen} karakter).` })
  } else {
    results.push({ level: 'ok', message: `Deskripsi terisi (${descLen} karakter).` })
  }

  // Cek Jumlah Keyword
  if (keywords.length === 0) {
    results.push({ level: 'error', message: 'Belum ada keyword.' })
  } else if (keywords.length < 5) {
    results.push({ level: 'warn', message: `Keyword baru ${keywords.length}. Disarankan minimal 5–15 keyword.` })
  } else if (keywords.length > 50) {
    results.push({ level: 'error', message: `Keyword berlebih (${keywords.length}). Batas umum microstock adalah 50 keyword.` })
  } else {
    results.push({ level: 'ok', message: `Jumlah keyword aman (${keywords.length}/50).` })
  }

  // Cek Duplikat Keyword
  const seen = new Set<string>()
  const duplicates = new Set<string>()
  for (const kw of keywords) {
    const norm = kw.toLowerCase()
    if (seen.has(norm)) duplicates.add(kw)
    seen.add(norm)
  }
  if (duplicates.size > 0) {
    results.push({
      level: 'warn',
      message: `Ada keyword duplikat: ${Array.from(duplicates).join(', ')}.`,
    })
  }

  return results
}

export function parseCustomArgs(raw: string): string[] {
  const tokens: string[] = []
  const regex = /"([^"]*)"|'([^']*)'|(\S+)/g
  let match: RegExpExecArray | null = regex.exec(raw)
  while (match !== null) {
    tokens.push(match[1] ?? match[2] ?? match[3])
    match = regex.exec(raw)
  }
  return tokens
}

export function buildTextReport(fileName: string, meta: RawMetadata): string {
  const lines: string[] = [
    `LAPORAN METADATA`,
    `File   : ${fileName}`,
    `Waktu  : ${new Date().toISOString()}`,
    `Total  : ${Object.keys(meta).filter((k) => k !== 'SourceFile').length} tag`,
    `--------------------------------------------------`,
  ]

  const sortedEntries = Object.entries(meta)
    .filter(([key]) => key !== 'SourceFile')
    .sort(([a], [b]) => a.localeCompare(b))

  for (const [key, value] of sortedEntries) {
    lines.push(`${key}: ${formatMetaValue(value)}`)
  }

  return lines.join('\n')
}

export function buildJsonReport(fileName: string, meta: RawMetadata): string {
  return JSON.stringify(
    {
      fileName,
      exportedAt: new Date().toISOString(),
      metadata: meta,
    },
    null,
    2,
  )
}