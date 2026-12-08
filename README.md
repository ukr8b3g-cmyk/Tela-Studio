# Tela Studio · Experimental

[日本語](#日本語) · [Download v0.1.0-beta.6 for Windows x64](https://github.com/ukr8b3g-cmyk/Tela-Studio/releases/tag/v0.1.0-beta.6)

Tela Studio is a local editor for generating MiniMax H3 video with sound. It runs the [Tela engine](https://github.com/sfumato-ai/tela) directly. ComfyUI is unnecessary for this workflow.

<img src="docs/screenshots/studio-overview.jpg" width="760" alt="Tela Studio with a starting image and prompt">

## CodecOPSD and speech audio

### Set up CodecOPSD

1. Add a guide video and a reference image as **References**. Select a Ref2VA checkpoint. In **Generation Settings → Reference Tokens**, choose **CodecOPSD**.
2. On first use, Studio offers to download missing components. Check the sizes and destinations, then select **Download**. The add-on is a Windows x64 experimental build of Tela v0.5.8 for **RTX 50 (sm_120)**. It uses the CUDA 12.8 libraries from the standard Tela v0.5.8 installation. The optional **2.62 GB** reference LoRA goes in `loras/` under the shot’s model folder.
3. Studio selects the CodecOPSD runtime after setup. An existing compatible reference LoRA can be selected under **Reference LoRA**. A single copy of `codecopsd_minimax_h3_ref2va.safetensors` in the library can be selected automatically. Keep the usual Ref2VA Pika LoRA for the six-step workflow. The setup button reopens the download review at any time.

CodecOPSD reduces the reference tokens Tela processes. In our test with one photo and one guide video, the guide went from **9,324 to 2,286 tokens**. On the RTX 5060 Ti 16 GB system below, three warm runs averaged **113.31 → 85.37 seconds** from generation start to MP4 save. **History** records the selected LoRA and observed token counts. [CodecOPSD project](https://github.com/Kiteretsu77/CodecOPSD) · [Reference LoRA](https://huggingface.co/HikariDawn/CodecOPSD-H3-Ref2VA) · [Engine and corresponding source](https://github.com/ukr8b3g-cmyk/Tela-Studio/releases/tag/v0.1.0-beta.6)

### Clarify generated speech

Under **Generation Settings → Audio**, choose **Generated Audio (Speech)** to start with **Clarify Speech** enabled. The checkbox remains editable and is saved with the shot. **Generated Audio (Standard)** starts with it off. The filter adjusts the generated soundtrack during export.

**Listen before → after.** The two clips use the same Ref2VA checkpoint, Pika LCM six-step settings, prompt, seed `42`, and a silent guide video. Both are 676 × 888 at 24 fps, 5.17 seconds. The comparison is level-matched to about −23 LUFS. Energy in the 2–4 kHz band went from **2.13% to 6.84%** in this clip. [Play the level-matched comparison](https://cdn.jsdelivr.net/gh/ukr8b3g-cmyk/Tela-Studio@v0.1.0-beta.6/docs/benchmarks/codecopsd-speech/listen-before-after.mp3) · [Lossless audio and videos](https://github.com/ukr8b3g-cmyk/Tela-Studio/releases/tag/v0.1.0-beta.6#speech-comparison)

## Starting-image benchmark (0.6 MP)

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

1. In a new video shot, put the example photo in **Start Image**, leave **Add Reference** and **End Image** empty, and paste the benchmark prompt linked above. Use the **Start Image** slot for both FL2VA and Ref2VA.
2. Select either INT8 ConvRot checkpoint and its matching Pika H3 Flex LoRA under **Models & LoRA**. Set the LoRA to strength **1** and **branch**. Use the shared text encoder and VAEs listed above.
3. Under **Generation Settings**, set **LCM**, **Pika H3 Flex (6 Steps)**, **CFG 1**, seed **1428771543**, and **Generated Audio (Standard)**. Enable Spark and leave Attention Precision and the VRAM budget on Auto. Set **Aspect Ratio** to **Match Media** and **Megapixels** to **0.6**.
4. For each model, set **Target Seconds** and **Smooth Segment Joins** to **5 / Off**, **15 / Off**, and **15 / On** in turn. For comparable cold-start times, fully close and relaunch Studio before generating each clip, using **Keep Models Loaded (tela serve)**. Click **Generate Selected Shot**. The saved durations are **5.17 s** and **15.08 s** at 24 fps.

## 1. Start and set up

1. Extract `Tela-Studio-v0.1.0-beta.6-win-x64.zip` into a writable folder and run `Start Tela Studio.cmd`. The browser opens with a starting image and prompt. The launcher reuses a compatible Node.js or installs it into the app folder.
2. Open **Settings → Runtime setup**. Install **Tela v0.5.8** and run **Set up video tools** if FFmpeg or FFprobe is missing. If Visual C++ x64 is missing, the same panel opens the official Microsoft installer.
3. The default is **Keep models loaded (tela serve)**. **Settings → Execution Mode** also offers a separate process per shot. The **Release** button frees the loaded models.

Use Windows x64 and an NVIDIA driver compatible with the CUDA 12.8 build. The official Tela archive includes the tokenizer and loads it automatically. [Tela v0.5.8](https://github.com/sfumato-ai/tela/releases/tag/v0.5.8)

## 2. Prepare the model files

Setup installs the runtime and video tools. Download the large model files yourself. Choose one of the two checkpoints below. **Ref2VA** is used in the verified first-shot example. Use **FL2VA** when working with start and end images. Place the files under `models/` in the unpacked app folder, or choose your existing library in **Models & LoRA → Model Folder**. Open the distributor’s file list and match the exact filename in the table. [Comfy-Org checkpoint file list](https://huggingface.co/Comfy-Org/MiniMax-H3/tree/main/diffusion_models)

| File | Subfolder | Purpose |
| --- | --- | --- |
| `minimax_h3_ref2va_pruned_int8_convrot.safetensors` · 20.97 GB | `diffusion_models/` | Comfy-Org Ref2VA INT8 ConvRot. Verified first-shot configuration. |
| `minimax_h3_fl2va_pruned_int8_convrot.safetensors` · 20.97 GB | `diffusion_models/` | Comfy-Org FL2VA INT8 ConvRot. Start and end images. |
| [qwen3vl_32b_minimax_h3_int4.safetensors](https://huggingface.co/sfumato-ai/MiniMax-H3-INT4/blob/main/text_encoders/qwen3vl_32b_minimax_h3_int4.safetensors) · 14.73 GB | `text_encoders/` | Text encoder for RTX 30, 40 and 50 series. RTX 50 can also use the [NVFP4 encoder](https://huggingface.co/Comfy-Org/MiniMax-H3/blob/main/text_encoders/qwen3vl_32b_minimax_h3_nvfp4_awq.safetensors) (15.69 GB). |
| [minimax_h3_video_vae_int8_convrot.safetensors](https://huggingface.co/Comfy-Org/MiniMax-H3/blob/main/vae/minimax_h3_video_vae_int8_convrot.safetensors) · 2.81 GB | `vae/` | One file handles video encoding and decoding. |
| [minimax_h3_audio_vae_fp32.safetensors](https://huggingface.co/Comfy-Org/MiniMax-H3/blob/main/vae/minimax_h3_audio_vae_fp32.safetensors) · 605 MB | `vae/` | Required for the example with sound. It decodes the soundtrack. |
| [pika_h3_flex_ref2va_v1_bf16.safetensors](https://huggingface.co/Comfy-Org/MiniMax-H3/blob/main/loras/pika_h3_flex_ref2va_v1_bf16.safetensors) · 1.96 GB | `loras/` | Pika H3 Flex LoRA for Ref2VA. |
| [pika_h3_flex_fl2va_comfy_bf16.safetensors](https://huggingface.co/Pika-Labs/Pika-H3-Flex/blob/main/comfy/loras/pika_h3_flex_fl2va_comfy_bf16.safetensors) · 1.96 GB | `loras/` | Pika H3 Flex LoRA for FL2VA. |

If you already have a compatible file, use **Browse** to select it or place a symbolic link in the subfolder shown in the table. Its target must point to the existing model file. Install both Pika LoRAs from **Runtime setup → Download LoRAs** (about 3.92 GB total), then select the one that matches the checkpoint. The text encoder, video VAE and audio VAE can be shared.

## 3. Generate the first clip

1. Keep the example starting image and prompt. Under **Models & LoRA**, select Ref2VA INT8 ConvRot, its Pika LoRA at strength **1** using **branch**, the text encoder, the Video VAE and the Audio VAE.
2. For a new video shot, **Generation Settings** opens with **LCM**, **Pika H3 Flex (6 Steps)**, **CFG 1**, **seed −1** (random) and automatic Attention precision, Spark enabled and automatic VRAM budget. To enter a different number of steps, choose **Calculate from Steps and Shift** in **Scheduler**. The sampler and LoRA are separate controls.
3. The first shot targets **5 seconds** at **0.6 MP** and follows the starting image’s aspect ratio. Click **Generate Selected Shot**. The MP4 goes to `outputs/` by default. **History** shows recording time, settings and **Regenerate**. If you remove an MP4, its settings stay accessible under **Output File Missing**.

For long videos, **Smooth Segment Joins** blends overlapping generation segments to reduce abrupt changes in motion and audio. See the checkbox’s hover help.

### Verified configuration

Ref2VA INT8 ConvRot and the Ref2VA Pika LoRA completed an audio/video render on Windows with **Tela v0.5.8** and an **RTX 5060 Ti 16 GB**. The LCM run used six Pika steps, Shift 12/3, the NVFP4 text encoder, Video VAE INT8 ConvRot and the FP32 Audio VAE. The saved MP4 was **676 × 888, 124 frames at 24 fps, 5.17 seconds, with 32 kHz stereo AAC**. The local Video VAE weighed 3.17 GB. The table links to the 2.81 GB build distributed by Comfy-Org. The generated audio was checked in the saved clip.

[Example prompt](examples/first-shot.txt) · [Tela model and sampler documentation](https://github.com/sfumato-ai/tela/blob/v0.5.8/docs/cli.md)

---

## 日本語

Tela Studioは、MiniMax H3で音声付き動画を作るローカル編集アプリです。[Tela](https://github.com/sfumato-ai/tela)で直接生成します。この手順にComfyUIは不要です。

### CodecOPSDと発話向け音声

#### CodecOPSDを使う

1. **参照素材**にガイド動画と参照画像を追加し、Ref2VAチェックポイントを選びます。**生成設定 → 参照トークン**で **CodecOPSD** を選びます。
2. 初回は、足りないファイルのダウンロード確認が表示されます。容量と保存先を見て、**ダウンロード**を押します。専用エンジンは **RTX 50（sm_120）向け**のWindows x64実験ビルドです。通常版Tela v0.5.8のCUDA 12.8ライブラリを再利用します。専用の参照LoRA（**2.62 GB**）は、ショットのモデルフォルダー内の `loras/` に保存します。
3. セットアップ後はCodecOPSD版に切り替わります。手元に互換LoRAがあれば **参照LoRA** で指定できます。ライブラリ内に `codecopsd_minimax_h3_ref2va.safetensors` が1本あれば自動で選ばれます。Pika 6ステップで生成する場合は通常のRef2VA用Pika LoRAも使います。確認画面は **セットアップ…** から開き直せます。

CodecOPSDは、Telaが処理する参照トークンを減らします。写真1枚とガイド動画1本で、ガイド動画のトークンは **9,324 → 2,286** に減りました。下記のRTX 5060 Ti 16 GB環境で、常駐後3本の平均は生成開始からMP4保存まで **113.31 → 85.37秒** でした。**履歴**で使用したLoRAと実行時のトークン数を確認できます。[CodecOPSDの実装](https://github.com/Kiteretsu77/CodecOPSD) · [専用LoRA](https://huggingface.co/HikariDawn/CodecOPSD-H3-Ref2VA) · [エンジンと対応ソース](https://github.com/ukr8b3g-cmyk/Tela-Studio/releases/tag/v0.1.0-beta.6)

#### 生成した声を明瞭にする

**生成設定 → 音声**で **生成音声（発話向け）**を選ぶと、**声を明瞭にする** がオンになります。チェックは手動で変更でき、ショットごとに保存されます。**生成音声（標準）**はオフで始まります。補正は出力を保存するときに生成音声にかかります。

**試聴は補正前 → 補正後の順です。** 同じRef2VAモデル、LCM＋Pika 6ステップ、プロンプト、seed `42`、無音のガイド動画で、676 × 888・24 fps・5.17秒を生成しました。試聴音量は約−23 LUFSに揃えています。この作例では声の輪郭に関わる2〜4 kHzの比率が **2.13% → 6.84%** に増えました。[同じ音量で聴き比べる](https://cdn.jsdelivr.net/gh/ukr8b3g-cmyk/Tela-Studio@v0.1.0-beta.6/docs/benchmarks/codecopsd-speech/listen-before-after.mp3) · [WAVと動画](https://github.com/ukr8b3g-cmyk/Tela-Studio/releases/tag/v0.1.0-beta.6#speech-comparison)

### 開始画像からの生成比較（0.6 MP）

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

1. 新しい動画ショットの **開始画像** に作例の写真を置き、**参照素材を追加** と **終了画像** の枠は空欄にします。上のリンクからプロンプトを貼り付けます。FL2VAでもRef2VAでも、写真を置く枠は同じです。
2. **モデル・LoRA** でどちらかのINT8 ConvRotチェックポイントと、対応するPika H3 Flex LoRAを選びます。LoRAは強度 **1**、適用方式 **branch**。テキストエンコーダーとVAEは上記の共通構成を使います。
3. **生成設定** で **LCM**、**Pika H3 Flex（6ステップ）**、**CFG 1**、シード **1428771543**、**生成音声** を選びます。Sparkをオンにし、Attention精度とVRAM予算は自動にします。**縦横比** は **素材の比率**、**画素数（MP）** は **0.6** に設定します。
4. 各モデルで **目標秒数** と **区間の継ぎ目補正** を **5秒・オフ**、**15秒・オフ**、**15秒・オン** に設定します。初回起動の時間をそろえて測る場合は、各試行の前にStudioを完全に終了して起動し直し、**モデルを常駐（tela serve）** で **選択ショットを生成** を押します。24 fpsでの保存尺は **5.17秒** と **15.08秒** です。

### 1. 起動と自動セットアップ

1. [Windows x64用のZIP](https://github.com/ukr8b3g-cmyk/Tela-Studio/releases/tag/v0.1.0-beta.6)を、書き込み可能なフォルダーに解凍します。`Start Tela Studio.cmd` を開くと、開始画像とプロンプト入りの作例がブラウザーに開きます。Node.jsは対応版があれば再利用し、なければアプリ内に導入します。
2. **設定 → 実行環境のセットアップ** で **Tela v0.5.8** を導入します。FFmpegまたはFFprobeが未検出なら **動画ツールをセットアップ** を押します。Visual C++ x64が未導入の場合は、同じ画面からMicrosoftの公式インストーラーを開けます。
3. 生成方式の初期値は **モデルを常駐（tela serve）** です。**設定 → 生成方式** でショットごとの起動にも切り替えられます。上部の **解放** で常駐モデルを解放できます。

Windows x64とCUDA 12.8版に対応したNVIDIAドライバーを使います。トークナイザーは公式Telaに同梱され、自動で読み込まれます。 [Tela v0.5.8](https://github.com/sfumato-ai/tela/releases/tag/v0.5.8)

### 2. モデルファイルの準備

自動セットアップの対象は実行環境と動画ツールです。大容量のモデルは手動で用意します。チェックポイントは次の2本から1本を選びます。作例で動作を確認したのは **Ref2VA** です。開始画像と終了画像を使う場合は **FL2VA** を選べます。解凍先の `models/` の下に置くか、**モデル・LoRA → モデルフォルダー** で普段使っているフォルダーを指定します。配布元の一覧では表と同じファイル名を探してください。 [Comfy-Orgのチェックポイント一覧](https://huggingface.co/Comfy-Org/MiniMax-H3/tree/main/diffusion_models)

| ファイル | 配置先 | 用途 |
| --- | --- | --- |
| `minimax_h3_ref2va_pruned_int8_convrot.safetensors` · 20.97 GB | `diffusion_models/` | Comfy-Org Ref2VA INT8 ConvRot。作例で動作確認済み。 |
| `minimax_h3_fl2va_pruned_int8_convrot.safetensors` · 20.97 GB | `diffusion_models/` | Comfy-Org FL2VA INT8 ConvRot。開始・終了画像向け。 |
| [qwen3vl_32b_minimax_h3_int4.safetensors](https://huggingface.co/sfumato-ai/MiniMax-H3-INT4/blob/main/text_encoders/qwen3vl_32b_minimax_h3_int4.safetensors) · 14.73 GB | `text_encoders/` | RTX 30／40／50向けテキストエンコーダー。RTX 50では [NVFP4版](https://huggingface.co/Comfy-Org/MiniMax-H3/blob/main/text_encoders/qwen3vl_32b_minimax_h3_nvfp4_awq.safetensors)（15.69 GB）も使えます。 |
| [minimax_h3_video_vae_int8_convrot.safetensors](https://huggingface.co/Comfy-Org/MiniMax-H3/blob/main/vae/minimax_h3_video_vae_int8_convrot.safetensors) · 2.81 GB | `vae/` | 動画VAE。映像のエンコードとデコードを1本で行います。 |
| [minimax_h3_audio_vae_fp32.safetensors](https://huggingface.co/Comfy-Org/MiniMax-H3/blob/main/vae/minimax_h3_audio_vae_fp32.safetensors) · 605 MB | `vae/` | 音声VAE。音を出力するファイルで、音声付き作例に必須です。 |
| [pika_h3_flex_ref2va_v1_bf16.safetensors](https://huggingface.co/Comfy-Org/MiniMax-H3/blob/main/loras/pika_h3_flex_ref2va_v1_bf16.safetensors) · 1.96 GB | `loras/` | Ref2VA用Pika H3 Flex LoRA。 |
| [pika_h3_flex_fl2va_comfy_bf16.safetensors](https://huggingface.co/Pika-Labs/Pika-H3-Flex/blob/main/comfy/loras/pika_h3_flex_fl2va_comfy_bf16.safetensors) · 1.96 GB | `loras/` | FL2VA用Pika H3 Flex LoRA。 |

手元に同じファイルや互換モデルがある場合は、各欄の **参照…** で直接指定するか、表の配置先にファイルへのシンボリックリンクを作成します。**実行環境のセットアップ → LoRAを取得** でPika LoRAを2本入れます（合計約3.92 GB）。生成時はチェックポイントに対応する1本を選びます。テキストエンコーダー、動画VAE、音声VAEは共用できます。

### 3. 最初の動画を生成

1. 作例の開始画像とプロンプトを使います。**モデル・LoRA** でRef2VA INT8 ConvRot、対応するPika LoRA（強度 **1**、**branch**）、テキストエンコーダー、動画VAE、音声VAEを選びます。
2. 新規動画ショットの **生成設定** は **LCM**、**Pika H3 Flex（6ステップ）**、**CFG 1**、**シード −1**（ランダム）、Attention精度とVRAM予算は自動、Sparkはオンです。ステップ数を変えるには、**スケジューラー → ステップ数・Shiftから計算** を選びます。サンプラーとLoRAはそれぞれ選択できます。
3. 初回作例は **5秒・0.6 MP** で、開始画像の縦横比に合わせます。**選択ショットを生成** を押すと、初期設定では `outputs/` にMP4が保存されます。**履歴** から生成時間、使用設定、**再生成** を確認できます。MP4を消した場合は **出力ファイルなし** から設定を確認できます。

長尺動画で分割生成する場合は、**区間の継ぎ目補正** で前後の映像と音声をなじませます。詳しくはチェック欄にマウスを重ねると表示されます。

#### 動作確認した構成

Windowsと **RTX 5060 Ti 16 GB** で、**Tela v0.5.8**、Ref2VA INT8 ConvRot、Ref2VA用Pika LoRAの生成と保存を確認しました。LCMの6ステップ、Shift 12/3、NVFP4テキストエンコーダー、INT8 ConvRot動画VAE、FP32音声VAEを使用。出力は **676 × 888、24 fps・124フレーム、5.17秒、32 kHzステレオAAC** でした。検証時の動画VAEは3.17 GBで、表のリンクはComfy-Org配布の2.81 GB版です。保存した動画で生成音声を確認しました。

[作例プロンプト](examples/first-shot.txt) · [Telaのモデル・サンプラー仕様](https://github.com/sfumato-ai/tela/blob/v0.5.8/docs/cli.md)
