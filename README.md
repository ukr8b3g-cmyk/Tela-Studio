[日本語](#日本語)

# Tela Studio · Experimental

**v0.1.0-beta.2**

<img src="docs/screenshots/studio-overview.jpg" width="520" alt="Tela Studio showing the start image, editable prompt, and timeline">

Tela Studio is a local Windows interface for generating MiniMax H3 videos with [Tela](https://github.com/sfumato-ai/tela). Import media, edit shots on a timeline, and inspect the models and settings used for each result. The first project includes an opening image and an editable prompt for a five-second clip.

This is an experimental pre-release. Tela is actively developed, and later engine builds may change model support and output. Use the engine and text encoder together as described below.

## Why this release uses Tela v0.4.38

Tela Studio v0.1.0-beta.2 uses **Tela v0.4.38** as its tested engine baseline. In the December 7, 2026 comparison, v0.5.1 reduced generation time and peak VRAM for both NVFP4 + Pika 6 presets. We kept v0.4.38 for this release because of how those two clips moved.

- **FL2VA NVFP4 + Pika 6.** Head tilt and mouth movement were clearer with v0.4.38. The whole-frame optical-flow score dropped from 1.449 in v0.4.38 to 0.317 in v0.5.1.
- **Ref2VA NVFP4 + Pika 6.** Head direction and the timing of blinks and mouth movements changed in v0.5.1. Whole-frame motion was similar across the three clips. The optical-flow scores were 1.462 in v0.4.33, 1.464 in v0.4.38, and 1.434 in v0.5.1.
- **FL2VA INT8 + DWD 1.5.** Head and mouth movement looked similar across versions in this clip.

| Preset | v0.4.38 warm time / peak VRAM | v0.5.1 warm time / peak VRAM |
|---|---:|---:|
| FL2VA NVFP4 + Pika 6 | 33.23 s / 15.53 GiB | 27.77 s / 14.11 GiB |
| Ref2VA NVFP4 + Pika 6 | 32.70 s / 15.51 GiB | 26.99 s / 14.07 GiB |
| FL2VA INT8 + DWD 1.5 | 27.11 s / 15.08 GiB | 27.97 s / 15.28 GiB |

Tested with one 2D anime image on an RTX 5060 Ti 16 GB. Each preset used the same inputs, prompt and seed across versions. Output was 440 × 592 at 24 fps, 124 frames (5.17 s), with audio. The optical-flow score used the mean over time of the 90th percentile of motion between adjacent frames. The engine choice reflects the motion seen in these clips. [Tela v0.4.38](https://github.com/sfumato-ai/tela/releases/tag/v0.4.38) · [Tela v0.5.1](https://github.com/sfumato-ai/tela/releases/tag/v0.5.1)

## 720p benchmark · ComfyUI vs. Tela Studio

**Test PC** · GPU NVIDIA GeForce RTX 5060 Ti 16 GB · CPU AMD Ryzen 9 3900X (12 cores / 24 threads) · System RAM 64 GB (63.9 GiB available to Windows) · Windows 11 Pro 26H2 (build 26300.9974)

**Generation** · 720 × 968, 124 frames at 24 fps (5.17 s), generated audio, Dense INT8. Each preset used the same opening image, prompt, seed, checkpoint and adapter in ComfyUI 0.47.0 and Tela Studio (Tela v0.4.38). Three cold and three warm runs per engine and preset.

**X2 resolution** · Two sampling steps at 384 × 512 → 2× decode in both dimensions to 768 × 1024 with the X2 Detail INT8 VAE → crop the padding and save at 720 × 968. Both engines used these dimensions.

![Generation time, each ComfyUI and Tela Studio bar labeled](docs/benchmarks/720p/time-en.svg)

| Preset / steps | ComfyUI cold | Tela Studio cold | ComfyUI warm | Tela Studio warm | A/B with audio |
|---|---:|---:|---:|---:|---|
| FL2VA INT8 + Pika 6 · 6 steps | 170.91 s | 179.91 s | 152.71 s | **136.61 s** | [![FL2VA INT8 + Pika 6 · ComfyUI left, Tela Studio right](docs/benchmarks/720p/fl2va-pika6.jpg)](https://www.github.com/user-attachments/assets/429c2f14-6676-412d-b44a-9f5e22aae0b0) |
| PRISM INT8 + DWD 1.5 · 4 steps | 149.46 s | 104.24 s | 98.20 s | **77.84 s** | [![PRISM INT8 + DWD 1.5 · ComfyUI left, Tela Studio right](docs/benchmarks/720p/prism-dwd15.jpg)](https://www.github.com/user-attachments/assets/d2a19cde-fded-4f03-96b9-8222bf5b5364) |
| FL2VA INT8 + piFlow X2 · 2 steps | 53.64 s | 49.46 s | 22.43 s | **18.10 s** | [![FL2VA INT8 + piFlow X2 · ComfyUI left, Tela Studio right](docs/benchmarks/720p/piflow-x2.jpg)](https://www.github.com/user-attachments/assets/9e8e6b00-a57e-4a2d-9fb9-f37294ec5f18) |

Click a thumbnail to play the video with audio in your browser. **ComfyUI is on the left and Tela Studio is on the right.** The clips show one warm run each. The table shows three-run means.

**Tela Studio ran 1.12–1.26× as fast with a warm worker.** ComfyUI finished cold Pika 6 runs 9.00 s sooner.

[Full conditions, peak VRAM and all 36 trials](docs/benchmarks/720p/README.md)

<details>
<summary>Earlier benchmarks</summary>

- **Included clip in about 46 seconds.** FL2VA NVFP4 with Pika 6 Steps saved a 384 × 504, 5.17-second MP4 with audio in 45.81 seconds on an RTX 5060 Ti 16 GB. [Measurement data](examples/first-shot-measurements.json)
- **Upstream Tela vs. ComfyUI.** Five warm Dense runs on RTX 4090 produced an approximately three-second 736 × 1024 image-to-video clip with audio. ComfyUI 0.45 INT8 averaged 26.64 seconds and Tela INT8 averaged 20.78 seconds, about 1.28× the speed. Tela W4A8 averaged 23.28 seconds at 15.1 GiB. ComfyUI INT8 used 23.3 GiB. [Sfumato benchmark](https://github.com/sfumato-ai/tela#:~:text=Across%205%20warm%20Dense%20runs)
- **X2-Stream in ComfyUI.** On an RTX 5060 Ti 16 GB, the same live-action input produced a 5.17-second clip sampled at 480 × 768 and decoded at 960 × 1536. Dense took 44.81 seconds and Spark took 33.02 seconds. [Measurement data](examples/first-shot-measurements.json)

</details>

## Saved video comparison speed · Rust CLI

When you compare two results in History, Studio runs the bundled Tela Frame Inspect Rust CLI to count frames and calculate RGB pixel differences. Each time below is the mean of three CPU runs, from opening the saved MP4s to receiving the comparison JSON. Both implementations used the same saved video pairs and the same FFmpeg build. The FFmpeg + NumPy reference processes one frame at a time.

**Test PC** · AMD Ryzen 9 3900X (12 cores / 24 threads) · 64 GB RAM · Windows 11 Pro 26H2 (build 26300.9974) · RTX 5060 Ti 16 GB (CPU-only test)

| Clip duration, frames and resolution | FFmpeg + NumPy | Rust CLI | Less time | Speedup |
|---|---:|---:|---:|---:|
| 3.04 s · 73 frames · 704×948 | 1.94 s | **0.51 s** | 73.7% | 3.80× |
| 5.17 s · 124 frames · 720×968 | 3.31 s | **0.87 s** | 73.6% | 3.79× |
| 10.33 s · 248 frames · 1032×958 | 8.26 s | **2.24 s** | 72.9% | 3.69× |

For the 720×968 X2 pair, the comparison took **0.87 s vs. 3.31 s**, a saving of **2.43 s**. All seven output fields matched exactly in all trials. The generation benchmark above measures GPU rendering separately.

[Standalone Windows x64 CLI](https://github.com/ukr8b3g-cmyk/Tela-Studio/releases/download/v0.1.0-beta.2/Tela-Frame-Inspect-v0.1.0-win-x64.zip) · [Method and all trials](docs/benchmarks/frame-inspect/README.md)

## Windows setup

### 1. Get Studio and Node.js

Download **Tela-Studio-v0.1.0-beta.2-win-x64.zip** from [Releases](https://github.com/ukr8b3g-cmyk/Tela-Studio/releases). Extract the whole ZIP to a writable folder, for example `D:\Apps\Tela-Studio`. Install a [Node.js LTS Windows x64 build](https://nodejs.org/en/download). Use Node.js 22.12 or later. Keep the installer's PATH option enabled.

### 2. Install FFmpeg and check PATH

1. From the [FFmpeg download page](https://ffmpeg.org/download.html#build-windows), pick a Windows x64 build containing `ffmpeg.exe` and `ffprobe.exe`. Extract the full archive.
2. For an app-local setup, put the two executables and any companion DLLs in `tools\ffmpeg\bin` inside Studio. The launcher adds this folder to PATH for Studio.
3. To use FFmpeg system-wide for your Windows account, search Start for **Edit environment variables for your account**. Under **User variables**, select **Path → Edit → New**. Add the directory containing both programs, for example `C:\Tools\ffmpeg\bin`. Keep all existing entries and click **OK**.
4. Open a **new** PowerShell window and run the commands below. For app-local FFmpeg, run the last two commands using `.\tools\ffmpeg\bin\ffmpeg.exe` and `.\tools\ffmpeg\bin\ffprobe.exe` from the Studio folder. [Windows environment variables](https://learn.microsoft.com/en-us/powershell/module/microsoft.powershell.core/about/about_environment_variables#use-the-system-control-panel)

```powershell
node --version
where.exe node
ffmpeg -version
ffprobe -version
```

### 3. Install the Tela engine

Install an NVIDIA driver that supports CUDA 12.8 or later. Download the `tela-windows-x86_64.zip` engine asset from [Tela releases](https://github.com/sfumato-ai/tela/releases). The [v0.4.11 release](https://github.com/sfumato-ai/tela/releases/tag/v0.4.11) is the baseline for the checkpoint and VAE layout. Use an engine build that explicitly supports your chosen text encoder. Sfumato documents the compact `text=w4a8` and Blackwell `text=nvfp4a8` encoders in the [current upstream guide](https://github.com/sfumato-ai/tela#text-encoder-quantization).

For the tested [Tela v0.4.38 Windows release](https://github.com/sfumato-ai/tela/releases/tag/v0.4.38), extract the package to `engine\v0.4.38` so the launch script selects `engine\v0.4.38\bin\tela.exe`. For the legacy layout, extract it to `engine`. Keep its DLLs and `assets` directory in the same layout as the archive. For a separate Blackwell build, extract it to `engine\nvfp4` so it has its own `bin\tela.exe` and assets. With one compatible build, select its text encoder explicitly in **Models & LoRA**, or point `TELA_NVFP4_BIN` at that same executable.

```powershell
# Run in the Studio folder
Test-Path .\engine\v0.4.38\bin\tela.exe
New-Item -ItemType Directory -Force .\models | Out-Null
.\engine\v0.4.38\bin\tela.exe doctor --models .\models
```

## Model files

### Select the checkpoint for your GPU and mode

| GPU | FL2VA · start/end frames | Ref2VA · reference media | H3-Image · stills | Download |
|---|---|---|---|---|
| RTX 30 / 40 | `minimax-h3-fl2va-int4.safetensors` | `minimax-h3-ref2va-int4.safetensors` | `minimax-h3-image-int4.safetensors` | [INT4 / W4A8](https://huggingface.co/sfumato-ai/MiniMax-H3-INT4) · about 11.8 GB each |
| RTX 50 / Blackwell | `minimax-h3-fl2va-nvfp4.safetensors` | `minimax-h3-ref2va-nvfp4.safetensors` | `minimax-h3-image-nvfp4.safetensors` | [NVFP4](https://huggingface.co/sfumato-ai/MiniMax-H3-NVFP4) · about 12.8 GB each |

Use one FL2VA checkpoint for the example. Copy it from `dit/` into `models/diffusion_models/`. Add Ref2VA for reference media or H3-Image for stills. The sizes refer to checkpoints on disk. The encoder, VAEs and LoRA are separate files.

You can change the GPU-based preset selection in **Models & LoRA**. Sfumato's native NVFP4 checkpoints require Blackwell. For other hardware and model combinations, point `TELA_BIN` to a compatible build. [NVFP4 compatibility](https://huggingface.co/sfumato-ai/MiniMax-H3-NVFP4)

### Text encoders, VAEs and LoRAs

| Folder under `models` | File | Use |
|---|---|---|
| `text_encoders` | [`qwen3vl_32b_minimax_h3_int4.safetensors`](https://huggingface.co/sfumato-ai/MiniMax-H3-INT4/blob/main/text_encoders/qwen3vl_32b_minimax_h3_int4.safetensors) | Compact Tela encoder for RTX 30/40 with `text=w4a8`. |
| `text_encoders` | [`qwen3vl_32b_minimax_h3_nvfp4_awq.safetensors`](https://huggingface.co/Comfy-Org/MiniMax-H3/blob/main/text_encoders/qwen3vl_32b_minimax_h3_nvfp4_awq.safetensors) | Blackwell encoder used in the demo. Native Tela needs `text=nvfp4a8`. |
| `text_encoders` | [`qwen3vl_32b_minimax_h3_int8_convrot.safetensors`](https://huggingface.co/Comfy-Org/MiniMax-H3/blob/main/text_encoders/qwen3vl_32b_minimax_h3_int8_convrot.safetensors) | Compatibility option documented for Tela v0.4.11. |
| `vae` | [`minimax_h3_video_vae_int8_convrot.safetensors`](https://huggingface.co/Comfy-Org/MiniMax-H3/blob/main/vae/minimax_h3_video_vae_int8_convrot.safetensors) | First-frame encode and INT8 video decode in one file. |
| `vae` | [`minimax_h3_video_vae_fp16.safetensors`](https://huggingface.co/Comfy-Org/MiniMax-H3/blob/main/vae/minimax_h3_video_vae_fp16.safetensors) | Optional FP16 encoder. The decode file can be selected separately. |
| `vae` | [`minimax_h3_audio_vae_fp32.safetensors`](https://huggingface.co/Comfy-Org/MiniMax-H3/blob/main/vae/minimax_h3_audio_vae_fp32.safetensors) | Audio decoding for generated sound. |
| `vae` | [`minimax_h3_image_vae_fp16.safetensors`](https://huggingface.co/Comfy-Org/MiniMax-H3-Image/blob/main/vae/minimax_h3_image_vae_fp16.safetensors) · [`ostris_h3_image_vae_fp16.safetensors`](https://huggingface.co/ostris/ostris_h3_image_vae/blob/main/ostris_h3_image_vae_fp16.safetensors) | Two image VAE options for H3-Image. Choose one. |
| `loras` | [`pika_h3_flex_fl2va_comfy_bf16.safetensors`](https://huggingface.co/Pika-Labs/Pika-H3-Flex/blob/main/comfy/loras/pika_h3_flex_fl2va_comfy_bf16.safetensors) | FL2VA · Pika 6 Steps, used by the first example. |
| `loras` | [`pika_h3_flex_ref2va_v1_bf16.safetensors`](https://huggingface.co/Comfy-Org/MiniMax-H3/blob/main/loras/pika_h3_flex_ref2va_v1_bf16.safetensors) | Ref2VA · Pika 6 Steps for reference video. |
| `loras` | [`minimax_h3_fl2v_turbo_8step_v1.0_comfyui_bf16.safetensors`](https://huggingface.co/Comfy-Org/MiniMax-H3/blob/main/loras/minimax_h3_fl2v_turbo_8step_v1.0_comfyui_bf16.safetensors) | Optional LightX2V LoRA for Turbo 8 Steps. |

### Other models and generation paths

**INT8 video models.** Select [`minimax_h3_fl2va_pruned_int8_convrot.safetensors`](https://huggingface.co/Comfy-Org/MiniMax-H3/blob/main/diffusion_models/minimax_h3_fl2va_pruned_int8_convrot.safetensors) for FL2VA or [`minimax_h3_ref2va_pruned_int8_convrot.safetensors`](https://huggingface.co/Comfy-Org/MiniMax-H3/blob/main/diffusion_models/minimax_h3_ref2va_pruned_int8_convrot.safetensors) for Ref2VA from an existing ComfyUI library. The base schedule can run without a LoRA. Use the matching adapter for the Pika 6-step and Turbo 8-step presets. [Tela model layout](https://github.com/sfumato-ai/tela/blob/v0.4.11/docs/cli.md#model-directory--weights)

**piFlow X2-Stream.** Choose the final size in Studio. Tela samples at half the width and height in two pi-Flow steps and decodes the latents at double the dimensions with the X2 Detail VAE. The preset uses FL2VA INT8 and [`pi_h3_2step_adapter`](https://huggingface.co/Lakonik/pi-H3/blob/main/pi_h3_2step_adapter/diffusion_pytorch_model.safetensors) (`models/adapters/` or `models/loras/`). Choose the text encoder, the regular input video VAE, the FP32 audio VAE and the prepared X2 INT8 decoder in the shot's **Models & LoRA** panel. The default X2 decoder path within the model library is `vae/h3_x2_stream/MiniMax-H3-X2-Detail-v1-decoder-int8-convrot.safetensors`. [X2 weights and conversion](https://github.com/sepiablue-ai/ComfyUI-H3-piFlow-X2-Stream#2-place-the-models)

**pi-H3 DWD 1.5.** Select the preset in the shot editor to render with Tela directly. The default pairs FL2VA INT8 with [`pi_h3_1_5_4step_dwd_adapter_int8_convrot.safetensors`](https://huggingface.co/Lakonik/pi-H3/blob/main/pi_h3_1_5_4step_dwd_adapter_int8_convrot.safetensors) in `models/adapters/` or `models/loras/`. Select another checkpoint or the adapter from your own model folder under **Models & LoRA**. A text encoder and the input video VAE condition the first frame. DWD decodes the video, and the audio VAE decodes generated sound. The preset begins with four pi-Flow steps and Dense attention. [Tela DWD options](https://github.com/sfumato-ai/tela/blob/v0.4.11/docs/cli.md)

For the ComfyUI-free route, put the X2-enabled Tela v0.4.38 build in `engine/x2/` with `bin/tela.exe`, both CUDA 12 runtime DLLs next to it and its `assets/` directory. `TELA_X2_BIN` can point to an existing X2-enabled executable. X2 defaults to Spark Attention and uses Dense when the sampling size is too small for Spark. You can also select Dense in the shot settings. The generation history shows the actual Dense and Spark step counts. [Build the X2 runtime](docs/tela-x2.md#windows-rtx-50-download)

To use the original ComfyUI route on an installation without the X2-enabled binary, set `TELA_COMFY_ROOT` to the ComfyUI folder and `TELA_COMFY_PYTHON` to its Python executable. Set `TELA_COMFY_SITE` when using a separate package folder.

### Choose models in Studio

![Expanded Models & LoRA panel with buttons to browse for model, LoRA, text encoder, and VAE files](docs/screenshots/studio-models.jpg)

1. Open **Models & LoRA** in the Shot Editor. Use **Model Folder → Change…** to select an existing library, or **Browse…** to select an individual file. After adding files to the folder, click **Rescan**.
2. Use **Add LoRA** to add an adapter. Set each LoRA's weight and application method on its own row.
3. Choose the text encoder and each VAE separately. The video encoder and decoder have separate fields. **Auto** lets Tela resolve the file when generation runs. **Files from Last Generation** lists the files recorded for the latest run of this shot.

A shared model folder or symbolic link saves disk space. See the [upstream model directory layout](https://github.com/sfumato-ai/tela/blob/v0.4.11/docs/cli.md#model-directory--weights) and the [MiniMax H3 model license](https://huggingface.co/MiniMaxAI/MiniMax-H3/blob/main/LICENSE).

## Generate the first clip

1. Open `Start Tela Studio.cmd`. It opens Studio at `http://127.0.0.1:8876`. Keep the launcher window open during use.
2. The first project opens with the cafe image in **Start Image**, a five-second target and the [example prompt](examples/first-shot.txt). In **Preset**, choose **FL2VA · Pika 6 Steps** and click **Apply** if you added the weights after opening Studio. When GPU detection is available, the preset prefers INT4 on RTX 30/40 and NVFP4 on RTX 50, with INT4 also available on RTX 50. A complete preset requires its matching Pika LoRA. The model and LoRA remain editable.
3. In **Models & LoRA**, verify the model, LoRA, text encoder and VAEs. With a compatible engine choose **Auto** for components, or use Browse to override. If Tela cannot find a component, check the corresponding filename and folder above.
4. Click **Generate Selected Shot**. Check the result in **Preview** and open **History → Details** for the settings and files used. The MP4 is saved under `outputs`. Set an additional output folder under **Settings → Save & Progress**.

The preset uses LCM, six steps, CFG 1, LoRA strength 1 in Branch mode, and video/audio shift 12/3. The example uses seed 42, source aspect ratio, a **384 × 504** MP4 and 124 frames at 24 fps (**5.17 s**) with generated audio. Output dimensions, length, prompt and seed are editable. Choose **File → New Project** for a blank shot.

**Target Seconds** starts at 5. The menu offers 5, 10 and 15 seconds. Type any supported duration directly, including values outside the menu. Studio aligns the actual duration to Tela's frame grid and shows it below the field.

Use **Ref2VA · Pika 6 Steps** when you need reference images or a guide video.

## Compare saved videos

Open **History → Compare Videos**, select two results in left-to-right order, then choose **Compare Side by Side**. Both clips share the playback position. The inspector reports decoded frame count and the mean and total absolute RGB channel differences. Measuring pixel differences requires matching resolutions and frame counts; playback is available independently.

The Windows release ZIP includes Tela Frame Inspect. For a source checkout, download the [Standalone Windows x64 CLI](https://github.com/ukr8b3g-cmyk/Tela-Studio/releases/download/v0.1.0-beta.2/Tela-Frame-Inspect-v0.1.0-win-x64.zip) and place the executable at `tools/frame-inspect/tela-frame-inspect.exe` in the Studio folder. Studio also reads `TELA_FRAME_INSPECT_BIN` or finds `tela-frame-inspect` on PATH. The inspector uses the same FFmpeg installation. The launch script recognizes Tela v0.4.38 installed under `engine/v0.4.38` and honors engine overrides.

## Example files and measurements

- [Starting image](examples/first-shot.webp) and [prompt](examples/first-shot.txt)
- [Generated video](examples/first-shot.mp4) and [measurement data](examples/first-shot-measurements.json)

## 日本語

**Tela Studio v0.1.0-beta.2 · 実験版**

<img src="docs/screenshots/studio-overview.jpg" width="520" alt="開始画像、編集できるプロンプト、タイムラインを表示したTela Studioのメイン画面">

Telaを使ってMiniMax H3の動画や静止画を作るWindows向けローカルUIです。素材の配置、ショット編集、タイムライン、プレビュー、生成履歴をブラウザーで操作できます。初回起動時は開始画像と編集できるプロンプトが入った作例が開きます。Tela本体は開発中のため、使うビルドに対応したモデルを選んでください。

### Tela v0.4.38を採用した理由

Tela Studio v0.1.0-beta.2では、動作確認の基準に **Tela v0.4.38** を採用しています。2026年12月7日の比較では、v0.5.1はNVFP4＋Pika 6の2つのプリセットで生成が速くなり、ピークVRAMも下がりました。今回は、生成された動画の動きを見てv0.4.38を採用しました。

- **FL2VA NVFP4＋Pika 6**。頭の傾きと口の開閉はv0.4.38の方がはっきりしていました。画面全体のオプティカルフローの値は、v0.4.38の1.449からv0.5.1の0.317に下がりました。
- **Ref2VA NVFP4＋Pika 6**。v0.5.1では、頭を傾ける向きや、まばたき・口の動きのタイミングが変わりました。画面全体の動きの量は3版で近く、オプティカルフローの値はv0.4.33が1.462、v0.4.38が1.464、v0.5.1が1.434でした。
- **FL2VA INT8＋DWD 1.5**。今回の動画では、頭と口の動きは各バージョンでおおむね同じでした。

| プリセット | v0.4.38 常駐後の時間／ピークVRAM | v0.5.1 常駐後の時間／ピークVRAM |
|---|---:|---:|
| FL2VA NVFP4＋Pika 6 | 33.23秒／15.53 GiB | 27.77秒／14.11 GiB |
| Ref2VA NVFP4＋Pika 6 | 32.70秒／15.51 GiB | 26.99秒／14.07 GiB |
| FL2VA INT8＋DWD 1.5 | 27.11秒／15.08 GiB | 27.97秒／15.28 GiB |

RTX 5060 Ti 16 GBで、2Dアニメ画像1枚を使って比較しました。各プリセット内で素材・プロンプト・シードを揃え、440 × 592、24 fps・124フレーム（5.17秒）、音声付きで出力しました。オプティカルフローの値は、隣接フレーム間の動きの90パーセンタイルを時間平均したものです。採用判断は、この条件で生成した動画の動きに基づきます。 [Tela v0.4.38](https://github.com/sfumato-ai/tela/releases/tag/v0.4.38) · [Tela v0.5.1](https://github.com/sfumato-ai/tela/releases/tag/v0.5.1)

### 720p実測 · ComfyUIとTela Studioの比較

**計測機** · GPU NVIDIA GeForce RTX 5060 Ti 16 GB ／ CPU AMD Ryzen 9 3900X（12コア・24スレッド） ／ システムRAM 64 GB（OS認識 63.9 GiB） ／ Windows 11 Pro 26H2 (build 26300.9974)

**生成条件** · 720 × 968、24 fps・124フレーム（5.17秒）、生成音声あり、Dense INT8。ComfyUI 0.47.0とTela Studio（Tela v0.4.38）で、各プリセットの開始画像・プロンプト・シード・モデル・アダプターを揃えました。初回と常駐後を各3回計測しています。

**X2の解像度** · 384 × 512で2ステップ生成 → X2 Detail INT8 VAEで縦横2倍の768 × 1024にデコード → 余白を切り出して720 × 968で保存。両エンジンで同じ寸法を使いました。

![ComfyUIとTela Studioの初回・常駐後を個別ラベルで比較](docs/benchmarks/720p/time-ja.svg)

| プリセット／ステップ | ComfyUI 初回 | Tela Studio 初回 | ComfyUI 常駐後 | Tela Studio 常駐後 | 音声付き比較 |
|---|---:|---:|---:|---:|---|
| FL2VA INT8 + Pika 6 · 6ステップ | 170.91 s | 179.91 s | 152.71 s | **136.61 s** | [![FL2VA INT8 + Pika 6 · 左 ComfyUI、右 Tela Studio](docs/benchmarks/720p/fl2va-pika6.jpg)](https://www.github.com/user-attachments/assets/429c2f14-6676-412d-b44a-9f5e22aae0b0) |
| PRISM INT8 + DWD 1.5 · 4ステップ | 149.46 s | 104.24 s | 98.20 s | **77.84 s** | [![PRISM INT8 + DWD 1.5 · 左 ComfyUI、右 Tela Studio](docs/benchmarks/720p/prism-dwd15.jpg)](https://www.github.com/user-attachments/assets/d2a19cde-fded-4f03-96b9-8222bf5b5364) |
| FL2VA INT8 + piFlow X2 · 2ステップ | 53.64 s | 49.46 s | 22.43 s | **18.10 s** | [![FL2VA INT8 + piFlow X2 · 左 ComfyUI、右 Tela Studio](docs/benchmarks/720p/piflow-x2.jpg)](https://www.github.com/user-attachments/assets/9e8e6b00-a57e-4a2d-9fb9-f37294ec5f18) |

サムネイルをクリックするとブラウザーで動画を再生できます。**左がComfyUI、右がTela Studio**です。各動画は常駐後の1試行、表は3回の平均です。

**常駐後はTela Studioが1.12〜1.26倍の速度**でした。Pika 6の初回はComfyUIが9.00秒短くなりました。

[詳しい生成条件・ピークVRAM・全36試行](docs/benchmarks/720p/README.md#試験条件とvram)

<details>
<summary>過去の計測</summary>

- **同梱の作例を約46秒で生成。** RTX 5060 Ti 16 GBでFL2VA NVFP4＋Pika 6ステップを使用し、384 × 504、5.17秒の音声付きMP4を45.81秒で保存しました。 [測定データ](examples/first-shot-measurements.json)
- **Tela本家のComfyUI比較。** RTX 4090で736 × 1024、約3秒の音声付きI2Vを、Denseで常駐後に5回ずつ計測。平均はComfyUI 0.45 INT8が26.64秒、Tela INT8が20.78秒（約1.28倍の速度）。Tela W4A8は23.28秒・15.1 GiB、ComfyUI INT8は23.3 GiBでした。 [Sfumatoの公開ベンチマーク](https://github.com/sfumato-ai/tela#:~:text=Across%205%20warm%20Dense%20runs)
- **ComfyUI上のX2-Stream比較。** RTX 5060 Ti 16 GBで実写風の同じ素材を使用。480 × 768から960 × 1536に倍化した5.17秒の動画は、Denseで44.81秒、Sparkで33.02秒でした。 [測定データ](examples/first-shot-measurements.json)

</details>

### 保存済み動画の比較速度 · Rust CLI

履歴で2本の動画を比較すると、Studioは同梱のRust CLI「Tela Frame Inspect」でフレーム数とRGB画素差を計算します。保存済みのMP4を開いて比較結果のJSONを受け取るまでをCPUで計測し、各3回の平均を掲載しています。同じ動画ペアと同じFFmpegを使い、比較元のFFmpeg＋NumPy版も1フレームずつ処理します。

**計測環境** · AMD Ryzen 9 3900X（12コア／24スレッド） · メモリ64 GB · Windows 11 Pro 26H2（ビルド26300.9974） · RTX 5060 Ti 16 GB（CPUで計測）

| 動画の長さ・フレーム数・解像度 | FFmpeg＋NumPy | Rust CLI | 短縮率 | 速度比 |
|---|---:|---:|---:|---:|
| 3.04秒 · 73フレーム · 704×948 | 1.94秒 | **0.51秒** | 73.7% | 3.80× |
| 5.17秒 · 124フレーム · 720×968 | 3.31秒 | **0.87秒** | 73.6% | 3.79× |
| 10.33秒 · 248フレーム · 1032×958 | 8.26秒 | **2.24秒** | 72.9% | 3.69× |

720×968のX2の動画ペアでは、比較時間が**3.31秒から0.87秒**になり、**2.43秒短縮**しました。全試行で比較結果の7項目が完全に一致しました。上のGPU生成時間とは別の計測です。

[Windows x64用CLIの単体ダウンロード](https://github.com/ukr8b3g-cmyk/Tela-Studio/releases/download/v0.1.0-beta.2/Tela-Frame-Inspect-v0.1.0-win-x64.zip) · [計測方法・全試行データ](docs/benchmarks/frame-inspect/README.md#日本語)

### Windowsへの導入

#### 1. StudioとNode.jsを入れる

[リリース](https://github.com/ukr8b3g-cmyk/Tela-Studio/releases)から `Tela-Studio-v0.1.0-beta.2-win-x64.zip` を取得し、`D:\Apps\Tela-Studio` など書き込み可能なフォルダーに解凍します。[Node.jsのWindows x64向けLTS](https://nodejs.org/en/download)から22.12以降を入れ、インストーラーのPATH追加を有効にします。

#### 2. FFmpegを用意してPATHを確認する

1. [FFmpegのWindows向け配布先](https://ffmpeg.org/download.html#build-windows)から、`ffmpeg.exe` と `ffprobe.exe` を含むx64版を取得して解凍します。
2. Studio専用にする場合は、Studioフォルダー内の `tools\ffmpeg\bin` に2つの実行ファイルと付属DLLを置きます。起動用の `.cmd` がそのフォルダーをStudioのPATHに追加します。
3. WindowsアカウントのPATHへ追加する場合は、スタートで **アカウントの環境変数を編集** を開きます。**ユーザー環境変数 → Path → 編集 → 新規** を選び、実行ファイルがあるフォルダー（例 `C:\Tools\ffmpeg\bin`）を追加します。既存の項目を残して **OK** で確定します。
4. 新しいPowerShellで以下を実行します。Studio専用に置いた場合、最後の2行はStudioフォルダーで `.\tools\ffmpeg\bin\ffmpeg.exe` と `.\tools\ffmpeg\bin\ffprobe.exe` をそれぞれ `-version` 付きで実行します。 [Windowsの環境変数](https://learn.microsoft.com/ja-jp/powershell/module/microsoft.powershell.core/about/about_environment_variables)

```powershell
node --version
where.exe node
ffmpeg -version
ffprobe -version
```

#### 3. Tela本体を入れる

CUDA 12.8以降に対応するNVIDIAドライバーを用意します。[Tela公式リリース](https://github.com/sfumato-ai/tela/releases)から `tela-windows-x86_64.zip` を取得します。モデル配置の基準は [Tela v0.4.11](https://github.com/sfumato-ai/tela/releases/tag/v0.4.11) です。小容量のエンコーダーを使う場合は、形式に対応するビルドを選びます。 [Telaのエンコーダー仕様](https://github.com/sfumato-ai/tela#text-encoder-quantization)

検証済みの [Tela v0.4.38 Windows版](https://github.com/sfumato-ai/tela/releases/tag/v0.4.38) は `engine\v0.4.38\bin\tela.exe` になるように解凍します。起動スクリプトがこの場所を優先します。従来の `engine\bin\tela.exe` も使用できます。DLLと `assets` の配置を保ちます。別のBlackwell向けビルドは `engine\nvfp4\bin\tela.exe` に置けます。対応ビルド1本で使うときはモデル欄からテキストエンコーダーを指定するか、`TELA_NVFP4_BIN` をその実行ファイルに設定します。

```powershell
# Studioフォルダーから実行
Test-Path .\engine\v0.4.38\bin\tela.exe
New-Item -ItemType Directory -Force .\models | Out-Null
.\engine\v0.4.38\bin\tela.exe doctor --models .\models
```

### モデルファイル

#### GPUとモードに合う生成モデル

| GPU | 開始・終了画像（FL2VA） | 参照画像・ガイド動画（Ref2VA） | 静止画（H3-Image） | 配布元 |
|---|---|---|---|---|
| RTX 30 / 40 | `minimax-h3-fl2va-int4.safetensors` | `minimax-h3-ref2va-int4.safetensors` | `minimax-h3-image-int4.safetensors` | [INT4 / W4A8](https://huggingface.co/sfumato-ai/MiniMax-H3-INT4) · 各約11.8 GB |
| RTX 50 / Blackwell | `minimax-h3-fl2va-nvfp4.safetensors` | `minimax-h3-ref2va-nvfp4.safetensors` | `minimax-h3-image-nvfp4.safetensors` | [NVFP4](https://huggingface.co/sfumato-ai/MiniMax-H3-NVFP4) · 各約12.8 GB |

最初の作例にはFL2VAを1本用意します。配布先の `dit/` から `models/diffusion_models/` に置きます。参照動画にはRef2VA、静止画にはH3-Imageを追加します。表の容量はチェックポイント単体です。エンコーダー、各VAE、LoRAは別ファイルです。

プリセットが選んだモデルは **モデル・LoRA** から変更できます。SfumatoのネイティブNVFP4はBlackwell向けです。別のGPUや形式を試す場合は、対応エンジンを `TELA_BIN` で指定します。 [対応GPU](https://huggingface.co/sfumato-ai/MiniMax-H3-NVFP4)

#### テキストエンコーダー、VAE、LoRA

| `models` 内の配置先 | ファイル | 用途 |
|---|---|---|
| `text_encoders` | [`qwen3vl_32b_minimax_h3_int4.safetensors`](https://huggingface.co/sfumato-ai/MiniMax-H3-INT4/blob/main/text_encoders/qwen3vl_32b_minimax_h3_int4.safetensors) | RTX 30・40向けの小容量エンコーダー。Telaの `text=w4a8` が必要。 |
| `text_encoders` | [`qwen3vl_32b_minimax_h3_nvfp4_awq.safetensors`](https://huggingface.co/Comfy-Org/MiniMax-H3/blob/main/text_encoders/qwen3vl_32b_minimax_h3_nvfp4_awq.safetensors) | 作例のBlackwell向けエンコーダー。Tela本体で使うには `text=nvfp4a8` が必要。 |
| `text_encoders` | [`qwen3vl_32b_minimax_h3_int8_convrot.safetensors`](https://huggingface.co/Comfy-Org/MiniMax-H3/blob/main/text_encoders/qwen3vl_32b_minimax_h3_int8_convrot.safetensors) | Tela v0.4.11のCLI文書に掲載されている互換用。 |
| `vae` | [`minimax_h3_video_vae_int8_convrot.safetensors`](https://huggingface.co/Comfy-Org/MiniMax-H3/blob/main/vae/minimax_h3_video_vae_int8_convrot.safetensors) | 1ファイルで開始画像のエンコードとINT8映像デコードに対応。 |
| `vae` | [`minimax_h3_video_vae_fp16.safetensors`](https://huggingface.co/Comfy-Org/MiniMax-H3/blob/main/vae/minimax_h3_video_vae_fp16.safetensors) | 任意のFP16動画エンコーダー。デコード側は別に選択可能。 |
| `vae` | [`minimax_h3_audio_vae_fp32.safetensors`](https://huggingface.co/Comfy-Org/MiniMax-H3/blob/main/vae/minimax_h3_audio_vae_fp32.safetensors) | 生成音声を出力するための音声VAE。 |
| `vae` | [`minimax_h3_image_vae_fp16.safetensors`](https://huggingface.co/Comfy-Org/MiniMax-H3-Image/blob/main/vae/minimax_h3_image_vae_fp16.safetensors) · [`ostris_h3_image_vae_fp16.safetensors`](https://huggingface.co/ostris/ostris_h3_image_vae/blob/main/ostris_h3_image_vae_fp16.safetensors) | H3-Image向けの2種類の画像VAE。いずれか1つを選択。 |
| `loras` | [`pika_h3_flex_fl2va_comfy_bf16.safetensors`](https://huggingface.co/Pika-Labs/Pika-H3-Flex/blob/main/comfy/loras/pika_h3_flex_fl2va_comfy_bf16.safetensors) | FL2VA · Pika 6ステップ。最初の作例で使用。 |
| `loras` | [`pika_h3_flex_ref2va_v1_bf16.safetensors`](https://huggingface.co/Comfy-Org/MiniMax-H3/blob/main/loras/pika_h3_flex_ref2va_v1_bf16.safetensors) | Ref2VA · Pika 6ステップ。参照動画用。 |
| `loras` | [`minimax_h3_fl2v_turbo_8step_v1.0_comfyui_bf16.safetensors`](https://huggingface.co/Comfy-Org/MiniMax-H3/blob/main/loras/minimax_h3_fl2v_turbo_8step_v1.0_comfyui_bf16.safetensors) | Turbo 8ステップを使う場合の任意のLightX2V LoRA。 |

#### その他のモデルと生成経路

**INT8の動画モデル。** 既存のComfyUIモデル棚から、FL2VAは [`minimax_h3_fl2va_pruned_int8_convrot.safetensors`](https://huggingface.co/Comfy-Org/MiniMax-H3/blob/main/diffusion_models/minimax_h3_fl2va_pruned_int8_convrot.safetensors)、Ref2VAは [`minimax_h3_ref2va_pruned_int8_convrot.safetensors`](https://huggingface.co/Comfy-Org/MiniMax-H3/blob/main/diffusion_models/minimax_h3_ref2va_pruned_int8_convrot.safetensors) を指定できます。標準スケジュールではLoRAは任意です。Pika 6ステップとTurbo 8ステップは対応LoRAを使います。 [Telaのモデル配置](https://github.com/sfumato-ai/tela/blob/v0.4.11/docs/cli.md#model-directory--weights)

**piFlow X2-Stream。** Studioで最終サイズを選ぶと、Telaが縦横半分でpi-Flow 2ステップの生成を行い、潜在データをX2 Detail VAEで縦横2倍にデコードします。初期構成はFL2VA INT8と [`pi_h3_2step_adapter`](https://huggingface.co/Lakonik/pi-H3/blob/main/pi_h3_2step_adapter/diffusion_pytorch_model.safetensors)（`models/adapters/` または `models/loras/`）です。ショットの「モデル・LoRA」で、テキストエンコーダー、入力側の通常の動画VAE、FP32音声VAE、変換済みのX2 INT8デコーダーを選べます。モデルフォルダー内のX2デコーダーの既定位置は `vae/h3_x2_stream/MiniMax-H3-X2-Detail-v1-decoder-int8-convrot.safetensors` です。 [X2の重みと変換手順](https://github.com/sepiablue-ai/ComfyUI-H3-piFlow-X2-Stream#2-place-the-models)

**pi-H3 DWD 1.5。** ショット編集でプリセットを選ぶと、Tela本体で生成します。初期構成はFL2VA INT8と、`models/adapters/` または `models/loras/` に置いた [`pi_h3_1_5_4step_dwd_adapter_int8_convrot.safetensors`](https://huggingface.co/Lakonik/pi-H3/blob/main/pi_h3_1_5_4step_dwd_adapter_int8_convrot.safetensors) です。「モデル・LoRA」で別のモデルや手持ちのアダプターを指定できます。開始画像の処理にはテキストエンコーダーと入力側の動画VAEを使い、映像はDWD、生成音声は音声VAEでデコードします。プリセットの初期値はpi-Flow 4ステップとDense Attentionです。 [TelaのDWD設定](https://github.com/sfumato-ai/tela/blob/v0.4.11/docs/cli.md)

ComfyUIなしで使うには、X2対応Tela v0.4.38を `engine/x2/` に配置します。`bin/tela.exe` と同じフォルダーにCUDA 12のDLL 2点を置き、`assets/` も配置してください。手持ちのX2対応実行ファイルは `TELA_X2_BIN` で指定できます。X2の初期値はSpark Attentionで、生成時の解像度がSparkの適用範囲より小さければDenseに切り替わります。ショットの生成設定でDenseを選ぶこともできます。生成履歴にはDenseとSparkで実行したステップ数が表示されます。 [X2対応版のビルド手順](docs/tela-x2.md#windows-rtx-50向けの配布版)

X2対応版を配置せず、従来のComfyUI経路を使う場合は `TELA_COMFY_ROOT` にComfyUIフォルダー、`TELA_COMFY_PYTHON` にPython実行ファイルを指定します。別のパッケージフォルダーを使う場合は `TELA_COMFY_SITE` も設定します。

#### Studioでモデルを選ぶ

![使用モデル、LoRA、テキストエンコーダー、動画・画像・音声VAEの選択欄](docs/screenshots/studio-models.jpg)

1. **モデル・LoRA** を開きます。既存のモデル棚を使う場合は **モデルフォルダー → 変更…**、個別のファイルは各欄の **参照…** で指定します。起動後に重みを追加した場合は **再読み込み** で一覧を更新します。
2. **LoRAを追加** で行が増えます。強度と適用方式はLoRAごとに設定できます。
3. テキストエンコーダーと各VAEを選びます。動画のエンコードとデコードには別々のVAEを指定できます。**自動** はTelaが生成時に選びます。実行で記録されたファイルは **前回の実行ファイル** 欄で確認できます。

共有のモデル棚やシンボリックリンクを使うと、重みのコピーを減らせます。 [モデルの配置](https://github.com/sfumato-ai/tela/blob/v0.4.11/docs/cli.md#model-directory--weights) · [モデルライセンス](https://huggingface.co/MiniMaxAI/MiniMax-H3/blob/main/LICENSE)

### 初回の作例を生成する

1. `Start Tela Studio.cmd` を開くと、ブラウザーで `http://127.0.0.1:8876` が開きます。操作中は起動したウィンドウを開いたままにします。
2. 初回は開始画像、[作例のプロンプト](examples/first-shot.txt)、目標5秒が入っています。起動後にモデルを追加した場合は **FL2VA · Pika 6ステップ** を選んで **適用** を押します。GPUを判定できる場合は、RTX 30・40でINT4、RTX 50でNVFP4を優先します。RTX 50でもINT4を選べます。
3. **モデル・LoRA** でモデルと対応LoRA、テキストエンコーダー、VAEを確認します。対応するエンジンでは **自動** を使えます。ファイルを個別に変えるには **参照…** を使います。
4. **選択ショットを生成** を押します。プレビューで再生し、**履歴 → 詳細** で使った設定やファイルを確認できます。MP4は `outputs` に保存されます。追加の保存先は **設定 → 保存・進捗** で選びます。

作例はLCM 6ステップ、CFG 1、LoRAの強度1（Branch）、映像／音声Shift 12/3、シード42です。素材比率を保った384 × 504の音声付き動画で、24 fps・124フレーム（5.17秒）です。サイズ、長さ、プロンプト、シードは編集できます。空の状態から始めるには **ファイル → 新規プロジェクト** を選びます。

**目標秒数**は初期値5秒で、候補は5・10・15秒です。候補にない長さも手入力できます。Telaのフレーム単位に合わせた実際の長さは、入力欄の下に表示されます。参照画像やガイド動画を使う場合は **Ref2VA · Pika 6ステップ** を選びます。

### 保存した動画を比較する

**履歴 → 動画を比較**で、左、右の順に2本を選んで**左右で比較**を押します。再生位置は左右で同期し、デコードしたフレーム数とRGB画素差の平均・合計が表示されます。画素差の計測には同じ解像度とフレーム数が必要です。再生は計測から独立しています。

Windows向け配布ZIPにはTela Frame Inspectを同梱しています。ソースから使う場合は、[Windows x64用CLIの単体ダウンロード](https://github.com/ukr8b3g-cmyk/Tela-Studio/releases/download/v0.1.0-beta.2/Tela-Frame-Inspect-v0.1.0-win-x64.zip)から取得した実行ファイルをStudioフォルダーの `tools/frame-inspect/tela-frame-inspect.exe` に置きます。`TELA_FRAME_INSPECT_BIN` またはPATH上の `tela-frame-inspect` も使えます。比較ツールはFFmpegを使用します。Windowsの起動スクリプトは `engine/v0.4.38` に配置したTelaを認識し、実行ファイルの環境変数指定に対応します。

### 作例と測定データ

- [開始画像](examples/first-shot.webp)・[プロンプト](examples/first-shot.txt)・[生成動画](examples/first-shot.mp4)
- [生成時間・ピークVRAM・実行構成（JSON）](examples/first-shot-measurements.json)

## Credits

- [Sfumato Tela](https://github.com/sfumato-ai/tela) powers native generation.
- [ComfyUI H3 Continuum EZ](https://github.com/ukr8b3g-cmyk/ComfyUI-H3-Continuum-EZ) contributed interface code and styling. [MIT notice](studio/EZ-LICENSE.txt)
- The optional X2 workflow uses [ComfyUI H3 piFlow X2-Stream](https://github.com/sepiablue-ai/ComfyUI-H3-piFlow-X2-Stream).

