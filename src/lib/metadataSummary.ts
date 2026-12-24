import { formatMetaValue, getC2paTags, getGpsTags } from './exiftool'
import type { RawMetadata } from './exiftool'

export interface SummaryItem {
  label: string
  value: string
  hint?: string
}

export interface SummarySection {
  title: string
  items: SummaryItem[]
}

export interface C2paAnalysis {
  detected: boolean
  tagCount: number
  generators: string[]
  issuers: string[]
  sourceTypes: Array<{ raw: string; label: string }>
  actions: Array<{ raw: string; label: string }>
  signatures: string[]
  titles: string[]
  rawEntries: Array<[string, string]>
}

export const GROUP_DESCRIPTIONS: Record<string, string> = {
  File: 'Info dasar file (ukuran, tipe, dimensi)',
  System: 'Info file dari sistem (tanggal ubah, nama)',
  EXIF: 'Data kamera, lensa, & pengaturan jepret',
  IFD0: 'Data utama gambar (kamera, orientasi, hak cipta)',
  ExifIFD: 'Detail pemotretan (ISO, shutter, aperture, tanggal)',
  GPS: 'Koordinat lokasi saat file diambil',
  XMP: 'Metadata modern (judul, deskripsi, keyword, hak cipta)',
  'XMP-dc': 'Standar Dublin Core (judul, pembuat, keyword, hak cipta)',
  'XMP-xmp': 'Info aplikasi pembuat & tanggal edit',
  IPTC: 'Standar jurnalistik/agensi foto (caption, keyword, kredit)',
  QuickTime: 'Info kontainer video MP4/MOV (durasi, codec, FPS)',
  Track1: 'Detail aliran video atau audio pertama',
  Track2: 'Detail aliran video atau audio kedua',
  PNG: 'Info internal file gambar PNG',
  JUMBF: 'Kontainer Content Credentials / C2PA',
  C2PA: 'Data asal-usul & tanda tangan digital (Content Credentials)',
}

function pickValue(meta: RawMetadata, keys: string[]): string {
  for (const key of keys) {
    const val = meta[key]
    if (val !== undefined && val !== null && val !== '') {
      return formatMetaValue(val)
    }
  }
  return ''
}

function pushIfPresent(items: SummaryItem[], label: string, value: string, hint?: string) {
  if (value.trim() !== '') {
    items.push({ label, value, hint })
  }
}

export function buildMetadataSummary(meta: RawMetadata): {
  sections: SummarySection[]
  gpsLink: string | null
} {
  const identity: SummaryItem[] = []
  pushIfPresent(identity, 'Judul', pickValue(meta, ['XMP-dc:Title', 'IPTC:ObjectName', 'QuickTime:Title']))
  pushIfPresent(
    identity,
    'Deskripsi',
    pickValue(meta, ['XMP-dc:Description', 'IFD0:ImageDescription', 'IPTC:Caption-Abstract', 'QuickTime:Description']),
  )
  pushIfPresent(identity, 'Keyword', pickValue(meta, ['XMP-dc:Subject', 'IPTC:Keywords']))
  pushIfPresent(
    identity,
    'Pembuat',
    pickValue(meta, ['XMP-dc:Creator', 'IFD0:Artist', 'IPTC:By-line', 'QuickTime:Author']),
  )
  pushIfPresent(
    identity,
    'Hak Cipta',
    pickValue(meta, ['XMP-dc:Rights', 'IFD0:Copyright', 'IPTC:CopyrightNotice', 'QuickTime:Copyright']),
  )

  const technical: SummaryItem[] = []
  const width = pickValue(meta, [
    'File:ImageWidth',
    'EXIF:ImageWidth',
    'ExifIFD:ExifImageWidth',
    'PNG:ImageWidth',
    'QuickTime:ImageWidth',
    'Track1:ImageWidth',
  ])
  const height = pickValue(meta, [
    'File:ImageHeight',
    'EXIF:ImageHeight',
    'ExifIFD:ExifImageHeight',
    'PNG:ImageHeight',
    'QuickTime:ImageHeight',
    'Track1:ImageHeight',
  ])
  if (width && height) {
    technical.push({ label: 'Resolusi', value: `${width} × ${height} px` })
  }
  pushIfPresent(technical, 'Format', pickValue(meta, ['File:FileType', 'File:MIMEType']))
  pushIfPresent(
    technical,
    'Durasi Video',
    pickValue(meta, ['QuickTime:Duration', 'Track1:TrackDuration']),
  )
  pushIfPresent(
    technical,
    'Frame Rate',
    pickValue(meta, ['Track1:VideoFrameRate', 'QuickTime:VideoFrameRate']),
  )
  pushIfPresent(
    technical,
    'Codec / Kompresi',
    pickValue(meta, ['Track1:CompressorID', 'Track1:CompressorName', 'File:EncodingProcess', 'PNG:Compression']),
  )
  pushIfPresent(technical, 'Profil Warna', pickValue(meta, ['ICC_Profile:ProfileDescription', 'PNG:ColorType', 'ExifIFD:ColorSpace']))

  const camera: SummaryItem[] = []
  pushIfPresent(camera, 'Merek Kamera', pickValue(meta, ['IFD0:Make', 'EXIF:Make']))
  pushIfPresent(camera, 'Model Kamera', pickValue(meta, ['IFD0:Model', 'EXIF:Model']))
  pushIfPresent(camera, 'Lensa', pickValue(meta, ['ExifIFD:LensModel', 'Composite:LensID']))
  pushIfPresent(camera, 'ISO', pickValue(meta, ['ExifIFD:ISO', 'EXIF:ISO']))
  pushIfPresent(camera, 'Bukaan (Aperture)', pickValue(meta, ['ExifIFD:FNumber', 'Composite:Aperture']))
  pushIfPresent(camera, 'Kecepatan Rana', pickValue(meta, ['ExifIFD:ExposureTime', 'Composite:ShutterSpeed']))
  pushIfPresent(camera, 'Panjang Fokus', pickValue(meta, ['ExifIFD:FocalLength']))
  pushIfPresent(
    camera,
    'Aplikasi / Software',
    pickValue(meta, ['IFD0:Software', 'XMP-xmp:CreatorTool', 'QuickTime:Encoder', 'QuickTime:HandlerDescription']),
  )

  const dates: SummaryItem[] = []
  pushIfPresent(
    dates,
    'Tanggal Diambil',
    pickValue(meta, ['ExifIFD:DateTimeOriginal', 'QuickTime:CreateDate', 'QuickTime:MediaCreateDate']),
  )
  pushIfPresent(
    dates,
    'Tanggal Diubah',
    pickValue(meta, ['IFD0:ModifyDate', 'QuickTime:ModifyDate', 'XMP-xmp:ModifyDate']),
  )
  pushIfPresent(dates, 'Tanggal File Sistem', pickValue(meta, ['System:FileModifyDate']))

  const gpsItems: SummaryItem[] = []
  const gpsKeys = getGpsTags(meta)
  const gpsPos = pickValue(meta, ['Composite:GPSPosition'])
  const gpsLat = pickValue(meta, ['GPS:GPSLatitude', 'Composite:GPSLatitude'])
  const gpsLon = pickValue(meta, ['GPS:GPSLongitude', 'Composite:GPSLongitude'])
  const gpsAlt = pickValue(meta, ['GPS:GPSAltitude', 'Composite:GPSAltitude'])

  if (gpsPos) gpsItems.push({ label: 'Koordinat', value: gpsPos })
  else {
    pushIfPresent(gpsItems, 'Lintang (Latitude)', gpsLat)
    pushIfPresent(gpsItems, 'Bujur (Longitude)', gpsLon)
  }
  pushIfPresent(gpsItems, 'Ketinggian (Altitude)', gpsAlt)
  if (gpsKeys.length > 0 && gpsItems.length === 0) {
    gpsItems.push({ label: 'Status GPS', value: `${gpsKeys.length} tag GPS ditemukan` })
  }

  let gpsLink: string | null = null
  const numLat = meta['Composite:GPSLatitude']
  const numLon = meta['Composite:GPSLongitude']
  if (typeof numLat === 'number' && typeof numLon === 'number') {
    gpsLink = `https://maps.google.com/?q=${numLat},${numLon}`
  }

  const sections: SummarySection[] = [
    { title: 'Identitas & Hak Cipta', items: identity },
    { title: 'Teknis Foto / Video', items: technical },
    { title: 'Kamera & Aplikasi', items: camera },
    { title: 'Tanggal & Waktu', items: dates },
    { title: 'Lokasi GPS', items: gpsItems },
  ].filter((section) => section.items.length > 0)

  return { sections, gpsLink }
}

function translateDigitalSourceType(raw: string): string {
  const lower = raw.toLowerCase()
  if (lower.includes('trainedalgorithmicmedia')) {
    return 'Dibuat sepenuhnya oleh AI (generative AI)'
  }
  if (lower.includes('compositewithtrainedalgorithmicmedia')) {
    return 'Campuran foto/media asli dengan elemen AI'
  }
  if (lower.includes('algorithmicallyenhanced')) {
    return 'Ditingkatkan / diperbaiki menggunakan AI'
  }
  if (lower.includes('algorithmicmedia')) {
    return 'Dibuat oleh algoritma / perangkat lunak'
  }
  if (lower.includes('digitalcapture')) {
    return 'Hasil tangkapan kamera / perangkat digital asli'
  }
  if (lower.includes('screenCapture'.toLowerCase())) {
    return 'Tangkapan layar (screenshot)'
  }
  if (lower.includes('compositecapture')) {
    return 'Gabungan dari beberapa tangkapan asli'
  }
  return 'Sumber media tercatat (lihat nilai asli)'
}

function translateC2paAction(raw: string): string {
  const lower = raw.toLowerCase()
  if (lower.includes('c2pa.created')) return 'Dibuat (created)'
  if (lower.includes('c2pa.edited')) return 'Diedit (edited)'
  if (lower.includes('c2pa.converted')) return 'Dikonversi format (converted)'
  if (lower.includes('c2pa.cropped')) return 'Dipotong (cropped)'
  if (lower.includes('c2pa.resized')) return 'Diubah ukuran (resized)'
  if (lower.includes('c2pa.filtered')) return 'Diberi filter (filtered)'
  if (lower.includes('c2pa.color_adjustments')) return 'Penyesuaian warna'
  if (lower.includes('c2pa.placed')) return 'Aset disisipkan (placed)'
  if (lower.includes('c2pa.published')) return 'Dipublikasikan (published)'
  if (lower.includes('c2pa.opened')) return 'Dibuka dari file lain (opened)'
  if (lower.includes('c2pa.drawing')) return 'Digambar / ilustrasi'
  if (lower.includes('c2pa.transcoded')) return 'Transcode video/audio'
  return raw
}

function addUnique(list: string[], value: string) {
  const clean = value.trim()
  if (clean && !list.includes(clean)) {
    list.push(clean)
  }
}

export function analyzeC2pa(meta: RawMetadata): C2paAnalysis {
  const c2paKeys = getC2paTags(meta)
  const rawEntries: Array<[string, string]> = []
  const generators: string[] = []
  const issuers: string[] = []
  const sourceTypes: Array<{ raw: string; label: string }> = []
  const actions: Array<{ raw: string; label: string }> = []
  const signatures: string[] = []
  const titles: string[] = []

  const seenSource = new Set<string>()
  const seenAction = new Set<string>()

  for (const key of c2paKeys) {
    const formatted = formatMetaValue(meta[key])
    if (!formatted) continue

    rawEntries.push([key, formatted])
    const lowerKey = key.toLowerCase()

    if (lowerKey.includes('claimgenerator') || lowerKey.includes('softwareagent')) {
      addUnique(generators, formatted)
    }
    if (lowerKey.includes('issuer') || lowerKey.includes('signer') || lowerKey.includes('author')) {
      addUnique(issuers, formatted)
    }
    if (lowerKey.includes('digitalsourcetype')) {
      const items = Array.isArray(meta[key]) ? meta[key].map(formatMetaValue) : [formatted]
      for (const item of items) {
        if (item && !seenSource.has(item)) {
          seenSource.add(item)
          sourceTypes.push({ raw: item, label: translateDigitalSourceType(item) })
        }
      }
    }
    if (lowerKey.includes('actionsaction') || lowerKey.endsWith(':action')) {
      const items = Array.isArray(meta[key]) ? meta[key].map(formatMetaValue) : [formatted]
      for (const item of items) {
        if (item && !seenAction.has(item)) {
          seenAction.add(item)
          actions.push({ raw: item, label: translateC2paAction(item) })
        }
      }
    }
    if (lowerKey.includes('signature') || lowerKey.includes('sig') || lowerKey.includes('alg') || lowerKey.includes('cert')) {
      addUnique(signatures, `${key}: ${formatted}`)
    }
    if (lowerKey.includes('title')) {
      addUnique(titles, formatted)
    }
  }

  return {
    detected: rawEntries.length > 0,
    tagCount: rawEntries.length,
    generators,
    issuers,
    sourceTypes,
    actions,
    signatures,
    titles,
    rawEntries,
  }
}