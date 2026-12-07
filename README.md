[日本語](#日本語) · [Windows setup](#windows-setup) · [Windowsへの導入](#windowsへの導入) · [長尺方式の選び方](#長尺動画--推奨はtela-b) · [トークナイザー](#トークナイザーのフォルダーは通常telaの自動選択) · [比較動画6本](#比較動画6本) · [PRISM DWDの2本](#prism-dwd-15--左右比較と再計測の2本)

# Tela Studio · Experimental

**v0.1.0-beta.3**

<img src="docs/screenshots/studio-overview.jpg" width="520" alt="Tela Studio showing the start image, editable prompt, and timeline">

Tela Studio is a local Windows interface for generating MiniMax H3 videos with [Tela](https://github.com/sfumato-ai/tela). Import media, edit shots on a timeline, and inspect the models and settings used for each result. The first project includes an opening image and an editable prompt for a five-second clip.

This is an experimental pre-release. Tela is actively developed, and later engine builds may change model support and output. Use the engine and text encoder together as described below.

## Start with Tela on its own

Use **Tela Studio + Tela** for the bundled FL2VA image-to-video example, regular FL2VA and Ref2VA video, and H3-Image stills. **ComfyUI is optional.** It is required only if you choose the **Continuum V3.9** long-video route or the **ComfyUI route for piFlow X2**. The [Tela build for X2](docs/tela-x2.md) runs X2 without it. [Download and launch](#windows-setup) · [Generate the first clip](#generate-the-first-clip)

## Long videos · Tela B recommended

A **chunk** is a shorter time interval within one shot. For example, a long shot can be processed in three roughly five-second intervals. At each boundary, the subject's position and motion, or the music, can jump. The long-video engine controls how adjacent intervals share timing and context before Studio saves the shot as one video.

In the shot editor, apply **pi-H3 1.5 · Long Video** in Start/End Image mode, then use **Long Video Engine**. The generation preset sets the model, adapter, decoder and sampling settings. The long-video engine controls how the time intervals are handled.

| Long Video Engine | What it does | What you need |
| --- | --- | --- |
| **None** | Generates the shot once at the requested duration. Choose it to run the same preset in a single pass. | Tela |
| **Tela B (Default)** | Tela gives adjacent windows overlapping frames, then combines the overlap as part of generation. A short shot that already fits in one window runs in one pass. | Tela |
| **Continuum V3.9** | H3 Continuum's sampler runs consecutive chunks in ComfyUI. It carries video and audio context forward, then assembles the chunks and their seams. | [ComfyUI with H3 Continuum and piFlow](#continuum-v39-setup) |

**DWD 1.5** runs as a single pass on stock Tela. Install the [windowed DWD build](docs/tela-dwd-windowed.md) to select **Tela B** with this preset. It combines the overlapping video features and decodes the assembled shot with the SolH3 DWD head. Continuum V3.9 is available with the standard video VAE long-video preset.

In the PRISM DWD benchmark below, the comparison side labeled **three separate renders** was assembled from three independent jobs. The **None** setting in the editor runs one job for the full shot.

## Six benchmark comparisons

The first three clips compare two ways to run the same generation preset: ComfyUI on the left and Tela Studio on the right at 720 × 968, 24 fps, and 5.17 s with audio. Each cold or warm result is the mean of three runs. The last three show Continuum V3.9 on the left and Tela B on the right, with one run per condition. All pairs are ordered left / right.

| Comparison and settings | Time to MP4 (s) | Peak VRAM (GiB) | Video |
| --- | --- | --- | --- |
| FL2VA INT8＋Pika 6 · 6 steps<br>720 × 968 · ComfyUI / Tela Studio | Cold 170.91 / 179.91<br>Warm 152.71 / 136.61 | Cold 15.19 / 14.80<br>Warm 15.17 / 14.98 | <a href="https://www.github.com/user-attachments/assets/429c2f14-6676-412d-b44a-9f5e22aae0b0"><img src="docs/benchmarks/720p/fl2va-pika6.jpg" width="210" height="141" alt="FL2VA INT8＋Pika 6 · 6 steps"></a> |
| PRISM PDMD INT8＋DWD 1.5 · 4 steps<br>720 × 968 · ComfyUI / Tela Studio | Cold 149.46 / 104.24<br>Warm 98.20 / 77.84 | Cold 15.14 / 15.01<br>Warm 15.15 / 14.67 | <a href="https://www.github.com/user-attachments/assets/d2a19cde-fded-4f03-96b9-8222bf5b5364"><img src="docs/benchmarks/720p/prism-dwd15.jpg" width="210" height="141" alt="PRISM PDMD INT8＋DWD 1.5 · 4 steps"></a> |
| FL2VA INT8＋piFlow X2 · 2 steps<br>720 × 968 · ComfyUI / Tela Studio | Cold 53.64 / 49.46<br>Warm 22.43 / 18.10 | Cold 15.21 / 15.12<br>Warm 15.23 / 14.97 | <a href="https://www.github.com/user-attachments/assets/9e8e6b00-a57e-4a2d-9fb9-f37294ec5f18"><img src="docs/benchmarks/720p/piflow-x2.jpg" width="210" height="141" alt="FL2VA INT8＋piFlow X2 · 2 steps"></a> |
| FL2VA INT8＋pi-H3 1.5 · standard VAE · 4 steps<br>660 × 888 · V3.9 / Tela B | Cold 323.93 / 236.71<br>Warm 284.72 / ≈213.40 | Cold 15.39 / 15.43<br>Warm 15.26 / 15.26 | <a href="https://www.github.com/user-attachments/assets/c1177c64-6a1a-40ab-8d70-4355d766dc0d"><img src="docs/benchmarks/long-video/maple-fl2va-vae-v39-vs-tela-b.jpg" width="210" height="141" alt="FL2VA INT8＋pi-H3 1.5 · standard VAE · 4 steps"></a> |
| FL2VA INT8＋piFlow X2 · X2 Detail VAE · 2 steps<br>660 × 888 · V3.9 / Tela B | Cold 76.32 / 57.77<br>Warm 40.69 / 34.32 | Cold 15.16 / 15.35<br>Warm 15.03 / 15.25 | <a href="https://www.github.com/user-attachments/assets/cdf34aee-4b8f-454a-a104-8ecb59ffd1d6"><img src="docs/benchmarks/long-video/maple-fl2va-x2-v39-vs-tela-b.jpg" width="210" height="141" alt="FL2VA INT8＋piFlow X2 · X2 Detail VAE · 2 steps"></a> |
| PRISM INT8＋pi-H3 1.5 · 0.3 MP · standard VAE · 4 steps<br>472 × 636 · V3.9 / Tela B | Cold 153.55 / 111.29<br>Warm 116.06 / 88.93 | Cold 15.38 / 15.29<br>Warm 15.25 / 15.40 | <a href="https://www.github.com/user-attachments/assets/6f278b88-dcfe-4156-903d-fb5c2f050b4e"><img src="docs/benchmarks/long-video/prism-03mp-v39-vs-tela-b.jpg" width="210" height="141" alt="PRISM INT8＋pi-H3 1.5 · 0.3 MP · standard VAE · 4 steps"></a> |

[All 36 720p trials](docs/benchmarks/720p/README.md) · [Long-video settings and measurements](docs/benchmarks/long-video/measurements.json) · [0.3 MP measurements](docs/benchmarks/long-video/prism-03mp.json)

### PRISM DWD 1.5 · A/B and re-run

**Test PC** · RTX 5060 Ti 16 GB (driver 616.92) · Ryzen 9 3900X · 64 GiB RAM · Windows 11 Pro 26H2 (26300.9974).

Both sides use **OliviaRossi PRISM DMAD＋PDMD INT8 (20.28 GB)**, the same pi-H3 1.5 adapter, Dense INT8, four pi-Flow steps, seed 42 and the same opening image and prompt. The output preserves the source's 55:74 aspect ratio at **660 × 888, 24 fps, 362 frames (15.08 s)**, with generated lo-fi music. Left uses three roughly five-second DWD renders joined in sequence. Right uses Tela B with three 141-frame windows, 22 frames of overlap and one DWD decode.

| Run | Studio to saved MP4 | Peak VRAM | Clip |
| --- | ---: | ---: | --- |
| Original A/B · independent renders (left) and Tela B (right) | 302.89 s / **274.34 s** | 15.50 / 15.26 GiB | <a href="https://www.github.com/user-attachments/assets/ce350fa1-0353-489b-80c6-1eec77a07e68"><img src="docs/benchmarks/long-video/maple-prism-dwd-legacy-vs-tela-b.jpg" width="210" height="141" alt="Play independent DWD renders versus Tela B"></a> |
| Tela B re-run · same preset and inputs | **269.84 s** | **14.56 GiB** | <a href="https://www.github.com/user-attachments/assets/7c7cf98c-b587-4e88-ad96-e757cc4a03c5"><img src="docs/benchmarks/long-video/maple-prism-dwd-tela-b-recheck.jpg" width="210" height="141" alt="Play the Tela B DWD re-run"></a> |

In the original A/B, B carried the falling arm and river motion through the joins. The independent renders repeated the hand-and-leaf motion. The longest interval below −50 dBFS near each join fell from 80 / 90 ms to 0 / 0 ms. A separate Python CUDA process appeared in the first B run. The re-run logged only Tela across 109 CUDA process checks. Each row is a single run and includes model startup. The two B outputs differ at pixel level. Click the thumbnails to play the clips. The original MP4s are available in the release assets. [Settings, measurements and seam metrics](docs/benchmarks/long-video/prism-dwd.json)

### December 7 · Tela B and Continuum V3.9

For the 660 × 888 trials, both sides switched to **Comfy-Org FL2VA INT8 ConvRot (20.97 GB)** so that V3.9 and B could use the same checkpoint for the standard video VAE and X2 comparisons. The DWD comparison above uses PRISM on both sides. Evaluate engine differences within each pair. The 660 × 888 FL2VA pairs use the same opening image, base seed 42 and lo-fi prompt. Each route ran once cold and once warm. X2 samples at **352 × 448**, doubles to **704 × 896** with the X2 Detail INT8 VAE, then crops to **660 × 888**. X2 chunking was tested with a separate workflow.


The warm FL2VA standard-VAE time for B comes from the GPU sampling interval. B had smaller brightness changes at both joins in the 660 × 888 clips. V3.9 made smaller frame-to-frame changes in the earlier 0.3 MP clip, while B kept audio levels steadier. The earlier video shows the original B run and the table includes its later warm measurement. [FL2VA trial data](docs/benchmarks/long-video/measurements.json) · [0.3 MP trial data](docs/benchmarks/long-video/prism-03mp.json)


#### Continuum V3.9 setup

Install [H3 Continuum](https://github.com/ukr8b3g-cmyk/ComfyUI-H3-Continuum) and [ComfyUI-piFlow](https://github.com/Lakonik/ComfyUI-piFlow) in the same ComfyUI installation. Set `TELA_COMFY_ROOT` to the ComfyUI folder and `TELA_COMFY_PYTHON` to its Python executable before launching Studio. Tela B and None use Tela directly.

## 720p benchmark · ComfyUI vs. Tela Studio

**Test PC** · GPU NVIDIA GeForce RTX 5060 Ti 16 GB · CPU AMD Ryzen 9 3900X (12 cores / 24 threads) · System RAM 64 GB (63.9 GiB available to Windows) · Windows 11 Pro 26H2 (build 26300.9974)

**Generation** · 720 × 968, 124 frames at 24 fps (5.17 s), generated audio, Dense INT8. Each preset used the same opening image, prompt, seed, checkpoint and adapter in ComfyUI 0.47.0 and Tela Studio (Tela v0.4.38). Three cold and three warm runs per engine and preset.

**X2 resolution** · Two sampling steps at 384 × 512 → 2× decode in both dimensions to 768 × 1024 with the X2 Detail INT8 VAE → crop the padding and save at 720 × 968. Both engines used these dimensions.

![Generation time, each ComfyUI and Tela Studio bar labeled](docs/benchmarks/720p/time-en.svg)


Click a thumbnail to play the video with audio in your browser. **ComfyUI is on the left and Tela Studio is on the right.** The clips show one warm run each. The comparison table above shows three-run means.

**Tela Studio ran 1.12–1.26× as fast with a warm worker.** ComfyUI finished cold Pika 6 runs 9.00 s sooner.

[Full conditions, peak VRAM and all 36 trials](docs/benchmarks/720p/README.md)

<details>
<summary>Earlier benchmarks</summary>

- **Included clip in about 46 seconds.** Sfumato FL2VA NVFP4 (12.83 GB) with Pika 6 Steps saved a 384 × 504, 5.17-second MP4 with audio in 45.81 seconds on an RTX 5060 Ti 16 GB. [Measurement data](examples/first-shot-measurements.json)
- **Upstream Tela vs. ComfyUI.** Five warm Dense runs on RTX 4090 produced an approximately three-second 736 × 1024 image-to-video clip with audio. ComfyUI 0.45 INT8 averaged 26.64 seconds and Tela INT8 averaged 20.78 seconds, about 1.28× the speed. Tela W4A8 averaged 23.28 seconds at 15.1 GiB. ComfyUI INT8 used 23.3 GiB. [Sfumato benchmark](https://github.com/sfumato-ai/tela#:~:text=Across%205%20warm%20Dense%20runs)
- **X2-Stream in ComfyUI.** On an RTX 5060 Ti 16 GB, the same live-action input produced a 5.17-second clip sampled at 480 × 768 and decoded at 960 × 1536. Dense took 44.81 seconds and Spark took 33.02 seconds. [Measurement data](examples/first-shot-measurements.json)

</details>

## Why this release uses Tela v0.4.38

Tela Studio v0.1.0-beta.3 uses **Tela v0.4.38** as its tested engine baseline. In the December 7, 2026 comparison, v0.5.1 reduced generation time and peak VRAM for both NVFP4 + Pika 6 presets. We kept v0.4.38 for this release because of how those two clips moved.

- **Sfumato FL2VA NVFP4 (12.83 GB) + Pika 6.** Head tilt and mouth movement were clearer with v0.4.38. The whole-frame optical-flow score dropped from 1.449 in v0.4.38 to 0.317 in v0.5.1.
- **Sfumato Ref2VA NVFP4 (12.83 GB) + Pika 6.** Head direction and the timing of blinks and mouth movements changed in v0.5.1. Whole-frame motion was similar across the three clips. The optical-flow scores were 1.462 in v0.4.33, 1.464 in v0.4.38, and 1.434 in v0.5.1.
- **Comfy-Org FL2VA INT8 ConvRot (20.97 GB) + DWD 1.5.** Head and mouth movement looked similar across versions in this clip.

| Preset | v0.4.38 warm time / peak VRAM | v0.5.1 warm time / peak VRAM |
|---|---:|---:|
| Sfumato FL2VA NVFP4 (12.83 GB) + Pika 6 | 33.23 s / 15.53 GiB | 27.77 s / 14.11 GiB |
| Sfumato Ref2VA NVFP4 (12.83 GB) + Pika 6 | 32.70 s / 15.51 GiB | 26.99 s / 14.07 GiB |
| Comfy-Org FL2VA INT8 ConvRot (20.97 GB) + DWD 1.5 | 27.11 s / 15.08 GiB | 27.97 s / 15.28 GiB |

Tested with one 2D anime image on an RTX 5060 Ti 16 GB. Each preset used the same inputs, prompt and seed across versions. Output was 440 × 592 at 24 fps, 124 frames (5.17 s), with audio. The optical-flow score used the mean over time of the 90th percentile of motion between adjacent frames. The engine choice reflects the motion seen in these clips. [Tela v0.4.38](https://github.com/sfumato-ai/tela/releases/tag/v0.4.38) · [Tela v0.5.1](https://github.com/sfumato-ai/tela/releases/tag/v0.5.1)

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

Download the [Tela Studio Windows ZIP](https://github.com/ukr8b3g-cmyk/Tela-Studio/releases/download/v0.1.0-beta.3/Tela-Studio-v0.1.0-beta.3-win-x64.zip). Extract the whole ZIP to a writable folder, for example `D:\Apps\Tela-Studio`. Install a [Node.js LTS Windows x64 build](https://nodejs.org/en/download). Use Node.js 22.12 or later. Keep the installer's PATH option enabled.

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


#### What to install for the first clip

Start with standard Tela and the FL2VA · Pika 6 Steps preset. The Studio ZIP includes the interface, example image and prompt, and the Windows history comparison tool. Get the Tela engine, FFmpeg and the model weights separately. Node.js runs the local interface; Tela generates the video. See [when ComfyUI is used](#start-with-tela-on-its-own) for the optional routes.

| Part | What to prepare |
|---|---|
| Main video model | One FL2VA checkpoint for your GPU from the table below. Ref2VA and H3-Image are for other modes. |
| Text encoder | One compatible checkpoint from `text_encoders`. Use the corresponding engine build for INT4/W4A8 or NVFP4. |
| Video VAE | The standard INT8 video VAE can be used for both the first image and video output. The separate FP16 encoder is optional. |
| Audio VAE | Use the audio VAE for **Generated Audio**. You can choose **No Audio** for a silent clip. |
| LoRA | FL2VA Pika LoRA for the six-step example. For the base Tela schedule, you can leave LoRA empty. |
| Tokenizer | Leave **Tokenizer Folder** empty. The official Tela v0.4.38 Windows archive supplies the matching tokenizer under `assets/qwen2-tokenizer/`. |

#### Folder layout and launch

The example below uses your chosen Studio folder. Its drive and name are up to you.

```text
Tela-Studio/
  Start Tela Studio.cmd
  engine/v0.4.38/bin/tela.exe
  engine/v0.4.38/assets/qwen2-tokenizer/
  tools/ffmpeg/bin/ffmpeg.exe     (if using app-local FFmpeg)
  tools/ffmpeg/bin/ffprobe.exe    (if using app-local FFmpeg)
  models/
    diffusion_models/
    text_encoders/
    vae/
    loras/
    adapters/                     (for optional presets)
```

Keep the entire Tela archive layout under `engine/v0.4.38/`, including the DLLs in `bin/`. Check that extraction did not create an extra level between `v0.4.38` and `bin`. Double-click **Start Tela Studio.cmd** in Explorer. If the browser does not open, visit [the local Studio address](http://127.0.0.1:8876/) while the launcher is running. You can also run `& '.\Start Tela Studio.cmd'` from the Studio folder in PowerShell. Keep the launcher window open until generation finishes.

Models can stay where you already keep them. In the shot editor use **Models & LoRA → Model Folder → Change…** and select the parent containing `diffusion_models`, `text_encoders`, `vae` and `loras`. You can also select an individual file with **Browse…**. Use **Rescan** after adding files. A saved project can retain the paths of its shots, so reselect the folder or individual files after moving the project to another machine. To set a default library for a launch from PowerShell, set `$env:TELA_MODELS` to your own folder before starting Studio.

#### Tokenizer Folder · usually leave empty

The tokenizer turns the prompt into tokens for the text encoder. Tela automatically finds the bundled tokenizer in a standard installation. The model folder and text encoder checkpoint are selected separately. If the log reports `tokenizer not found`, clear any path you previously entered and verify that the Tela archive's `assets/qwen2-tokenizer/` folder is still next to its `bin/` directory under the engine folder. If your compatible tokenizer lives elsewhere, use **Models & LoRA → Tokenizer Folder → Browse…** to pick the directory containing `vocab.json` and the matching files, such as `merges.txt`. Point the field to the folder instead of an individual file. See **History → Details** for the component paths recorded by your engine.

#### When setup gets stuck

| Symptom | Check |
|---|---|
| The launcher cannot find Node.js or FFmpeg | Open a new terminal after changing PATH. Run the version checks above. App-local FFmpeg is found through `tools/ffmpeg/bin/`. |
| The browser has no connection | Keep the launcher running and try the local address. Read the command window for startup errors. If port 8876 is in use, choose a free port with `$env:TELA_STUDIO_PORT` before launch and open that port. |
| Windows reports a missing CUDA DLL | Re-extract the full matching Tela archive and keep its DLLs next to `tela.exe`. For the optional X2/DWD builds, follow their separate setup pages for DLLs and assets. |
| A model or LoRA does not appear | Select the model library's parent folder, rescan it, or browse directly to the file. Apply the preset again after adding the matching model and LoRA. |
| A generation fails | Open **History → Details** and check the generation log for the missing file or error. If VRAM is insufficient, try a smaller output, a shorter clip or a compatible smaller checkpoint. |

Save a project JSON with **File → Save As…** before moving folders, changing browsers or upgrading. Browser autosave is tied to the browser and local address. Keep `media/`, `outputs/` and `studio-settings.json` if you need previously imported media, history and preferences. Reuse your models and engine or reselect their paths after the move.

## Model files

### Select the checkpoint for your GPU and mode

| GPU | FL2VA · start/end frames | Ref2VA · reference media | H3-Image · stills | Download |
|---|---|---|---|---|
| RTX 30 / 40 | `minimax-h3-fl2va-int4.safetensors` | `minimax-h3-ref2va-int4.safetensors` | `minimax-h3-image-int4.safetensors` | [INT4 / W4A8](https://huggingface.co/sfumato-ai/MiniMax-H3-INT4) · about 11.8 GB each |
| RTX 50 / Blackwell | `minimax-h3-fl2va-nvfp4.safetensors` | `minimax-h3-ref2va-nvfp4.safetensors` | `minimax-h3-image-nvfp4.safetensors` | [NVFP4](https://huggingface.co/sfumato-ai/MiniMax-H3-NVFP4) · about 12.8 GB each |

Use one FL2VA checkpoint for the example. Copy it from `dit/` into `models/diffusion_models/`. Add Ref2VA for reference media or H3-Image for stills. The sizes refer to checkpoints on disk. The encoder, VAEs and LoRA are separate files.

You can change the GPU-based preset selection in **Models & LoRA**. Sfumato's native NVFP4 checkpoints require Blackwell. For other hardware and model combinations, point `TELA_BIN` to a compatible build. [NVFP4 compatibility](https://huggingface.co/sfumato-ai/MiniMax-H3-NVFP4)

### FL2VA and PRISM checkpoints used in the examples

| Checkpoint | Filename | File size | Source |
| --- | --- | --- | --- |
| Comfy-Org FL2VA INT8 ConvRot | `minimax_h3_fl2va_pruned_int8_convrot.safetensors` | 20.97 GB / 19.53 GiB | [Download page](https://huggingface.co/Comfy-Org/MiniMax-H3/blob/main/diffusion_models/minimax_h3_fl2va_pruned_int8_convrot.safetensors) |
| OliviaRossi PRISM DMAD＋PDMD INT8 | `PRISM_DMAD_PDMD_int8.safetensors` | 20.28 GB / 18.89 GiB | [Download page](https://huggingface.co/OliviaRossi/Minimax-h3_Singularity-x-10Eros-Max_PRISM/blob/main/PRISM_DMAD_PDMD_int8.safetensors) |
| Sfumato FL2VA NVFP4 | `minimax-h3-fl2va-nvfp4.safetensors` | 12.83 GB / 11.95 GiB | [Download page](https://huggingface.co/sfumato-ai/MiniMax-H3-NVFP4/blob/main/dit/minimax-h3-fl2va-nvfp4.safetensors) |

File sizes are for the checkpoint on disk. The benchmark tables report peak GPU VRAM separately. The Pika 6 and piFlow X2 rows in the 720p benchmark use the same Comfy-Org FL2VA checkpoint with different adapters and decoding paths. Studio shows the measured size of the selected file next to its display name.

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

**piFlow X2-Stream.** Choose the final size in Studio. Tela samples at half the width and height in two pi-Flow steps and decodes the latents at double the dimensions with the X2 Detail VAE. The preset uses Comfy-Org FL2VA INT8 ConvRot (20.97 GB) and [`pi_h3_2step_adapter`](https://huggingface.co/Lakonik/pi-H3/blob/main/pi_h3_2step_adapter/diffusion_pytorch_model.safetensors) (`models/adapters/` or `models/loras/`). Choose the text encoder, the regular input video VAE, the FP32 audio VAE and the prepared X2 INT8 decoder in the shot's **Models & LoRA** panel. The default X2 decoder path within the model library is `vae/h3_x2_stream/MiniMax-H3-X2-Detail-v1-decoder-int8-convrot.safetensors`. [X2 weights and conversion](https://github.com/sepiablue-ai/ComfyUI-H3-piFlow-X2-Stream#2-place-the-models)

**pi-H3 DWD 1.5.** Select the preset in the shot editor to render with Tela directly. The default pairs Comfy-Org FL2VA INT8 ConvRot (20.97 GB) with [`pi_h3_1_5_4step_dwd_adapter_int8_convrot.safetensors`](https://huggingface.co/Lakonik/pi-H3/blob/main/pi_h3_1_5_4step_dwd_adapter_int8_convrot.safetensors) in `models/adapters/` or `models/loras/`. Select another checkpoint or the adapter from your own model folder under **Models & LoRA**. A text encoder and the input video VAE condition the first frame. DWD decodes the video, and the audio VAE decodes generated sound. The preset begins with four pi-Flow steps and Dense attention. [Tela DWD options](https://github.com/sfumato-ai/tela/blob/v0.4.11/docs/cli.md)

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

### Save, resume and release VRAM

**Save** writes the project JSON. **Settings → Save & Progress** controls browser autosave and an optional second folder for generated files. Studio keeps the original result and its history under `outputs/`. Reopen the JSON with **File → Open…**. Use **History → Details** to check the recorded settings and file locations, or **Download** to save an individual result elsewhere.

Under **Settings → Execution Mode**, choose whether Tela starts per shot or stays loaded using `tela serve`. Keeping the worker resident can avoid repeated model loads. Use **Release** beside the progress bar to free it, or set an idle-release interval in Settings.

## Compare saved videos

Open **History → Compare Videos**, select two results in left-to-right order, then choose **Compare Side by Side**. Both clips share the playback position. The inspector reports decoded frame count and the mean and total absolute RGB channel differences. Measuring pixel differences requires matching resolutions and frame counts; playback is available independently.

The Windows release ZIP includes Tela Frame Inspect. For a source checkout, download the [Standalone Windows x64 CLI](https://github.com/ukr8b3g-cmyk/Tela-Studio/releases/download/v0.1.0-beta.2/Tela-Frame-Inspect-v0.1.0-win-x64.zip) and place the executable at `tools/frame-inspect/tela-frame-inspect.exe` in the Studio folder. Studio also reads `TELA_FRAME_INSPECT_BIN` or finds `tela-frame-inspect` on PATH. The inspector uses the same FFmpeg installation. The launch script recognizes Tela v0.4.38 installed under `engine/v0.4.38` and honors engine overrides.

## Example files and measurements

- [Starting image](examples/first-shot.webp) and [prompt](examples/first-shot.txt)
- [Generated video](examples/first-shot.mp4) and [measurement data](examples/first-shot-measurements.json)

## Credits

- [Sfumato Tela](https://github.com/sfumato-ai/tela) powers native generation.
- [ComfyUI H3 Continuum EZ](https://github.com/ukr8b3g-cmyk/ComfyUI-H3-Continuum-EZ) contributed interface code and styling. [MIT notice](studio/EZ-LICENSE.txt)
- The optional X2 workflow uses [ComfyUI H3 piFlow X2-Stream](https://github.com/sepiablue-ai/ComfyUI-H3-piFlow-X2-Stream).

## 日本語

**Tela Studio v0.1.0-beta.3 · 実験版**

<img src="docs/screenshots/studio-overview.jpg" width="520" alt="開始画像、編集できるプロンプト、タイムラインを表示したTela Studioのメイン画面">

Telaを使ってMiniMax H3の動画や静止画を作るWindows向けローカルUIです。素材の配置、ショット編集、タイムライン、プレビュー、生成履歴をブラウザーで操作できます。初回起動時は開始画像と編集できるプロンプトが入った作例が開きます。Tela本体は開発中のため、使うビルドに対応したモデルを選んでください。

### まずはTelaだけで使う

**通常の動画や静止画を作るのに、ComfyUIの導入は不要です。** 同梱の作例、FL2VAの開始・終了画像、Ref2VAの参照動画、H3-Imageの静止画は、Tela StudioからTela本体を使って生成します。ComfyUIが必要になるのは、長尺方式で **Continuum V3.9** を選ぶ場合と、**piFlow X2をComfyUI経由で使う**場合です。[X2対応版のTela](docs/tela-x2.md#windows-rtx-50向けの配布版) を用意すれば、X2もTela本体で生成できます。[Windowsへの導入](#windowsへの導入) · [初回の作例を生成する](#初回の作例を生成する)

### 長尺動画 · 推奨はTela B

**チャンク**は、1つのショットを時間で区切った短い区間です。たとえば約15秒のショットを、約5秒ずつの区間で処理できます。区間の境界では、人物の位置や動き、音楽の拍や音量が急に変わることがあります。**長尺方式**は、隣り合う区間の映像や音声をどう引き継いで、1本の動画にするかを決める設定です。

ショット編集で生成モードを **動画 · テキスト／開始・終了画像** にし、プリセット **pi-H3 1.5 · 長尺** を適用すると **長尺方式** が表示されます。生成プリセットではモデルやアダプター、ステップ数などを選び、長尺方式では時間区間の扱いを選びます。

| 長尺方式 | 何をするか | 必要な環境 |
| --- | --- | --- |
| **なし** | 指定した尺を1回の生成で作ります。同じプリセットで分割せずに試したいときに選びます。 | Tela |
| **Tela B（標準）** | 隣り合う区間に共通のフレームを持たせ、生成中に重複部分をつなぎます。短くて1区間に収まる場合は1回で生成します。 | Tela |
| **Continuum V3.9** | H3 ContinuumのサンプラーがComfyUIで区間を順に生成します。前の区間の映像と音声の情報を引き継ぎ、最後に境界を調整して連結します。 | [H3 ContinuumとpiFlowを入れたComfyUI](#continuum-v39の導入) |

**DWD 1.5** は、公式Telaのみの環境では1回で生成します。[DWDの長尺に対応したTela](docs/tela-dwd-windowed.md) を追加すると **Tela B** が使えます。重複部分の映像特徴を合成し、SolH3のDWDヘッドで1本分をまとめてデコードします。Continuum V3.9は、通常の動画VAEを使う長尺プリセットで選べます。

下のPRISM DWDの比較でいう **従来の3回生成** は、約5秒を個別に3本作って連結した検証用の比較です。画面の **なし** は、指定した尺を1回で生成します。

### 比較動画6本

前半3本は同じ生成プリセットを、左のComfyUIと右のTela Studioで実行した比較です。720 × 968・24 fps・音声付き5.17秒で、初回と常駐後を各3回計測した平均です。後半3本は左がContinuum V3.9、右がTela Bで、各条件1回の測定です。表の数値は左／右の順です。

| 比較・設定 | 保存まで（秒） | ピークVRAM（GiB） | 動画 |
| --- | --- | --- | --- |
| FL2VA INT8＋Pika 6・6ステップ<br>720 × 968 · ComfyUI／Tela Studio | 初回 170.91 / 179.91<br>常駐後 152.71 / 136.61 | 初回 15.19 / 14.80<br>常駐後 15.17 / 14.98 | <a href="https://www.github.com/user-attachments/assets/429c2f14-6676-412d-b44a-9f5e22aae0b0"><img src="docs/benchmarks/720p/fl2va-pika6.jpg" width="210" height="141" alt="FL2VA INT8＋Pika 6・6ステップ"></a> |
| PRISM PDMD INT8＋DWD 1.5・4ステップ<br>720 × 968 · ComfyUI／Tela Studio | 初回 149.46 / 104.24<br>常駐後 98.20 / 77.84 | 初回 15.14 / 15.01<br>常駐後 15.15 / 14.67 | <a href="https://www.github.com/user-attachments/assets/d2a19cde-fded-4f03-96b9-8222bf5b5364"><img src="docs/benchmarks/720p/prism-dwd15.jpg" width="210" height="141" alt="PRISM PDMD INT8＋DWD 1.5・4ステップ"></a> |
| FL2VA INT8＋piFlow X2・2ステップ<br>720 × 968 · ComfyUI／Tela Studio | 初回 53.64 / 49.46<br>常駐後 22.43 / 18.10 | 初回 15.21 / 15.12<br>常駐後 15.23 / 14.97 | <a href="https://www.github.com/user-attachments/assets/9e8e6b00-a57e-4a2d-9fb9-f37294ec5f18"><img src="docs/benchmarks/720p/piflow-x2.jpg" width="210" height="141" alt="FL2VA INT8＋piFlow X2・2ステップ"></a> |
| FL2VA INT8＋pi-H3 1.5・通常VAE・4ステップ<br>660 × 888 · V3.9／Tela B | 初回 323.93 / 236.71<br>常駐後 284.72 / ≈213.40 | 初回 15.39 / 15.43<br>常駐後 15.26 / 15.26 | <a href="https://www.github.com/user-attachments/assets/c1177c64-6a1a-40ab-8d70-4355d766dc0d"><img src="docs/benchmarks/long-video/maple-fl2va-vae-v39-vs-tela-b.jpg" width="210" height="141" alt="FL2VA INT8＋pi-H3 1.5・通常VAE・4ステップ"></a> |
| FL2VA INT8＋piFlow X2・X2専用VAE・2ステップ<br>660 × 888 · V3.9／Tela B | 初回 76.32 / 57.77<br>常駐後 40.69 / 34.32 | 初回 15.16 / 15.35<br>常駐後 15.03 / 15.25 | <a href="https://www.github.com/user-attachments/assets/cdf34aee-4b8f-454a-a104-8ecb59ffd1d6"><img src="docs/benchmarks/long-video/maple-fl2va-x2-v39-vs-tela-b.jpg" width="210" height="141" alt="FL2VA INT8＋piFlow X2・X2専用VAE・2ステップ"></a> |
| PRISM INT8＋pi-H3 1.5・0.3 MP・通常VAE・4ステップ<br>472 × 636 · V3.9／Tela B | 初回 153.55 / 111.29<br>常駐後 116.06 / 88.93 | 初回 15.38 / 15.29<br>常駐後 15.25 / 15.40 | <a href="https://www.github.com/user-attachments/assets/6f278b88-dcfe-4156-903d-fb5c2f050b4e"><img src="docs/benchmarks/long-video/prism-03mp-v39-vs-tela-b.jpg" width="210" height="141" alt="PRISM INT8＋pi-H3 1.5・0.3 MP・通常VAE・4ステップ"></a> |

[720p全36回の測定値](docs/benchmarks/720p/README.md#試験条件とvram) · [長尺比較の設定と測定値](docs/benchmarks/long-video/measurements.json) · [0.3 MPの測定値](docs/benchmarks/long-video/prism-03mp.json)

#### PRISM DWD 1.5 · 左右比較と再計測の2本

**計測環境** · RTX 5060 Ti 16 GB（ドライバー616.92）· Ryzen 9 3900X · RAM 64 GiB · Windows 11 Pro 26H2（26300.9974）。

左右とも **OliviaRossi PRISM DMAD＋PDMD INT8（20.28 GB）**、同じpi-H3 1.5アダプター、Dense INT8、pi-Flow 4ステップ、シード42、同じ開始画像とプロンプトを使用。素材の縦横比55:74を保ち、**660 × 888、24 fps、362フレーム（15.08秒）**で、ローファイ音楽付きです。左は約5秒のDWD動画を独立して3回生成して連結、右は141フレーム×3窓を22フレームずつ重ね、DWDでまとめてデコードしました。

| 試行 | Studio投入からMP4保存まで | ピークVRAM | 動画 |
| --- | ---: | ---: | --- |
| 前回の左右比較・左 従来の3回生成／右 Tela B | 302.89秒／**274.34秒** | 15.50／15.26 GiB | <a href="https://www.github.com/user-attachments/assets/ce350fa1-0353-489b-80c6-1eec77a07e68"><img src="docs/benchmarks/long-video/maple-prism-dwd-legacy-vs-tela-b.jpg" width="210" height="141" alt="従来のDWD 3回生成とTela Bの比較を再生"></a> |
| 今回のTela B再計測・同じプリセットと入力 | **269.84秒** | **14.56 GiB** | <a href="https://www.github.com/user-attachments/assets/7c7cf98c-b587-4e88-ad96-e757cc4a03c5"><img src="docs/benchmarks/long-video/maple-prism-dwd-tela-b-recheck.jpg" width="210" height="141" alt="Tela BによるDWD再生成を再生"></a> |

左右比較では、Bは腕を下ろす途中の動きと川面が境界をまたいでつながり、従来版では手を上げて紅葉を出す動きが繰り返されました。境界付近で−50 dBFS未満が続いた最長時間は、従来版の80／90 msからBの0／0 msになりました。前回のBでは別のPythonのCUDAプロセスを検出し、今回の109回の確認ではTelaのみを観測しました。各試行は1回でモデルの初回ロードを含みます。Bの2本は画素単位で異なります。サムネイルをクリックすると再生できます。元のMP4はリリースのAssetsにあります。[設定・計測値・継ぎ目の指標](docs/benchmarks/long-video/prism-dwd.json)

#### 12月7日 · Tela BとContinuum V3.9の比較

660 × 888の比較では、通常VAEとX2の左右で同じチェックポイントを使えるよう、モデルを両側とも **Comfy-Org FL2VA INT8 ConvRot（20.97 GB）** に切り替えました。上のDWD比較は両側ともPRISMを使用しています。方式差は各ペア内で比較してください。FL2VAは同じ開始画像、基準シード42、同じローファイのプロンプトで、初回と常駐後を各1回測定。X2は **352 × 448** で生成し、X2 Detail INT8 VAEで **704 × 896** に倍化してから **660 × 888** にクロップしました。X2のチャンク生成は別の検証用ワークフローを使用しました。


通常VAEのFL2VAでTela Bの常駐後時間はGPUの記録区間からの概算です。660 × 888では両方の境界でBの明るさの変化が小さく、先行の0.3 MPではV3.9の境界のフレーム間変化が小さい一方、音量はBの方が安定していました。0.3 MPの動画の右側は当時のBを固定し、表にはその後の常駐後の再計測も載せています。[FL2VAの全測定値](docs/benchmarks/long-video/measurements.json) · [0.3 MPの測定値](docs/benchmarks/long-video/prism-03mp.json)


##### Continuum V3.9の導入

同じComfyUI環境に [H3 Continuum](https://github.com/ukr8b3g-cmyk/ComfyUI-H3-Continuum) と [ComfyUI-piFlow](https://github.com/Lakonik/ComfyUI-piFlow) を入れ、Studioの起動前に `TELA_COMFY_ROOT` にComfyUIフォルダー、`TELA_COMFY_PYTHON` にそのPython実行ファイルを指定します。Tela Bと「なし」はTela本体で生成します。

### 720p実測 · ComfyUIとTela Studioの比較

**計測機** · GPU NVIDIA GeForce RTX 5060 Ti 16 GB ／ CPU AMD Ryzen 9 3900X（12コア・24スレッド） ／ システムRAM 64 GB（OS認識 63.9 GiB） ／ Windows 11 Pro 26H2 (build 26300.9974)

**生成条件** · 720 × 968、24 fps・124フレーム（5.17秒）、生成音声あり、Dense INT8。ComfyUI 0.47.0とTela Studio（Tela v0.4.38）で、各プリセットの開始画像・プロンプト・シード・モデル・アダプターを揃えました。初回と常駐後を各3回計測しています。

**X2の解像度** · 384 × 512で2ステップ生成 → X2 Detail INT8 VAEで縦横2倍の768 × 1024にデコード → 余白を切り出して720 × 968で保存。両エンジンで同じ寸法を使いました。

![ComfyUIとTela Studioの初回・常駐後を個別ラベルで比較](docs/benchmarks/720p/time-ja.svg)


サムネイルをクリックするとブラウザーで動画を再生できます。**左がComfyUI、右がTela Studio**です。各動画は常駐後の1試行です。上の比較表には3回の平均を載せています。

**常駐後はTela Studioが1.12〜1.26倍の速度**でした。Pika 6の初回はComfyUIが9.00秒短くなりました。

[詳しい生成条件・ピークVRAM・全36試行](docs/benchmarks/720p/README.md#試験条件とvram)

<details>
<summary>過去の計測</summary>

- **同梱の作例を約46秒で生成。** RTX 5060 Ti 16 GBでSfumato FL2VA NVFP4 (12.83 GB)＋Pika 6ステップを使用し、384 × 504、5.17秒の音声付きMP4を45.81秒で保存しました。 [測定データ](examples/first-shot-measurements.json)
- **Tela本家のComfyUI比較。** RTX 4090で736 × 1024、約3秒の音声付きI2Vを、Denseで常駐後に5回ずつ計測。平均はComfyUI 0.45 INT8が26.64秒、Tela INT8が20.78秒（約1.28倍の速度）。Tela W4A8は23.28秒・15.1 GiB、ComfyUI INT8は23.3 GiBでした。 [Sfumatoの公開ベンチマーク](https://github.com/sfumato-ai/tela#:~:text=Across%205%20warm%20Dense%20runs)
- **ComfyUI上のX2-Stream比較。** RTX 5060 Ti 16 GBで実写風の同じ素材を使用。480 × 768から960 × 1536に倍化した5.17秒の動画は、Denseで44.81秒、Sparkで33.02秒でした。 [測定データ](examples/first-shot-measurements.json)

</details>

### Tela v0.4.38を採用した理由

Tela Studio v0.1.0-beta.3では、動作確認の基準に **Tela v0.4.38** を採用しています。2026年12月7日の比較では、v0.5.1はNVFP4＋Pika 6の2つのプリセットで生成が速くなり、ピークVRAMも下がりました。今回は、生成された動画の動きを見てv0.4.38を採用しました。

- **Sfumato FL2VA NVFP4 (12.83 GB)＋Pika 6**。頭の傾きと口の開閉はv0.4.38の方がはっきりしていました。画面全体のオプティカルフローの値は、v0.4.38の1.449からv0.5.1の0.317に下がりました。
- **Sfumato Ref2VA NVFP4 (12.83 GB)＋Pika 6**。v0.5.1では、頭を傾ける向きや、まばたき・口の動きのタイミングが変わりました。画面全体の動きの量は3版で近く、オプティカルフローの値はv0.4.33が1.462、v0.4.38が1.464、v0.5.1が1.434でした。
- **Comfy-Org FL2VA INT8 ConvRot (20.97 GB)＋DWD 1.5**。今回の動画では、頭と口の動きは各バージョンでおおむね同じでした。

| プリセット | v0.4.38 常駐後の時間／ピークVRAM | v0.5.1 常駐後の時間／ピークVRAM |
|---|---:|---:|
| Sfumato FL2VA NVFP4 (12.83 GB)＋Pika 6 | 33.23秒／15.53 GiB | 27.77秒／14.11 GiB |
| Sfumato Ref2VA NVFP4 (12.83 GB)＋Pika 6 | 32.70秒／15.51 GiB | 26.99秒／14.07 GiB |
| Comfy-Org FL2VA INT8 ConvRot (20.97 GB)＋DWD 1.5 | 27.11秒／15.08 GiB | 27.97秒／15.28 GiB |

RTX 5060 Ti 16 GBで、2Dアニメ画像1枚を使って比較しました。各プリセット内で素材・プロンプト・シードを揃え、440 × 592、24 fps・124フレーム（5.17秒）、音声付きで出力しました。オプティカルフローの値は、隣接フレーム間の動きの90パーセンタイルを時間平均したものです。採用判断は、この条件で生成した動画の動きに基づきます。 [Tela v0.4.38](https://github.com/sfumato-ai/tela/releases/tag/v0.4.38) · [Tela v0.5.1](https://github.com/sfumato-ai/tela/releases/tag/v0.5.1)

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

[StudioのWindows用ZIP](https://github.com/ukr8b3g-cmyk/Tela-Studio/releases/download/v0.1.0-beta.3/Tela-Studio-v0.1.0-beta.3-win-x64.zip)を取得し、`D:\Apps\Tela-Studio` など書き込み可能なフォルダーに解凍します。[Node.jsのWindows x64向けLTS](https://nodejs.org/en/download)から22.12以降を入れ、インストーラーのPATH追加を有効にします。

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


#### 最初の動画に必要なもの

まずは公式のTela本体と **FL2VA · Pika 6ステップ** を使います。StudioのZIPには画面、作例の開始画像とプロンプト、Windows用の動画比較ツールが入っています。Tela本体、FFmpeg、モデルの重みは別に用意します。Node.jsが画面を動かし、Telaが動画を生成します。追加の生成方式を使う場合は、[ComfyUIが必要な場合](#まずはtelaだけで使う)を確認してください。

| 項目 | 最初に用意するもの |
|---|---|
| 生成モデル | 下の表から、自分のGPUに対応するFL2VAを1本選びます。Ref2VAとH3-Imageは別モード用です。 |
| テキストエンコーダー | `text_encoders` の対応モデルを1本用意します。INT4/W4A8やNVFP4は、その形式に対応するTela本体を組み合わせます。 |
| 動画VAE | 通常のINT8動画VAEを1本置けば、開始画像のエンコードと動画出力の両方に使えます。FP16エンコード用VAEの追加は任意です。 |
| 音声VAE | **生成音声**を選ぶときに用意します。無音の動画は **音声なし** を選べます。 |
| LoRA | 6ステップの作例ではFL2VA用のPika LoRAを使います。Tela標準のスケジュールではLoRAを空欄にできます。 |
| トークナイザー | **入力欄は空欄のままで大丈夫です。** 公式Tela v0.4.38のWindows版に、対応するトークナイザーが `assets/qwen2-tokenizer/` として入っています。 |

#### フォルダー構成と起動

Studioを解凍したフォルダーの中を、次のように揃えます。置くドライブや親フォルダー名は自由です。

```text
Tela-Studio/
  Start Tela Studio.cmd
  engine/v0.4.38/bin/tela.exe
  engine/v0.4.38/assets/qwen2-tokenizer/
  tools/ffmpeg/bin/ffmpeg.exe     （Studio専用に置く場合）
  tools/ffmpeg/bin/ffprobe.exe    （同上）
  models/
    diffusion_models/
    text_encoders/
    vae/
    loras/
    adapters/                     （追加プリセットを使う場合）
```

TelaのZIPはDLLや`assets/`を含めて展開します。`v0.4.38` と `bin` の間に余計な階層ができていないか確認してください。エクスプローラーで **Start Tela Studio.cmd** をダブルクリックします。ブラウザーが開かなければ、起動ウィンドウを開いたまま [Studioのローカルアドレス](http://127.0.0.1:8876/) にアクセスします。PowerShellから起動する場合は、Studioフォルダーで `& '.\Start Tela Studio.cmd'` を実行します。生成中は起動ウィンドウを開いたままにします。

今あるモデル棚も使えます。ショット編集の **モデル・LoRA → モデルフォルダー → 変更…** で、`diffusion_models`、`text_encoders`、`vae`、`loras` が入っている親フォルダーを指定します。個別ファイルは **参照…** から直接選べます。起動後にファイルを足したら **再読み込み** を押します。プロジェクトにはショットごとのパスが保存されるため、別のPCなどで配置が変わった場合はフォルダーやファイルを選び直します。PowerShellから起動する場合は、起動前に `$env:TELA_MODELS` へ自分のモデル棚を指定する方法もあります。

#### トークナイザーのフォルダーは通常「Telaの自動選択」

トークナイザーはプロンプトをテキストエンコーダーが読めるトークンに変換します。公式Telaを標準どおり配置すると、Telaが付属のファイルを見つけて使います。`tokenizer not found` が出たら、手動で入れたパスがあれば一度空欄に戻し、エンジンフォルダー内で `bin/` と `assets/` が並び、`assets/qwen2-tokenizer/` があることを確かめます。対応するトークナイザーを別の場所に置いた場合だけ、**モデル・LoRA → トークナイザーのフォルダー → 参照…** で `vocab.json` や対応する `merges.txt` などが入ったフォルダーを指定します。実行時に記録された構成は **履歴 → 詳細** で確認できます。

#### 起動や生成で困ったとき

| 症状 | 確認する場所 |
|---|---|
| Node.jsやFFmpegが見つからない | PATHを設定した後、新しいターミナルで上のバージョン確認を実行します。Studio専用のFFmpegは `tools/ffmpeg/bin/` に置きます。 |
| ブラウザーで画面が開かない | 起動ウィンドウが開いているかと、そこに出たエラーを確認してから、ローカルアドレスを開きます。8876番ポートが使用中なら、起動前に `$env:TELA_STUDIO_PORT` で空いているポートを指定し、そのポートを開きます。 |
| CUDAのDLLが見つからない | 対応するTelaのZIPを一式展開し、`tela.exe` の隣にDLLを置きます。追加のX2・DWD対応版では各導入ページのDLLと`assets/`の配置を参照します。 |
| モデルやLoRAが候補に出ない | 重みの種類ごとのフォルダーが入っている親を選んで再読み込みするか、**参照…** で直接指定します。プリセット用の重みを用意したら再度 **適用** を押します。 |
| 生成が失敗する | **履歴 → 詳細** と生成ログで、見つからなかったファイルやエラーを確認します。VRAMが足りない場合は出力サイズや尺を下げるか、対応する小さいモデルを試します。 |

PCやフォルダーを移すときや更新するときは、先に **ファイル → 名前を付けて保存…** でプロジェクトJSONを保存します。ブラウザーの自動保存はブラウザーとローカルアドレスごとです。取り込んだ素材、履歴、設定を引き継ぐ場合は `media/`、`outputs/`、`studio-settings.json` も保持します。モデル棚やエンジンを移した場合は配置を確認し、必要なパスを選択し直します。

### モデルファイル

#### GPUとモードに合う生成モデル

| GPU | 開始・終了画像（FL2VA） | 参照画像・ガイド動画（Ref2VA） | 静止画（H3-Image） | 配布元 |
|---|---|---|---|---|
| RTX 30 / 40 | `minimax-h3-fl2va-int4.safetensors` | `minimax-h3-ref2va-int4.safetensors` | `minimax-h3-image-int4.safetensors` | [INT4 / W4A8](https://huggingface.co/sfumato-ai/MiniMax-H3-INT4) · 各約11.8 GB |
| RTX 50 / Blackwell | `minimax-h3-fl2va-nvfp4.safetensors` | `minimax-h3-ref2va-nvfp4.safetensors` | `minimax-h3-image-nvfp4.safetensors` | [NVFP4](https://huggingface.co/sfumato-ai/MiniMax-H3-NVFP4) · 各約12.8 GB |

最初の作例にはFL2VAを1本用意します。配布先の `dit/` から `models/diffusion_models/` に置きます。参照動画にはRef2VA、静止画にはH3-Imageを追加します。表の容量はチェックポイント単体です。エンコーダー、各VAE、LoRAは別ファイルです。

プリセットが選んだモデルは **モデル・LoRA** から変更できます。SfumatoのネイティブNVFP4はBlackwell向けです。別のGPUや形式を試す場合は、対応エンジンを `TELA_BIN` で指定します。 [対応GPU](https://huggingface.co/sfumato-ai/MiniMax-H3-NVFP4)

#### 作例で使ったFL2VA・PRISMのチェックポイント

| チェックポイント | 実ファイル名 | ファイル容量 | 配布元 |
| --- | --- | --- | --- |
| Comfy-Org FL2VA INT8 ConvRot | `minimax_h3_fl2va_pruned_int8_convrot.safetensors` | 20.97 GB / 19.53 GiB | [配布ページ](https://huggingface.co/Comfy-Org/MiniMax-H3/blob/main/diffusion_models/minimax_h3_fl2va_pruned_int8_convrot.safetensors) |
| OliviaRossi PRISM DMAD＋PDMD INT8 | `PRISM_DMAD_PDMD_int8.safetensors` | 20.28 GB / 18.89 GiB | [配布ページ](https://huggingface.co/OliviaRossi/Minimax-h3_Singularity-x-10Eros-Max_PRISM/blob/main/PRISM_DMAD_PDMD_int8.safetensors) |
| Sfumato FL2VA NVFP4 | `minimax-h3-fl2va-nvfp4.safetensors` | 12.83 GB / 11.95 GiB | [配布ページ](https://huggingface.co/sfumato-ai/MiniMax-H3-NVFP4/blob/main/dit/minimax-h3-fl2va-nvfp4.safetensors) |

表の容量はディスク上のチェックポイント単体です。ベンチマーク表のピークVRAMは生成時に計測した値です。720p比較のPika 6とpiFlow X2は、同じComfy-Org FL2VAのチェックポイントに別々のアダプターとデコード方式を使っています。Studioは選択した実ファイルの容量をモデル表示名の横に表示します。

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

**piFlow X2-Stream。** Studioで最終サイズを選ぶと、Telaが縦横半分でpi-Flow 2ステップの生成を行い、潜在データをX2 Detail VAEで縦横2倍にデコードします。初期構成はComfy-Org FL2VA INT8 ConvRot (20.97 GB)と [`pi_h3_2step_adapter`](https://huggingface.co/Lakonik/pi-H3/blob/main/pi_h3_2step_adapter/diffusion_pytorch_model.safetensors)（`models/adapters/` または `models/loras/`）です。ショットの「モデル・LoRA」で、テキストエンコーダー、入力側の通常の動画VAE、FP32音声VAE、変換済みのX2 INT8デコーダーを選べます。モデルフォルダー内のX2デコーダーの既定位置は `vae/h3_x2_stream/MiniMax-H3-X2-Detail-v1-decoder-int8-convrot.safetensors` です。 [X2の重みと変換手順](https://github.com/sepiablue-ai/ComfyUI-H3-piFlow-X2-Stream#2-place-the-models)

**pi-H3 DWD 1.5。** ショット編集でプリセットを選ぶと、Tela本体で生成します。初期構成はComfy-Org FL2VA INT8 ConvRot (20.97 GB)と、`models/adapters/` または `models/loras/` に置いた [`pi_h3_1_5_4step_dwd_adapter_int8_convrot.safetensors`](https://huggingface.co/Lakonik/pi-H3/blob/main/pi_h3_1_5_4step_dwd_adapter_int8_convrot.safetensors) です。「モデル・LoRA」で別のモデルや手持ちのアダプターを指定できます。開始画像の処理にはテキストエンコーダーと入力側の動画VAEを使い、映像はDWD、生成音声は音声VAEでデコードします。プリセットの初期値はpi-Flow 4ステップとDense Attentionです。 [TelaのDWD設定](https://github.com/sfumato-ai/tela/blob/v0.4.11/docs/cli.md)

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

#### 保存、再開、VRAMの解放

**保存** はプロジェクトJSONを書き出します。**設定 → 保存・進捗** でブラウザーの下書き自動保存と、生成結果を追加で保存するフォルダーを指定できます。元の生成結果と履歴は `outputs/` に入ります。作業を再開するには **ファイル → 開く…** からJSONを指定します。個別の結果は履歴の **ダウンロード** から保存できます。

**設定 → 生成方式** で、ショットごとにTelaを起動するか、`tela serve` で常駐させるかを選びます。常駐は連続生成でモデルの読み込みを省ける場合があります。VRAMを空けるには進捗バー横の **解放** を押すか、設定で自動解放までの待機時間を指定します。

### 保存した動画を比較する

**履歴 → 動画を比較**で、左、右の順に2本を選んで**左右で比較**を押します。再生位置は左右で同期し、デコードしたフレーム数とRGB画素差の平均・合計が表示されます。画素差の計測には同じ解像度とフレーム数が必要です。再生は計測から独立しています。

Windows向け配布ZIPにはTela Frame Inspectを同梱しています。ソースから使う場合は、[Windows x64用CLIの単体ダウンロード](https://github.com/ukr8b3g-cmyk/Tela-Studio/releases/download/v0.1.0-beta.2/Tela-Frame-Inspect-v0.1.0-win-x64.zip)から取得した実行ファイルをStudioフォルダーの `tools/frame-inspect/tela-frame-inspect.exe` に置きます。`TELA_FRAME_INSPECT_BIN` またはPATH上の `tela-frame-inspect` も使えます。比較ツールはFFmpegを使用します。Windowsの起動スクリプトは `engine/v0.4.38` に配置したTelaを認識し、実行ファイルの環境変数指定に対応します。

### 作例と測定データ

- [開始画像](examples/first-shot.webp)・[プロンプト](examples/first-shot.txt)・[生成動画](examples/first-shot.mp4)
- [生成時間・ピークVRAM・実行構成（JSON）](examples/first-shot-measurements.json)

### クレジット

- [Sfumato Tela](https://github.com/sfumato-ai/tela) がTela本体での生成を担います。
- [ComfyUI H3 Continuum EZ](https://github.com/ukr8b3g-cmyk/ComfyUI-H3-Continuum-EZ) のUIコードとスタイルを使用しています。[MITライセンス表記](studio/EZ-LICENSE.txt)
- ComfyUIを使うX2の追加経路では [ComfyUI H3 piFlow X2-Stream](https://github.com/sepiablue-ai/ComfyUI-H3-piFlow-X2-Stream) を使用しています。
