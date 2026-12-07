[日本語](#日本語)

# Tela Frame Inspect · saved video comparison benchmark

**Test PC** · AMD Ryzen 9 3900X (12 cores / 24 threads) · 64 GB RAM · Windows 11 Pro 26H2 (build 26300.9974) · RTX 5060 Ti 16 GB (CPU-only test)

When you compare two results in History, Studio runs the bundled Tela Frame Inspect Rust CLI to count frames and calculate RGB pixel differences. Each time below is the mean of three CPU runs, from opening the saved MP4s to receiving the comparison JSON. Both implementations used the same saved video pairs and the same FFmpeg build. The FFmpeg + NumPy reference processes one frame at a time.

| Clip duration, frames and resolution | FFmpeg + NumPy | Rust CLI | Less time | Speedup | Mean peak RAM (NumPy → Rust) |
|---|---:|---:|---:|---:|---:|
| 3.04 s · 73 frames · 704×948 | 1.94 s | **0.51 s** | 73.7% | 3.80× | 161.4 → 133.9 MiB |
| 5.17 s · 124 frames · 720×968 | 3.31 s | **0.87 s** | 73.6% | 3.79× | 167.0 → 139.5 MiB |
| 10.33 s · 248 frames · 1032×958 | 8.26 s | **2.24 s** | 72.9% | 3.69× | 205.7 → 175.9 MiB |

For the 720×968 X2 pair, the comparison took **0.87 s vs. 3.31 s**, a saving of **2.43 s**. All seven output fields matched exactly in all trials. The generation benchmark above measures GPU rendering separately.

For each saved MP4 pair, each implementation ran one warm-up followed by three timed runs, alternating execution order. Times and sampled peak memory are arithmetic means. Times cover process launch through receipt of the output JSON.

- Both implementations decoded the first video stream with FFmpeg `2025-10-30-git-00c23bafb0` using software decoding, two decode threads per input and RGB24 in display order.
- The reference uses Python 3.10.11, NumPy 2.2.6, FFprobe to read dimensions, and FFmpeg rawvideo. It streams frames and reuses arithmetic buffers. The optimized Rust build reads frame dimensions from an FFmpeg PPM pipe and reuses its buffers.
- Peak RAM is the highest observed sum of process working sets, including FFmpeg child processes. The complete data records the sample intervals.
- An isolated copy of the Windows release served both clips from its history and used the bundled executable for `/api/compare-videos`. Its SHA-256 matches the standalone binary. [Verification record](history-runtime-proof.json)

[All 18 trials and input hashes (JSON)](results.json) · [Individual trials (CSV)](trials.csv) · [Standalone Windows x64 CLI](https://github.com/ukr8b3g-cmyk/Tela-Studio/releases/download/v0.1.0-beta.2/Tela-Frame-Inspect-v0.1.0-win-x64.zip)

## 日本語

**計測環境** · AMD Ryzen 9 3900X（12コア／24スレッド） · メモリ64 GB · Windows 11 Pro 26H2（ビルド26300.9974） · RTX 5060 Ti 16 GB（CPUで計測）

履歴で2本の動画を比較すると、Studioは同梱のRust CLI「Tela Frame Inspect」でフレーム数とRGB画素差を計算します。保存済みのMP4を開いて比較結果のJSONを受け取るまでをCPUで計測し、各3回の平均を掲載しています。同じ動画ペアと同じFFmpegを使い、比較元のFFmpeg＋NumPy版も1フレームずつ処理します。

| 動画の長さ・フレーム数・解像度 | FFmpeg＋NumPy | Rust CLI | 短縮率 | 速度比 | ピークRAMの平均（NumPy → Rust） |
|---|---:|---:|---:|---:|---:|
| 3.04秒 · 73フレーム · 704×948 | 1.94秒 | **0.51秒** | 73.7% | 3.80× | 161.4 → 133.9 MiB |
| 5.17秒 · 124フレーム · 720×968 | 3.31秒 | **0.87秒** | 73.6% | 3.79× | 167.0 → 139.5 MiB |
| 10.33秒 · 248フレーム · 1032×958 | 8.26秒 | **2.24秒** | 72.9% | 3.69× | 205.7 → 175.9 MiB |

720×968のX2の動画ペアでは、比較時間が**3.31秒から0.87秒**になり、**2.43秒短縮**しました。全試行で比較結果の7項目が完全に一致しました。上のGPU生成時間とは別の計測です。

保存済みMP4の各ペアについて、両方式でウォームアップを1回行い、実行順を交互にして各3回を計測しました。処理時間と観測したピークメモリは算術平均です。時間はプロセスの起動から結果のJSONを受け取るまでです。

- 両方式ともFFmpeg `2025-10-30-git-00c23bafb0` で最初の映像ストリームをソフトウェアデコードしました。入力1本につき2スレッドで、再生順にRGB24を読み出しました。
- 比較元はPython 3.10.11とNumPy 2.2.6で、FFprobeで寸法を取得し、FFmpegのrawvideo出力を順次読み込みます。計算用のバッファは再利用します。最適化したRust版はFFmpegのPPM出力から寸法を取得し、バッファを再利用します。
- ピークRAMは、FFmpegの子プロセスを含むワーキングセットの合計をサンプリングした最大値です。実際のサンプリング間隔も記録しています。
- Windows配布ZIPを分離環境で起動し、履歴の2本を `/api/compare-videos` で比較したときに同梱の実行ファイルが起動することを確認しました。SHA-256は単体版と一致します。 [動作確認の記録](history-runtime-proof.json)

[全18試行と入力ファイルのハッシュ（JSON）](results.json) · [各試行のCSV](trials.csv) · [Windows x64用CLIの単体ダウンロード](https://github.com/ukr8b3g-cmyk/Tela-Studio/releases/download/v0.1.0-beta.2/Tela-Frame-Inspect-v0.1.0-win-x64.zip)
