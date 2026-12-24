import JSZip from 'jszip'
import type { EditableMetadata } from './exiftool'

export interface MetadataTemplate {
  id: string
  name: string
  fields: EditableMetadata
}

export interface FindReplaceOptions {
  find: string
  replace: string
  caseSensitive: boolean
  targetFields: Array<keyof EditableMetadata>
}

const TEMPLATE_STORAGE_KEY = 'meta-editor:templates:v1'

export function loadTemplates(): MetadataTemplate[] {
  try {
    const raw = localStorage.getItem(TEMPLATE_STORAGE_KEY)
    if (!raw) return []
    const parsed: unknown = JSON.parse(raw)
    if (!Array.isArray(parsed)) return []
    return parsed as MetadataTemplate[]
  } catch {
    return []
  }
}

export function saveTemplates(templates: MetadataTemplate[]): void {
  localStorage.setItem(TEMPLATE_STORAGE_KEY, JSON.stringify(templates))
}

function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

export function applyFindReplace(
  fields: EditableMetadata,
  options: FindReplaceOptions,
): { updated: EditableMetadata; changed: boolean } {
  const needle = options.find
  if (!needle) return { updated: fields, changed: false }

  const flags = options.caseSensitive ? 'g' : 'gi'
  const regex = new RegExp(escapeRegExp(needle), flags)

  const updated: EditableMetadata = { ...fields }
  let changed = false

  for (const key of options.targetFields) {
    const prev = fields[key]
    const next = prev.replace(regex, options.replace)
    if (next !== prev) {
      updated[key] = next
      changed = true
    }
  }

  return { updated, changed }
}

export async function createZipBlob(files: File[]): Promise<Blob> {
  const zip = new JSZip()
  const usedNames = new Set<string>()

  for (const file of files) {
    let targetName = file.name
    if (usedNames.has(targetName)) {
      const dotIndex = file.name.lastIndexOf('.')
      const base = dotIndex === -1 ? file.name : file.name.slice(0, dotIndex)
      const ext = dotIndex === -1 ? '' : file.name.slice(dotIndex)
      let counter = 2
      while (usedNames.has(`${base} (${counter})${ext}`)) {
        counter += 1
      }
      targetName = `${base} (${counter})${ext}`
    }
    usedNames.add(targetName)
    zip.file(targetName, file)
  }

  return zip.generateAsync({ type: 'blob' })
}