import fs from 'node:fs/promises'
import path from 'node:path'

// Workaround khusus Node.js di Windows agar @6over3/zeroperl-ts 1.0.10
// memakai opsi `fetch` kita dan tidak terkena bug path ganda (F:\F:\...).
// Tidak dipakai di browser karena browser memang sudah punya window & document.
globalThis.window ??= {}
globalThis.document ??= {}

import { parseMetadata, writeMetadata, dispose } from '@uswriting/exiftool'

const INPUT_DIR = path.resolve('test-files')
const OUTPUT_DIR = path.resolve('test-files', 'output')
const WASM_PATH = path.resolve(
  'node_modules',
  '@6over3',
  'zeroperl-ts',
  'dist',
  'esm',
  'zeroperl.wasm',
)
const SUPPORTED_EXT = new Set(['.jpg', '.jpeg', '.png', '.tif', '.tiff', '.mp4', '.mov'])

const TEST_TAGS = {
  'XMP-dc:Title': 'Uji Judul Meta Editor',
  'XMP-dc:Description': 'Uji deskripsi tanpa kompres ulang',
  'XMP-dc:Subject': ['uji-meta', 'meta-editor', 'indonesia'],
  'XMP-dc:Creator': ['Penguji Meta Editor'],
  'XMP-dc:Rights': 'Copyright 2026 Penguji',
}

const READ_ARGS = ['-json', '-G1', '-a', '-u']

async function createLocalWasmFetch() {
  const wasmBuffer = await fs.readFile(WASM_PATH)
  console.log(`WASM terbaca     : ${WASM_PATH} (${wasmBuffer.byteLength.toLocaleString('id-ID')} byte)`)
  return async () =>
    new Response(wasmBuffer, {
      status: 200,
      headers: { 'Content-Type': 'application/wasm' },
    })
}

async function readAllMeta(name, bytes, localFetch) {
  const res = await parseMetadata(
    { name, data: bytes },
    { args: READ_ARGS, fetch: localFetch },
  )

  if (!res.success) {
    throw new Error(`Gagal baca (${res.exitCode}): ${res.error}`)
  }

  const parsed = JSON.parse(res.data)
  if (!Array.isArray(parsed) || !parsed[0]) {
    throw new Error(`Output JSON tidak sesuai format: ${res.data.slice(0, 200)}`)
  }
  return parsed[0]
}

function getGpsKeys(meta) {
  return Object.keys(meta).filter((key) => key.toLowerCase().includes('gps'))
}

function countPreservedTags(before, after) {
  const skipPrefixes = ['SourceFile', 'File:', 'ExifTool:', 'XMP-dc:', 'XMP-xmpmm:']
  const skipKeys = new Set([
    'System:FileSize',
    'System:FileModifyDate',
    'System:FileAccessDate',
    'System:FileInodeChangeDate',
  ])

  let checked = 0
  let preserved = 0
  const changed = []

  for (const [key, beforeVal] of Object.entries(before)) {
    if (skipKeys.has(key) || skipPrefixes.some((p) => key.startsWith(p))) {
      continue
    }
    if (key.toLowerCase().includes('gps')) {
      continue
    }
    checked += 1
    if (JSON.stringify(after[key]) === JSON.stringify(beforeVal)) {
      preserved += 1
    } else {
      changed.push({ key, before: beforeVal, after: after[key] })
    }
  }

  return { checked, preserved, changed }
}

function toUint8Array(data) {
  if (ArrayBuffer.isView(data)) {
    return new Uint8Array(data.buffer, data.byteOffset, data.byteLength)
  }
  return new Uint8Array(data)
}

async function run() {
  const localFetch = await createLocalWasmFetch()
  await fs.mkdir(OUTPUT_DIR, { recursive: true })

  const entries = await fs.readdir(INPUT_DIR, { withFileTypes: true })
  const files = entries
    .filter((e) => e.isFile() && SUPPORTED_EXT.has(path.extname(e.name).toLowerCase()))
    .map((e) => e.name)
    .sort()

  if (files.length === 0) {
    console.log('Tidak ada file uji di folder test-files/')
    return
  }

  const hasJpg = files.some((f) => ['.jpg', '.jpeg'].includes(path.extname(f).toLowerCase()))
  console.log(`Ditemukan ${files.length} file uji: ${files.join(', ')}`)
  if (!hasJpg) {
    console.log('Catatan: sample.jpg belum ada di test-files/. Nanti kita uji JPG juga ya.')
  }

  for (const fileName of files) {
    console.log(`\n========================================`)
    console.log(`MENGUJI: ${fileName}`)
    console.log(`========================================`)

    const inputPath = path.join(INPUT_DIR, fileName)
    const outputPath = path.join(OUTPUT_DIR, fileName)
    const rawBuffer = await fs.readFile(inputPath)
    const inputBytes = new Uint8Array(rawBuffer)

    // 1. Baca metadata awal
    const beforeMeta = await readAllMeta(fileName, inputBytes, localFetch)
    const beforeGps = getGpsKeys(beforeMeta)
    console.log(`Ukuran asli      : ${inputBytes.byteLength.toLocaleString('id-ID')} byte`)
    console.log(`Jumlah tag awal  : ${Object.keys(beforeMeta).length}`)
    console.log(`Tag GPS awal     : ${beforeGps.length > 0 ? beforeGps.join(', ') : '(tidak ada)'}`)

    // 2. Tulis 5 field uji ke salinan (dan hapus GPS jika ada)
    const writeOptions = { fetch: localFetch }
    if (beforeGps.length > 0) {
      writeOptions.args = ['-GPS:all=']
    }
    const writeRes = await writeMetadata(
      { name: fileName, data: inputBytes },
      TEST_TAGS,
      writeOptions,
    )

    if (!writeRes.success) {
      console.log(`STATUS TULIS     : GAGAL (${writeRes.exitCode}) -> ${writeRes.error}`)
      continue
    }

    const outputBytes = toUint8Array(writeRes.data)
    await fs.writeFile(outputPath, outputBytes)

    // 3. Baca ulang hasil tulis
    const afterMeta = await readAllMeta(fileName, outputBytes, localFetch)
    const afterGps = getGpsKeys(afterMeta)
    const preserved = countPreservedTags(beforeMeta, afterMeta)

    console.log(`STATUS TULIS     : BERHASIL`)
    console.log(`File hasil       : test-files/output/${fileName}`)
    console.log(`Ukuran sesudah   : ${outputBytes.byteLength.toLocaleString('id-ID')} byte`)
    console.log(`Tag GPS sesudah  : ${afterGps.length > 0 ? afterGps.join(', ') : '(tidak ada)'}`)
    console.log(`Metadata terjaga : ${preserved.preserved}/${preserved.checked} tag tidak berubah`)
    if (preserved.changed.length > 0) {
      console.log('Tag lain yang ikut berubah:')
      for (const item of preserved.changed.slice(0, 10)) {
        console.log(`  - ${item.key}: ${JSON.stringify(item.before)} -> ${JSON.stringify(item.after)}`)
      }
    }

    console.log('Cek 5 field yang ditulis:')
    for (const key of Object.keys(TEST_TAGS)) {
      console.log(`  - ${key}: ${JSON.stringify(afterMeta[key])}`)
    }
  }
}

try {
  await run()
} catch (error) {
  console.error('Terjadi error saat pengujian:', error)
  process.exitCode = 1
} finally {
  await dispose()
}