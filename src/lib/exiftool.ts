import { parseMetadata, writeMetadata } from '@uswriting/exiftool'
import type { ExifTags } from '@uswriting/exiftool'

export type RawMetadata = Record<string, unknown>

export interface EditableMetadata {
  title: string
  description: string
  keywords: string
  creator: string
  rights: string
}

export interface WriteMetadataRequest {
  fields: EditableMetadata
  removeGps: boolean
  removeC2pa: boolean
  scrubAll?: boolean
  socialClean?: boolean
  customArgs?: string[]
}

const READ_ARGS = ['-json', '-G1', '-a', '-u']
const WASM_URL = `${import.meta.env.BASE_URL}zeroperl.wasm`

const wasmFetch = () => fetch(WASM_URL)

export async function readAllMetadata(file: File): Promise<RawMetadata> {
  const result = await parseMetadata(file, {
    args: READ_ARGS,
    fetch: wasmFetch,
  })

  if (!result.success) {
    throw new Error(
      `Gagal membaca metadata (kode ${result.exitCode ?? 'unknown'}): ${result.error}`,
    )
  }

  const parsed: unknown = JSON.parse(result.data)
  if (!Array.isArray(parsed) || parsed.length === 0 || typeof parsed[0] !== 'object' || parsed[0] === null) {
    throw new Error('Output metadata tidak sesuai format JSON yang diharapkan.')
  }

  return parsed[0] as RawMetadata
}

export function extractEditableMetadata(meta: RawMetadata): EditableMetadata {
  const pick = (keys: string[]): string => {
    for (const key of keys) {
      const value = meta[key]
      if (value !== undefined && value !== null && value !== '') {
        return formatMetaValue(value)
      }
    }
    return ''
  }

  return {
    title: pick(['XMP-dc:Title', 'IPTC:ObjectName', 'QuickTime:Title']),
    description: pick([
      'XMP-dc:Description',
      'IFD0:ImageDescription',
      'IPTC:Caption-Abstract',
      'QuickTime:Description',
    ]),
    keywords: pick(['XMP-dc:Subject', 'IPTC:Keywords']),
    creator: pick(['XMP-dc:Creator', 'IFD0:Artist', 'IPTC:By-line', 'QuickTime:Author']),
    rights: pick(['XMP-dc:Rights', 'IFD0:Copyright', 'IPTC:CopyrightNotice', 'QuickTime:Copyright']),
  }
}

export function splitKeywords(raw: string): string[] {
  return raw
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean)
}

export async function writeFileMetadata(
  file: File,
  req: WriteMetadataRequest,
): Promise<File> {
  const args: string[] = []
  let tags: ExifTags = {}

  if (req.scrubAll) {
    args.push('-all=')
  } else {
    tags = {
      'XMP-dc:Title': req.fields.title,
      'XMP-dc:Description': req.fields.description,
      'XMP-dc:Subject': splitKeywords(req.fields.keywords),
      'XMP-dc:Creator': req.fields.creator ? [req.fields.creator] : '',
      'XMP-dc:Rights': req.fields.rights,
    }

    if (req.socialClean) {
      args.push(
        '-GPS:all=',
        '-SerialNumber=',
        '-InternalSerialNumber=',
        '-OwnerName=',
        '-CameraOwnerName=',
        '-Software=',
        '-CreatorTool=',
      )
    } else if (req.removeGps) {
      args.push('-GPS:all=')
    }

    if (req.removeC2pa) {
      args.push('-JUMBF:all=')
    }
  }

  if (req.customArgs && req.customArgs.length > 0) {
    args.push(...req.customArgs)
  }

  const result = await writeMetadata(file, tags, {
    fetch: wasmFetch,
    args: args.length > 0 ? args : undefined,
  })

  if (!result.success) {
    throw new Error(
      `Gagal menulis metadata (kode ${result.exitCode ?? 'unknown'}): ${result.error}`,
    )
  }

  const blob = new Blob([result.data], { type: file.type || 'application/octet-stream' })
  return new File([blob], file.name, { type: blob.type })
}

export function getGpsTags(meta: RawMetadata): string[] {
  return Object.keys(meta).filter((key) => key.toLowerCase().includes('gps'))
}

export function getC2paTags(meta: RawMetadata): string[] {
  return Object.keys(meta).filter((key) => {
    const lower = key.toLowerCase()
    return (
      lower.startsWith('jumbf:') ||
      lower.startsWith('c2pa:') ||
      lower.includes('c2pa') ||
      lower.includes('jumb')
    )
  })
}

export function formatMetaValue(value: unknown): string {
  if (value === null || value === undefined) return ''
  if (Array.isArray(value)) {
    return value.map((item) => formatMetaValue(item)).join(', ')
  }
  if (typeof value === 'object') {
    return JSON.stringify(value)
  }
  return String(value)
}

export function groupMetadata(meta: RawMetadata): Record<string, [string, string][]> {
  const groups: Record<string, [string, string][]> = {}

  for (const [key, value] of Object.entries(meta)) {
    if (key === 'SourceFile') continue

    const colonIndex = key.indexOf(':')
    const groupName = colonIndex === -1 ? 'Lainnya' : key.slice(0, colonIndex)
    const tagName = colonIndex === -1 ? key : key.slice(colonIndex + 1)

    if (!groups[groupName]) {
      groups[groupName] = []
    }
    groups[groupName].push([tagName, formatMetaValue(value)])
  }

  return groups
}