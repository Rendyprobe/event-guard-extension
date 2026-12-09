# Event Guard v0.3.0

Ekstensi Chrome/Edge (Manifest V3) yang berjalan di `document_start` pada `MAIN` world untuk melindungi privasi fokus tab, memalsukan status layar penuh & viewport, membuka blokir clipboard/seleksi, mencegah jebakan konsol DevTools, dan mencegat telemetri pelacakan secara selektif.

## Fitur Utama
- **Mode Cakupan Per-Domain (`Semua Situs` vs `Whitelist`)**: Batasi proteksi hanya ke domain target (`quizizz.com`, `wayground.com`, `exam.net`, `forms.google.com`, atau tambah 1-klik dari popup) agar situs harian tetap berjalan normal.
- **CSP-Safe `world: "MAIN"` + Private `MessageChannel`**: [guard.js](guard.js) disuntik langsung di `MAIN` world tanpa terblokir CSP dan berkomunikasi dengan [bridge.js](bridge.js) tanpa mengekspos properti global `window.__eventGuard`.
- **Focus & Visibility Lock**: Mengunci `document.hidden`, `visibilityState`, `hasFocus()`, `navigator.userActivation`, serta memblokir listener `visibilitychange`, `blur`, `focus`, `pagehide`, `freeze`, dan `mouseleave`.
- **Fullscreen & Viewport Parity**: Menyamakan `innerWidth`/`outerWidth`, `documentElement.clientWidth`/`clientHeight`, `visualViewport`, `getBoundingClientRect()`, `matchMedia("(display-mode: fullscreen)")`, `:fullscreen` pada `matches`/`closest`/`querySelector`/`querySelectorAll`, serta `ResizeObserver` guard.
- **Copy, Paste & Context Unlock**: Mengaktifkan `user-select: text`, klik kanan, `copy`/`cut`/`paste`/`selectstart`, dan melindungi shortcut (`Ctrl+C/V/X/A`, `F12`, `Escape`, `PrintScreen`).
- **Smart Infraction Blocker + Custom Patterns**: Mencegat URL & payload telemetri di `fetch`, `XHR`, `sendBeacon`, `WebSocket`, dan `declarativeNetRequest` tanpa memutus koneksi utama situs, ditambah dukungan pola blokir kustom dari UI.
- **Anti-Tamper, DevTools Guard & Keepalive**: Native `Function.prototype.toString()` masking, pemblokir jebakan getter `console.*`, proteksi `iframe.contentWindow`, serta *WebAudio silent keepalive* opsional.
- **Live Interceptor Feed (DevTools)**: Panel **Event Guard** di DevTools menampilkan statistik real-time dan log aktivitas yang dicegat lengkap dengan filter dan tombol *Clear Log*.

## Cara Pasang
### Opsi 1: Dari GitHub Release (Direkomendasikan)
1. Buka halaman **Releases** di repositori ini dan unduh `event-guard-v0.3.0.zip`.
2. Ekstrak file `.zip` ke sebuah folder lokal.
3. Buka `chrome://extensions` (atau `edge://extensions`), aktifkan **Developer mode**.
4. Klik **Load unpacked** dan pilih folder hasil ekstraksi.

### Opsi 2: Dari Source (Clone)
1. Clone repositori ini atau muat ulang dari folder lokal.
2. Buka `chrome://extensions`, aktifkan **Developer mode**, lalu **Load unpacked** ke folder repositori.

## Struktur File
- `manifest.json` – Konfigurasi MV3 (`MAIN` + `ISOLATED` content scripts, `declarativeNetRequest`, `scripting`).
- `guard.js` – Patch inti di `MAIN` world.
- `bridge.js` – Jembatan `ISOLATED` world menggunakan `MessageChannel` privat.
- `background.js` – Sinkronisasi konfigurasi, aturan dNR dinamis per-domain/kustom, dan helper opsional.
- `popup.html` / `popup.js` – Kontrol cepat per-domain, statistik live, dan opsi lanjutan.
- `devtools-panel.html` / `devtools-panel.js` – Panel inspeksi DevTools dengan *Live Interceptor Feed*.
- `cheatnetwork.js` – Otomasi opsional halaman `cheatnetwork.eu/services/quizizz` (dapat disembunyikan dari UI).

## Disclaimer
Proyek ini dibuat untuk tujuan **edukasi, riset browser API, dan pengujian privasi/anti-tracking sisi klien**. Penggunaan pada platform pihak ketiga tetap tunduk pada Ketentuan Layanan (Terms of Service) masing-masing platform dan menjadi tanggung jawab pengguna sepenuhnya.
