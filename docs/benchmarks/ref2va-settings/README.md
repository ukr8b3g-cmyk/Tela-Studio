# Ref2VA settings benchmark

[日本語](#日本語)

## Test conditions

RTX 5060 Ti 16 GB, Ryzen 9 3900X, 64 GiB RAM, Windows 11 Pro build 26300, NVIDIA 616.92, Tela v0.5.8 via `tela serve`. Each clip targets 5 seconds and uses the same image, prompt, seed 42, Ref2VA INT8 ConvRot, matching Pika LoRA in branch mode at weight 1, LCM 6 steps, CFG 1, Shift 12/3 and generated audio. The NVFP4 text encoder, INT8 ConvRot video VAE, FP32 audio VAE, automatic VRAM budget and CRF 18 were held fixed. All successful clips contained 124 frames at 24 fps and AAC stereo at 32 kHz.

The Studio total begins when generation starts and ends after the final MP4 is saved. The detailed data logs engine start, material preparation, DiT sampling, VAE decoding, Studio cropping/validation, final file placement, and MP4 size. Peak VRAM is device-wide, sampled every 250 ms. Each row is a single measurement. The warm rows reused their Tela process. Click the thumbnails to play the MP4s.

## Warm measurements

### Resolution · Dense and auto precision

| 0.30 MP | 0.60 MP | 0.92 MP |
| :---: | :---: | :---: |
| [<img src="auto-dense-03-warm.jpg" width="126" alt="Ref2VA 0.30 MP">](https://cdn.jsdelivr.net/gh/ukr8b3g-cmyk/Tela-Studio@main/docs/benchmarks/ref2va-settings/auto-dense-03-warm.mp4)<br>**36.4 s** · 14.98 GiB<br>478 × 628 | [<img src="auto-dense-06-warm.jpg" width="126" alt="Ref2VA 0.60 MP">](https://cdn.jsdelivr.net/gh/ukr8b3g-cmyk/Tela-Studio@main/docs/benchmarks/ref2va-settings/auto-dense-06-warm.mp4)<br>**83.4 s** · 14.62 GiB<br>676 × 888 | [<img src="auto-dense-092-warm.jpg" width="126" alt="Ref2VA 0.92 MP">](https://cdn.jsdelivr.net/gh/ukr8b3g-cmyk/Tela-Studio@main/docs/benchmarks/ref2va-settings/auto-dense-092-warm.mp4)<br>**153.5 s** · 15.21 GiB<br>838 × 1098 |

### Attention · 0.60 MP

| Dense · Auto (FP8) | Spark on · Auto (FP8) | Spark on · FP4 |
| :---: | :---: | :---: |
| [<img src="auto-dense-06-warm.jpg" width="126" alt="Ref2VA Dense · Auto (FP8)">](https://cdn.jsdelivr.net/gh/ukr8b3g-cmyk/Tela-Studio@main/docs/benchmarks/ref2va-settings/auto-dense-06-warm.mp4)<br>**83.4 s** · 14.62 GiB<br>676 × 888 | [<img src="auto-spark-06-warm.jpg" width="126" alt="Ref2VA Spark on · Auto (FP8)">](https://cdn.jsdelivr.net/gh/ukr8b3g-cmyk/Tela-Studio@main/docs/benchmarks/ref2va-settings/auto-spark-06-warm.mp4)<br>**71.4 s** · 14.55 GiB<br>676 × 888 | [<img src="fp4-spark-06-warm.jpg" width="126" alt="Ref2VA Spark on · FP4">](https://cdn.jsdelivr.net/gh/ukr8b3g-cmyk/Tela-Studio@main/docs/benchmarks/ref2va-settings/fp4-spark-06-warm.mp4)<br>**65.6 s** · 15.00 GiB<br>676 × 888 |

| Warm setting | Saved size | Studio total | Sampling | VAE | Finalize/save | Peak VRAM |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| 0.30 MP · Dense · Auto | 478 × 628 | **36.4 s** | 28.63 s | 3.60 s | 0.46 s | 14.98 GiB |
| 0.60 MP · Dense · Auto | 676 × 888 | **83.4 s** | 73.41 s | 6.65 s | 0.65 s | 14.62 GiB |
| 0.92 MP · Dense · Auto | 838 × 1098 | **153.5 s** | 136.74 s | 11.04 s | 0.89 s | 15.21 GiB |
| 0.60 MP · Spark on · Auto | 676 × 888 | **71.4 s** | 60.97 s | 6.84 s | 0.67 s | 14.55 GiB |
| 0.60 MP · Spark on · FP4 | 676 × 888 | **65.6 s** | 55.07 s | 7.00 s | 0.67 s | 15.00 GiB |

- Dense at 0.60 → 0.30 MP changed the total from 83.4 → 36.4 s (-56.4%).
- Dense at 0.60 → 0.92 MP changed the total from 83.4 → 153.5 s (+84.0%).
- Spark off → on at 0.60 MP changed the total from 83.4 → 71.4 s (-14.4%).
- Auto → FP4 with Spark on at 0.60 MP changed the total from 71.4 → 65.6 s (-8.2%).
- With automatic VRAM budgeting, the 0.30 MP run kept 33 blocks on the GPU and peaked at 14.98 GiB. The 0.60 MP run kept 31 blocks and peaked at 14.62 GiB.

## First run after changing settings

| Cold 0.60 MP | Studio total | Engine startup | Peak VRAM |
| --- | ---: | ---: | ---: |
| Spark on · Auto | 100.2 s | 21.8 s | 15.57 GiB |
| Dense · Auto | 117.0 s | 21.8 s | 15.50 GiB |
| Spark on · FP4 | 101.6 s | 21.5 s | 15.50 GiB |

- 0.60 MP · Spark on · Auto · Dense/sparse profile FP8/FP8 · per-step method unreported
- 0.60 MP · Spark on · FP4 · Dense/sparse profile FP4/FP4 · per-step method unreported

[Trial CSV](trials.csv) · [Detailed JSON](measurements.json) · [Benchmark prompt](../0.6mp-int8/prompt.txt) · [Tela v0.5.8 CLI](https://github.com/sfumato-ai/tela/blob/v0.5.8/docs/cli.md)

## 日本語

### 計測条件

RTX 5060 Ti 16 GB、Ryzen 9 3900X、RAM 64 GiB、Windows 11 Pro ビルド26300、NVIDIA 616.92、Tela v0.5.8の常駐方式で計測しました。目標5秒で、画像・プロンプト・シード42、Ref2VA INT8 ConvRot、対応するPika LoRA（branch、強度1）、LCM 6ステップ、CFG 1、Shift 12/3、生成音声を揃えました。NVFP4テキストエンコーダー、INT8 ConvRot動画VAE、FP32音声VAE、VRAM予算の自動設定、CRF 18も共通です。保存できた動画はすべて24 fps・124フレーム、32 kHzステレオAACです。

Studio総時間は生成開始からMP4の保存完了までです。詳細データにはエンジン起動、素材準備、サンプリング、VAEデコード、Studioでのクロップ・検査と最終保存、ファイル容量を記録しています。ピークVRAMはGPU全体を250 ms間隔で測った最大値です。各条件1回で、常駐後の行ではTelaプロセスの再利用を確認しました。サムネイルをクリックするとMP4を再生できます。

### 常駐後

#### 画素数の比較 · Dense・自動

| 0.30 MP | 0.60 MP | 0.92 MP |
| :---: | :---: | :---: |
| [<img src="auto-dense-03-warm.jpg" width="126" alt="Ref2VA 0.30 MP">](https://cdn.jsdelivr.net/gh/ukr8b3g-cmyk/Tela-Studio@main/docs/benchmarks/ref2va-settings/auto-dense-03-warm.mp4)<br>**36.4秒** · 14.98 GiB<br>478 × 628 | [<img src="auto-dense-06-warm.jpg" width="126" alt="Ref2VA 0.60 MP">](https://cdn.jsdelivr.net/gh/ukr8b3g-cmyk/Tela-Studio@main/docs/benchmarks/ref2va-settings/auto-dense-06-warm.mp4)<br>**83.4秒** · 14.62 GiB<br>676 × 888 | [<img src="auto-dense-092-warm.jpg" width="126" alt="Ref2VA 0.92 MP">](https://cdn.jsdelivr.net/gh/ukr8b3g-cmyk/Tela-Studio@main/docs/benchmarks/ref2va-settings/auto-dense-092-warm.mp4)<br>**153.5秒** · 15.21 GiB<br>838 × 1098 |

#### Attentionの比較 · 0.60 MP

| Dense・自動（FP8） | Sparkオン・自動（FP8） | Sparkオン・FP4 |
| :---: | :---: | :---: |
| [<img src="auto-dense-06-warm.jpg" width="126" alt="Ref2VA Dense・自動（FP8）">](https://cdn.jsdelivr.net/gh/ukr8b3g-cmyk/Tela-Studio@main/docs/benchmarks/ref2va-settings/auto-dense-06-warm.mp4)<br>**83.4秒** · 14.62 GiB<br>676 × 888 | [<img src="auto-spark-06-warm.jpg" width="126" alt="Ref2VA Sparkオン・自動（FP8）">](https://cdn.jsdelivr.net/gh/ukr8b3g-cmyk/Tela-Studio@main/docs/benchmarks/ref2va-settings/auto-spark-06-warm.mp4)<br>**71.4秒** · 14.55 GiB<br>676 × 888 | [<img src="fp4-spark-06-warm.jpg" width="126" alt="Ref2VA Sparkオン・FP4">](https://cdn.jsdelivr.net/gh/ukr8b3g-cmyk/Tela-Studio@main/docs/benchmarks/ref2va-settings/fp4-spark-06-warm.mp4)<br>**65.6秒** · 15.00 GiB<br>676 × 888 |

| 常駐後の設定 | 保存解像度 | Studio総時間 | サンプリング | VAE | 仕上げ・保存 | ピークVRAM |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| 0.30 MP・Dense・自動 | 478 × 628 | **36.4秒** | 28.63秒 | 3.60秒 | 0.46秒 | 14.98 GiB |
| 0.60 MP・Dense・自動 | 676 × 888 | **83.4秒** | 73.41秒 | 6.65秒 | 0.65秒 | 14.62 GiB |
| 0.92 MP・Dense・自動 | 838 × 1098 | **153.5秒** | 136.74秒 | 11.04秒 | 0.89秒 | 15.21 GiB |
| 0.60 MP・Sparkオン・自動 | 676 × 888 | **71.4秒** | 60.97秒 | 6.84秒 | 0.67秒 | 14.55 GiB |
| 0.60 MP・Sparkオン・FP4 | 676 × 888 | **65.6秒** | 55.07秒 | 7.00秒 | 0.67秒 | 15.00 GiB |

- Denseで0.60 → 0.30 MPで、83.4 → 36.4秒（-56.4%）。
- Denseで0.60 → 0.92 MPで、83.4 → 153.5秒（+84.0%）。
- 0.60 MPでSparkオフ → オンで、83.4 → 71.4秒（-14.4%）。
- 0.60 MP・Sparkオンで自動 → FP4で、71.4 → 65.6秒（-8.2%）。
- VRAM予算が自動の状態で、0.30 MPは33層をGPUに置き、ピーク14.98 GiBでした。0.60 MPでは31層、14.62 GiBでした。

### 設定切り替え直後

| 初回の0.60 MP | Studio総時間 | エンジン起動 | ピークVRAM |
| --- | ---: | ---: | ---: |
| Sparkオン・自動 | 100.2秒 | 21.8秒 | 15.57 GiB |
| Dense・自動 | 117.0秒 | 21.8秒 | 15.50 GiB |
| Sparkオン・FP4 | 101.6秒 | 21.5秒 | 15.50 GiB |

- 0.60 MP・Sparkオン・自動 · Dense／疎Attentionの精度 FP8/FP8 · 各ステップのSpark使用はログ未報告
- 0.60 MP・Sparkオン・FP4 · Dense／疎Attentionの精度 FP4/FP4 · 各ステップのSpark使用はログ未報告

[全試行のCSV](trials.csv) · [詳細JSON](measurements.json) · [計測用プロンプト](../0.6mp-int8/prompt.txt) · [Tela v0.5.8 CLI仕様](https://github.com/sfumato-ai/tela/blob/v0.5.8/docs/cli.md)
