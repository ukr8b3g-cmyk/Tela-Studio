# Tela Studio · Experimental

[日本語](README.ja.md) · [Download v0.1.0-beta.16 for Windows x64](https://github.com/ukr8b3g-cmyk/Tela-Studio/releases/tag/v0.1.0-beta.16)

Generate MiniMax H3 video with sound on your Windows PC. Tela Studio runs [Tela](https://github.com/sfumato-ai/tela) directly. You can use it without ComfyUI.

<img src="docs/screenshots/studio-overview-en.png" width="760" alt="Tela Studio workspace with the example start image, prompt, and timeline">

**Beta.16** can [generate a sequence](#generate-a-sequence) by passing each shot’s last frame to the next shot. Watch the render in Preview, then [extend a saved clip or replace just its audio](#extend-and-dub) from History.

**Earlier benchmark (beta.14)** · With the model loaded and input caching off, [three 5.17-second clips](#three-warm-renders-with-input-caching-off) averaged **34.97 seconds** to render and save on an RTX 5060 Ti 16 GB.

[Setup](#1-start-and-set-up) · [LM Studio](#draft-a-prompt-with-lm-studio) · [Autumn bridge clips and timings](#autumn-bridge-video-and-timings) · [Presets and downloads](#5-generation-presets-and-downloads) · [History and comparison](#7-history-local-edits-and-video-comparison) · [Benchmarks](#four-preset-gpu-test)

## 1. Start and set up

1. Extract [`Tela-Studio-v0.1.0-beta.16-win-x64.zip`](https://github.com/ukr8b3g-cmyk/Tela-Studio/releases/download/v0.1.0-beta.16/Tela-Studio-v0.1.0-beta.16-win-x64.zip) into a writable folder and run `Start Tela Studio.cmd`. The browser opens with a starting image and prompt. The launcher reuses a compatible Node.js or installs it into the app folder.
2. Under **Settings → Setup**, leave CUDA on **Auto** or select **cu134** or **cu128**. Click **Review installation**, then **Install** for Tela v0.6.3. Choose **Set up video tools** if FFmpeg or FFprobe is missing. The same screen can open the Microsoft installer if Visual C++ x64 is missing.
3. The default is **Keep models loaded (tela serve)**. **Settings → Engine & VRAM → Execution Mode** also offers a separate process per shot. The **Release** button frees the loaded models.

On Windows x64, Studio selects cu134 for NVIDIA drivers reporting CUDA 13 or later, and cu128 otherwise. Install a compatible NVIDIA driver. Tela includes the tokenizer and loads it automatically. [Tela v0.6.3](https://github.com/sfumato-ai/tela/releases/tag/v0.6.3)

**Upgrading** · Close Studio and extract the Windows ZIP at the same level as your existing launcher. Keep your settings, media and history. GitHub’s automatic source archives omit the video comparison executable and Steppe engines.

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

Open **Settings → LoRA**, select the LoRA for your checkpoint or preset, and click **Review downloads**. Studio shows the total and destination before you confirm. For the first-shot example, select **Ref2VA · Pika**. Choose **FL2VA · Pika** when using the FL2VA checkpoint with Pika 6.

| File | Subfolder under `models/` | Use |
| --- | --- | --- |
| [pika_h3_flex_ref2va_v1_bf16.safetensors](https://huggingface.co/Comfy-Org/MiniMax-H3/blob/4b53a35191437de05370da548e59aeabe2a5a09a/loras/pika_h3_flex_ref2va_v1_bf16.safetensors) · 1.96 GB | `loras/` | Pika 6 for Ref2VA |
| [pika_h3_flex_fl2va_comfy_bf16.safetensors](https://huggingface.co/Pika-Labs/Pika-H3-Flex/blob/ca45d99f9b1d1859ffb9dc1cd6bfaaa994257f56/comfy/loras/pika_h3_flex_fl2va_comfy_bf16.safetensors) · 1.96 GB | `loras/` | Pika 6 for FL2VA |
| [anyflow2_h3_ref2va_33b_4step_bf16.safetensors](https://huggingface.co/sfumato-ai/AnyFlow2-H3-safetensors/blob/307aed09492004934638de633180ac1b718b82fb/anyflow2_h3_ref2va_33b_4step_bf16.safetensors) · 2.78 GB | `loras/` | AnyFlow 2.0 Ref2VA · 4 Steps |
| [anyflow2_h3_t2va_33b_4step_bf16.safetensors](https://huggingface.co/sfumato-ai/AnyFlow2-H3-safetensors/blob/307aed09492004934638de633180ac1b718b82fb/anyflow2_h3_t2va_33b_4step_bf16.safetensors) · 2.78 GB | `loras/` | AnyFlow 2.0 T2VA · 4 Steps |
| [minimax_h3_fl2v_turbo_8step_v1.0_comfyui_bf16.safetensors](https://huggingface.co/Comfy-Org/MiniMax-H3/blob/186455f4c2a878eb57d5c7916c5b0f71a77e8ceb/loras/minimax_h3_fl2v_turbo_8step_v1.0_comfyui_bf16.safetensors) · 1.96 GB | `loras/` | LightX2V v1.0 for FL2VA · 8 Steps |
| [codecopsd_minimax_h3_ref2va.safetensors](https://huggingface.co/HikariDawn/CodecOPSD-H3-Ref2VA/blob/bbed8513c65d06008f07d4e6be7140eab86c6d41/codecopsd_minimax_h3_ref2va.safetensors) · 2.62 GB | `loras/` | CodecOPSD reference LoRA for Ref2VA |
| [steppe_h3_video_259M_4step.safetensors](https://huggingface.co/TensorForger/Steppe-H3-Video/blob/0a66a15bbbf78fccf71760bfbf877f4a55c7405b/steppe_h3_video_259M_4step.safetensors) · 520 MB | `latent_upscale_models/` | Steppe · 4-step upscale weights |

For CodecOPSD, select **Audio & Refs → Reference Tokens → CodecOPSD** to open setup for the required components. For Steppe, select **Upscale → Steppe** and use **Setup…**. Studio can download each feature’s missing weights and compatible engine after you confirm.

### Extra models for specific tasks

For standard video generation and shot sequences, the files above are enough. To use a feature below, download only its files. Create the listed folders under your model folder if needed, place the files there and click **Rescan**.

| Task | Files | Folder |
| --- | --- | --- |
| Use a smaller text encoder | A 2B, 4B or 8B Qwen3-VL encoder and a [Plato Key](https://github.com/sfumato-ai/tela/blob/v0.6.3/docs/cli.md#L663-L681) calibrated for that encoder and H3 | Encoder in `text_encoders/`, key in `plato_keys/` |
| Guide composition or motion with ControlNet | [minimax_h3_fun_controlnet_union_2.0_pruned_int8_convrot.safetensors](https://huggingface.co/Comfy-Org/MiniMax-H3/blob/7361244d1a5a44bb6d1b3e72b9b2fe3d7bba968e/model_patches/minimax_h3_fun_controlnet_union_2.0_pruned_int8_convrot.safetensors) · 4.53 GB | `model_patches/` |
| Swap a character with Viggle | [viggle_remake_swap_pruned_int8_convrot.safetensors](https://huggingface.co/Viggle/Viggle-Remake/blob/7e5be143702dd53b9154482de673b8519ed2d4d6/int8/viggle_remake_swap_pruned_int8_convrot.safetensors) · 20.97 GB | `diffusion_models/` |
| Edit a video with Viggle | [viggle_remake_edit_pruned_int8_convrot.safetensors](https://huggingface.co/Viggle/Viggle-Remake/blob/7e5be143702dd53b9154482de673b8519ed2d4d6/int8/viggle_remake_edit_pruned_int8_convrot.safetensors) · 20.97 GB | `diffusion_models/` |

In **Models & LoRA**, select the matching **Text Encoder** and **Plato Key**. For a sharded encoder, keep `model.safetensors.index.json` and all shards in the same subfolder. Leave the key unset for the regular H3 32B encoder. This encoder runs during video generation. LM Studio has a separate model selector for drafting prompts.

<details>
<summary>Text encoder and Plato Key selectors</summary>

<img src="docs/screenshots/studio-native-model-en.png" width="420" alt="Text encoder and Plato Key selectors">

</details>

## 3. Generate the first clip

1. Keep the example starting image and prompt. Under **Models & LoRA**, select Ref2VA INT8 ConvRot, its Pika LoRA at strength **1** using **branch**, the text encoder, the Video VAE and the Audio VAE.
2. Pick **Tela Standard · Pika 6 Steps** in **Generation Preset** and click **Apply**. Check **Generation Settings** for LCM, Pika H3 Flex (6 Steps), CFG 1 and seed −1 (random). **Speed** defaults to automatic Attention precision, Spark on and a 12 GB VRAM budget. Choose a budget from the list or enter a value such as `7230mb`. Older shots saved with Auto open at 12 GB.
3. The first shot targets **5 seconds** at **0.6 MP** and follows the starting image’s aspect ratio. Click **Generate Selected Shot**. The MP4 goes to `outputs/` by default. **History** shows generation time, settings and **Regenerate**. If you remove an MP4, its settings stay accessible under **Output File Missing**.

For long videos, **Smooth Segment Joins** blends overlapping generation segments to reduce abrupt changes in motion and audio. See the checkbox’s hover help.

## Draft a prompt with LM Studio

**Optional.** You can type a prompt and render without installing LM Studio. The assistant in this example uses Qwen3 VL 8B to look at two images. Tela still uses the H3 text encoder listed in the model table.

1. In [LM Studio](https://lmstudio.ai/), download a vision model, then start the [local server](https://lmstudio.ai/docs/developer/core/server) in the **Developer** tab. Studio connects to `127.0.0.1:1234` by default. You need the [native v1 API](https://lmstudio.ai/docs/developer/rest) and a local server that accepts requests without an API token. Keep the service on this computer.
2. Drag the first and last images to **Start Image** and **End Image** below Preview. For a voice reference, choose a Ref2VA checkpoint, drop a WAV in **References**, and leave **Audio & Refs → Audio** on **Generated Audio (Standard)**. LM Studio receives resized images and a text description of the audio’s role. Only Tela receives the WAV.
3. Under the shot prompt, select **Draft with AI**. Pick **Local model** and **Shot images · 2**. You can also select one image or work from text alone. Put the line to be spoken in quotes and describe the motion. For example, try the following.

   > Use <code>&lt;Audio 1&gt;</code> as a voice reference. She looks up from the maple leaf and says in English, “Make a wish before the last leaf falls.” Then she smiles. Fixed camera, faint river sounds, no music or captions.

4. Click **Create draft**. Wait for **Model unloaded**. When Studio offers **H3 format** and **Raw LLM reply**, compare them and edit the draft. **Apply** updates only this shot. **Original** and **AI draft** switch between versions.
5. Click **Generate Selected Shot**. Open **History → Details** for settings and timing. If unloading fails, generation waits. Use **Retry unload** in the assistant. Reusing an already loaded instance requires confirmation because Studio will unload that instance afterward.

<img src="docs/screenshots/studio-lm-draft-en.png" width="490" alt="Two input images, one spoken line in the H3 draft, Model unloaded and the Apply button">

**Dialogue check.** H3 formatting removes an unambiguous repeated quote from the summary and keeps the spoken line in the action. A previous draft had the same line twice with different punctuation. Reprocessing it left one copy. In the new run, the model already wrote the line once. The submitted prompt and the finished soundtrack each contained it once. Check the draft before rendering, especially for multiple speakers.

<details>
<summary>Templates, connection settings and memory</summary>

Open **Instructions** or expand **System prompt and connection**. The template follows the shot inputs. You can edit each template, review **Instructions sent to LM Studio**, and use **Reset** to restore that template. Edits are saved per browser. Changing the image long edge affects only the assistant's input. If the list is empty, check the port and select **Rescan**.

**Keep Tela in RAM (up to 2 min)** is on by default. When a resident Tela engine and memory headroom permit, Studio releases GPU memory and keeps Tela in system RAM while the assistant works. It unloads the LLM before rendering. If memory is tight or the engine cannot release VRAM separately, Studio unloads Tela completely. Turn the option off to prefer a clean reload.

<img src="docs/screenshots/studio-lm-options-en.png" width="500" alt="Editable Ref2VA system prompt, RAM retention, image size and local port">

</details>

## Autumn bridge video and timings

### Three warm renders with input caching off

With AnyFlow 2.0 Ref2VA, a **5.17-second** video took **34.97 seconds** on average from job start to the saved MP4. The mean of the three peak VRAM readings was **13.43 GiB**. We kept the start image, end image, voice reference and seed fixed. Only the prompt changed, including the gesture and the line of dialogue.

Click a thumbnail to play the clip with sound. We listened to all three clips. Each line was spoken once, with no repeat at the end.

| Clip | Lanterns | Moon | Maple leaf |
| --- | :---: | :---: | :---: |
| Play with sound | [<img src="docs/benchmarks/anyflow-ref2va-warm/lanterns.jpg" width="158" alt="Play Lanterns with sound">](https://cdn.jsdelivr.net/gh/ukr8b3g-cmyk/Tela-Studio@9bcd7c55153fbc9be0c73d888bfba37c908ebd8d/docs/benchmarks/anyflow-ref2va-warm/lanterns.mp4) | [<img src="docs/benchmarks/anyflow-ref2va-warm/moon.jpg" width="158" alt="Play Moon with sound">](https://cdn.jsdelivr.net/gh/ukr8b3g-cmyk/Tela-Studio@9bcd7c55153fbc9be0c73d888bfba37c908ebd8d/docs/benchmarks/anyflow-ref2va-warm/moon.mp4) | [<img src="docs/benchmarks/anyflow-ref2va-warm/leaf.jpg" width="158" alt="Play Maple leaf with sound">](https://cdn.jsdelivr.net/gh/ukr8b3g-cmyk/Tela-Studio@9bcd7c55153fbc9be0c73d888bfba37c908ebd8d/docs/benchmarks/anyflow-ref2va-warm/leaf.mp4) |
| Render time | 34.992 s | 34.989 s | 34.929 s |
| Peak VRAM | 13.42 GiB | 13.47 GiB | 13.41 GiB |
| Spoken line | The lanterns look like stars on the water. | Can you see the moon between those branches? | I'll save this little autumn leaf for you. |

**Test PC** · GeForce RTX 5060 Ti 16 GB, driver 616.92 · AMD Ryzen 9 3900X · 64 GiB RAM · Windows 11 Pro build 26300.

**Generation** · Tela Studio v0.1.0-beta.14 · Tela v0.6.3 cu134 · Singularity V3 × 10ErosMaxRaw Ref2VA INT8 ConvRot (21.05 GB) · AnyFlow 2.0 Ref2VA LoRA (2.78 GB, fold, strength 1) · Euler, 4 steps, CFG 1, Shift 12/3, seed 42 · 660 × 888, 124 frames at 24 fps · generated voice with **Clarify Speech** on, no music.

**Input caching was disabled** for this test only. We passed `--encode-cache=off` to `tela serve` in a separate test installation. All three logs showed `miss` for all five inputs. The same process kept the model loaded. Timings include cropping and audio processing, and exclude warm-up and LM Studio prompt drafting.

**Original MP4s** · [Lanterns](docs/benchmarks/anyflow-ref2va-warm/lanterns.mp4) · [Moon](docs/benchmarks/anyflow-ref2va-warm/moon.mp4) · [Maple leaf](docs/benchmarks/anyflow-ref2va-warm/leaf.mp4) · [Full prompts, settings and measurements](docs/benchmarks/anyflow-ref2va-warm/measurements.json)

<details>
<summary>Resolution, memory and cache checks</summary>

- We enabled Spark (Top-K 0.15, warmup 0, minimum tokens 0) and Spectral Tracing with `0.5@0,1@2`. Tela rendered at 352 × 480, then 672 × 896. Studio cropped to 660 × 888 and saved H.264 (CRF 16) with 32 kHz stereo AAC.
- We sampled total GPU memory use every 250 ms. The 12 GB setting is Tela’s memory budget. Other allocations on the GPU count toward the observed peak.
- The logs showed `prompt=miss sheet=miss guide=miss sound=miss keyframes=miss`. The prepacked text encoder weights and the two images already resized on the CPU were reused. We ran each prompt once after warm-up.

</details>

### First render with LM Studio

[<img src="docs/benchmarks/lm-studio/bridge.jpg" width="190" alt="Play the five-second autumn bridge video with speech">](https://cdn.jsdelivr.net/gh/ukr8b3g-cmyk/Tela-Studio@v0.1.0-beta.14/docs/benchmarks/lm-studio/autumn-bridge.mp4)

**[Play with sound](https://cdn.jsdelivr.net/gh/ukr8b3g-cmyk/Tela-Studio@v0.1.0-beta.14/docs/benchmarks/lm-studio/autumn-bridge.mp4)** · [MP4 in the ZIP](docs/benchmarks/lm-studio/autumn-bridge.mp4) · [Download MP4](https://github.com/ukr8b3g-cmyk/Tela-Studio/releases/download/v0.1.0-beta.14/autumn-bridge.mp4) · [Input notes](docs/benchmarks/lm-studio/input.txt) · [Final prompt](docs/benchmarks/lm-studio/prompt.txt) · [Measurements](docs/benchmarks/lm-studio/measurements.json)

**One cold run with a voice reference.** The woman looks up and speaks once at about 2.4–4.7 s. We listened to the entire clip and played it back from History. Qwen was unloaded before the video job entered the queue.

| LM Studio load, draft and unload | Video generation through save | Create draft to saved MP4 | Peak GPU memory during rendering |
| ---: | ---: | ---: | ---: |
| 12.30 s | 73.67 s | **86.71 s** | 13.53 GiB |

**Test PC** · RTX 5060 Ti 16 GB, driver 616.92 · Ryzen 9 3900X · 64 GiB RAM · Windows 11 Pro build 26300.

**Shot** · Tela v0.6.3 cu134, `tela serve` · Singularity V3 × 10ErosMaxRaw Ref2VA INT8 ConvRot (21.05 GB) · AnyFlow 2.0 Ref2VA LoRA (2.78 GB, fold, strength 1) · Euler, 4 steps, CFG 1, Shift 12/3, seed 42 · 660 × 888, 24 fps, 124 frames, 5.17 s · generated voice, **Clarify Speech** on, no music.

<details>
<summary>Exact files, settings and interpretation</summary>

- In LM Studio we used `qwen3-vl-8b-nsfw-caption-v4.5` (5.96 GB). Two images at a 512 px long edge, plus a voice tag. Tela used the original start and end frames and a separate WAV.
- Tela used the checkpoint `Minimax-h3_SingularityV3_x_10ErosMaxRaw_ref2va_pruned_int8_convrot.safetensors`. The setup table uses a separate Comfy-Org example. Studio does not bundle the weights.
- We used the adapter `anyflow2_h3_ref2va_33b_4step_bf16.safetensors` and the text encoder `qwen3vl_32b_minimax_h3_nvfp4_awq.safetensors`. The two VAEs were `minimax_h3_video_vae_int8_convrot.safetensors` (local 3.17 GB build) and `minimax_h3_audio_vae_fp32.safetensors`.
- Apply **AnyFlow 2.0 Ref2VA** first, then open **Speed**. Set Spark on, warmup 0, Top-K 0.15, minimum tokens 0. Set Spectral Tracing to **Standard**, **Resolution Schedule** to **Custom**, and enter `0.5@0,1@2`. The log confirmed 352 × 480 → 672 × 896 internally, then a crop to 660 × 888. Spark was requested. The log does not identify the attention kernel at every step.
- CRF 16, H.264 and 32 kHz AAC. The 12 GB budget is an engine setting. Reported peaks are whole-device samples every 250 ms. Totals include the handoff and UI actions. The cold run missed the text prompt cache.
- The included MP4 and prompts document one run. The separate source frames and voice file are not distributed.

</details>

### Repeated renders with the same checkpoint

The comparison below used the same two images **without a voice reference**. Each trial started with Tela loaded, requested a fresh draft and applied the same fixed render text. All six trials hit the prompt cache. Each column is a mean of three runs. The decoded RGB frames and PCM audio matched across all six.

| Measurement | Unload Tela completely | Keep Tela in RAM |
| --- | ---: | ---: |
| Draft and engine handoff | 12.74 s | 16.16 s |
| Video generation through save | 70.96 s | **44.19 s** |
| Create draft to saved MP4 | 84.27 s | **60.95 s** |
| Mean peak GPU memory during rendering | 13.45 GiB | 13.30 GiB |

Keeping Tela in RAM added 3.42 seconds to the handoff but saved 26.77 seconds on the render. The full workflow took **27.7% less time** on this PC. Changing the prompt, switching checkpoints or starting cold can change the result.

## 4. Workspace and output

| Area | What you can do |
| --- | --- |
| Top bar | Save, generate, open History or change settings. Check active and waiting jobs, elapsed time and model status. **Stop** cancels the current job. Independent jobs continue. |
| Media Library and Preview | Add images, videos or audio and drag them to the start, end or reference slots. Turn on **Live preview** to see intermediate frames. Selecting media pauses the preview. |
| Shot Editor | Set the prompt, optional negative prompt, duration, aspect ratio and megapixels. Pick **5**, **10**, or **15** seconds from the menu, or type a duration. Open **Output Resolution** to enter width, height and video CRF. |
| Timeline | Add, duplicate, move or delete shots and scrub to a frame. **Generate sequence…** sets up handoffs between shots. **Join Videos** combines clips you already rendered. Drag panel dividers to resize the workspace. |
| Settings | Choose Japanese, English, or Auto to follow the system locale. Under **General & Output**, set the output folder and choose direct saving or a named subfolder. |

<details>
<summary>Output resolution and Steppe screenshot</summary>

<img src="docs/screenshots/studio-resolution-en.png" width="610" alt="Aspect ratio, output dimensions, CRF, and Steppe scale in the shot editor">

</details>

### Live preview

Turn on **Preview → Live preview** in the center panel and generate a video. The resident engine sends intermediate frames. In per-shot mode, the preview updates at sampling steps. Steppe and Dub do not produce live previews.

### Steppe upscale

In the shot editor, select **Steppe** under **Upscale**. Choose **1.5×**, **2×**, or type a scale. The panel shows the generation size, the Steppe size, and the final size. Tela generates at the smaller size and Steppe decodes at 2×. Studio then fits the video to the final dimensions and keeps the aspect ratio, duration and audio. Use **Setup…** in the same panel when the feature engine or weights are missing. Review the size and destination before starting the download. Turn off Spectral Tracing when using the dedicated Tela v0.5.18 Steppe build.

## 5. Generation presets and downloads

Open **Generation Preset**, choose a recipe, and click **Apply**. The applied settings appear in the fields below and in **Models & LoRA**. You can adjust the settings after applying the recipe. If a recipe needs a missing LoRA, Studio offers to download it.

**Your presets** · Click **Save…** beside **Generation Preset**. Choose a name and whether to include model files and seed. The shot’s media, text, output dimensions and duration stay independent. Save under the same name to update a preset. Select one of your presets to use **Delete**.

| Generation preset | Checkpoint family and LoRA | Sampler, steps, and scheduler |
| --- | --- | --- |
| Tela Standard · Pika 6 Steps | FL2VA or Ref2VA to fit the inputs, with its matching Pika H3 Flex LoRA, about 1.96 GB each | LCM, 6 steps, Pika H3 Flex, CFG 1, Shift 12/3 |
| AnyFlow 2.0 Ref2VA · 4 Steps | Ref2VA with the AnyFlow Ref2VA LoRA, about 2.78 GB | Euler, 4 steps, Tela schedule, CFG 1, Shift 12/3 |
| AnyFlow 2.0 T2VA · 4 Steps | FL2VA/T2VA with the AnyFlow T2VA LoRA, about 2.78 GB | Euler, 4 steps, Tela schedule, CFG 1, Shift 12/3 |
| LightX2V · 8 Steps | FL2VA with the Turbo 8-step LoRA, about 1.96 GB for the catalog version | Euler, 8 steps, LightX2V sigma schedule, CFG 1, Shift 6/3 |
| Viggle Remake · Character swap | Swap checkpoint, no LoRA | Euler, 6 steps, Swap sigma schedule, CFG 1, Shift 12/3 |
| Viggle Remake · Video edit | Edit checkpoint, no LoRA | Euler, 6 steps, Edit sigma schedule, CFG 1, Shift 12/3 |

For **Viggle**, add one source video and a reference image to **References** on a video shot. Apply **Character swap** to replace a person or **Video edit** to guide changes with the reference and prompt. Review the changes before switching to the dedicated checkpoint and source audio. **Fit duration and aspect** matches the source aspect ratio and selects a supported frame count that fits within the source duration.

Applying **AnyFlow 2.0 T2VA · 4 Steps** turns off **QKV Chunking** and **Clarify Speech**. Both remain editable under **Speed** and **Audio & Refs**, respectively. **History → Details** shows requested and actual QKV chunking and whether audio enhancement was applied.

**Models & LoRA** shows the checkpoint, LoRA files and strengths, text encoder, video VAE and audio VAE. Use **Browse…** to select a compatible file. Use the **Model Setup** controls to save, load, or delete your own combinations. These saved combinations are separate from the generation recipes.

**Settings → LoRA** lists the available files, sizes and license links. Choose the destination model folder and review the download before confirming. Use **Manage Downloads** in the same panel to delete an eligible saved download or discard an incomplete one. Studio shows the exact path before deletion and protects files reached through links and modified copies of completed downloads. A shot that references a deleted file needs another file or a fresh download.

<details>
<summary>Generation settings, model files and downloads screenshots</summary>

<img src="docs/screenshots/studio-generation-en.png" width="450" alt="Sampler, scheduler, steps and video and audio Shift">

<img src="docs/screenshots/studio-models-en.png" width="450" alt="Model settings, LoRA, text encoder, video VAE and audio VAE">

<img src="docs/screenshots/studio-downloads-en.png" width="560" alt="LoRA catalog, destination folder, and download management">

<img src="docs/screenshots/studio-download-review-en.png" width="560" alt="Download review showing the filename, size, and destination">

</details>

### Manual generation settings

- **Sampler** offers LCM, Euler, pi-Flow, Euler Ancestral, RES Multistep, DPM++ 2M, DPM++ 2M SDE, ER-SDE and DPM++ 3M SDE.
- **Scheduler** includes Tela’s automatic calculation from steps and Shift, Pika H3 Flex, Beta57, LightX2V and custom sigmas. For custom sigmas, enter at least two values between 0 and 1 in descending order, for example `1, 0.7, 0.3, 0`. The number of steps is one less than the number of values. Editing the step count switches the scheduler to **Calculate from Steps and Shift** and keeps the sampler and LoRA.
- **Speed** controls Attention precision, Spark and the VRAM budget. Dense may run at sizes where Spark cannot. Spectral Tracing starts at a lower resolution and increases it during the shot. Compare with it off using the same seed to check fine details. You can also adjust DnA, Step Cache, CUDA Graph, GPU load and RAM budget.

<details>
<summary>Speed controls</summary>

<img src="docs/screenshots/studio-performance-en.png" width="450" alt="Example Spark and Spectral Tracing settings">

</details>

### Encoding reuse and memory

Open **Speed → Memory and reuse**.

- **Reuse encodings** is on by default. It reuses prior encodings for matching prompts and media. Turn it off to include input processing in a timing comparison. Check **History → Details** for observed reuse.
- **Keep codecs in RAM** retains the text encoder and VAEs between requests in resident mode. For **DiT placement**, **Park in RAM** frees VRAM between stages at the cost of extra transfers.
- Set **Refiner placement** and **Spill folder** independently. For disk spill, choose an existing folder with free space. Turn off Steppe when using a Plato Key, ControlNet or a refiner in RAM.

<details>
<summary>Encoding reuse and memory placement</summary>

<img src="docs/screenshots/studio-native-memory-en.png" width="420" alt="Encoding reuse and memory placement">

</details>

Set the soundtrack under **Audio & Refs → Audio**. Use the standard generated soundtrack, the speech preset, or **Use Media Audio** to retain a guide’s soundtrack or use a separate audio file.

<img src="docs/screenshots/studio-audio-refs-en.png" width="450" alt="Generated audio and reference controls">

## 6. References, keyframes, and long videos

| Feature | How to use it |
| --- | --- |
| Multiple references | Add images, guide videos, or audio to the reference slots. Use the numbers shown on the slots, such as `<Video 1>` and `<Audio 1>`, to identify them in the prompt. For long clips, use **Reference Windows** to limit a reference to selected windows, counted from zero. When using a guide with Ref2VA, compare **All** reference tokens and **CodecOPSD** under **Generation Settings**. |
| Intermediate keyframes | Move the timeline playhead to a point in the shot and open **Keyframes**. Choose an image and a frame position, counted from zero. |
| Continue from the previous shot | Select the next shot and use **Continue Previous Shot**. Studio uses the last frame of the previous rendered shot as the next start image. |
| Smooth segment joins | Enable **Smooth Segment Joins** for a long clip. Studio overlaps generation windows to help motion and audio carry across the join. Under **Segments**, set the window length, overlap, join method, or one prompt per window. With no window prompts, Studio uses the shot prompt. |
| RefMod | Choose **Create RefMod** in the Media Library, give it a name, and select image, video, or audio sources. Add the saved entry to a shot under **Audio & Refs → RefMod** and set its strength and copies. |

<details>
<summary>Keyframes, long video and RefMod screenshots</summary>

<img src="docs/screenshots/studio-keyframes-en.png" width="570" alt="Intermediate keyframe using an image and a frame position">

<img src="docs/screenshots/studio-windows-en.png" width="580" alt="Long video window length, overlap, join method and per-window prompts">

<img src="docs/screenshots/studio-refmod-en.png" width="570" alt="Create RefMod dialog with a source image selected">

</details>

### Generate a sequence

1. Arrange two or more video shots on the timeline and click **Generate sequence…**.
2. For each shot after the first, choose **Previous final frame** to continue the action or keep that shot’s own start image for a scene change. These choices apply only to this batch.
3. To save a single movie as well as the individual clips, enable **Join when complete**. Click **Generate sequence**.

If a shot fails or is canceled, Studio skips shots that depend on its output and skips the join. Independent shots can still run.

<details>
<summary>Start images for each shot and the option to join the results</summary>

<img src="docs/screenshots/studio-native-chain-en.png" width="510" alt="Start images for each shot and the option to join the results">

</details>

### ControlNet

Enable **Audio & Refs → ControlNet**. Choose a control model and a prepared image or video showing depth, pose or another guide. Set the strength and the start and end fractions of the sampling process. For example, 0 to 0.75 applies control during the first 75%.

[Tela supports](https://github.com/sfumato-ai/tela/blob/v0.6.3/docs/cli.md#L413-L423) a single window with an INT8 or BF16 H3 video checkpoint. Choose **All** reference tokens, remove reference-only LoRAs and turn off reference KV caching and Step Cache. ControlNet cannot run alongside inpainting, FaceFix or Dub.

<details>
<summary>ControlNet guide, strength and active range</summary>

<img src="docs/screenshots/studio-native-control-en.png" width="420" alt="ControlNet guide, strength and active range">

</details>

## 7. History, local edits, and video comparison

- Open **History** to check generation time, model and LoRA, settings, and output location. Reuse a result in a shot or regenerate from its settings. The **Output File Missing** filter keeps the settings accessible after an MP4 is deleted.
- **Remove from History** hides the record and keeps the output file, source media and shot assignment.
- Choose **Regenerate Region** on a saved image or video and select a grayscale mask. White marks the region to generate and black preserves the original. Gray softens the transition. **FaceFix** regenerates a zoomed-in region and places it back into the frame. For video, **Keep Original Audio** carries over the soundtrack.
- Choose **Compare Videos**, pick two saved videos, and open **Compare Side by Side** to check motion and switch which clip you hear. Match resolution and frame count to measure frame and RGB pixel differences. The Windows x64 ZIP includes the Rust `tela-frame-inspect` tool for pixel measurements. It uses the FFmpeg available to Studio. In a source checkout, place it under `tools/frame-inspect/`, add it to `PATH`, or set `TELA_FRAME_INSPECT_BIN` to the executable path.

<details>
<summary>History, region editing and side-by-side comparison screenshots</summary>

<img src="docs/screenshots/studio-history-en.png" width="690" alt="History with thumbnails, generation times, and result actions">

<img src="docs/screenshots/studio-facefix-en.png" width="570" alt="Region regeneration dialog with mask, FaceFix and original-audio options">

<img src="docs/screenshots/studio-comparison-en.png" width="700" alt="Side-by-side video players with audio controls, frame count and RGB pixel difference">

</details>

### Extend and Dub

Open **History** and choose an action on a saved video. Each action creates a new result and preserves the original clip.

- **Extend** takes a prompt describing what happens next and an **Extra seconds** value. Studio rounds the extension to groups of 17 frames. When the source has audio and at least 39 frames, **Continue audio** uses the final picture and sound from those 39 frames to guide the continuation. Turning it off still keeps the original audio for the original section.
- **Dub** generates a new soundtrack from a description of dialogue and surroundings. It keeps the original video stream and duration.

Choose **Original settings** or **Current shot settings** for the model, regular LoRAs and sampler. Review the final duration and click **Add to queue**. The job does not inherit the shot’s start image or references.

**Beta.16 validation** · CPU tests covered settings, queue behavior, history and communication with a simulated engine. FFmpeg joined three 22-frame clips into 66 frames. At both boundaries, the next start image matched the previous final frame. GPU speed and image quality for the new features have not been measured.

## CodecOPSD and speech audio

### Set up CodecOPSD

1. Add a guide video and a reference image as **References**. Select a Ref2VA checkpoint. In **Audio & Refs → Reference Tokens**, choose **CodecOPSD**.
2. On first use, Studio offers to install missing components. CodecOPSD is built into the official Tela v0.6.3 Windows engine. Shots with Steppe enabled use the dedicated v0.5.18 build for the selected CUDA version, including when combined with CodecOPSD. The **2.62 GB** reference LoRA is downloaded when needed and goes in `loras/` under the shot’s model folder.
3. Studio selects the CodecOPSD runtime for shots using CodecOPSD. An existing compatible reference LoRA can be selected under **Reference LoRA**. A single copy of `codecopsd_minimax_h3_ref2va.safetensors` in the library can be selected automatically. Keep the usual Ref2VA Pika LoRA for the six-step workflow. The setup button reopens the download review at any time.

Use **Reference Tokens → All** to run the same shot with all tokens. **History → Details** records the selected reference LoRA and the measured token counts when CodecOPSD is active. [CodecOPSD project](https://github.com/Kiteretsu77/CodecOPSD) · [Reference LoRA](https://huggingface.co/HikariDawn/CodecOPSD-H3-Ref2VA) · [Engine source and licenses](https://github.com/ukr8b3g-cmyk/Tela-Studio/releases/download/v0.1.0-beta.16/Tela-Steppe-CodecOPSD-v0.5.18-source.zip)

### Clarify generated speech

Under **Audio & Refs → Audio**, choose **Generated Audio (Speech)** to start with **Clarify Speech** enabled. The checkbox remains editable and is saved with the shot. **Generated Audio (Standard)** starts with it off. The filter adjusts the generated soundtrack during export.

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

[Example prompt](examples/first-shot.txt) · [Tela model and sampler documentation](https://github.com/sfumato-ai/tela/blob/v0.6.3/docs/cli.md)

<details>
<summary>Beta.12 performance</summary>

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

</details>

## 日本語

[日本語版の使い方・動画・計測結果](README.ja.md)
