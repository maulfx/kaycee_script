# Kaycee Kit (Kaycee CEP)

[![After Effects](https://img.shields.io/badge/Adobe%20After%20Effects-2020%20--%202025%2B-9999FF?style=flat&logo=adobeaftereffects&logoColor=white)](https://www.adobe.com/products/aftereffects.html)
[![Platform](https://img.shields.io/badge/Platform-Windows%2010%2F11%20%7C%20macOS-00F0FF?style=flat)](#)
[![Release](https://img.shields.io/badge/Release-v1.2-7b8fff?style=flat)](https://github.com/maulfx/kaycee_script/releases)
[![Hub](https://img.shields.io/badge/Kaycee%20Studio-Download%20Hub-60a5fa?style=flat)](https://kaycee-studio.kaycee-studio.workers.dev)

**Kaycee Kit** adalah extension panel *all-in-one* untuk **Adobe After Effects** yang menggabungkan shortcut cepat komposisi & layer dengan tiga mesin **AI lokal (RTX CUDA / CPU fallback)**: **Audio AI**, **Bg Remover**, dan **Auto Caption**, dalam antarmuka *Frosted Glass* yang mendukung tema dan tata letak adaptif di sekitar karakter maskot.

🌐 **Download & Info Rilis:** [kaycee-studio.kaycee-studio.workers.dev](https://kaycee-studio.kaycee-studio.workers.dev) · [GitHub Releases (`maulfx/kaycee_script`)](https://github.com/maulfx/kaycee_script/releases)

---

## Fitur Utama

### 1. Tools (Composition, Presets & Layer Toolkit)

#### Composition
* **Pre-Comp**:
  * **Klik Biasa**: Pre-Compose setiap layer terpilih secara terpisah dengan penyesuaian durasi & timing otomatis.
  * **Shift + Klik**: Gabungkan semua layer terpilih ke dalam satu Pre-Comp.
  * **Ctrl + Klik / Klik Kanan**: Buka modal *Pre-Comp Name* untuk menentukan prefix penamaan kustom (`nama 1`, `nama 2`, ...).
* **Decomp**: Ekstrak isi layer Pre-Comp kembali ke timeline utama sambil mempertahankan timing, parent, dan helper Null bila Pre-Comp memiliki transformasi. (`Shift + Klik` untuk mempertahankan layer Pre-Comp asli).
* **Invert**: Flip Horizontal (`Scale X × -1`) | `Shift + Klik`: Flip Vertical (`Scale Y × -1`).
* **M / T**: Klik biasa menambahkan efek **Twixtor Pro** | `Shift + Klik` menambahkan **Motion Tile** (Output `200 × 200`, *Mirror Edges* aktif).
* **Trim Remap**: Memotong *out-point* layer terpilih tepat di keyframe *Time Remap* terakhir.

#### Comp FPS & Comp Size (Multi-Comp & Auto Sync)
* Mengubah resolusi dan frame rate **Active Comp** (atau seluruh **Pre-Comp terpilih** jika layer Pre-Comp dipilih di timeline) hanya dalam 1 klik:
  * **Comp FPS default**: `24 fps`, `25 fps`, `30 fps`, `60 fps`.
  * **Comp Size default**: `16:9` (`1920×1080`), `9:16` (`1080×1920`), `1:1` (`1080×1080`), `4:5` (`1080×1350`).
* **Preset Kustom (`+`)**: Tambah ukuran/FPS kustom, baca langsung nilai comp aktif lewat tombol **`Active`**, hapus preset dengan **Klik Kanan** atau tanda **`✕`**, dan reset via **`Defaults`**.
* **Active Comp Status**: Panel otomatis membaca & menyinkronkan **Size**, **Rate**, dan **Anchor** komposisi yang sedang dibuka di After Effects beserta highlight preset yang cocok.

#### Layers, Opacity & Anchor Point
* **NULL / ADJ**: Tambah Null Object (+ auto-parent layer terpilih) | `Shift + Klik`: Adjustment Layer sesuai span layer terpilih.
* **SLD / CMRA**: Tambah Solid Layer | `Shift + Klik`: Camera 3D.
* **Fit to Comp**: Sesuaikan lebar layer ke lebar comp (jaga aspek rasio) | `Shift + Klik`: sesuaikan ke tinggi comp.
* **Layer Opacity**: Slider `0–100%`, input angka dengan dukungan *mouse wheel scroll*, preset chip (`25%`, `50%`, `75%`, `100%`), dan tombol **Apply Opacity**.
* **Anchor Point D-Pad 9-Arah** (`↖ ↑ ↗ ← ◎ → ↙ ↓ ↘`): Pindahkan anchor point & alignment layer ke 9 titik batas dalam 1 klik.
* **Floating Dock**: Hapus layer (**Trash**), toggle lock (**Shield**), dan buka **Preferences (Gear)**.

---

### 2. Audio AI (Vocal & Music Separation)
Pisahkan vokal dan musik instrumental langsung dari layer audio/video di timeline After Effects secara lokal:
* **⚡ Fast Quality (`UVR-MDX-NET-Voc_FT.onnx`)**: Model MDX-Net ringan dan cepat, hemat RAM/VRAM.
* **👑 Studio Quality (`model_bs_roformer_ep_317_sdr_12.9755.ckpt`)**: Model BS-RoFormer kualitas studio untuk pemisahan vokal dan instrumen yang sangat bersih.
* **Opsi Output & Timeline Sync**: Ekspor 48 kHz WAV (`vocals.wav` / `instr.wav`), toggle **Mute AE layer**, **✓ Import Vocal**, **✓ Import Music**, serta otomatis mengimpor hasil ke timeline tepat di atas layer sumber dengan *in/out point* tersinkron.
* **GPU CUDA + CPU Auto-Retry**: Otomatis memakai GPU NVIDIA CUDA bila tersedia dan fallback ke CPU secara otomatis jika VRAM penuh atau tidak ada GPU NVIDIA.

---

### 3. Bg Remover (AI Image Cutout)
Hapus latar belakang layer gambar langsung di After Effects tanpa upload ke internet:
* **⚡ Fast Quality (`isnet-general-use`)**: Model IS-Net DIS dengan detail halus pada helai rambut, bulu, dan tepian rumit.
* **👑 Studio Quality (`birefnet-general`)**: Model SOTA BiRefNet untuk hasil cutout bersih pada objek, karakter, dan produk.
* **Dukungan Resolusi Tinggi**: Pemrosesan gambar besar (termasuk > 4K / 8K+) dengan *smart-scaling alpha mask* agar tetap aman terhadap memori.
* **Timeline Match**: Layer RGBA PNG transparan otomatis ditempatkan di atas layer asli dengan posisi, skala, rotasi, anchor point, dan timing yang sama (disertai opsi **Hide original**).

---

### 4. Caption (CapCut-Style AI Auto Caption)
Transkripsi audio/video menjadi layer teks After Effects bergaya *word-by-word highlight* menggunakan `faster-whisper`:
* **⚡ Fast Quality (`small`)** & **👑 Studio Quality (`large-v3-turbo`)**.
* **Bahasa & Tata Letak**: `Auto Detect`, Indonesian (`id`), English (`en`), Japanese (`ja`), Korean (`ko`), Chinese (`zh`), Malay (`ms`); pilihan jumlah kata per baris (`1W`, `2–3W`, `4–5W`); dan toggle **`ALL CAPS`**.
* **Editor Transkrip Interaktif**: Edit teks hasil transkripsi langsung di panel lalu klik **Apply Edited** untuk memperbarui caption di timeline tanpa perlu transkripsi ulang.
* **Tipografi & Animasi AE**: Atur `Size` (px) dan `Pos Y%`, lalu extension membuat Text Layer polos dengan animasi **per-word opacity reveal** yang tetap mengikuti font & styling aktif pada panel *Character* After Effects.

---

### 5. Preferences, AI Engine Manager & Kustomisasi Visual (`⚙`)
* **Background Media**: Pasang gambar kustom (`PNG`, `JPG`, `WebP`) atau video looping (`MP4`, `WebM`) dengan default `Anime_Sky.png` (tersimpan di `IndexedDB`).
* **Anime Character & Tight Wrap**: Upload karakter PNG transparan (default `Columbina.png`), pilih mode **Tight Wrap** (lebar kartu otomatis menyesuaikan 20-band siluet karakter), **Behind UI**, atau **Off**, atur `Size` (`30–220%`), `Opacity` (`10–100%`), serta ekstraksi **Dominant Color Shadow** otomatis dari siluet karakter.
* **Text Color, Glow & Frost**: Color Picker aksen kustom, preset text glow (`Soft 35%`, `Med 65%`, `Off`), serta slider **BG**, **Dim**, dan **Glass Blur**.
* **AI Engine Setup (`bin/setup-engine.ps1`)**: Cek status Python, FFmpeg (`bin/ffmpeg.exe` bawaan), GPU/CUDA, dan model ter-cache lewat tombol **Check**, serta instalasi otomatis 1-klik lewat **Setup AI Engine** (atau jalankan `bin/setup-engine.bat` secara manual).
* **AI Cache Manager**: Pantau ukuran cache *Cutouts*, *Stems*, dan *Captions*, bersihkan manual via **Clear Cache** / **Open Folder**, plus pembersihan otomatis cache sementara yang berumur > 24 jam.

---

## Panduan Instalasi

### 1. Unduh & Ekstrak Folder Extension
1. Unduh file `.zip` rilis terbaru dari [Kaycee Studio Hub](https://kaycee-studio.kaycee-studio.workers.dev) atau [GitHub Releases](https://github.com/maulfx/kaycee_script/releases).
2. Ekstrak folder extension ke direktori CEP Adobe:
   * **Windows**:
     ```text
     C:\Program Files\Common Files\Adobe\CEP\extensions\Kaycee-Kit
     ```
     *(atau `C:\Program Files (x86)\Common Files\Adobe\CEP\extensions\Kaycee-Kit`)*
   * **macOS**:
     ```text
     ~/Library/Application Support/Adobe/CEP/extensions/Kaycee-Kit
     ```

### 2. Aktifkan `PlayerDebugMode` (Sekali Saja)
* **Windows (CMD / PowerShell)**:
  ```cmd
  reg add "HKEY_CURRENT_USER\Software\Adobe\CSXS.10" /v PlayerDebugMode /t REG_SZ /d 1 /f
  reg add "HKEY_CURRENT_USER\Software\Adobe\CSXS.11" /v PlayerDebugMode /t REG_SZ /d 1 /f
  reg add "HKEY_CURRENT_USER\Software\Adobe\CSXS.12" /v PlayerDebugMode /t REG_SZ /d 1 /f
  ```
* **macOS (Terminal)**:
  ```bash
  defaults write com.adobe.CSXS.10 PlayerDebugMode 1
  defaults write com.adobe.CSXS.11 PlayerDebugMode 1
  defaults write com.adobe.CSXS.12 PlayerDebugMode 1
  ```

### 3. Buka Panel & Setup AI Engine (Opsional)
1. Restart Adobe After Effects, lalu buka **Window → Extensions → Kaycee**.
2. Untuk menggunakan tab **Audio AI**, **Bg Remover**, atau **Caption**, buka **Preferences (ikon gear `⚙`) → AI Engine Setup → klik `Setup AI Engine`** untuk memasang Python 3.11, paket AI (`audio-separator`, `rembg`, `faster-whisper`, `static-ffmpeg`, PyTorch CUDA/CPU), dan mengunduh model secara otomatis.
   *(Atau jalankan ganda `bin/setup-engine.bat` untuk melihat log instalasi di Command Prompt.)*

---

## Struktur File

```text
Kaycee-Kit/
├── CSXS/
│   └── manifest.xml        # Konfigurasi CEP panel (com.kaycee.panel), CSXS 11 & flags Node.js
├── assets/
│   ├── Anime_Sky.png       # Wallpaper default panel
│   └── Columbina.png       # Maskot karakter PNG transparan default
├── bin/
│   ├── check_env.py        # Inspektor status Python, FFmpeg, GPU/CUDA & model AI ter-cache
│   ├── ffmpeg.exe          # Binary portable FFmpeg bawaan (Windows)
│   ├── gpu_env.py          # Helper path DLL NVIDIA CUDA & thread CPU
│   ├── remove_bg.py        # Engine AI Background Remover (isnet-general-use & birefnet-general)
│   ├── separate.py         # Engine AI Audio Separation (MDX-Net & BS-RoFormer) + CPU fallback
│   ├── transcribe.py       # Engine AI Auto Caption (faster-whisper word-level timestamps)
│   ├── setup-engine.bat    # Launcher installer 1-klik (Windows)
│   └── setup-engine.ps1    # Script instalasi otomatis Python, CUDA/CPU runtime, FFmpeg & model
├── css/
│   └── style.css           # Desain Frosted Glass, variabel tema & Tight-Wrap responsif
├── fonts/
│   └── HugMeTight.ttf      # Font custom judul panel
├── js/
│   ├── CSInterface.js      # Bridge Adobe CEP
│   ├── audioSeparator.js   # Controller tab Audio AI
│   ├── autoCaption.js      # Controller tab Auto Caption & editor transkrip
│   ├── bgRemover.js        # Controller tab Bg Remover
│   ├── engineManager.js    # Manajer inspeksi & instalasi AI Engine di Settings
│   └── main.js             # Logika utama Tools, Active Comp sync, Tight Wrap & Preferences
├── jsx/
│   └── main.jsx            # ExtendScript host-side untuk manipulasi comp, layer & caption AE
├── index.html              # Antarmuka utama panel
└── README.md               # Dokumentasi proyek
```

---

## Tips & Troubleshooting

* **Undo Aman (`Ctrl + Z`)**: Seluruh operasi comp, layer, dan caption dibungkus dalam *Undo Group* After Effects.
* **Vokal Masih Terdengar di Audio AI?**: Extension mengimpor track `Music` dan `Vocal` ke timeline; nyalakan **Solo** pada track yang diinginkan atau aktifkan opsi **Mute AE layer** untuk membisukan sumber aslinya.
* **AI Engine Belum Terpasang / Error `ModuleNotFoundError`**: Buka **Settings (`⚙`) → AI Engine Setup → klik `Check` / `Setup AI Engine`** untuk memverifikasi Python, `cublas64_12.dll` / CUDA, FFmpeg, dan model lokal.
* **Shortcut Shift**: Tombol `Pre-Comp`, `Decomp`, `Invert`, `M / T`, `NULL / ADJ`, `SLD / CMRA`, dan `Fit to Comp` memiliki aksi tambahan bila diklik sambil menahan **Shift**.

---

## Author
Dibuat oleh **maulfx / Kaycee** · [GitHub](https://github.com/maulfx/kaycee_script) · [Kaycee Studio Hub](https://kaycee-studio.kaycee-studio.workers.dev)
