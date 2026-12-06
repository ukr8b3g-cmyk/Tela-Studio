[日本語](#日本語)

# Tela Studio · Experimental

![Tela Studio showing the cafe start image, editable prompt, five-second target, and generated clip on the timeline](docs/screenshots/studio-overview.jpg)

**v0.1.0-beta.1**

Tela Studio is a local Windows interface for generating MiniMax H3 videos with [Tela](https://github.com/sfumato-ai/tela). Import media, edit shots on a timeline, and inspect the models and settings used for each result. The first project includes an opening image and an editable prompt for a five-second clip.

In the screenshot, the center preview shows the included start image, the Shot Editor on the right shows the [sample prompt](examples/first-shot.txt), and the timeline shows the generated clip.

This is an experimental pre-release. Tela is actively developed, and later engine builds may change model support and output. Use the engine and text encoder together as described below.

## Generation speed

- **Included clip in about 46 seconds.** FL2VA NVFP4 with Pika 6 Steps saved a 384 × 504, 5.17-second MP4 with audio in 45.81 seconds on an RTX 5060 Ti 16 GB. [Measurement data](examples/first-shot-measurements.json)
- **Upstream Tela vs. ComfyUI.** Five warm Dense runs on RTX 4090 produced an approximately three-second 736 × 1024 image-to-video clip with audio. ComfyUI 0.45 INT8 averaged 26.64 seconds and Tela INT8 averaged 20.78 seconds, about 1.28× the speed. Tela W4A8 averaged 23.28 seconds at 15.1 GiB. ComfyUI INT8 used 23.3 GiB. [Sfumato benchmark](https://github.com/sfumato-ai/tela#:~:text=Across%205%20warm%20Dense%20runs)
- **X2-Stream in ComfyUI.** On an RTX 5060 Ti 16 GB, the same live-action input produced a 5.17-second clip sampled at 480 × 768 and decoded at 960 × 1536. Dense took 44.81 seconds and Spark took 33.02 seconds. [Measurement data](examples/first-shot-measurements.json)

## Windows setup

### 1. Get Studio and Node.js

Download **Tela-Studio-v0.1.0-beta.1-win-x64.zip** from [Releases](https://github.com/ukr8b3g-cmyk/Tela-Studio/releases). Extract the whole ZIP to a writable folder, for example `D:\Apps\Tela-Studio`. Install a [Node.js LTS Windows x64 build](https://nodejs.org/en/download). Use Node.js 22.12 or later. Keep the installer's PATH option enabled.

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

Extract the package into `engine` so the executable is at `engine\bin\tela.exe`. Keep its DLLs and `assets` directory in the same layout as the archive. For a separate Blackwell build, extract it to `engine\nvfp4` so it has its own `bin\tela.exe` and assets. With one compatible build, select its text encoder explicitly in **Models & LoRA**, or point `TELA_NVFP4_BIN` at that same executable.

```powershell
# Run in the Studio folder
Test-Path .\engine\bin\tela.exe
New-Item -ItemType Directory -Force .\models | Out-Null
.\engine\bin\tela.exe doctor --models .\models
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

**piFlow X2-Stream.** Use FL2VA INT8 in the ComfyUI library and save [`pi_h3_2step_adapter`](https://huggingface.co/Lakonik/pi-H3/blob/main/pi_h3_2step_adapter/diffusion_pytorch_model.safetensors) as `models/loras/pi_h3_2step_adapter.safetensors`. Add the NVFP4-AWQ text encoder, the regular INT8 video VAE for first-frame conditioning, and the FP32 audio VAE for generated sound. The workflow samples at half width and height in two steps and doubles both axes with `models/vae/h3_x2_stream/MiniMax-H3-X2-Detail-v1-decoder-int8-convrot.safetensors`. Reuse a prepared decoder or generate it from `MiniMax-H3-X2-Detail-v1.safetensors` using the upstream setup. [X2 setup and model list](https://github.com/sepiablue-ai/ComfyUI-H3-piFlow-X2-Stream#2-place-the-models)

**pi-H3 DWD 1.5.** An experimental four-step route in a separate ComfyUI environment. The Studio preset specifies [`PRISM_DMAD_PDMD_int8.safetensors`](https://huggingface.co/OliviaRossi/Minimax-h3_Singularity-x-10Eros-Max_PRISM/blob/main/PRISM_DMAD_PDMD_int8.safetensors) + [`pi_h3_1_5_4step_dwd_adapter_int8_convrot.safetensors`](https://huggingface.co/Lakonik/pi-H3/blob/main/pi_h3_1_5_4step_dwd_adapter_int8_convrot.safetensors). It uses a text encoder and a video VAE for first-frame conditioning. DWD decodes the video, and an audio VAE decodes generated sound. [DWD model and node setup](https://github.com/Lakonik/ComfyUI-piFlow/blob/main/docs/piH3.md)

For the ComfyUI routes, set `TELA_COMFY_ROOT` to the ComfyUI folder and `TELA_COMFY_PYTHON` to its Python executable before launching. Set `TELA_COMFY_SITE` when using a separate package folder.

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

## Example files and measurements

- [Starting image](examples/first-shot.webp) and [prompt](examples/first-shot.txt)
- [Generated video](examples/first-shot.mp4) and [measurement data](examples/first-shot-measurements.json)

## 日本語

**Tela Studio v0.1.0-beta.1 · 実験版**

Telaを使ってMiniMax H3の動画や静止画を作るWindows向けローカルUIです。素材の配置、ショット編集、タイムライン、プレビュー、生成履歴をブラウザーで操作できます。初回起動時は開始画像と編集できるプロンプトが入った作例が開きます。Tela本体は開発中のため、使うビルドに対応したモデルを選んでください。

冒頭の画面では、中央に開始画像、右側にプロンプト、下のタイムラインに生成結果を表示しています。 [プロンプト全文](examples/first-shot.txt)

### 生成速度の目安

- **同梱の作例を約46秒で生成。** RTX 5060 Ti 16 GBでFL2VA NVFP4＋Pika 6ステップを使用し、384 × 504、5.17秒の音声付きMP4を45.81秒で保存しました。 [測定データ](examples/first-shot-measurements.json)
- **Tela本家のComfyUI比較。** RTX 4090で736 × 1024、約3秒の音声付きI2Vを、Denseで常駐後に5回ずつ計測。平均はComfyUI 0.45 INT8が26.64秒、Tela INT8が20.78秒（約1.28倍の速度）。Tela W4A8は23.28秒・15.1 GiB、ComfyUI INT8は23.3 GiBでした。 [Sfumatoの公開ベンチマーク](https://github.com/sfumato-ai/tela#:~:text=Across%205%20warm%20Dense%20runs)
- **ComfyUI上のX2-Stream比較。** RTX 5060 Ti 16 GBで実写風の同じ素材を使用。480 × 768から960 × 1536に倍化した5.17秒の動画は、Denseで44.81秒、Sparkで33.02秒でした。 [測定データ](examples/first-shot-measurements.json)

### Windowsへの導入

#### 1. StudioとNode.jsを入れる

[リリース](https://github.com/ukr8b3g-cmyk/Tela-Studio/releases)から `Tela-Studio-v0.1.0-beta.1-win-x64.zip` を取得し、`D:\Apps\Tela-Studio` など書き込み可能なフォルダーに解凍します。[Node.jsのWindows x64向けLTS](https://nodejs.org/en/download)から22.12以降を入れ、インストーラーのPATH追加を有効にします。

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

`engine\bin\tela.exe` になるように解凍し、DLLと `assets` の配置を保ちます。別のBlackwell向けビルドは `engine\nvfp4\bin\tela.exe` に置けます。対応ビルド1本で使うときはモデル欄からテキストエンコーダーを指定するか、`TELA_NVFP4_BIN` をその実行ファイルに設定します。

```powershell
# Studioフォルダーから実行
Test-Path .\engine\bin\tela.exe
New-Item -ItemType Directory -Force .\models | Out-Null
.\engine\bin\tela.exe doctor --models .\models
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

**piFlow X2-Stream。** ComfyUI側にFL2VA INT8を置き、[`pi_h3_2step_adapter`](https://huggingface.co/Lakonik/pi-H3/blob/main/pi_h3_2step_adapter/diffusion_pytorch_model.safetensors) を `models/loras/pi_h3_2step_adapter.safetensors` として保存します。NVFP4-AWQテキストエンコーダー、開始画像を処理する通常のINT8動画VAE、音声を作るときはFP32音声VAEを使います。縦横半分で2ステップ生成し、最終出力は `models/vae/h3_x2_stream/MiniMax-H3-X2-Detail-v1-decoder-int8-convrot.safetensors` で縦横2倍にします。変換済みデコーダーは再利用でき、未準備なら公式手順で `MiniMax-H3-X2-Detail-v1.safetensors` から作れます。 [X2の導入とモデル一覧](https://github.com/sepiablue-ai/ComfyUI-H3-piFlow-X2-Stream#2-place-the-models)

**pi-H3 DWD 1.5。** 追加のComfyUI環境で使う実験向けの4ステップ経路です。Studioのプリセットは [`PRISM_DMAD_PDMD_int8.safetensors`](https://huggingface.co/OliviaRossi/Minimax-h3_Singularity-x-10Eros-Max_PRISM/blob/main/PRISM_DMAD_PDMD_int8.safetensors) + [`pi_h3_1_5_4step_dwd_adapter_int8_convrot.safetensors`](https://huggingface.co/Lakonik/pi-H3/blob/main/pi_h3_1_5_4step_dwd_adapter_int8_convrot.safetensors) を指定します。テキストエンコーダーと開始画像用の動画VAEを使います。映像はDWDでデコードし、音声を生成する場合は音声VAEを使います。 [DWDのモデルと導入手順](https://github.com/Lakonik/ComfyUI-piFlow/blob/main/docs/piH3.md)

ComfyUI経路では、起動前に `TELA_COMFY_ROOT` をComfyUIフォルダー、`TELA_COMFY_PYTHON` をPython実行ファイルに設定します。別のパッケージフォルダーを使う場合は `TELA_COMFY_SITE` も設定します。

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

### 作例と測定データ

- [開始画像](examples/first-shot.webp)・[プロンプト](examples/first-shot.txt)・[生成動画](examples/first-shot.mp4)
- [生成時間・ピークVRAM・実行構成（JSON）](examples/first-shot-measurements.json)

## Credits

- [Sfumato Tela](https://github.com/sfumato-ai/tela) powers native generation.
- [ComfyUI H3 Continuum EZ](https://github.com/ukr8b3g-cmyk/ComfyUI-H3-Continuum-EZ) contributed interface code and styling. [MIT notice](studio/EZ-LICENSE.txt)
- The optional X2 workflow uses [ComfyUI H3 piFlow X2-Stream](https://github.com/sepiablue-ai/ComfyUI-H3-piFlow-X2-Stream).

