# META EDITOR — JRPG Edition

![React](https://img.shields.io/badge/React-18+-61DAFB?style=flat-square&logo=react&logoColor=121629)
![TypeScript](https://img.shields.io/badge/TypeScript-Strict-3178C6?style=flat-square&logo=typescript&logoColor=white)
![Vite](https://img.shields.io/badge/Vite-PWA-646CFF?style=flat-square&logo=vite&logoColor=white)
![ExifTool WASM](https://img.shields.io/badge/ExifTool-WASM%20Local-F4B41A?style=flat-square&logoColor=121629)
![Privacy](https://img.shields.io/badge/Privacy-100%25%20Client--Side-2E8B57?style=flat-square)

**META EDITOR** adalah aplikasi web untuk membaca, menganalisis, mengedit, dan membersihkan metadata foto maupun video dengan antarmuka bergaya **Retro Pixel Art JRPG**. Seluruh pemrosesan dilakukan **100% lokal di browser** menggunakan ExifTool berbasis WebAssembly (`@6over3/zeroperl-ts`), sehingga file tidak pernah diunggah ke server mana pun.

🔗 **Live Demo:** ![Meta Editor](https://meta-editor-bice.vercel.app/)

---

## Fitur Utama

* **100% Lokal & Offline (PWA):** File diproses langsung di memori browser dan dapat dipasang (*installable*) sebagai aplikasi desktop/mobile lewat Service Worker.
* **Multi-File Upload & Drag-and-Drop:** Mendukung berbagai format foto (`JPG`, `PNG`, `WEBP`, `TIFF`, `AVIF`, `HEIC`, `DNG`, `RAW`) dan video (`MP4`, `MOV`, `MKV`, `AVI`, `WEBM`, `M4V`, `3GP`).
* **Analisis GPS & C2PA / JUMBF:** Mendeteksi tag koordinat lokasi (dengan tautan cepat *Cek Peta*), serta membaca riwayat asal-usul media (*Content Credentials* / C2PA).
* **Status Bar JRPG Real-Time:**
  * **HP Privasi (0–100):** Menilai tingkat keamanan file berdasarkan keberadaan GPS dan tag sensitif lainnya.
  * **MP SEO (0–100):** Menilai kelengkapan judul, deskripsi, keyword, author, dan hak cipta.
* **Edit & Proteksi File Asli:** Semua perubahan ditulis ke file **salinan** (file asli tidak tersentuh), lengkap dengan tombol **Reset ke Asli** dan tab **DIFF** untuk membandingkan sebelum/sesudah.
* **Preset Privasi & Mode Mahir:**
  * **Siap Upload Medsos:** Menghapus GPS, nomor seri kamera/lensa, nama pemilik, dan jejak software sambil menjaga resolusi & profil warna.
  * **Scrub All (`-all=`):** Membersihkan seluruh metadata dalam satu klik dengan dialog konfirmasi.
  * **Perintah ExifTool Kustom:** Input argumen CLI lanjutan (contoh: `-Orientation=1 "-Comment=Halo Dunia"`).
* **Utilitas Microstock:**
  * **Perapih Keyword 1-Klik:** Menghapus duplikat, mengubah ke huruf kecil (*lowercase*), mengurutkan A–Z, dan menyeragamkan pemisah koma.
  * **Cek Microstock & Deteksi Data Sensitif:** Validasi otomatis dan ekspor laporan metadata ke format **`.TXT`** atau **`.JSON`**.

---

## Teknologi yang Digunakan

* **Frontend:** React, TypeScript, Tailwind CSS
* **Build Tool & PWA:** Vite, `vite-plugin-pwa` (Workbox)
* **Metadata Engine:** `@6over3/zeroperl-ts` (ExifTool via WebAssembly)
* **Desain UI:** Retro Pixel Art JRPG Theme (custom pixel borders, hard shadows, custom SVG icons)

---

## Menjalankan Secara Lokal

Pastikan **Node.js** sudah terpasang di komputermu.

```bash
# 1. Clone repositori
git clone [https://github.com/M-Rafif-Musyaffa/meta-editor.git](https://github.com/M-Rafif-Musyaffa/meta-editor.git)
cd meta-editor

# 2. Install dependensi
npm install

# 3. Jalankan server pengembangan
npm run dev
