export type MediaKind = 'image' | 'video'

export interface MediaItem {
  id: string
  file: File
  name: string
  size: number
  ext: string
  kind: MediaKind
  previewUrl: string
}

export const SUPPORTED_EXTENSIONS = [
  '.jpg',
  '.jpeg',
  '.png',
  '.tif',
  '.tiff',
  '.mp4',
  '.mov',
] as const

export const ACCEPT_ATTR =
  '.jpg,.jpeg,.png,.tif,.tiff,.mp4,.mov,image/jpeg,image/png,image/tiff,video/mp4,video/quicktime'

export function getFileExt(name: string): string {
  const dotIndex = name.lastIndexOf('.')
  if (dotIndex === -1) return ''
  return name.slice(dotIndex).toLowerCase()
}

export function isSupportedFile(file: File): boolean {
  const ext = getFileExt(file.name)
  return (SUPPORTED_EXTENSIONS as readonly string[]).includes(ext)
}

export function getMediaKind(ext: string): MediaKind {
  return ext === '.mp4' || ext === '.mov' ? 'video' : 'image'
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  const kb = bytes / 1024
  if (kb < 1024) return `${kb.toFixed(1)} KB`
  const mb = kb / 1024
  if (mb < 1024) return `${mb.toFixed(2)} MB`
  return `${(mb / 1024).toFixed(2)} GB`
}