[日本語](#試験条件とvram)

# Benchmark details · 720 × 968

**Test PC** · GPU NVIDIA GeForce RTX 5060 Ti 16 GB · CPU AMD Ryzen 9 3900X (12 cores / 24 threads) · System RAM 64 GB (63.9 GiB available to Windows) · Windows 11 Pro 26H2 (build 26300.9974)

**Generation** · 720 × 968, 124 frames at 24 fps (5.17 s), generated audio, Dense INT8. Each preset used the same opening image, prompt, seed, checkpoint and adapter in ComfyUI 0.47.0 and Tela Studio (Tela v0.4.38). Three cold and three warm runs per engine and preset.

**X2 resolution** · Two sampling steps at 384 × 512 → 2× decode in both dimensions to 768 × 1024 with the X2 Detail INT8 VAE → crop the padding and save at 720 × 968. Both engines used these dimensions.

![Generation time, each ComfyUI and Tela Studio bar labeled](time-en.svg)

| Preset / steps | ComfyUI cold | Tela Studio cold | ComfyUI warm | Tela Studio warm | A/B with audio |
|---|---:|---:|---:|---:|---|
| Comfy-Org FL2VA INT8 ConvRot (20.97 GB) + Pika 6 · 6 steps | 170.91 s | 179.91 s | 152.71 s | **136.61 s** | [![Comfy-Org FL2VA INT8 ConvRot (20.97 GB) + Pika 6 · ComfyUI left, Tela Studio right](fl2va-pika6.jpg)](https://www.github.com/user-attachments/assets/429c2f14-6676-412d-b44a-9f5e22aae0b0) |
| OliviaRossi PRISM DMAD＋PDMD INT8 (20.28 GB) + DWD 1.5 · 4 steps | 149.46 s | 104.24 s | 98.20 s | **77.84 s** | [![OliviaRossi PRISM DMAD＋PDMD INT8 (20.28 GB) + DWD 1.5 · ComfyUI left, Tela Studio right](prism-dwd15.jpg)](https://www.github.com/user-attachments/assets/d2a19cde-fded-4f03-96b9-8222bf5b5364) |
| Comfy-Org FL2VA INT8 ConvRot (20.97 GB) + piFlow X2 · 2 steps | 53.64 s | 49.46 s | 22.43 s | **18.10 s** | [![Comfy-Org FL2VA INT8 ConvRot (20.97 GB) + piFlow X2 · ComfyUI left, Tela Studio right](piflow-x2.jpg)](https://www.github.com/user-attachments/assets/9e8e6b00-a57e-4a2d-9fb9-f37294ec5f18) |

Click a thumbnail to play the video with audio in your browser. **ComfyUI is on the left and Tela Studio is on the right.** The clips show one warm run each. The table shows three-run means.

**Tela Studio ran 1.12–1.26× as fast with a warm worker.** ComfyUI finished cold Pika 6 runs 9.00 s sooner.

| Preset | Sampler / steps | Seed | Internal dimensions | Adapter / LoRA |
|---|---|---:|---|---|
| Comfy-Org FL2VA INT8 ConvRot (20.97 GB) + Pika 6 | LCM / 6 | 711806 | 736 × 992 | pika_h3_flex_fl2va_comfy_bf16.safetensors |
| OliviaRossi PRISM DMAD＋PDMD INT8 (20.28 GB) + DWD 1.5 | pi-Flow / 4 | 42 | 736 × 992 | pi_h3_1_5_4step_dwd_adapter_int8_convrot.safetensors |
| Comfy-Org FL2VA INT8 ConvRot (20.97 GB) + piFlow X2 | pi-Flow / 2 | 42 | 384 × 512 → 768 × 1024 | pi_h3_2step_adapter.safetensors |

Both engines used video/audio shift 12/3 and CFG 1. The input image was 880 × 1184. The common components were a Qwen3-VL NVFP4 AWQ text encoder, an H3 INT8 input video VAE, and an FP32 audio VAE. Pika used the standard INT8 video decoder, DWD its decoder head, and X2 the X2 Detail INT8 decoder. Cold times include worker startup and model loading. Warm runs reran the sampler in the same worker. The OS file cache was left in place. Time runs from job start to saved MP4. Device-wide VRAM was sampled every 150 ms, and the three peaks were averaged.

### Checkpoint files

| Checkpoint | Filename | File size | Source |
| --- | --- | --- | --- |
| Comfy-Org FL2VA INT8 ConvRot | `minimax_h3_fl2va_pruned_int8_convrot.safetensors` | 20.97 GB / 19.53 GiB | [Download page](https://huggingface.co/Comfy-Org/MiniMax-H3/blob/main/diffusion_models/minimax_h3_fl2va_pruned_int8_convrot.safetensors) |
| OliviaRossi PRISM DMAD＋PDMD INT8 | `PRISM_DMAD_PDMD_int8.safetensors` | 20.28 GB / 18.89 GiB | [Download page](https://huggingface.co/OliviaRossi/Minimax-h3_Singularity-x-10Eros-Max_PRISM/blob/main/PRISM_DMAD_PDMD_int8.safetensors) |

Pika 6 and piFlow X2 use the same FL2VA file. The adapter, sampler and decoding method differ.

### Mean peak VRAM (GiB)

| Preset | ComfyUI cold | Tela Studio cold | ComfyUI warm | Tela Studio warm |
|---|---:|---:|---:|---:|
| Comfy-Org FL2VA INT8 ConvRot (20.97 GB) + Pika 6 | 15.19 | 14.80 | 15.17 | 14.98 |
| OliviaRossi PRISM DMAD＋PDMD INT8 (20.28 GB) + DWD 1.5 | 15.14 | 15.01 | 15.15 | 14.67 |
| Comfy-Org FL2VA INT8 ConvRot (20.97 GB) + piFlow X2 | 15.21 | 15.12 | 15.23 | 14.97 |

## 試験条件とVRAM

**計測機** · GPU NVIDIA GeForce RTX 5060 Ti 16 GB ／ CPU AMD Ryzen 9 3900X（12コア・24スレッド） ／ システムRAM 64 GB（OS認識 63.9 GiB） ／ Windows 11 Pro 26H2 (build 26300.9974)

**生成条件** · 720 × 968、24 fps・124フレーム（5.17秒）、生成音声あり、Dense INT8。ComfyUI 0.47.0とTela Studio（Tela v0.4.38）で、各プリセットの開始画像・プロンプト・シード・モデル・アダプターを揃えました。初回と常駐後を各3回計測しています。

**X2の解像度** · 384 × 512で2ステップ生成 → X2 Detail INT8 VAEで縦横2倍の768 × 1024にデコード → 余白を切り出して720 × 968で保存。両エンジンで同じ寸法を使いました。

![ComfyUIとTela Studioの初回・常駐後を個別ラベルで比較](time-ja.svg)

| プリセット／ステップ | ComfyUI 初回 | Tela Studio 初回 | ComfyUI 常駐後 | Tela Studio 常駐後 | 音声付き比較 |
|---|---:|---:|---:|---:|---|
| Comfy-Org FL2VA INT8 ConvRot (20.97 GB) + Pika 6 · 6ステップ | 170.91 s | 179.91 s | 152.71 s | **136.61 s** | [![Comfy-Org FL2VA INT8 ConvRot (20.97 GB) + Pika 6 · 左 ComfyUI、右 Tela Studio](fl2va-pika6.jpg)](https://www.github.com/user-attachments/assets/429c2f14-6676-412d-b44a-9f5e22aae0b0) |
| OliviaRossi PRISM DMAD＋PDMD INT8 (20.28 GB) + DWD 1.5 · 4ステップ | 149.46 s | 104.24 s | 98.20 s | **77.84 s** | [![OliviaRossi PRISM DMAD＋PDMD INT8 (20.28 GB) + DWD 1.5 · 左 ComfyUI、右 Tela Studio](prism-dwd15.jpg)](https://www.github.com/user-attachments/assets/d2a19cde-fded-4f03-96b9-8222bf5b5364) |
| Comfy-Org FL2VA INT8 ConvRot (20.97 GB) + piFlow X2 · 2ステップ | 53.64 s | 49.46 s | 22.43 s | **18.10 s** | [![Comfy-Org FL2VA INT8 ConvRot (20.97 GB) + piFlow X2 · 左 ComfyUI、右 Tela Studio](piflow-x2.jpg)](https://www.github.com/user-attachments/assets/9e8e6b00-a57e-4a2d-9fb9-f37294ec5f18) |

サムネイルをクリックするとブラウザーで動画を再生できます。**左がComfyUI、右がTela Studio**です。各動画は常駐後の1試行、表は3回の平均です。

**常駐後はTela Studioが1.12〜1.26倍の速度**でした。Pika 6の初回はComfyUIが9.00秒短くなりました。

| プリセット | サンプラー／ステップ | シード | 内部寸法 | アダプター／LoRA |
|---|---|---:|---|---|
| Comfy-Org FL2VA INT8 ConvRot (20.97 GB) + Pika 6 | LCM / 6 | 711806 | 736 × 992 | pika_h3_flex_fl2va_comfy_bf16.safetensors |
| OliviaRossi PRISM DMAD＋PDMD INT8 (20.28 GB) + DWD 1.5 | pi-Flow / 4 | 42 | 736 × 992 | pi_h3_1_5_4step_dwd_adapter_int8_convrot.safetensors |
| Comfy-Org FL2VA INT8 ConvRot (20.97 GB) + piFlow X2 | pi-Flow / 2 | 42 | 384 × 512 → 768 × 1024 | pi_h3_2step_adapter.safetensors |

両側ともShiftは映像12／音声3、CFG 1です。開始画像は880 × 1184。共通部品はQwen3-VL NVFP4 AWQテキストエンコーダー、H3 INT8入力動画VAE、FP32音声VAEです。Pikaは通常のINT8動画デコーダー、DWDは専用ヘッド、X2はX2 Detail INT8デコーダーを使用しました。初回はワーカー起動とモデル読み込みを含み、常駐後は同一ワーカーでサンプリングを再実行しました。OSのファイルキャッシュは維持しました。ジョブ開始からMP4保存までを計測し、GPU全体のVRAMを150 ms間隔で採って各試行のピークを平均しました。

### 生成に使ったチェックポイント

| チェックポイント | 実ファイル名 | ファイル容量 | 配布元 |
| --- | --- | --- | --- |
| Comfy-Org FL2VA INT8 ConvRot | `minimax_h3_fl2va_pruned_int8_convrot.safetensors` | 20.97 GB / 19.53 GiB | [配布ページ](https://huggingface.co/Comfy-Org/MiniMax-H3/blob/main/diffusion_models/minimax_h3_fl2va_pruned_int8_convrot.safetensors) |
| OliviaRossi PRISM DMAD＋PDMD INT8 | `PRISM_DMAD_PDMD_int8.safetensors` | 20.28 GB / 18.89 GiB | [配布ページ](https://huggingface.co/OliviaRossi/Minimax-h3_Singularity-x-10Eros-Max_PRISM/blob/main/PRISM_DMAD_PDMD_int8.safetensors) |

Pika 6とpiFlow X2は同じFL2VAファイルを使用し、アダプター・サンプラー設定・デコード方式が異なります。

### ピークVRAMの平均（GiB）

| プリセット | ComfyUI 初回 | Tela Studio 初回 | ComfyUI 常駐後 | Tela Studio 常駐後 |
|---|---:|---:|---:|---:|
| Comfy-Org FL2VA INT8 ConvRot (20.97 GB) + Pika 6 | 15.19 | 14.80 | 15.17 | 14.98 |
| OliviaRossi PRISM DMAD＋PDMD INT8 (20.28 GB) + DWD 1.5 | 15.14 | 15.01 | 15.15 | 14.67 |
| Comfy-Org FL2VA INT8 ConvRot (20.97 GB) + piFlow X2 | 15.21 | 15.12 | 15.23 | 14.97 |

NVIDIA 616.92 · Node.js 26.12.1 · FFmpeg 2025-10-30-git-00c23bafb0

[Prompt / プロンプト](prompt.txt) · [36 trials / 全36試行](trials.csv) · [Summary JSON / 集計](summary.json)
