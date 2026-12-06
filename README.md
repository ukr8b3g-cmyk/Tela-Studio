[日本語](#日本語)

# Tela Studio · Experimental

![Tela Studio showing the cafe start image, editable prompt, five-second target, and generated clip on the timeline](docs/screenshots/studio-overview.jpg)

**v0.1.0-beta.1**

Tela Studio is a local Windows interface for generating MiniMax H3 videos with [Tela](https://github.com/sfumato-ai/tela). Import media, edit shots on a timeline, and inspect the models and settings used for each result. The first project includes an opening image and an editable prompt for a five-second clip.

In the screenshot, the center preview shows the included start image, the Shot Editor on the right shows the [sample prompt](examples/first-shot.txt), and the timeline shows the generated clip.

This is an experimental pre-release. Tela is actively developed, and later engine builds may change model support and output. Use the engine and text encoder together as described below.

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

### Pick one FL2VA checkpoint for the first clip

| GPU | First clip and first/last frames | Reference images or guide video | Download |
|---|---|---|---|
| RTX 30 / 40 | `minimax-h3-fl2va-int4.safetensors` | `minimax-h3-ref2va-int4.safetensors` | [Sfumato INT4 / W4A8](https://huggingface.co/sfumato-ai/MiniMax-H3-INT4) · about 11.8 GB each |
| RTX 50 / Blackwell | `minimax-h3-fl2va-nvfp4.safetensors` | `minimax-h3-ref2va-nvfp4.safetensors` | [Sfumato NVFP4](https://huggingface.co/sfumato-ai/MiniMax-H3-NVFP4) · about 12.8 GB each |

Download the selected file from `dit/` and put it in `models/diffusion_models/`. Add Ref2VA only when you need reference media. The sizes in the table are checkpoint sizes on disk. Text encoder, LoRA and VAEs are separate downloads.

**Manual checkpoint selection.** The preset's GPU detection chooses a starting point. You can still select any checkpoint in **Models & LoRA**, including an NVFP4 file on RTX 40. Sfumato's native Tela NVFP4 checkpoints require Blackwell. On another GPU, use a build that explicitly supports the selected checkpoint and card. To point Studio to an alternate build, set `TELA_BIN` to the full path of its executable before launching. [Sfumato NVFP4 compatibility](https://huggingface.co/sfumato-ai/MiniMax-H3-NVFP4)

### Add one text encoder, both VAEs, and the matching LoRA

| Folder under `models` | File | Use |
|---|---|---|
| `text_encoders` | [`qwen3vl_32b_minimax_h3_int4.safetensors`](https://huggingface.co/sfumato-ai/MiniMax-H3-INT4/blob/main/text_encoders/qwen3vl_32b_minimax_h3_int4.safetensors) | Compact option for RTX 30/40. Requires a Tela build with `text=w4a8`. |
| `text_encoders` | [`qwen3vl_32b_minimax_h3_nvfp4_awq.safetensors`](https://huggingface.co/Comfy-Org/MiniMax-H3/blob/main/text_encoders/qwen3vl_32b_minimax_h3_nvfp4_awq.safetensors) | RTX 50 option used in the demo. Requires a Tela build with `text=nvfp4a8`. |
| `text_encoders` | [`qwen3vl_32b_minimax_h3_int8_convrot.safetensors`](https://huggingface.co/Comfy-Org/MiniMax-H3/blob/main/text_encoders/qwen3vl_32b_minimax_h3_int8_convrot.safetensors) | Compatibility option documented for Tela v0.4.11. |
| `vae` | [`minimax_h3_video_vae_int8_convrot.safetensors`](https://huggingface.co/Comfy-Org/MiniMax-H3/blob/main/vae/minimax_h3_video_vae_int8_convrot.safetensors) | Video encoder and INT8 decoder in one file. |
| `vae` | [`minimax_h3_audio_vae_fp32.safetensors`](https://huggingface.co/Comfy-Org/MiniMax-H3/blob/main/vae/minimax_h3_audio_vae_fp32.safetensors) | Audio for the first clip. |
| `loras` | [`pika_h3_flex_fl2va_comfy_bf16.safetensors`](https://huggingface.co/Pika-Labs/Pika-H3-Flex/blob/main/comfy/loras/pika_h3_flex_fl2va_comfy_bf16.safetensors) | **FL2VA · Pika 6 Steps**, first clip. |
| `loras` | [`pika_h3_flex_ref2va_v1_bf16.safetensors`](https://huggingface.co/Comfy-Org/MiniMax-H3/blob/main/loras/pika_h3_flex_ref2va_v1_bf16.safetensors) | **Ref2VA · Pika 6 Steps**, when using reference media. |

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

![Cafe example opening image](examples/first-shot.webp)

The preset uses LCM, six steps, CFG 1, LoRA strength 1 in Branch mode, and video/audio shift 12/3. The example uses seed 42, source aspect ratio, a **384 × 504** MP4 and 124 frames at 24 fps (**5.17 s**) with generated audio. Output dimensions, length, prompt and seed are editable. Choose **File → New Project** for a blank shot.

**Target Seconds** starts at 5. The menu offers 5, 10 and 15 seconds. Type any supported duration directly, including values outside the menu. Studio aligns the actual duration to Tela's frame grid and shows it below the field.

Use **Ref2VA · Pika 6 Steps** when you need reference images or a guide video. **piFlow X2-Stream** is optional and uses a separately configured ComfyUI environment. For that workflow, set `TELA_COMFY_ROOT` to the ComfyUI folder and `TELA_COMFY_PYTHON` to its Python executable. Set `TELA_COMFY_SITE` when using a separate package directory. Follow the [X2-Stream setup instructions](https://github.com/sepiablue-ai/ComfyUI-H3-piFlow-X2-Stream) for nodes and weights.

## Example files and measurements

- [Starting image](examples/first-shot.webp) and [prompt](examples/first-shot.txt)
- [Generated video](examples/first-shot.mp4) and [measurement data](examples/first-shot-measurements.json)

## 日本語

**Tela Studio v0.1.0-beta.1 · 実験版**

Telaを使ってMiniMax H3の動画を作るWindows向けローカルUIです。素材の配置、ショット編集、タイムライン、プレビュー、生成履歴をブラウザーで操作できます。初回起動時は約5秒の作例を読み込みます。Tela本体は開発中のため、エンジンのビルドに対応したモデルとテキストエンコーダーを選んでください。

冒頭の画面では、中央に作例の開始画像、右側に編集できるプロンプト、下のタイムラインに生成済み動画が表示されています。 [作例のプロンプト全文](examples/first-shot.txt)

### インストール

1. [リリース](https://github.com/ukr8b3g-cmyk/Tela-Studio/releases)から `Tela-Studio-v0.1.0-beta.1-win-x64.zip` を取得し、書き込み可能なフォルダーに解凍します。[Node.jsのWindows x64向けLTS](https://nodejs.org/en/download)をインストールします。Node.jsは22.12以降を使用します。
2. [FFmpegのWindows版](https://ffmpeg.org/download.html#build-windows)を解凍します。Studio専用なら `tools\ffmpeg\bin` に `ffmpeg.exe` と `ffprobe.exe` を付属DLLと一緒に置きます。Windows全体で使うには、スタートメニューで **アカウントの環境変数を編集** を開き、**ユーザー環境変数 → Path → 編集 → 新規** から両方の実行ファイルがある `bin` フォルダーを追加します。既存の項目は残し、確定後に新しいPowerShellを開いて `node --version`、`ffmpeg -version`、`ffprobe -version` を実行します。 [Windowsの環境変数](https://learn.microsoft.com/ja-jp/powershell/module/microsoft.powershell.core/about/about_environment_variables)
3. CUDA 12.8以降に対応するNVIDIAドライバーを用意し、[Tela公式リリース](https://github.com/sfumato-ai/tela/releases)からWindows x64向けZIPを取得します。`engine\bin\tela.exe` になるように解凍し、DLLや `assets` の構成も保ちます。Blackwell対応ビルドを分ける場合は `engine\nvfp4\bin\tela.exe` に配置します。モデル配置の基準は [Tela v0.4.11のCLIガイド](https://github.com/sfumato-ai/tela/blob/v0.4.11/docs/cli.md#model-directory--weights) を参照してください。

### モデルを順に揃える

1. **生成モデル**。RTX 30・40では **INT4 / W4A8（約11.8 GB）**、RTX 50では **NVFP4（約12.8 GB）** が推奨です。最初はFL2VAの1ファイルを `models/diffusion_models/` に入れます。Ref2VAは参照画像やガイド動画を使う段階で追加できます。 [チェックポイントのファイル名と配布先](#pick-one-fl2va-checkpoint-for-the-first-clip)
2. **テキストエンコーダー**。`models/text_encoders/` に入れます。RTX 50の作例は対応ビルドでNVFP4-AWQを使用。RTX 30・40で小さいINT4エンコーダーを使う場合は `text=w4a8` 対応ビルドを選びます。v0.4.11の対応構成は公式ガイドに掲載されています。 [エンコーダーの一覧](#add-one-text-encoder-both-vaes-and-the-matching-lora)
3. **動画VAEと音声VAE**。`models/vae/` に `minimax_h3_video_vae_int8_convrot.safetensors` と `minimax_h3_audio_vae_fp32.safetensors` を入れます。動画VAEの1ファイルでエンコードとデコードを行えます。 [VAEの配布先](https://huggingface.co/Comfy-Org/MiniMax-H3/tree/main/vae)
4. **LoRA**。FL2VAには `pika_h3_flex_fl2va_comfy_bf16.safetensors` を `models/loras/` に入れます。Ref2VAには対応する `pika_h3_flex_ref2va_v1_bf16.safetensors` を使います。 [LoRAの配布先](#add-one-text-encoder-both-vaes-and-the-matching-lora)

RTX 40でもNVFP4はモデル欄から手動で選べます。Sfumatoの公式Tela向けNVFP4チェックポイントはBlackwell用です。別のGPUで試す場合は、その重みとGPUに対応したエンジンの実行ファイルを `TELA_BIN` で指定してください。 [NVFP4の対応GPU](https://huggingface.co/sfumato-ai/MiniMax-H3-NVFP4)

右側の **モデル・LoRA** を開くと、使用モデル、LoRA、テキストエンコーダー、各VAEの選択欄が並びます。既存のモデル棚は **モデルフォルダー → 変更…** で指定します。ファイルを個別に使う場合は各欄の **参照…** を、起動後にフォルダーへ追加した場合は **再読み込み** を使います。

動画VAEはエンコード用とデコード用を別々に選べます。**自動**では生成時にTelaがファイルを選びます。実際に記録されたファイル名は、同じ欄の下にある **前回の実行ファイル** で確認できます。 [モデル設定のスクリーンショット](#choose-models-in-studio)

### 初回の作例を生成

`Start Tela Studio.cmd` を開きます。開始画像、[書き直したプロンプト](examples/first-shot.txt)、目標5秒が入った状態で表示されます。必要に応じて **FL2VA · Pika 6ステップ** を適用し、モデル欄でLoRA・エンコーダー・VAEを確認して **選択ショットを生成** を押します。

プリセットはGPU判定に応じてINT4またはNVFP4を選びます。モデルと対応LoRAは適用後も変更できます。生成結果はプレビューと履歴に表示され、**履歴 → 詳細** で実行設定や使ったファイルを確認できます。MP4は `outputs` に保存されます。追加の保存先は **設定 → 保存・進捗** から選べます。

作例は素材比率を使った384 × 504、5.17秒、音声付きです。シード42、LCM、6ステップ、LoRA強度1のBranchで生成します。画像・プロンプト・設定は編集できます。空の状態から始める場合は **ファイル → 新規プロジェクト** を選びます。

**目標秒数**の初期値は5秒で、候補は5・10・15秒です。候補にない秒数も直接入力できます。Telaが処理できるフレーム数に合わせた実際の長さは、入力欄の下に表示されます。

### 作例と測定データ

- [開始画像](examples/first-shot.webp)・[プロンプト](examples/first-shot.txt)・[生成動画](examples/first-shot.mp4)
- [生成時間・ピークVRAM・実行構成（JSON）](examples/first-shot-measurements.json)

## Credits

- [Sfumato Tela](https://github.com/sfumato-ai/tela) powers native generation.
- [ComfyUI H3 Continuum EZ](https://github.com/ukr8b3g-cmyk/ComfyUI-H3-Continuum-EZ) contributed interface code and styling. [MIT notice](studio/EZ-LICENSE.txt)
- The optional X2 workflow uses [ComfyUI H3 piFlow X2-Stream](https://github.com/sepiablue-ai/ComfyUI-H3-piFlow-X2-Stream).

