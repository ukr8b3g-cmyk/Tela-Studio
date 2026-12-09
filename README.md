# Tela Studio · Experimental

[日本語](#日本語) · [Download v0.1.0-beta.13 for Windows x64](https://github.com/ukr8b3g-cmyk/Tela-Studio/releases/tag/v0.1.0-beta.13)

Tela Studio is a local editor for generating MiniMax H3 video with sound. It runs the [Tela engine](https://github.com/sfumato-ai/tela) directly. ComfyUI is unnecessary for this workflow.

<img src="docs/screenshots/studio-overview-en.png" width="760" alt="Tela Studio workspace with the example start image, prompt, and timeline">

The screenshots show the experimental Windows interface.

[Setup](#1-start-and-set-up) · [Presets and downloads](#5-generation-presets-and-downloads) · [History and comparison](#7-history-local-edits-and-video-comparison) · [Benchmarks](#four-preset-gpu-test)

## Beta.12 performance

Studio reuses its numeric filename comparator while sorting each model list and reads the previous edit state once when recording Undo history. Identical inputs were measured before and after each change. The table shows median CPU processing times.

| Operation | Beta.11 | Beta.12 |
| --- | ---: | ---: |
| Scan and sort 100 test files | 5.89 ms | 3.14 ms |
| Scan and sort 1,000 test files | 52.43 ms | 20.90 ms |
| Scan and sort 5,000 test files | 240.89 ms | 95.05 ms |
| Scan and sort the installed 13-file library | 2.17 ms | 2.11 ms |
| Record an edit and autosave a 20-shot project | 0.16 ms | 0.14 ms |
| Record an edit and autosave a 500-shot project | 5.15 ms | 4.80 ms |

The model-list test used Node.js 22.23.5 and included directory traversal, file-size lookup, and sorting. The edit test used Edge 158 with the same project data and browser storage operations. Model order and sizes, Undo/Redo, and restored autosave data matched. GPU generation was outside the scope of this benchmark.

**Test PC** · Ryzen 9 3900X · 64 GiB RAM · Windows 11 Pro (build 26300) · GeForce RTX 5060 Ti 16 GB.

## 1. Start and set up

1. Extract `Tela-Studio-v0.1.0-beta.13-win-x64.zip` into a writable folder and run `Start Tela Studio.cmd`. The browser opens with a starting image and prompt. The launcher reuses a compatible Node.js or installs it into the app folder.
2. Open **Settings → Runtime setup**. Install **Tela v0.5.18**, leave **CUDA** on **Auto** or select **cu134** or **cu128**, and run **Set up video tools** if FFmpeg or FFprobe is missing. If Visual C++ x64 is missing, the same panel opens the official Microsoft installer.
3. The default is **Keep models loaded (tela serve)**. **Settings → Execution Mode** also offers a separate process per shot. The **Release** button frees the loaded models.

On Windows x64, Studio selects cu134 for NVIDIA drivers reporting CUDA 13 or later, and cu128 otherwise. Install a compatible NVIDIA driver. Tela includes the tokenizer and loads it automatically. [Tela v0.5.18](https://github.com/sfumato-ai/tela/releases/tag/v0.5.18)

<img src="docs/screenshots/studio-setup-en.png" width="560" alt="Studio Settings showing Tela runtime, CUDA and setup controls">

## 2. Prepare the model files

### Download manually

Choose one checkpoint, one text encoder, the Video VAE, and the Audio VAE. Click each filename to open its distributor’s file page. Put the files in the listed subfolders under the app’s `models/` folder. To reuse a model library, select it in **Models & LoRA → Model Folder**. You can also select an existing file with **Browse…** or place a symbolic link in the listed subfolder.

| File | Subfolder under `models/` | Use |
| --- | --- | --- |
| [minimax_h3_ref2va_pruned_int8_convrot.safetensors](https://huggingface.co/Comfy-Org/MiniMax-H3/blob/4b53a35191437de05370da548e59aeabe2a5a09a/diffusion_models/minimax_h3_ref2va_pruned_int8_convrot.safetensors) · 20.97 GB | `diffusion_models/` | Comfy-Org Ref2VA INT8 ConvRot. Used by the first-shot example and for reference-guided video. |
| [minimax_h3_fl2va_pruned_int8_convrot.safetensors](https://huggingface.co/Comfy-Org/MiniMax-H3/blob/4b53a35191437de05370da548e59aeabe2a5a09a/diffusion_models/minimax_h3_fl2va_pruned_int8_convrot.safetensors) · 20.97 GB | `diffusion_models/` | Comfy-Org FL2VA INT8 ConvRot. For video from a start image or start and end images. |
| [qwen3vl_32b_minimax_h3_int4.safetensors](https://huggingface.co/sfumato-ai/MiniMax-H3-INT4/blob/7b3aca37f1a8447cf60e64108a0e6ae12a5cec2b/text_encoders/qwen3vl_32b_minimax_h3_int4.safetensors) · 14.73 GB | `text_encoders/` | INT4 text encoder for RTX 30, 40, and 50 series. |
| [qwen3vl_32b_minimax_h3_nvfp4_awq.safetensors](https://huggingface.co/Comfy-Org/MiniMax-H3/blob/4b53a35191437de05370da548e59aeabe2a5a09a/text_encoders/qwen3vl_32b_minimax_h3_nvfp4_awq.safetensors) · 15.69 GB | `text_encoders/` | NVFP4 AWQ text encoder option for RTX 50 (Blackwell). |
| [minimax_h3_video_vae_int8_convrot.safetensors](https://huggingface.co/Comfy-Org/MiniMax-H3/blob/4b53a35191437de05370da548e59aeabe2a5a09a/vae/minimax_h3_video_vae_int8_convrot.safetensors) · 2.81 GB | `vae/` | Video VAE for encoding and decoding. |
| [minimax_h3_audio_vae_fp32.safetensors](https://huggingface.co/Comfy-Org/MiniMax-H3/blob/4b53a35191437de05370da548e59aeabe2a5a09a/vae/minimax_h3_audio_vae_fp32.safetensors) · 605 MB | `vae/` | Audio VAE required for video with sound. |

### Download in Studio

Open **Settings → Runtime setup → Download LoRAs**, select the LoRA for your checkpoint or preset, and click **Review downloads**. Studio shows the total and destination before you confirm. For the first-shot example, select **Ref2VA · Pika**. Choose **FL2VA · Pika** when using the FL2VA checkpoint with Pika 6.

| File | Subfolder under `models/` | Use |
| --- | --- | --- |
| [pika_h3_flex_ref2va_v1_bf16.safetensors](https://huggingface.co/Comfy-Org/MiniMax-H3/blob/4b53a35191437de05370da548e59aeabe2a5a09a/loras/pika_h3_flex_ref2va_v1_bf16.safetensors) · 1.96 GB | `loras/` | Pika 6 for Ref2VA |
| [pika_h3_flex_fl2va_comfy_bf16.safetensors](https://huggingface.co/Pika-Labs/Pika-H3-Flex/blob/ca45d99f9b1d1859ffb9dc1cd6bfaaa994257f56/comfy/loras/pika_h3_flex_fl2va_comfy_bf16.safetensors) · 1.96 GB | `loras/` | Pika 6 for FL2VA |
| [anyflow2_h3_ref2va_33b_4step_bf16.safetensors](https://huggingface.co/sfumato-ai/AnyFlow2-H3-safetensors/blob/307aed09492004934638de633180ac1b718b82fb/anyflow2_h3_ref2va_33b_4step_bf16.safetensors) · 2.78 GB | `loras/` | AnyFlow 2.0 Ref2VA · 4 Steps |
| [anyflow2_h3_t2va_33b_4step_bf16.safetensors](https://huggingface.co/sfumato-ai/AnyFlow2-H3-safetensors/blob/307aed09492004934638de633180ac1b718b82fb/anyflow2_h3_t2va_33b_4step_bf16.safetensors) · 2.78 GB | `loras/` | AnyFlow 2.0 T2VA · 4 Steps |
| [minimax_h3_fl2v_turbo_8step_v1.0_comfyui_bf16.safetensors](https://huggingface.co/Comfy-Org/MiniMax-H3/blob/186455f4c2a878eb57d5c7916c5b0f71a77e8ceb/loras/minimax_h3_fl2v_turbo_8step_v1.0_comfyui_bf16.safetensors) · 1.96 GB | `loras/` | LightX2V v1.0 for FL2VA · 8 Steps |
| [codecopsd_minimax_h3_ref2va.safetensors](https://huggingface.co/HikariDawn/CodecOPSD-H3-Ref2VA/blob/bbed8513c65d06008f07d4e6be7140eab86c6d41/codecopsd_minimax_h3_ref2va.safetensors) · 2.62 GB | `loras/` | CodecOPSD reference LoRA for Ref2VA |
| [steppe_h3_video_259M_4step.safetensors](https://huggingface.co/TensorForger/Steppe-H3-Video/blob/0a66a15bbbf78fccf71760bfbf877f4a55c7405b/steppe_h3_video_259M_4step.safetensors) · 520 MB | `latent_upscale_models/` | Steppe · 4-step upscale weights |

For CodecOPSD, select **Generation Settings → Reference Tokens → CodecOPSD** to open setup for the required components. For Steppe, select **Output Resolution → Upscale → Steppe** and use **Setup…**. Studio can download each feature’s missing weights and compatible engine after you confirm.

## 3. Generate the first clip

1. Keep the example starting image and prompt. Under **Models & LoRA**, select Ref2VA INT8 ConvRot, its Pika LoRA at strength **1** using **branch**, the text encoder, the Video VAE and the Audio VAE.
2. For a new video shot, **Generation Settings** opens with **LCM**, **Pika H3 Flex (6 Steps)**, **CFG 1**, **seed −1** (random) and automatic Attention precision, with Spark enabled and a 12 GB VRAM budget. To enter a different number of steps, choose **Calculate from Steps and Shift** in **Scheduler**. The sampler and LoRA are separate controls. Choose a numeric VRAM budget from the dropdown or enter a value such as 7230mb. Studio opens older shots saved with Auto at 12 GB.
3. The first shot targets **5 seconds** at **0.6 MP** and follows the starting image’s aspect ratio. Click **Generate Selected Shot**. The MP4 goes to `outputs/` by default. **History** shows recording time, settings and **Regenerate**. If you remove an MP4, its settings stay accessible under **Output File Missing**.

For long videos, **Smooth Segment Joins** blends overlapping generation segments to reduce abrupt changes in motion and audio. See the checkbox’s hover help.

## 4. Workspace and output

| Area | What you can do |
| --- | --- |
| Top bar | Save the project, generate the selected shot or all shots, and open History or Settings. The status bar shows progress, elapsed time, the queue, and the loaded model. |
| Media Library and Preview | Add images, video, or audio. Drag media to a shot’s Start Image, End Image, or reference slots. Select a source or a finished clip to preview it. |
| Shot Editor | Set the prompt, optional negative prompt, duration, aspect ratio and megapixels. Pick **5**, **10**, or **15** seconds from the menu, or type a duration. Open **Output Resolution** to enter width, height and video CRF. |
| Timeline | Add, duplicate, reorder or remove shots. Move the playhead to inspect a frame. Use **Join Videos** to save the rendered video shots in timeline order. Drag the panel dividers to resize the workspace. |
| Settings | Choose Japanese, English, or Auto to follow the system locale. Under **Saving & Progress**, set the output folder and choose direct saving or a named subfolder. |

<details>
<summary>Output resolution and Steppe screenshot</summary>

<img src="docs/screenshots/studio-resolution-en.png" width="610" alt="Aspect ratio, output dimensions, CRF, and Steppe scale in the shot editor">

</details>

### Steppe upscale

In the shot editor, open **Output Resolution** and select **Steppe** under **Upscale**. Choose **1.5×**, **2×**, or type a scale. The panel shows the generation size, the Steppe size, and the final size. Tela generates at the smaller size and Steppe decodes at 2×. Studio then fits the video to the final dimensions and keeps the aspect ratio, duration and audio. Use **Setup…** in the same panel when the feature engine or weights are missing. Review the size and destination before starting the download.

## 5. Generation presets and downloads

Open **Generation Settings → Generation Preset**, choose a recipe, and click **Apply**. The applied settings appear in the fields below and in **Models & LoRA**. You can adjust the settings after applying the recipe. If a recipe needs a missing LoRA, Studio offers to download it.

| Generation preset | Checkpoint family and LoRA | Sampler, steps, and scheduler |
| --- | --- | --- |
| Tela Standard · Pika 6 Steps | FL2VA or Ref2VA to fit the inputs, with its matching Pika H3 Flex LoRA, about 1.96 GB each | LCM, 6 steps, Pika H3 Flex, CFG 1, Shift 12/3 |
| AnyFlow 2.0 Ref2VA · 4 Steps | Ref2VA with the AnyFlow Ref2VA LoRA, about 2.78 GB | Euler, 4 steps, Tela schedule, CFG 1, Shift 12/3 |
| AnyFlow 2.0 T2VA · 4 Steps | FL2VA/T2VA with the AnyFlow T2VA LoRA, about 2.78 GB | Euler, 4 steps, Tela schedule, CFG 1, Shift 12/3 |
| LightX2V · 8 Steps | FL2VA with the Turbo 8-step LoRA, about 1.96 GB for the catalog version | Euler, 8 steps, LightX2V sigma schedule, CFG 1, Shift 6/3 |

Applying **AnyFlow 2.0 T2VA · 4 Steps** turns off **QKV Chunking** and **Clarify Speech**. Both remain editable under **Generation Settings → Performance & Memory** and **Generation Settings → Audio**, respectively. **History → Details** shows requested and actual QKV chunking and whether audio enhancement was applied.

**Models & LoRA** shows the checkpoint, LoRA files and strengths, text encoder, video VAE and audio VAE. Use **Browse…** to select a compatible file. Use the **Model Setup** controls to save, load, or delete your own combinations. These saved combinations are separate from the generation recipes.

**Settings → Runtime setup → Download LoRAs** lists the available files, sizes and license links. Choose the destination model folder and review the download before confirming. Use **Manage Downloads** in the same panel to delete an eligible saved download or discard an incomplete one. Studio shows the exact path before deletion and protects files reached through links and modified copies of completed downloads. A shot that references a deleted file needs another file or a fresh download.

<details>
<summary>Generation settings, model files and downloads screenshots</summary>

<img src="docs/screenshots/studio-generation-en.png" width="580" alt="Generation presets, sampler, scheduler, Attention and audio settings">

<img src="docs/screenshots/studio-models-en.png" width="580" alt="Model settings, LoRA, text encoder, video VAE and audio VAE">

<img src="docs/screenshots/studio-downloads-en.png" width="560" alt="LoRA catalog, destination folder, and download management">

<img src="docs/screenshots/studio-download-review-en.png" width="560" alt="Download review showing the filename, size, and destination">

</details>

### Manual generation settings

- **Sampler** offers LCM, Euler, pi-Flow, Euler Ancestral, RES Multistep, DPM++ 2M, DPM++ 2M SDE, ER-SDE and DPM++ 3M SDE.
- **Scheduler** includes Tela’s automatic calculation from steps and Shift, Pika H3 Flex, Beta57, LightX2V and custom sigmas. For custom sigmas, enter at least two values between 0 and 1 in descending order, for example `1, 0.7, 0.3, 0`. The number of steps is one less than the number of values.
- **Attention and memory** lets you choose Attention precision, Spark, and VRAM budget. Dense may be used for sizes where Spark does not apply. Expand **Performance & Memory** for DnA reference caching, Step Cache, CUDA Graph, GPU load cap and RAM budget. Step Cache can change the resulting video.

<details>
<summary>Performance and memory screenshot</summary>

<img src="docs/screenshots/studio-performance-en.png" width="580" alt="DnA cache, Step Cache, CUDA Graph, GPU load cap and RAM budget">

</details>

Set the soundtrack under **Generation Settings → Audio**. Use the standard generated soundtrack, the speech preset, or **Use Media Audio** to retain a guide’s soundtrack or use a separate audio file.

## 6. References, keyframes, and long videos

| Feature | How to use it |
| --- | --- |
| Multiple references | Add images, guide videos, or audio to the reference slots. Use the numbers shown on the slots, such as `<Video 1>` and `<Audio 1>`, to identify them in the prompt. For long clips, use **Reference Windows** to limit a reference to selected windows, counted from zero. When using a guide with Ref2VA, compare **All** reference tokens and **CodecOPSD** under **Generation Settings**. |
| Intermediate keyframes | Move the timeline playhead to a point in the shot and open **Keyframes**. Choose an image and a frame position, counted from zero. |
| Continue from the previous shot | Select the next shot and use **Continue Previous Shot**. Studio uses the last frame of the previous rendered shot as the next start image. |
| Smooth segment joins | Enable **Smooth Segment Joins** for a long clip. Studio overlaps generation windows to help motion and audio carry across the join. Under **Generation Settings → Long Clip Settings**, set the window length, overlap, join method, or one prompt per window. With no window prompts, Studio uses the shot prompt. |
| RefMod | Choose **Create RefMod** in the Media Library, give it a name, and select image, video, or audio sources. Add the saved entry to a shot under **Generation Settings → RefMod** and set its strength and copies. |

<details>
<summary>Keyframes, long video and RefMod screenshots</summary>

<img src="docs/screenshots/studio-keyframes-en.png" width="570" alt="Intermediate keyframe using an image and a frame position">

<img src="docs/screenshots/studio-windows-en.png" width="580" alt="Long video window length, overlap, join method and per-window prompts">

<img src="docs/screenshots/studio-refmod-en.png" width="570" alt="Create RefMod dialog with a source image selected">

</details>

## 7. History, local edits, and video comparison

- Open **History** to check generation time, model and LoRA, settings, and output location. Reuse a result in a shot or regenerate from its settings. The **Output File Missing** filter keeps the settings accessible after an MP4 is deleted.
- Choose **Regenerate Region** on a saved image or video and select a grayscale mask. White marks the region to generate and black preserves the original. Gray softens the transition. **FaceFix** regenerates a zoomed-in region and places it back into the frame. For video, **Keep Original Audio** carries over the soundtrack.
- Choose **Compare Videos**, pick two saved videos, and open **Compare Side by Side** to check motion and switch which clip you hear. Match resolution and frame count to measure frame and RGB pixel differences. The Windows x64 ZIP includes the Rust `tela-frame-inspect` tool for pixel measurements. It uses the FFmpeg available to Studio. In a source checkout, place it under `tools/frame-inspect/`, add it to `PATH`, or set `TELA_FRAME_INSPECT_BIN` to the executable path.

<details>
<summary>History, region editing and side-by-side comparison screenshots</summary>

<img src="docs/screenshots/studio-history-en.png" width="690" alt="History with thumbnails, generation times, and result actions">

<img src="docs/screenshots/studio-facefix-en.png" width="570" alt="Region regeneration dialog with mask, FaceFix and original-audio options">

<img src="docs/screenshots/studio-comparison-en.png" width="700" alt="Side-by-side video players with audio controls, frame count and RGB pixel difference">

</details>

## CodecOPSD and speech audio

### Set up CodecOPSD

1. Add a guide video and a reference image as **References**. Select a Ref2VA checkpoint. In **Generation Settings → Reference Tokens**, choose **CodecOPSD**.
2. On first use, Studio offers to install missing components. The Steppe and CodecOPSD build uses Tela v0.5.18 and the same CUDA variant selected for standard generation. The **2.62 GB** reference LoRA is downloaded when needed and goes in `loras/` under the shot’s model folder.
3. Studio selects the CodecOPSD runtime for shots using CodecOPSD. An existing compatible reference LoRA can be selected under **Reference LoRA**. A single copy of `codecopsd_minimax_h3_ref2va.safetensors` in the library can be selected automatically. Keep the usual Ref2VA Pika LoRA for the six-step workflow. The setup button reopens the download review at any time.

Use **Reference Tokens → All** to run the same shot with all tokens. **History → Details** records the selected reference LoRA and the measured token counts when CodecOPSD is active. [CodecOPSD project](https://github.com/Kiteretsu77/CodecOPSD) · [Reference LoRA](https://huggingface.co/HikariDawn/CodecOPSD-H3-Ref2VA) · [Engine source and licenses](https://github.com/ukr8b3g-cmyk/Tela-Studio/releases/tag/v0.1.0-beta.7)

### Clarify generated speech

Under **Generation Settings → Audio**, choose **Generated Audio (Speech)** to start with **Clarify Speech** enabled. The checkbox remains editable and is saved with the shot. **Generated Audio (Standard)** starts with it off. The filter adjusts the generated soundtrack during export.

**Listen before → after.** The two clips use the same Ref2VA checkpoint, Pika LCM six-step settings, prompt, seed `42`, and a silent guide video. Both are 676 × 888 at 24 fps, 5.17 seconds. The comparison is level-matched to about −23 LUFS. Energy in the 2–4 kHz band went from **2.13% to 6.84%** in this clip. [Play the level-matched comparison](https://cdn.jsdelivr.net/gh/ukr8b3g-cmyk/Tela-Studio@v0.1.0-beta.6/docs/benchmarks/codecopsd-speech/listen-before-after.mp3) · [Lossless audio and videos](https://github.com/ukr8b3g-cmyk/Tela-Studio/releases/tag/v0.1.0-beta.6#speech-comparison)

## AnyFlow T2VA audio verification

One cold run on an RTX 5060 Ti 16 GB with Tela v0.5.18 cu134 (`tela serve`) took **117.17 s** through MP4 save and peaked at **15.23 GiB** of whole-GPU VRAM (250 ms sampling). It reused the autumn bridge start image, English prompt, and seed 42 from the four-preset test below. The clip used FL2VA INT8 ConvRot with the AnyFlow T2VA LoRA (`fold`, strength 1), Euler 4 steps, CFG 1, Shift 12/3, and Spark enabled. Output was 660 × 888, 124 frames at 24 fps (5.17 s), with generated speech and no background music.

The engine log reported QKV chunking off. After restarting Studio, History still showed **Off** for requested QKV chunking, actual QKV chunking, and audio enhancement. Speech recognition recovered “The river carries the last light of autumn.” [Play the clip without background music](https://github.com/ukr8b3g-cmyk/Tela-Studio/releases/download/v0.1.0-beta.9/anyflow-t2va-no-bgm.mp4)

## Four-preset GPU test

**Test PC** · RTX 5060 Ti 16 GB · Ryzen 9 3900X · 64 GiB RAM · Windows 11 Pro 26H2 (26300.9974) · NVIDIA driver 616.92.

Same 880 × 1184 start image, English dialogue prompt and seed 42 in each run. Output 660 × 888 (55:74), 124 frames at 24 fps, 5.17 seconds. Tela v0.5.18 cu134, CFG 1, Spark requested, automatic Attention and VRAM budget, NVFP4 text encoder, INT8 ConvRot Video VAE and FP32 Audio VAE. Pika used its FL2VA LoRA in branch mode. AnyFlow and LightX2V used fold, with the installed v1.1 768p LoRA for LightX2V. Shift was 12/3 for Pika and AnyFlow, and 6/3 for LightX2V. Each preset had one cold run and one repeat on the same worker. Times cover Studio job start through MP4 save. Peak VRAM is the highest whole-GPU sample at 250 ms intervals. The same quiet backing music was mixed afterward for listening. Speech recognition recovered the requested English sentence in all four warm clips.

| Preset | Checkpoint | Sampler | Cold (s) | Warm (s) | Cold peak (GiB) | Warm peak (GiB) |
| --- | --- | --- | ---: | ---: | ---: | ---: |
| Tela Standard · Pika 6 | FL2VA INT8 | LCM | 127.64 | 77.63 | 15.37 | 15.17 |
| AnyFlow 2.0 Ref2VA · 4 Steps | Ref2VA INT8 | Euler | 110.13 | 48.73 | 15.15 | 15.27 |
| AnyFlow 2.0 T2VA · 4 Steps | FL2VA INT8 | Euler | 112.57 | 47.75 | 15.27 | 15.28 |
| LightX2V · 8 Steps | FL2VA INT8 | Euler | 150.34 | 89.59 | 15.13 | 15.13 |

## Ref2VA benchmark · Full Tokens vs CodecOPSD

| Reference tokens | Run 1 | Run 2 | Run 3 | Mean generation time | Mean peak VRAM |
| --- | ---: | ---: | ---: | ---: | ---: |
| Full Tokens | 153.09 s | 152.36 s | 152.96 s | 152.80 s | 15.20 GiB |
| CodecOPSD | 121.95 s | 121.23 s | 121.77 s | **121.65 s** | **14.92 GiB** |

[<img src="docs/benchmarks/ref2va-codecopsd-0518/comparison.jpg" width="360" alt="Play the Full Tokens and CodecOPSD comparison with audio">](https://cdn.jsdelivr.net/gh/ukr8b3g-cmyk/Tela-Studio@v0.1.0-beta.7/docs/benchmarks/ref2va-codecopsd-0518/comparison.mp4)

Click the thumbnail to play with sound. Full Tokens is on the left and CodecOPSD is on the right. The video plays each side’s audio in that order. CodecOPSD saved **31.16 seconds (20.4%)** on average. The mean VRAM peak was 0.28 GiB lower, and the ranges overlapped. Each mode produced the same decoded video and audio in all three warm runs. Both modes spoke the requested line. Speech recognition estimated the last word at 3.76 s for Full Tokens and 3.86 s for CodecOPSD in these clips.

**Test PC** · GeForce RTX 5060 Ti 16 GB · Ryzen 9 3900X · 64 GiB RAM · Windows 11 Pro 26H2, build 26300.9974 · NVIDIA driver 616.92.

**Generation conditions** · Tela v0.5.18 cu134 in `tela serve`, using the same Steppe/CodecOPSD-capable binary for both modes. Ref2VA INT8 ConvRot, Ref2VA Pika H3 Flex LoRA (branch, strength 1), LCM/6 steps, CFG 1, Shift 12/3, Dense attention, Auto VRAM budget, and seed 42. NVFP4 AWQ text encoder, INT8 ConvRot video VAE, and FP32 audio VAE. The two modes shared the reference image, silent guide video, prompt, generated-speech filter and added BGM. CodecOPSD adds the reference LoRA and keeps 2,286 of the 9,324 guide tokens.

The saved MP4 is **672 × 882, 124 frames at 24 fps (5.17 s)**. Tela renders at 672 × 896 internally. After one warm-up per mode, we measured three runs on the same worker with the same conditioning inputs cached. Time covers job start through MP4 save. BGM is mixed afterward. Peak VRAM is the highest whole-GPU sample in each run, read every 250 ms. [Raw trial values and settings](docs/benchmarks/ref2va-codecopsd-0518/measurements.json) · [Prompt](docs/benchmarks/ref2va-codecopsd-0518/prompt.txt).

## Earlier starting-image benchmark (0.6 MP)

**Test system** NVIDIA GeForce RTX 5060 Ti 16 GB, AMD Ryzen 9 3900X, 64 GiB RAM, Windows 11 Pro build 26300, driver 616.92, Tela v0.5.8.

FL2VA and Ref2VA used the same photo in the **Start Image** slot, with the same prompt and seed `1428771543`. Each model used its matching Pika H3 Flex LoRA (weight 1, branch), LCM in six steps, CFG 1, Shift 12/3, Spark on, and automatic Attention and VRAM budget. The runs used the NVFP4 text encoder, INT8 ConvRot video VAE and FP32 audio VAE. Studio generated at 704 × 896 internally and saved at 676 × 888 and 24 fps, preserving the source aspect ratio.

With smooth joins enabled, Studio rendered three 141-frame windows with 22 frames of overlap and trimmed the result to 362 frames. Each condition ran once from an unloaded model state in `tela serve` mode. Bold values cover generation start through MP4 save. VRAM is the highest device-wide sample at 250 ms intervals. Click any thumbnail to open the clip with sound.

| Model | 5 s · Joins off | 15 s · Joins off | 15 s · Joins on |
| --- | :---: | :---: | :---: |
| FL2VA INT8 ConvRot | [<img src="docs/benchmarks/start-image-06mp/fl2va-5s-off-cold.jpg" width="126" alt="FL2VA 5 s · Joins off">](https://cdn.jsdelivr.net/gh/ukr8b3g-cmyk/Tela-Studio@main/docs/benchmarks/start-image-06mp/fl2va-5s-off-cold.mp4)<br>**104.7 s** · 15.50 GiB<br>676 × 888 · 5.17 s | [<img src="docs/benchmarks/start-image-06mp/fl2va-15s-off-cold.jpg" width="126" alt="FL2VA 15 s · Joins off">](https://cdn.jsdelivr.net/gh/ukr8b3g-cmyk/Tela-Studio@main/docs/benchmarks/start-image-06mp/fl2va-15s-off-cold.mp4)<br>**315.5 s** · 15.53 GiB<br>676 × 888 · 15.08 s | [<img src="docs/benchmarks/start-image-06mp/fl2va-15s-on-cold.jpg" width="126" alt="FL2VA 15 s · Joins on">](https://cdn.jsdelivr.net/gh/ukr8b3g-cmyk/Tela-Studio@main/docs/benchmarks/start-image-06mp/fl2va-15s-on-cold.mp4)<br>**264.0 s** · 15.50 GiB<br>676 × 888 · 15.08 s |
| Ref2VA INT8 ConvRot | [<img src="docs/benchmarks/start-image-06mp/ref2va-5s-off-cold.jpg" width="126" alt="Ref2VA 5 s · Joins off">](https://cdn.jsdelivr.net/gh/ukr8b3g-cmyk/Tela-Studio@main/docs/benchmarks/start-image-06mp/ref2va-5s-off-cold.mp4)<br>**100.0 s** · 15.49 GiB<br>676 × 888 · 5.17 s | [<img src="docs/benchmarks/start-image-06mp/ref2va-15s-off-cold.jpg" width="126" alt="Ref2VA 15 s · Joins off">](https://cdn.jsdelivr.net/gh/ukr8b3g-cmyk/Tela-Studio@main/docs/benchmarks/start-image-06mp/ref2va-15s-off-cold.mp4)<br>**308.7 s** · 15.50 GiB<br>676 × 888 · 15.08 s | [<img src="docs/benchmarks/start-image-06mp/ref2va-15s-on-cold.jpg" width="126" alt="Ref2VA 15 s · Joins on">](https://cdn.jsdelivr.net/gh/ukr8b3g-cmyk/Tela-Studio@main/docs/benchmarks/start-image-06mp/ref2va-15s-on-cold.mp4)<br>**258.2 s** · 15.50 GiB<br>676 × 888 · 15.08 s |

Both models kept the window frame and menu board stable through the sampled ending frames of the 15-second clips with joins off.

[Starting image](examples/first-shot.webp) · [Prompt](docs/benchmarks/start-image-06mp/prompt.txt) · [All six measurements](docs/benchmarks/start-image-06mp/measurements.json)

### Reproduce the six clips

Use [beta.12](https://github.com/ukr8b3g-cmyk/Tela-Studio/releases/tag/v0.1.0-beta.12) to reproduce the original Auto VRAM budget used in these measurements.

1. In a new video shot, put the example photo in **Start Image**, leave **Add Reference** and **End Image** empty, and paste the benchmark prompt linked above. Use the **Start Image** slot for both FL2VA and Ref2VA.
2. Select either INT8 ConvRot checkpoint and its matching Pika H3 Flex LoRA under **Models & LoRA**. Set the LoRA to strength **1** and **branch**. Use the shared text encoder and VAEs listed above.
3. Under **Generation Settings**, set **LCM**, **Pika H3 Flex (6 Steps)**, **CFG 1**, seed **1428771543**, and **Generated Audio (Standard)**. Enable Spark and leave Attention Precision and the VRAM budget on Auto. Set **Aspect Ratio** to **Match Media** and **Megapixels** to **0.6**.
4. For each model, set **Target Seconds** and **Smooth Segment Joins** to **5 / Off**, **15 / Off**, and **15 / On** in turn. For comparable cold-start times, fully close and relaunch Studio before generating each clip, using **Keep Models Loaded (tela serve)**. Click **Generate Selected Shot**. The saved durations are **5.17 s** and **15.08 s** at 24 fps.

### Example verified with Tela v0.5.8

Ref2VA INT8 ConvRot and the Ref2VA Pika LoRA completed an audio/video render on Windows with **Tela v0.5.8** and an **RTX 5060 Ti 16 GB**. The LCM run used six Pika steps, Shift 12/3, the NVFP4 text encoder, Video VAE INT8 ConvRot and the FP32 Audio VAE. The saved MP4 was **676 × 888, 124 frames at 24 fps, 5.17 seconds, with 32 kHz stereo AAC**. The local Video VAE weighed 3.17 GB. The table links to the 2.81 GB build distributed by Comfy-Org. The generated audio was checked in the saved clip.

[Example prompt](examples/first-shot.txt) · [Tela model and sampler documentation](https://github.com/sfumato-ai/tela/blob/v0.5.18/docs/cli.md)

---

## 日本語

[English](#tela-studio--experimental) · [Windows x64版 v0.1.0-beta.13](https://github.com/ukr8b3g-cmyk/Tela-Studio/releases/tag/v0.1.0-beta.13)

Tela Studioは、MiniMax H3で音声付き動画を作るローカル編集アプリです。[Tela](https://github.com/sfumato-ai/tela)で直接生成します。この手順にComfyUIは不要です。

<img src="docs/screenshots/studio-overview-ja.png" width="760" alt="開始画像、プロンプト、タイムラインを表示したTela Studioの全体画面">

画面はWindows向けの実験版です。

[セットアップ](#1-起動と自動セットアップ) · [プリセットとダウンロード](#5-生成プリセットとダウンロード) · [履歴と比較](#7-履歴部分再生成動画比較) · [計測結果](#4つの生成プリセットのgpu計測)

### Beta.12の処理時間

モデル一覧の並べ替えではファイル名の比較処理を再利用し、編集履歴の記録では直前の状態を1回だけ読み取るようにしました。同じ入力で変更前後を測定したCPU処理時間の中央値です。

| 処理 | Beta.11 | Beta.12 |
| --- | ---: | ---: |
| テスト用ファイル100件の一覧取得 | 5.89 ms | 3.14 ms |
| テスト用ファイル1,000件の一覧取得 | 52.43 ms | 20.90 ms |
| テスト用ファイル5,000件の一覧取得 | 240.89 ms | 95.05 ms |
| 導入済みモデル13件の一覧取得 | 2.17 ms | 2.11 ms |
| 20ショットの編集履歴の記録と自動保存 | 0.16 ms | 0.14 ms |
| 500ショットの編集履歴の記録と自動保存 | 5.15 ms | 4.80 ms |

モデル一覧はNode.js 22.23.5で、フォルダーの走査、ファイルサイズの取得、並べ替えを測定しました。編集履歴はEdge 158で、同じプロジェクトとブラウザーの保存処理を使いました。モデルの順番とサイズ、元に戻す・やり直す操作、自動保存からの復元結果は一致しました。今回の計測はCPU処理を対象としています。

**計測PC** · Ryzen 9 3900X · RAM 64 GiB · Windows 11 Pro（ビルド26300） · GeForce RTX 5060 Ti 16 GB。

### 1. 起動と自動セットアップ

1. [Windows x64用のZIP](https://github.com/ukr8b3g-cmyk/Tela-Studio/releases/tag/v0.1.0-beta.13)を、書き込み可能なフォルダーに解凍します。`Start Tela Studio.cmd` を開くと、開始画像とプロンプト入りの作例がブラウザーに開きます。Node.jsは対応版があれば再利用し、なければアプリ内に導入します。
2. **設定 → 実行環境のセットアップ**で **Tela v0.5.18** を導入します。CUDAは **自動・cu134・cu128** から選べます。FFmpegまたはFFprobeが未検出なら **動画ツールをセットアップ** を押します。Visual C++ x64が未導入の場合は、同じ画面からMicrosoftの公式インストーラーを開けます。
3. 生成方式の初期値は **モデルを常駐（tela serve）** です。**設定 → 生成方式** でショットごとの起動にも切り替えられます。上部の **解放** で常駐モデルを解放できます。

Windows x64で、NVIDIAドライバーの対応CUDAが13以上ならcu134、それ以外はcu128を自動で選びます。対応するNVIDIAドライバーが必要です。トークナイザーはTelaが自動で読み込みます。[Tela v0.5.18](https://github.com/sfumato-ai/tela/releases/tag/v0.5.18)

<img src="docs/screenshots/studio-setup-ja.png" width="560" alt="Telaの実行環境、CUDA、セットアップの操作を表示したStudio設定">

### 2. モデルファイルの準備

#### 手動で用意するファイル

チェックポイントとテキストエンコーダーをそれぞれ1本選び、動画VAEと音声VAEを用意します。表のファイル名をクリックすると配布元の個別ページが開きます。解凍先の `models/` 以下に、表のとおり配置してください。既存のモデルフォルダーを使う場合は **モデル・LoRA → モデルフォルダー** で指定します。手元のファイルを **参照…** で選ぶか、表の配置先にシンボリックリンクを置く方法もあります。

| ファイル | `models/` 内の配置先 | 用途 |
| --- | --- | --- |
| [minimax_h3_ref2va_pruned_int8_convrot.safetensors](https://huggingface.co/Comfy-Org/MiniMax-H3/blob/4b53a35191437de05370da548e59aeabe2a5a09a/diffusion_models/minimax_h3_ref2va_pruned_int8_convrot.safetensors) · 20.97 GB | `diffusion_models/` | Comfy-Org Ref2VA INT8 ConvRot。初回の作例や参照素材を使う動画向け。 |
| [minimax_h3_fl2va_pruned_int8_convrot.safetensors](https://huggingface.co/Comfy-Org/MiniMax-H3/blob/4b53a35191437de05370da548e59aeabe2a5a09a/diffusion_models/minimax_h3_fl2va_pruned_int8_convrot.safetensors) · 20.97 GB | `diffusion_models/` | Comfy-Org FL2VA INT8 ConvRot。開始画像、または開始・終了画像からの動画向け。 |
| [qwen3vl_32b_minimax_h3_int4.safetensors](https://huggingface.co/sfumato-ai/MiniMax-H3-INT4/blob/7b3aca37f1a8447cf60e64108a0e6ae12a5cec2b/text_encoders/qwen3vl_32b_minimax_h3_int4.safetensors) · 14.73 GB | `text_encoders/` | RTX 30／40／50向けのINT4テキストエンコーダー。 |
| [qwen3vl_32b_minimax_h3_nvfp4_awq.safetensors](https://huggingface.co/Comfy-Org/MiniMax-H3/blob/4b53a35191437de05370da548e59aeabe2a5a09a/text_encoders/qwen3vl_32b_minimax_h3_nvfp4_awq.safetensors) · 15.69 GB | `text_encoders/` | RTX 50（Blackwell）向けのNVFP4 AWQテキストエンコーダー。 |
| [minimax_h3_video_vae_int8_convrot.safetensors](https://huggingface.co/Comfy-Org/MiniMax-H3/blob/4b53a35191437de05370da548e59aeabe2a5a09a/vae/minimax_h3_video_vae_int8_convrot.safetensors) · 2.81 GB | `vae/` | 映像のエンコードとデコードに使う動画VAE。 |
| [minimax_h3_audio_vae_fp32.safetensors](https://huggingface.co/Comfy-Org/MiniMax-H3/blob/4b53a35191437de05370da548e59aeabe2a5a09a/vae/minimax_h3_audio_vae_fp32.safetensors) · 605 MB | `vae/` | 音声付き動画に必要な音声VAE。 |

#### Studioから取得できるファイル

**設定 → 実行環境のセットアップ → LoRAを取得** を開き、チェックポイントやプリセットに合うLoRAを選んで **取得内容を確認** を押します。容量と保存先を確認してからダウンロードします。初回の作例には **Ref2VA · Pika**、FL2VAでPika 6を使う場合は **FL2VA · Pika** を選びます。

| ファイル | `models/` 内の配置先 | 用途 |
| --- | --- | --- |
| [pika_h3_flex_ref2va_v1_bf16.safetensors](https://huggingface.co/Comfy-Org/MiniMax-H3/blob/4b53a35191437de05370da548e59aeabe2a5a09a/loras/pika_h3_flex_ref2va_v1_bf16.safetensors) · 1.96 GB | `loras/` | Ref2VA用のPika 6 |
| [pika_h3_flex_fl2va_comfy_bf16.safetensors](https://huggingface.co/Pika-Labs/Pika-H3-Flex/blob/ca45d99f9b1d1859ffb9dc1cd6bfaaa994257f56/comfy/loras/pika_h3_flex_fl2va_comfy_bf16.safetensors) · 1.96 GB | `loras/` | FL2VA用のPika 6 |
| [anyflow2_h3_ref2va_33b_4step_bf16.safetensors](https://huggingface.co/sfumato-ai/AnyFlow2-H3-safetensors/blob/307aed09492004934638de633180ac1b718b82fb/anyflow2_h3_ref2va_33b_4step_bf16.safetensors) · 2.78 GB | `loras/` | AnyFlow 2.0 Ref2VA・4ステップ |
| [anyflow2_h3_t2va_33b_4step_bf16.safetensors](https://huggingface.co/sfumato-ai/AnyFlow2-H3-safetensors/blob/307aed09492004934638de633180ac1b718b82fb/anyflow2_h3_t2va_33b_4step_bf16.safetensors) · 2.78 GB | `loras/` | AnyFlow 2.0 T2VA・4ステップ |
| [minimax_h3_fl2v_turbo_8step_v1.0_comfyui_bf16.safetensors](https://huggingface.co/Comfy-Org/MiniMax-H3/blob/186455f4c2a878eb57d5c7916c5b0f71a77e8ceb/loras/minimax_h3_fl2v_turbo_8step_v1.0_comfyui_bf16.safetensors) · 1.96 GB | `loras/` | FL2VA用のLightX2V v1.0・8ステップ |
| [codecopsd_minimax_h3_ref2va.safetensors](https://huggingface.co/HikariDawn/CodecOPSD-H3-Ref2VA/blob/bbed8513c65d06008f07d4e6be7140eab86c6d41/codecopsd_minimax_h3_ref2va.safetensors) · 2.62 GB | `loras/` | CodecOPSDのRef2VA参照用LoRA |
| [steppe_h3_video_259M_4step.safetensors](https://huggingface.co/TensorForger/Steppe-H3-Video/blob/0a66a15bbbf78fccf71760bfbf877f4a55c7405b/steppe_h3_video_259M_4step.safetensors) · 520 MB | `latent_upscale_models/` | Steppeのアップスケール用4ステップ重み |

CodecOPSDは **生成設定 → 参照トークン → CodecOPSD** からセットアップを開きます。Steppeは **出力解像度 → アップスケール → Steppe** の **セットアップ…** を押します。どちらも確認後に、足りない重みと対応エンジンをStudioから取得できます。

### 3. 最初の動画を生成

1. 作例の開始画像とプロンプトを使います。**モデル・LoRA** でRef2VA INT8 ConvRot、対応するPika LoRA（強度 **1**、**branch**）、テキストエンコーダー、動画VAE、音声VAEを選びます。
2. 新規動画ショットの **生成設定** は **LCM**、**Pika H3 Flex（6ステップ）**、**CFG 1**、**シード −1**（ランダム）、Attention精度は自動、Sparkはオン、VRAM予算は12 GBです。ステップ数を変えるには、**スケジューラー → ステップ数・Shiftから計算** を選びます。サンプラーとLoRAはそれぞれ選択できます。VRAM予算は候補から選ぶか、7230mbのように入力できます。以前の自動設定で保存したショットは12 GBで開きます。
3. 初回作例は **5秒・0.6 MP** で、開始画像の縦横比に合わせます。**選択ショットを生成** を押すと、初期設定では `outputs/` にMP4が保存されます。**履歴** から生成時間、使用設定、**再生成** を確認できます。MP4を消した場合は **出力ファイルなし** から設定を確認できます。

長尺動画で分割生成する場合は、**区間の継ぎ目補正** で前後の映像と音声をなじませます。詳しくはチェック欄にマウスを重ねると表示されます。

### 4. 画面の操作と出力

| 場所 | できること |
| --- | --- |
| 上部バー | プロジェクトの保存、選択ショット・全ショットの生成、履歴と設定を開く操作をまとめています。状態バーに進捗、経過時間、待機件数、常駐モデルが出ます。 |
| 素材棚・プレビュー | 画像・動画・音声を追加し、開始画像・終了画像・参照欄にドラッグします。素材や生成結果を選ぶと中央で確認できます。 |
| ショット編集 | プロンプト、ネガティブプロンプト、目標秒数、縦横比、画素数を設定します。秒数は **5・10・15秒** の候補から選ぶか、数値を直接入力します。**出力解像度** を開くと、幅・高さと動画品質（CRF）を設定できます。 |
| タイムライン | ショットの追加・複製・並べ替え・削除と、再生位置の移動ができます。生成済みの動画は **動画を連結** で並び順どおり1本に保存します。画面の境界はドラッグして調整できます。 |
| Studio設定 | 表示言語は日本語・英語・自動から選択します。自動はシステムのロケールに従います。**保存・進捗** で出力先と、直接保存・指定したサブフォルダーへの保存を選べます。 |

<details>
<summary>出力解像度とSteppeの画面</summary>

<img src="docs/screenshots/studio-resolution-ja.png" width="610" alt="ショット編集の縦横比、出力解像度、CRF、Steppe倍率">

</details>

#### Steppeアップスケール

ショット編集で **出力解像度** を開き、**アップスケール** で **Steppe** を選びます。倍率は **1.5倍・2倍** の候補から選ぶか、数値を直接入力します。内部生成・Steppe処理後・最終出力の寸法が表示されます。Telaで小さく生成し、Steppeが2倍にデコードした後、Studioが指定の大きさに調整します。縦横比、尺、音声は維持されます。対応エンジンや重みがない場合は、同じ欄の **セットアップ…** から容量と保存先を確認して取得します。

### 5. 生成プリセットとダウンロード

**生成設定 → 生成プリセット** でレシピを選び、**適用** を押します。適用すると下の生成設定と **モデル・LoRA** に反映され、各項目を個別に変更できます。必要なLoRAがない場合は取得を案内します。

| 生成プリセット | チェックポイントとLoRA | サンプラー・ステップ数・スケジューラー |
| --- | --- | --- |
| Tela標準 · Pika 6ステップ | 素材に合わせてFL2VAまたはRef2VAと、対応するPika H3 Flex LoRAを使用。LoRAは各約1.96 GB | LCM、6ステップ、Pika H3 Flex、CFG 1、Shift 12/3 |
| AnyFlow 2.0 Ref2VA · 4ステップ | Ref2VAとAnyFlow Ref2VA LoRA（約2.78 GB） | Euler、4ステップ、Telaの計算、CFG 1、Shift 12/3 |
| AnyFlow 2.0 T2VA · 4ステップ | FL2VA/T2VAとAnyFlow T2VA LoRA（約2.78 GB） | Euler、4ステップ、Telaの計算、CFG 1、Shift 12/3 |
| LightX2V · 8ステップ | FL2VAとTurbo 8ステップ用LoRA（取得一覧の版は約1.96 GB） | Euler、8ステップ、LightX2Vのsigma列、CFG 1、Shift 6/3 |

**AnyFlow 2.0 T2VA · 4ステップ**を適用すると、**QKV分割**と**声を明瞭にする**がオフになります。適用後はそれぞれ**生成設定 → 高速化・メモリ**と**生成設定 → 音声**で変更できます。**履歴 → 詳細**には、指定したQKV分割、実行時のQKV分割、音声補正の適用結果が表示されます。

**モデル・LoRA** で、チェックポイント、LoRAのファイルと強度、テキストエンコーダー、動画VAE、音声VAEを確認します。手元の互換ファイルは **参照…** から選べます。よく使うファイルの組み合わせは **モデル設定** で保存・呼び出し・削除できます。モデル設定は生成プリセットと別に管理します。

**設定 → 実行環境のセットアップ → LoRAを取得** で、候補ファイル、容量、利用条件を確認できます。保存先のモデルフォルダーを選び、**取得内容を確認** してからダウンロードします。同じ画面の **取得ファイルの管理** から、削除対象として表示された取得済みファイルや途中ファイルを削除できます。削除前に対象パスが表示されます。リンク先のファイルや、取得後に変更された完全ファイルは保護します。削除したファイルを使うショットは、再取得するか別のファイルを選んでください。

<details>
<summary>生成設定、モデル、ダウンロードの画面</summary>

<img src="docs/screenshots/studio-generation-ja.png" width="580" alt="生成プリセット、サンプラー、スケジューラー、Attentionと音声の設定">

<img src="docs/screenshots/studio-models-ja.png" width="580" alt="モデル設定、LoRA、テキストエンコーダー、動画VAE、音声VAE">

<img src="docs/screenshots/studio-downloads-ja.png" width="560" alt="取得できるLoRAの一覧、保存先、取得ファイルの管理">

<img src="docs/screenshots/studio-download-review-ja.png" width="560" alt="ファイル名・容量・保存先を表示するダウンロード前の確認">

</details>

#### 生成設定を個別に調整

- **サンプラー** はLCM、Euler、pi-Flow、Euler Ancestral、RES Multistep、DPM++ 2M、DPM++ 2M SDE、ER-SDE、DPM++ 3M SDEから選べます。
- **スケジューラー** はステップ数・Shiftからの自動計算、Pika H3 Flex、Beta57、LightX2V、カスタムsigma列を選べます。カスタムは `1, 0.7, 0.3, 0` のように、0〜1の値を降順で2個以上入力します。ステップ数は値の個数より1少なくなります。
- **Attention・メモリ** は、Attention精度、Spark、VRAM予算を調整できます。Sparkの適用条件を満たさないサイズではDenseで処理される場合があります。**高速化・メモリ** を開くと、DnA参照キャッシュ、Step Cache、CUDA Graph、GPU負荷上限、RAM予算を設定できます。Step Cacheの設定によって出力が変わることがあります。

<details>
<summary>高速化・メモリの画面</summary>

<img src="docs/screenshots/studio-performance-ja.png" width="580" alt="DnA参照キャッシュ、Step Cache、CUDA Graph、GPU負荷上限、RAM予算">

</details>

出力音声は **生成設定 → 音声** で選びます。標準の生成音声、発話向けの生成音声、ガイド動画や別ファイルの音を使う **素材の音声を使う** が選べます。

### 6. 参照素材、キーフレーム、長尺生成

| 機能 | 操作 |
| --- | --- |
| 複数の参照素材 | 参照欄に画像、ガイド動画、音声を追加します。プロンプトでは、参照欄に表示された `<Video 1>` や `<Audio 1>` などの番号で区別します。長尺生成では **参照区間** に0から数えた区間番号を指定して、素材を使う区間を選べます。Ref2VAでガイド動画を使う場合は、**生成設定** の参照トークンで **すべて** と **CodecOPSD** を切り替えられます。 |
| 中間キーフレーム | タイムラインで位置を選び、**キーフレーム** を開きます。画像と、0から数えたフレーム位置を指定します。 |
| 前ショットから続ける | 次のショットを選択し、**前ショットから続ける** を押します。生成済みの前ショットの最終フレームが次の開始画像になります。 |
| 区間の継ぎ目補正 | 長尺動画で **区間の継ぎ目補正** をオンにします。前後の区間を重ねて、動きと音声をつなぎます。**生成設定 → 長尺設定** に区間長、重複、継ぎ方、1行につき1区間のプロンプトを指定できます。区間プロンプトを空欄にするとショットのプロンプトを使います。 |
| RefMod | 素材棚の **RefModを作成** で名前を付け、画像・動画・音声を選びます。再利用するときはショットの **生成設定 → RefMod** で登録済みの項目、強度、参照数を指定します。 |

<details>
<summary>キーフレーム、長尺設定、RefModの画面</summary>

<img src="docs/screenshots/studio-keyframes-ja.png" width="570" alt="画像とフレーム位置を指定する中間キーフレーム">

<img src="docs/screenshots/studio-windows-ja.png" width="580" alt="区間長、重複、継ぎ方、区間プロンプトを指定する長尺設定">

<img src="docs/screenshots/studio-refmod-ja.png" width="570" alt="画像素材を選択したRefMod作成画面">

</details>

### 7. 履歴、部分再生成、動画比較

- **履歴** で生成時間、実際に使ったモデルとLoRA、設定、保存先を確認できます。結果をショットに使うほか、設定を引き継いで再生成できます。MP4の削除後も **出力ファイルなし** から当時の設定を参照できます。
- 保存した画像・動画の **部分再生成** でグレースケールのマスクを指定します。白は再生成、黒は保持、灰色は境界をなじませる部分です。**FaceFix** は指定領域の周囲を拡大して生成し、元の画像や動画へ戻します。動画では **元の音声を保持** も選べます。
- **動画を比較** で2本を選び、**左右で比較** を開きます。再生をそろえて動きを見比べ、聴く側の音声を切り替えられます。解像度とフレーム数をそろえると、フレーム数とRGB画素差を測れます。Windows x64向けの配布ZIPには、画素差を測るRust製の `tela-frame-inspect` が入っています。計測にはStudioで利用できるFFmpegを使います。ソースから起動する場合は `tools/frame-inspect/` に配置するか、`PATH` または環境変数 `TELA_FRAME_INSPECT_BIN` で実行ファイルの場所を指定します。

<details>
<summary>履歴、部分再生成、左右比較の画面</summary>

<img src="docs/screenshots/studio-history-ja.png" width="690" alt="サムネイル、生成時間、操作ボタンが並ぶ生成履歴">

<img src="docs/screenshots/studio-facefix-ja.png" width="570" alt="マスク、FaceFix、元の音声を選べる部分再生成">

<img src="docs/screenshots/studio-comparison-ja.png" width="700" alt="音声切替、フレーム数、RGB画素差を表示する左右比較">

</details>

### CodecOPSDと発話向け音声

#### CodecOPSDを使う

1. **参照素材**にガイド動画と参照画像を追加し、Ref2VAチェックポイントを選びます。**生成設定 → 参照トークン**で **CodecOPSD** を選びます。
2. 初回は、不足しているファイルの導入確認が表示されます。Steppe・CodecOPSD対応版はTela v0.5.18を使い、通常生成のCUDA選択に連動します。専用の参照LoRA（**2.62 GB**）は必要に応じて取得し、ショットのモデルフォルダー内の `loras/` に保存します。
3. CodecOPSDを選んだショットは、セットアップ済みの対応エンジンで実行されます。手元に互換LoRAがあれば **参照LoRA** で指定できます。ライブラリ内に `codecopsd_minimax_h3_ref2va.safetensors` が1本あれば自動で選ばれます。Pika 6ステップで生成する場合は通常のRef2VA用Pika LoRAも使います。確認画面は **セットアップ…** から開き直せます。

**参照トークン → すべて**で、同じショットを全トークンに切り替えられます。CodecOPSDを使った場合は**履歴 → 詳細**に、参照専用LoRAと実際のトークン数が残ります。 [CodecOPSDの開発元](https://github.com/Kiteretsu77/CodecOPSD) · [参照専用LoRA](https://huggingface.co/HikariDawn/CodecOPSD-H3-Ref2VA) · [エンジンのソースとライセンス](https://github.com/ukr8b3g-cmyk/Tela-Studio/releases/tag/v0.1.0-beta.7)

#### 生成した声を明瞭にする

**生成設定 → 音声**で **生成音声（発話向け）**を選ぶと、**声を明瞭にする** がオンになります。チェックは手動で変更でき、ショットごとに保存されます。**生成音声（標準）**はオフで始まります。補正は出力を保存するときに生成音声にかかります。

**試聴は補正前 → 補正後の順です。** 同じRef2VAモデル、LCM＋Pika 6ステップ、プロンプト、seed `42`、無音のガイド動画で、676 × 888・24 fps・5.17秒を生成しました。試聴音量は約−23 LUFSに揃えています。この作例では声の輪郭に関わる2〜4 kHzの比率が **2.13% → 6.84%** に増えました。[同じ音量で聴き比べる](https://cdn.jsdelivr.net/gh/ukr8b3g-cmyk/Tela-Studio@v0.1.0-beta.6/docs/benchmarks/codecopsd-speech/listen-before-after.mp3) · [WAVと動画](https://github.com/ukr8b3g-cmyk/Tela-Studio/releases/tag/v0.1.0-beta.6#speech-comparison)

### AnyFlow T2VAの音声検証

RTX 5060 Ti 16 GB・Tela v0.5.18 cu134（`tela serve`）で初回起動から1本を生成しました。MP4保存まで **117.17秒**、GPU全体のピークVRAMは **15.23 GiB**（250 ms間隔の計測）でした。下記の4プリセット比較と同じ秋の橋の開始画像・英語プロンプト・シード42を使用。FL2VA INT8 ConvRot、AnyFlow T2VA LoRA（`fold`・強度1）、Euler 4ステップ、CFG 1、Shift 12/3、Sparkオンで、660 × 888・24 fps・124フレーム（5.17秒）を出力しました。生成音声を使用し、BGMは加えていません。

エンジンログでQKV分割オフを確認しました。Studioの再起動後も履歴には、指定・実行時のQKV分割と音声補正がすべて**オフ**と表示されました。音声認識で「The river carries the last light of autumn.」を確認しました。 [BGMなしの動画を再生](https://github.com/ukr8b3g-cmyk/Tela-Studio/releases/download/v0.1.0-beta.9/anyflow-t2va-no-bgm.mp4)

### 4つの生成プリセットのGPU計測

**計測環境** · RTX 5060 Ti 16 GB · Ryzen 9 3900X · RAM 64 GiB · Windows 11 Pro 26H2（26300.9974） · NVIDIAドライバー616.92。

すべて同じ開始画像（880 × 1184）、英語の発話プロンプト、シード42を使用。出力は素材と同じ55:74の660 × 888、24 fps・124フレーム、5.17秒。Tela v0.5.18 cu134、CFG 1、Sparkオン、Attention精度とVRAM予算は自動、NVFP4テキストエンコーダー、INT8 ConvRot動画VAE、FP32音声VAEで実行しました。PikaのFL2VA用LoRAはbranch、AnyFlowとLightX2Vはfoldを使用。LightX2Vは既存のv1.1 768p版です。ShiftはPikaとAnyFlowが12/3、LightX2Vが6/3です。各プリセットを初回と同じワーカーの常駐後に1回ずつ計測。時間はStudioの生成開始からMP4保存まで、VRAMは250 ms間隔で測ったGPU全体の最大値です。試聴用のBGMは同じ曲を生成後に重ねました。常駐後の4本すべてで、指定した英語のセリフを音声認識で確認しました。

| プリセット | チェックポイント | サンプラー | 初回（秒） | 常駐後（秒） | 初回ピーク（GiB） | 常駐後ピーク（GiB） |
| --- | --- | --- | ---: | ---: | ---: | ---: |
| Tela標準 · Pika 6 | FL2VA INT8 | LCM | 127.64 | 77.63 | 15.37 | 15.17 |
| AnyFlow 2.0 Ref2VA · 4ステップ | Ref2VA INT8 | Euler | 110.13 | 48.73 | 15.15 | 15.27 |
| AnyFlow 2.0 T2VA · 4ステップ | FL2VA INT8 | Euler | 112.57 | 47.75 | 15.27 | 15.28 |
| LightX2V · 8ステップ | FL2VA INT8 | Euler | 150.34 | 89.59 | 15.13 | 15.13 |

### Ref2VAの比較 · 全トークンとCodecOPSD

| 参照トークン | 1回目 | 2回目 | 3回目 | 平均生成時間 | 平均ピークVRAM |
| --- | ---: | ---: | ---: | ---: | ---: |
| 全トークン | 153.09秒 | 152.36秒 | 152.96秒 | 152.80秒 | 15.20 GiB |
| CodecOPSD | 121.95秒 | 121.23秒 | 121.77秒 | **121.65秒** | **14.92 GiB** |

[<img src="docs/benchmarks/ref2va-codecopsd-0518/comparison.jpg" width="360" alt="全トークンとCodecOPSDの音声付き比較を再生">](https://cdn.jsdelivr.net/gh/ukr8b3g-cmyk/Tela-Studio@v0.1.0-beta.7/docs/benchmarks/ref2va-codecopsd-0518/comparison.mp4)

サムネイルをクリックすると音声付きで再生します。左が全トークン、右がCodecOPSDで、音声も左、右の順に流れます。CodecOPSDは平均で **31.16秒（20.4%）短縮**しました。平均ピークVRAMは0.28 GiB下がり、試行ごとの測定範囲は重なっています。各方式で常駐後の3本の映像と音声が一致し、両方式で指定の台詞を確認しました。この動画で音声認識が推定した発話終了は全トークンが3.76秒、CodecOPSDが3.86秒でした。

**計測PC** · GeForce RTX 5060 Ti 16 GB · Ryzen 9 3900X · RAM 64 GiB · Windows 11 Pro 26H2（ビルド26300.9974） · NVIDIAドライバー616.92。

**生成条件** · Tela v0.5.18 cu134の `tela serve`。両方式とも比較用に同じSteppe・CodecOPSD対応バイナリを使用。Ref2VA INT8 ConvRot、Ref2VA用 Pika H3 Flex LoRA（branch、強度1）、LCM・6ステップ、CFG 1、Shift 12/3、Dense Attention、VRAM予算は自動、シード42。テキストエンコーダーはNVFP4 AWQ、動画VAEはINT8 ConvRot、音声VAEはFP32。参照画像、無音のガイド動画、プロンプト、生成音声の発話補正、後から重ねたBGMは共通です。CodecOPSDでは参照専用LoRAが加わり、ガイド動画の9,324トークンのうち2,286を使いました。

保存したMP4は **672 × 882、24 fps・124フレーム（5.17秒）** です。内部生成は672 × 896です。各方式で1本ウォームアップし、同じプロセスで参照素材とプロンプトのキャッシュが効いた状態の3本を計測しました。時間はジョブ開始からMP4保存までで、BGMは保存後に重ねています。ピークVRAMは250 ms間隔で測ったGPU全体の最大値です。 [全試行の数値と設定](docs/benchmarks/ref2va-codecopsd-0518/measurements.json) · [プロンプト](docs/benchmarks/ref2va-codecopsd-0518/prompt.txt)。

### これまでの開始画像からの生成比較（0.6 MP）

**計測環境** NVIDIA GeForce RTX 5060 Ti 16 GB、AMD Ryzen 9 3900X、RAM 64 GiB、Windows 11 Pro（ビルド 26300）、ドライバー 616.92、Tela v0.5.8。

FL2VAとRef2VAの両方で、同じ写真を **開始画像** の枠に置き、同じプロンプトとシード `1428771543` を使用。各モデル用のPika H3 Flex LoRA（強度1・branch）、LCM 6ステップ、CFG 1、Shift 12/3、Sparkオン、AttentionとVRAM予算は自動です。NVFP4テキストエンコーダー、INT8 ConvRot動画VAE、FP32音声VAEを使用し、素材の縦横比を保って704 × 896で内部生成、676 × 888・24 fpsで保存しました。

15秒の補正オンでは、141フレームずつの3区間を22フレーム重ねて生成し、362フレームに整えています。各条件を1回ずつ、`tela serve` のモデル未ロード状態から計測しました。太字は生成開始からMP4保存まで、VRAMは250 ms間隔で観測したGPU全体の最大値です。サムネイルから音声付き動画を開けます。

| モデル | 5秒・補正オフ | 15秒・補正オフ | 15秒・補正オン |
| --- | :---: | :---: | :---: |
| FL2VA INT8 ConvRot | [<img src="docs/benchmarks/start-image-06mp/fl2va-5s-off-cold.jpg" width="126" alt="FL2VA 5秒・補正オフ">](https://cdn.jsdelivr.net/gh/ukr8b3g-cmyk/Tela-Studio@main/docs/benchmarks/start-image-06mp/fl2va-5s-off-cold.mp4)<br>**104.7秒** · 15.50 GiB<br>676 × 888 · 5.17秒 | [<img src="docs/benchmarks/start-image-06mp/fl2va-15s-off-cold.jpg" width="126" alt="FL2VA 15秒・補正オフ">](https://cdn.jsdelivr.net/gh/ukr8b3g-cmyk/Tela-Studio@main/docs/benchmarks/start-image-06mp/fl2va-15s-off-cold.mp4)<br>**315.5秒** · 15.53 GiB<br>676 × 888 · 15.08秒 | [<img src="docs/benchmarks/start-image-06mp/fl2va-15s-on-cold.jpg" width="126" alt="FL2VA 15秒・補正オン">](https://cdn.jsdelivr.net/gh/ukr8b3g-cmyk/Tela-Studio@main/docs/benchmarks/start-image-06mp/fl2va-15s-on-cold.mp4)<br>**264.0秒** · 15.50 GiB<br>676 × 888 · 15.08秒 |
| Ref2VA INT8 ConvRot | [<img src="docs/benchmarks/start-image-06mp/ref2va-5s-off-cold.jpg" width="126" alt="Ref2VA 5秒・補正オフ">](https://cdn.jsdelivr.net/gh/ukr8b3g-cmyk/Tela-Studio@main/docs/benchmarks/start-image-06mp/ref2va-5s-off-cold.mp4)<br>**100.0秒** · 15.49 GiB<br>676 × 888 · 5.17秒 | [<img src="docs/benchmarks/start-image-06mp/ref2va-15s-off-cold.jpg" width="126" alt="Ref2VA 15秒・補正オフ">](https://cdn.jsdelivr.net/gh/ukr8b3g-cmyk/Tela-Studio@main/docs/benchmarks/start-image-06mp/ref2va-15s-off-cold.mp4)<br>**308.7秒** · 15.50 GiB<br>676 × 888 · 15.08秒 | [<img src="docs/benchmarks/start-image-06mp/ref2va-15s-on-cold.jpg" width="126" alt="Ref2VA 15秒・補正オン">](https://cdn.jsdelivr.net/gh/ukr8b3g-cmyk/Tela-Studio@main/docs/benchmarks/start-image-06mp/ref2va-15s-on-cold.mp4)<br>**258.2秒** · 15.50 GiB<br>676 × 888 · 15.08秒 |

この素材では、15秒の補正オフでも、両モデルとも窓枠とメニュー板の形を終盤まで保ちました。

[開始画像](examples/first-shot.webp) · [プロンプト](docs/benchmarks/start-image-06mp/prompt.txt) · [全6試行の計測データ](docs/benchmarks/start-image-06mp/measurements.json)

#### 6本の再現手順

測定時と同じVRAM予算の自動設定で再現するには、[beta.12](https://github.com/ukr8b3g-cmyk/Tela-Studio/releases/tag/v0.1.0-beta.12)を使用します。

1. 新しい動画ショットの **開始画像** に作例の写真を置き、**参照素材を追加** と **終了画像** の枠は空欄にします。上のリンクからプロンプトを貼り付けます。FL2VAでもRef2VAでも、写真を置く枠は同じです。
2. **モデル・LoRA** でどちらかのINT8 ConvRotチェックポイントと、対応するPika H3 Flex LoRAを選びます。LoRAは強度 **1**、適用方式 **branch**。テキストエンコーダーとVAEは上記の共通構成を使います。
3. **生成設定** で **LCM**、**Pika H3 Flex（6ステップ）**、**CFG 1**、シード **1428771543**、**生成音声** を選びます。Sparkをオンにし、Attention精度とVRAM予算は自動にします。**縦横比** は **素材の比率**、**画素数（MP）** は **0.6** に設定します。
4. 各モデルで **目標秒数** と **区間の継ぎ目補正** を **5秒・オフ**、**15秒・オフ**、**15秒・オン** に設定します。初回起動の時間をそろえて測る場合は、各試行の前にStudioを完全に終了して起動し直し、**モデルを常駐（tela serve）** で **選択ショットを生成** を押します。24 fpsでの保存尺は **5.17秒** と **15.08秒** です。

#### Tela v0.5.8で動作確認した作例

Windowsと **RTX 5060 Ti 16 GB** で、**Tela v0.5.8**、Ref2VA INT8 ConvRot、Ref2VA用Pika LoRAの生成と保存を確認しました。LCMの6ステップ、Shift 12/3、NVFP4テキストエンコーダー、INT8 ConvRot動画VAE、FP32音声VAEを使用。出力は **676 × 888、24 fps・124フレーム、5.17秒、32 kHzステレオAAC** でした。検証時の動画VAEは3.17 GBで、表のリンクはComfy-Org配布の2.81 GB版です。保存した動画で生成音声を確認しました。

[作例プロンプト](examples/first-shot.txt) · [Telaのモデル・サンプラー仕様](https://github.com/sfumato-ai/tela/blob/v0.5.18/docs/cli.md)
