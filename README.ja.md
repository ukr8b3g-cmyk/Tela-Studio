# Tela Studio · 実験版

[English](README.md) · [Windows x64版 v0.1.0-beta.16](https://github.com/ukr8b3g-cmyk/Tela-Studio/releases/tag/v0.1.0-beta.16)

Tela Studioは、[Tela](https://github.com/sfumato-ai/tela)を使ってMiniMax H3の音声付き動画を自分のPCで作るWindowsアプリです。ComfyUIは不要です。

<img src="docs/screenshots/studio-overview-ja.png" width="760" alt="開始画像、プロンプト、タイムラインを表示したTela Studioの全体画面">

**beta.16** では、前のショットの最終フレームを次の開始画像に使って[連続生成](#連続生成)できます。生成中は中央で映像を確認でき、完成後は[履歴から動画を延長したり、音声だけを作り直したり](#動画延長と音声再生成)できます。

**計測例（beta.14）**　RTX 5060 Ti 16 GBでモデルを常駐させ、入力キャッシュを無効にして[5.17秒の動画を3本](#常駐後の3回平均)生成したところ、保存まで **平均34.97秒** でした。

[セットアップ](#1-起動と自動セットアップ) · [AI文作成](#lm-studioでプロンプトを作る) · [秋の橋の作例と計測](#秋の橋の作例と計測結果) · [プリセットとダウンロード](#5-生成プリセットとダウンロード) · [履歴と比較](#7-履歴部分再生成動画比較) · [計測結果](#4つの生成プリセットのgpu計測)

## 1. 起動と自動セットアップ

1. [`Tela-Studio-v0.1.0-beta.16-win-x64.zip`](https://github.com/ukr8b3g-cmyk/Tela-Studio/releases/download/v0.1.0-beta.16/Tela-Studio-v0.1.0-beta.16-win-x64.zip)を、書き込み可能なフォルダーに解凍します。`Start Tela Studio.cmd` を開くと、開始画像とプロンプト入りの作例がブラウザーに開きます。Node.jsは対応版があれば再利用し、なければアプリ内に導入します。
2. **設定 → セットアップ** でCUDAを選びます。通常は **自動** のまま **導入内容を確認** を押し、内容を確認して **インストールを実行** でTela v0.6.3を導入します。FFmpegかFFprobeがなければ **動画ツールをセットアップ** を選びます。Visual C++ x64がない場合はこの画面からMicrosoftのインストーラーを開けます。
3. 生成方式の初期値は **モデルを常駐（tela serve）** です。**設定 → 生成・VRAM → 生成方式** でショットごとの起動にも切り替えられます。上部の **解放** で常駐モデルを解放できます。

Windows x64で、NVIDIAドライバーの対応CUDAが13以上ならcu134、それ以外はcu128を自動で選びます。対応するNVIDIAドライバーが必要です。トークナイザーはTelaが自動で読み込みます。[Tela v0.6.3](https://github.com/sfumato-ai/tela/releases/tag/v0.6.3)

**更新時** は、既存の設定や素材を消さずにアプリを終了し、配布ZIPの中身を既存のアプリと同じ階層に展開します。GitHubの自動生成版「Source code」には、動画比較用の実行ファイルとSteppe用エンジンが含まれません。

<img src="docs/screenshots/studio-setup-ja.png" width="560" alt="Telaの実行環境、CUDA、セットアップの操作を表示したStudio設定">

## 2. モデルファイルの準備

### 手動で用意するファイル

チェックポイントとテキストエンコーダーをそれぞれ1本選び、動画VAEと音声VAEを用意します。表のファイル名をクリックすると配布元の個別ページが開きます。解凍先の `models/` 以下に、表のとおり配置してください。既存のモデルフォルダーを使う場合は **モデル・LoRA → モデルフォルダー** で指定します。手元のファイルを **参照…** で選ぶか、表の配置先にシンボリックリンクを置く方法もあります。

| ファイル | `models/` 内の配置先 | 用途 |
| --- | --- | --- |
| [minimax_h3_ref2va_pruned_int8_convrot.safetensors](https://huggingface.co/Comfy-Org/MiniMax-H3/blob/4b53a35191437de05370da548e59aeabe2a5a09a/diffusion_models/minimax_h3_ref2va_pruned_int8_convrot.safetensors) · 20.97 GB | `diffusion_models/` | Comfy-Org Ref2VA INT8 ConvRot。初回の作例や参照素材を使う動画向け。 |
| [minimax_h3_fl2va_pruned_int8_convrot.safetensors](https://huggingface.co/Comfy-Org/MiniMax-H3/blob/4b53a35191437de05370da548e59aeabe2a5a09a/diffusion_models/minimax_h3_fl2va_pruned_int8_convrot.safetensors) · 20.97 GB | `diffusion_models/` | Comfy-Org FL2VA INT8 ConvRot。開始画像、または開始・終了画像からの動画向け。 |
| [qwen3vl_32b_minimax_h3_int4.safetensors](https://huggingface.co/sfumato-ai/MiniMax-H3-INT4/blob/7b3aca37f1a8447cf60e64108a0e6ae12a5cec2b/text_encoders/qwen3vl_32b_minimax_h3_int4.safetensors) · 14.73 GB | `text_encoders/` | RTX 30／40／50向けのINT4テキストエンコーダー。 |
| [qwen3vl_32b_minimax_h3_nvfp4_awq.safetensors](https://huggingface.co/Comfy-Org/MiniMax-H3/blob/4b53a35191437de05370da548e59aeabe2a5a09a/text_encoders/qwen3vl_32b_minimax_h3_nvfp4_awq.safetensors) · 15.69 GB | `text_encoders/` | RTX 50（Blackwell）向けのNVFP4 AWQテキストエンコーダー。 |
| [minimax_h3_video_vae_int8_convrot.safetensors](https://huggingface.co/Comfy-Org/MiniMax-H3/blob/4b53a35191437de05370da548e59aeabe2a5a09a/vae/minimax_h3_video_vae_int8_convrot.safetensors) · 2.81 GB | `vae/` | 映像のエンコードとデコードに使う動画VAE。 |
| [minimax_h3_audio_vae_fp32.safetensors](https://huggingface.co/Comfy-Org/MiniMax-H3/blob/4b53a35191437de05370da548e59aeabe2a5a09a/vae/minimax_h3_audio_vae_fp32.safetensors) · 605 MB | `vae/` | 音声付き動画に必要な音声VAE。 |

### Studioから取得できるファイル

**設定 → LoRA** を開き、チェックポイントやプリセットに合うLoRAを選んで **取得内容を確認** を押します。容量と保存先を確認してからダウンロードします。初回の作例には **Ref2VA · Pika**、FL2VAでPika 6を使う場合は **FL2VA · Pika** を選びます。

| ファイル | `models/` 内の配置先 | 用途 |
| --- | --- | --- |
| [pika_h3_flex_ref2va_v1_bf16.safetensors](https://huggingface.co/Comfy-Org/MiniMax-H3/blob/4b53a35191437de05370da548e59aeabe2a5a09a/loras/pika_h3_flex_ref2va_v1_bf16.safetensors) · 1.96 GB | `loras/` | Ref2VA用のPika 6 |
| [pika_h3_flex_fl2va_comfy_bf16.safetensors](https://huggingface.co/Pika-Labs/Pika-H3-Flex/blob/ca45d99f9b1d1859ffb9dc1cd6bfaaa994257f56/comfy/loras/pika_h3_flex_fl2va_comfy_bf16.safetensors) · 1.96 GB | `loras/` | FL2VA用のPika 6 |
| [anyflow2_h3_ref2va_33b_4step_bf16.safetensors](https://huggingface.co/sfumato-ai/AnyFlow2-H3-safetensors/blob/307aed09492004934638de633180ac1b718b82fb/anyflow2_h3_ref2va_33b_4step_bf16.safetensors) · 2.78 GB | `loras/` | AnyFlow 2.0 Ref2VA・4ステップ |
| [anyflow2_h3_t2va_33b_4step_bf16.safetensors](https://huggingface.co/sfumato-ai/AnyFlow2-H3-safetensors/blob/307aed09492004934638de633180ac1b718b82fb/anyflow2_h3_t2va_33b_4step_bf16.safetensors) · 2.78 GB | `loras/` | AnyFlow 2.0 T2VA・4ステップ |
| [minimax_h3_fl2v_turbo_8step_v1.0_comfyui_bf16.safetensors](https://huggingface.co/Comfy-Org/MiniMax-H3/blob/186455f4c2a878eb57d5c7916c5b0f71a77e8ceb/loras/minimax_h3_fl2v_turbo_8step_v1.0_comfyui_bf16.safetensors) · 1.96 GB | `loras/` | FL2VA用のLightX2V v1.0・8ステップ |
| [codecopsd_minimax_h3_ref2va.safetensors](https://huggingface.co/HikariDawn/CodecOPSD-H3-Ref2VA/blob/bbed8513c65d06008f07d4e6be7140eab86c6d41/codecopsd_minimax_h3_ref2va.safetensors) · 2.62 GB | `loras/` | CodecOPSDのRef2VA参照用LoRA |
| [steppe_h3_video_259M_4step.safetensors](https://huggingface.co/TensorForger/Steppe-H3-Video/blob/0a66a15bbbf78fccf71760bfbf877f4a55c7405b/steppe_h3_video_259M_4step.safetensors) · 520 MB | `latent_upscale_models/` | Steppeのアップスケール用4ステップ重み |

CodecOPSDは **音声・参照 → 参照トークン → CodecOPSD** からセットアップを開きます。Steppeは **アップスケール → Steppe** の **セットアップ…** を押します。どちらも確認後に、足りない重みと対応エンジンをStudioから取得できます。

### 機能別の追加モデル

次のファイルは使いたい機能の分だけ手動で用意します。通常の動画生成や連続生成には不要です。モデルフォルダーの中に下表のフォルダーを作り、ファイルを置いてから **再読み込み** を押します。

| 用途 | ファイル | 配置先 |
| --- | --- | --- |
| 小型テキストエンコーダー | Qwen3-VLの2B・4B・8Bのいずれかと、そのモデルからH3への変換に対応する [Plato Key](https://github.com/sfumato-ai/tela/blob/v0.6.3/docs/cli.md#L663-L681) | 本体は `text_encoders/`、変換用のキーは `plato_keys/` |
| ControlNetで構図や動きを指定 | [minimax_h3_fun_controlnet_union_2.0_pruned_int8_convrot.safetensors](https://huggingface.co/Comfy-Org/MiniMax-H3/blob/7361244d1a5a44bb6d1b3e72b9b2fe3d7bba968e/model_patches/minimax_h3_fun_controlnet_union_2.0_pruned_int8_convrot.safetensors) · 4.53 GB | `model_patches/` |
| Viggleで人物を置換 | [viggle_remake_swap_pruned_int8_convrot.safetensors](https://huggingface.co/Viggle/Viggle-Remake/blob/7e5be143702dd53b9154482de673b8519ed2d4d6/int8/viggle_remake_swap_pruned_int8_convrot.safetensors) · 20.97 GB | `diffusion_models/` |
| Viggleで動画を編集 | [viggle_remake_edit_pruned_int8_convrot.safetensors](https://huggingface.co/Viggle/Viggle-Remake/blob/7e5be143702dd53b9154482de673b8519ed2d4d6/int8/viggle_remake_edit_pruned_int8_convrot.safetensors) · 20.97 GB | `diffusion_models/` |

**モデル・LoRA** の **テキストエンコーダー** と **Plato Key** を対で選びます。分割版は `model.safetensors.index.json` と全分割ファイルを同じサブフォルダーに置きます。通常のH3用32Bではキーは不要です。ここで選ぶのは動画生成用のエンコーダーです。プロンプトを作るLM Studioのモデルは別に設定します。

<details>
<summary>テキストエンコーダーとPlato Keyの選択欄</summary>

<img src="docs/screenshots/studio-native-model-ja.png" width="420" alt="テキストエンコーダーとPlato Keyの選択欄">

</details>

## 3. 最初の動画を生成

1. 作例の開始画像とプロンプトを使います。**モデル・LoRA** でRef2VA INT8 ConvRot、対応するPika LoRA（強度 **1**、**branch**）、テキストエンコーダー、動画VAE、音声VAEを選びます。
2. **生成プリセット** から **Tela標準 · Pika 6ステップ** を選び、**適用** を押します。**生成設定** でLCM、Pika H3 Flex（6ステップ）、CFG 1、シード −1（ランダム）を確認します。**高速化** の初期値はAttention精度が自動、Sparkがオン、VRAM予算が12 GBです。予算は候補から選ぶか、`7230mb` のように入力できます。以前の自動設定で保存したショットは12 GBで開きます。
3. 初回作例は **5秒・0.6 MP** で、開始画像の縦横比に合わせます。**選択ショットを生成** を押すと、初期設定では `outputs/` にMP4が保存されます。**履歴** から生成時間、使用設定、**再生成** を確認できます。MP4を消した場合は **出力ファイルなし** から設定を確認できます。

長尺動画で分割生成する場合は、**区間の継ぎ目補正** で前後の映像と音声をなじませます。詳しくはチェック欄にマウスを重ねると表示されます。

## LM Studioでプロンプトを作る

**LM Studioの導入は任意です。** プロンプトを自分で書く場合は、これまでどおりそのまま生成できます。作例ではQwen3 VL 8Bが2枚の画像から文章を作ります。動画生成には、モデル表にあるH3用のテキストエンコーダーも必要です。

1. [LM Studio](https://lmstudio.ai/)で画像対応モデルをダウンロードし、**Developer** で[ローカルサーバー](https://lmstudio.ai/docs/developer/core/server)を起動します。接続先の初期値は `127.0.0.1:1234` です。Studioは[ネイティブAPI v1](https://lmstudio.ai/docs/developer/rest)を使います。APIトークン必須のサーバーには接続できません。接続先はこのPC内に限定してください。
2. プレビュー下の **開始画像** と **終了画像** にそれぞれ画像を置きます。声質も参考にする場合はRef2VAを選び、**参照素材** にWAVを置き、**音声・参照 → 音声** は **生成音声（標準）** にします。文章作成用のモデルには縮小画像と音声の役割を記した文を送ります。WAVを読み込むのはTelaです。
3. プロンプト欄の下で **AI文作成** を押し、**ローカルモデル** と **ショットの画像・2枚** を選びます。1枚だけ、または文章だけでも作れます。動きとセリフを書き、話してほしい言葉を引用符で囲みます。例えば以下のように指定します。

   > <code>&lt;Audio 1&gt;</code> を声の参考にする。女性が紅葉から顔を上げて、英語で「Make a wish before the last leaf falls.」と話す。最後に微笑む。カメラは固定。かすかな川の音だけで、音楽と字幕は入れない。

4. **候補を作成** を押し、**LLM解放済み** を確認します。**H3形式** と **LLM原文** が表示されたら、読み比べて候補を編集できます。**適用** で選択中のショットに反映し、**原文** と **AI文** で切り替えられます。
5. **選択ショットを生成** を押します。**履歴 → 詳細** で設定や時間を確認できます。LLMの解放に失敗した場合は動画生成が待機します。AI文作成の **解放を再試行** を押してください。読み込み済みのモデルを使う場合は、作成後にそのモデルを解放してよいか確認が出ます。

<img src="docs/screenshots/studio-lm-draft-ja.png" width="490" alt="2枚の画像とH3形式の候補、セリフ1回、LLM解放済み、適用ボタン">

**セリフの重複を確認しました。** H3形式では、要約欄と動作欄に同じセリフがあると明確に判断できた場合に、動作欄の1回だけを残します。句読点だけが違う前回の応答を再処理すると、2回から1回になりました。今回の作例ではQwenの原文から1回で、Telaに渡した文と完成動画の発話も1回でした。複数人の会話などは、生成前に候補を確認してください。

<details>
<summary>テンプレート、接続先、メモリの設定</summary>

**AI指示** または **システムプロンプト・接続** を開きます。素材に合わせて選ばれたテンプレートを編集し、**送信する指示** で内容を確認できます。変更はブラウザーごとに保存され、**初期値に戻す** は選択中のテンプレートだけに効きます。画像の長辺は文章作成用の入力だけに反映されます。一覧が空ならポートを確認し、**再読み込み** を押してください。

**TelaのRAM保持（最長2分）** は初期値でオンです。常駐中のTelaが対応し、メモリに余裕がある場合、文章作成中はVRAMを解放してTelaをPCのRAMに残します。動画生成の前にLLMを解放します。空き容量が少ない場合や、VRAMだけを解放できない場合はTelaも完全に解放します。毎回読み込み直す場合はオフにします。

<img src="docs/screenshots/studio-lm-options-ja.png" width="500" alt="Ref2VA用のシステムプロンプト、RAM保持、画像サイズ、接続ポートの設定">

</details>

## 秋の橋の作例と計測結果

### 常駐後の3回平均

AnyFlow 2.0 Ref2VAで **5.17秒** の動画を3本作成しました。生成開始からMP4保存までは **平均34.97秒**、各回のピークVRAMの平均は **13.43 GiB** でした。開始画像・終了画像・参照音声・シードを固定し、しぐさとセリフを指定するプロンプトだけを毎回変えました。

サムネイルをクリックすると音声付きで再生できます。3本とも最後まで聴き、指定したセリフが1回だけ聞こえ、末尾で繰り返されないことを確認しました。

| 作例 | 灯籠 | 月 | 紅葉 |
| --- | :---: | :---: | :---: |
| 音声付きで再生 | [<img src="docs/benchmarks/anyflow-ref2va-warm/lanterns.jpg" width="158" alt="灯籠の動画を音声付きで再生">](https://cdn.jsdelivr.net/gh/ukr8b3g-cmyk/Tela-Studio@9bcd7c55153fbc9be0c73d888bfba37c908ebd8d/docs/benchmarks/anyflow-ref2va-warm/lanterns.mp4) | [<img src="docs/benchmarks/anyflow-ref2va-warm/moon.jpg" width="158" alt="月の動画を音声付きで再生">](https://cdn.jsdelivr.net/gh/ukr8b3g-cmyk/Tela-Studio@9bcd7c55153fbc9be0c73d888bfba37c908ebd8d/docs/benchmarks/anyflow-ref2va-warm/moon.mp4) | [<img src="docs/benchmarks/anyflow-ref2va-warm/leaf.jpg" width="158" alt="紅葉の動画を音声付きで再生">](https://cdn.jsdelivr.net/gh/ukr8b3g-cmyk/Tela-Studio@9bcd7c55153fbc9be0c73d888bfba37c908ebd8d/docs/benchmarks/anyflow-ref2va-warm/leaf.mp4) |
| 生成時間 | 34.992秒 | 34.989秒 | 34.929秒 |
| ピークVRAM | 13.42 GiB | 13.47 GiB | 13.41 GiB |
| セリフ（英語） | The lanterns look like stars on the water. | Can you see the moon between those branches? | I'll save this little autumn leaf for you. |

**計測PC** · GeForce RTX 5060 Ti 16 GB、ドライバー616.92 · AMD Ryzen 9 3900X · RAM 64 GiB · Windows 11 Pro ビルド26300。

**生成条件** · Tela Studio v0.1.0-beta.14 · Tela v0.6.3 cu134 · Singularity V3 × 10ErosMaxRaw Ref2VA INT8 ConvRot（21.05 GB）· AnyFlow 2.0 Ref2VA LoRA（2.78 GB、fold、強度1）· Euler、4ステップ、CFG 1、Shift 12/3、シード42 · 660×888、24 fps、124フレーム · 生成音声、**声を明瞭にする** オン、BGMなし。

**今回の計測に限り、入力キャッシュを無効にしました。** 別フォルダーの検証環境で `tela serve` に `--encode-cache=off` を指定し、3回とも入力5項目すべてがログで `miss` になったことを確認しました。モデルは同じプロセスに常駐させたままです。計測時間には余白の除去と音声処理を含み、ウォームアップとLM Studioでのプロンプト作成は含みません。

**MP4原本** · [灯籠](docs/benchmarks/anyflow-ref2va-warm/lanterns.mp4) · [月](docs/benchmarks/anyflow-ref2va-warm/moon.mp4) · [紅葉](docs/benchmarks/anyflow-ref2va-warm/leaf.mp4) · [3本のプロンプト全文・生成設定・計測記録](docs/benchmarks/anyflow-ref2va-warm/measurements.json)

<details>
<summary>解像度の変化・VRAMの測り方・キャッシュの確認</summary>

- Sparkをオン（Top-K 0.15、Warmup 0、最小トークン数0）にし、Spectral Tracingに `0.5@0,1@2` を指定しました。内部では352×480から672×896に拡大し、余白を除いて660×888で保存しています。映像はH.264（CRF 16）、音声は32 kHzのステレオAACです。
- 250ミリ秒ごとにGPU全体のVRAM使用量を記録しました。12 GBはTelaに指定した予算です。実測ピークにはGPU上のほかのメモリ使用量も含まれます。
- 3回ともログは `prompt=miss sheet=miss guide=miss sound=miss keyframes=miss` でした。変換済みのテキストエンコーダーの重みと、CPUでサイズ調整した画像2枚は再利用しました。ウォームアップ後、各プロンプトで1回ずつ生成しました。

</details>

### LM Studioでのプロンプト作成を含む初回生成

[<img src="docs/benchmarks/lm-studio/bridge.jpg" width="190" alt="秋の橋で話す約5秒の動画を音声付きで再生">](https://cdn.jsdelivr.net/gh/ukr8b3g-cmyk/Tela-Studio@v0.1.0-beta.14/docs/benchmarks/lm-studio/autumn-bridge.mp4)

**[音声付きで再生](https://cdn.jsdelivr.net/gh/ukr8b3g-cmyk/Tela-Studio@v0.1.0-beta.14/docs/benchmarks/lm-studio/autumn-bridge.mp4)** · [ZIP内のMP4](docs/benchmarks/lm-studio/autumn-bridge.mp4) · [MP4を保存](https://github.com/ukr8b3g-cmyk/Tela-Studio/releases/download/v0.1.0-beta.14/autumn-bridge.mp4) · [入力文](docs/benchmarks/lm-studio/input.txt) · [生成に使った文](docs/benchmarks/lm-studio/prompt.txt) · [計測記録](docs/benchmarks/lm-studio/measurements.json)

**参照音声を使った初回生成1本の結果です。** 女性が視線を上げ、約2.4〜4.7秒に指定のセリフを1回話します。音声を通して聴き、履歴からも最後まで再生しました。動画をキューに入れる前にQwenの解放を確認しています。

| LM Studioでの読込・作成・解放 | 動画生成から保存まで | 候補作成からMP4保存まで | 動画生成中のピークVRAM |
| ---: | ---: | ---: | ---: |
| 12.30秒 | 73.67秒 | **86.71秒** | 13.53 GiB |

**計測PC** · RTX 5060 Ti 16 GB、ドライバー616.92 · Ryzen 9 3900X · RAM 64 GiB · Windows 11 Pro ビルド26300。

**生成条件** · Tela v0.6.3 cu134、`tela serve` · Singularity V3 × 10ErosMaxRaw Ref2VA INT8 ConvRot（21.05 GB）· AnyFlow 2.0 Ref2VA LoRA（2.78 GB、fold、強度1）· Euler、4ステップ、CFG 1、Shift 12/3、シード42 · 660×888、24 fps、124フレーム、5.17秒 · 生成音声、**声を明瞭にする** オン、BGMなし。

<details>
<summary>使用ファイル、設定方法、計測範囲</summary>

- LM Studioでは `qwen3-vl-8b-nsfw-caption-v4.5`（5.96 GB）を使用。画像2枚を長辺512 pxに縮小し、声の参照番号も伝えました。Telaには開始・終了画像の元ファイルとWAVを渡しました。
- 検証したチェックポイントは `Minimax-h3_SingularityV3_x_10ErosMaxRaw_ref2va_pruned_int8_convrot.safetensors` です。導入手順のComfy-Org版とは別のファイルです。重みは同梱していません。
- LoRAは `anyflow2_h3_ref2va_33b_4step_bf16.safetensors`、テキストエンコーダーは `qwen3vl_32b_minimax_h3_nvfp4_awq.safetensors`、VAEは `minimax_h3_video_vae_int8_convrot.safetensors`（手元の3.17 GB版）と `minimax_h3_audio_vae_fp32.safetensors` です。
- **AnyFlow 2.0 Ref2VA** を適用後、**高速化** でSparkをオン、Warmupを0、Top-Kを0.15、最小トークン数を0にします。Spectral Tracingは **標準**、**解像度スケジュール** は **カスタム** にして `0.5@0,1@2` を指定します。内部で352×480 → 672×896と段階的に生成し、余白を除いて660×888で保存したことを確認しました。Sparkの指定はオンですが、常駐ログだけでは各ステップで使われた演算方式までは判別できません。
- CRF 16、H.264、32 kHz AAC。12 GBはエンジンに渡した予算です。ピークVRAMはGPU全体を250ミリ秒間隔で観測した値です。総時間にはモデル切り替えと画面操作を含みます。初回は生成文のキャッシュを使っていません。
- この作例のMP4とプロンプトを同梱しています。開始・終了画像と参照音声の元ファイルは含みません。

</details>

### 同じモデルで繰り返し生成した場合

以下は開始・終了画像をそろえ、**参照音声を使わずに** 測った別の比較です。Telaを読み込んだ状態から毎回新しく候補を作り、動画生成には同じ文を使いました。6回すべてで生成文のキャッシュを再利用しました。各列は3回の平均です。全6本でデコード後のRGB画素とPCM音声がそれぞれ一致しました。

| 計測区間 | Telaを完全解放 | TelaをRAMに保持 |
| --- | ---: | ---: |
| 候補作成とモデル切り替え | 12.74秒 | 16.16秒 |
| 動画生成から保存まで | 70.96秒 | **44.19秒** |
| 候補作成からMP4保存まで | 84.27秒 | **60.95秒** |
| 動画生成中のピークVRAMの平均 | 13.45 GiB | 13.30 GiB |

RAMに保持すると候補作成と切り替えに3.42秒多くかかりましたが、動画生成が26.77秒短くなり、全体では **27.7％短縮** しました。生成文やモデルを変更した場合や初回起動では、所要時間が変わります。

## 4. 画面の操作と出力

| 場所 | できること |
| --- | --- |
| 上部バー | 保存、生成、履歴と設定。実行中・待機中の件数、経過時間、常駐状態を表示します。**中止** で実行中の1件を止めても、独立したジョブは続きます。 |
| 素材棚・プレビュー | 画像・動画・音声を追加し、開始画像・終了画像・参照欄にドラッグします。**ライブプレビュー** をオンにすると、生成途中の映像が中央に表示されます。素材の選択中は表示を一時停止します。 |
| ショット編集 | プロンプト、ネガティブプロンプト、目標秒数、縦横比、画素数を設定します。秒数は **5・10・15秒** の候補から選ぶか、数値を直接入力します。**出力解像度** を開くと、幅・高さと動画品質（CRF）を設定できます。 |
| タイムライン | ショットの追加・複製・並べ替え・削除と再生位置の移動ができます。**連続生成…** で次のショットへの引き継ぎを設定します。すでに生成済みの動画は **動画を連結** で1本にできます。画面の境界はドラッグして調整できます。 |
| Studio設定 | 表示言語は日本語・英語・自動から選択します。自動はシステムのロケールに従います。**一般・保存** で出力先と、直接保存・指定したサブフォルダーへの保存を選べます。 |

<details>
<summary>出力解像度とSteppeの画面</summary>

<img src="docs/screenshots/studio-resolution-ja.png" width="610" alt="ショット編集の縦横比、出力解像度、CRF、Steppe倍率">

</details>

### ライブプレビュー

中央の **プレビュー → ライブプレビュー** をオンにして動画を生成します。常駐方式では生成中の映像を確認でき、ショットごとに起動する方式では実際のサンプリングステップに合わせて更新します。Steppeと音声再生成は対象外です。

### Steppeアップスケール

ショット編集の**アップスケール** で **Steppe** を選びます。倍率は **1.5倍・2倍** の候補から選ぶか、数値を直接入力します。内部生成・Steppe処理後・最終出力の寸法が表示されます。Telaで小さく生成し、Steppeが2倍にデコードした後、Studioが指定の大きさに調整します。縦横比、尺、音声は維持されます。対応エンジンや重みがない場合は、同じ欄の **セットアップ…** から容量と保存先を確認して取得します。 Steppe用のTela v0.5.18ではSpectral Tracingをオフにします。

## 5. 生成プリセットとダウンロード

**生成プリセット** でレシピを選び、**適用** を押します。適用すると下の生成設定と **モデル・LoRA** に反映され、各項目を個別に変更できます。必要なLoRAがない場合は取得を案内します。

**自分のプリセット** · **生成プリセット** の **保存…** で名前を付け、モデル・LoRA・VAEとシードを保存するか選択します。素材、プロンプト、解像度、秒数は保存対象外です。同じ名前で更新でき、登録した項目を選ぶと **削除** が使えます。

| 生成プリセット | チェックポイントとLoRA | サンプラー・ステップ数・スケジューラー |
| --- | --- | --- |
| Tela標準 · Pika 6ステップ | 素材に合わせてFL2VAまたはRef2VAと、対応するPika H3 Flex LoRAを使用。LoRAは各約1.96 GB | LCM、6ステップ、Pika H3 Flex、CFG 1、Shift 12/3 |
| AnyFlow 2.0 Ref2VA · 4ステップ | Ref2VAとAnyFlow Ref2VA LoRA（約2.78 GB） | Euler、4ステップ、Telaの計算、CFG 1、Shift 12/3 |
| AnyFlow 2.0 T2VA · 4ステップ | FL2VA/T2VAとAnyFlow T2VA LoRA（約2.78 GB） | Euler、4ステップ、Telaの計算、CFG 1、Shift 12/3 |
| LightX2V · 8ステップ | FL2VAとTurbo 8ステップ用LoRA（取得一覧の版は約1.96 GB） | Euler、8ステップ、LightX2Vのsigma列、CFG 1、Shift 6/3 |
| Viggle Remake · 人物置換 | Swap専用モデル、LoRAなし | Euler、6ステップ、Swap用sigma列、CFG 1、Shift 12/3 |
| Viggle Remake · 動画編集 | Edit専用モデル、LoRAなし | Euler、6ステップ、Edit用sigma列、CFG 1、Shift 12/3 |

**Viggle** は、動画ショットの **参照素材** に元動画を1本と参照画像を追加して使います。人物を差し替えるなら **人物置換**、参照画像とプロンプトに沿って映像を変えるなら **動画編集** を適用します。設定の確認後、専用モデルに切り替わり、元動画の音声を使います。**元動画の尺・比率** で縦横比を合わせ、元動画の長さに収まるフレーム数を選べます。

**AnyFlow 2.0 T2VA · 4ステップ**を適用すると、**QKV分割**と**声を明瞭にする**がオフになります。適用後はそれぞれ**高速化** と **音声・参照**で変更できます。**履歴 → 詳細**には、指定したQKV分割、実行時のQKV分割、音声補正の適用結果が表示されます。

**モデル・LoRA** で、チェックポイント、LoRAのファイルと強度、テキストエンコーダー、動画VAE、音声VAEを確認します。手元の互換ファイルは **参照…** から選べます。よく使うファイルの組み合わせは **モデル設定** で保存・呼び出し・削除できます。モデル設定は生成プリセットと別に管理します。

**設定 → LoRA** で、候補ファイル、容量、利用条件を確認できます。保存先のモデルフォルダーを選び、**取得内容を確認** してからダウンロードします。同じ画面の **取得ファイルの管理** から、削除対象として表示された取得済みファイルや途中ファイルを削除できます。削除前に対象パスが表示されます。リンク先のファイルや、取得後に変更された完全ファイルは保護します。削除したファイルを使うショットは、再取得するか別のファイルを選んでください。

<details>
<summary>生成設定、モデル、ダウンロードの画面</summary>

<img src="docs/screenshots/studio-generation-ja.png" width="450" alt="ステップ数、サンプラー、スケジューラー、映像と音声のShift">

<img src="docs/screenshots/studio-models-ja.png" width="450" alt="モデル設定、LoRA、テキストエンコーダー、動画VAE、音声VAE">

<img src="docs/screenshots/studio-downloads-ja.png" width="560" alt="取得できるLoRAの一覧、保存先、取得ファイルの管理">

<img src="docs/screenshots/studio-download-review-ja.png" width="560" alt="ファイル名・容量・保存先を表示するダウンロード前の確認">

</details>

### 生成設定を個別に調整

- **サンプラー** はLCM、Euler、pi-Flow、Euler Ancestral、RES Multistep、DPM++ 2M、DPM++ 2M SDE、ER-SDE、DPM++ 3M SDEから選べます。
- **スケジューラー** はステップ数・Shiftからの自動計算、Pika H3 Flex、Beta57、LightX2V、カスタムsigma列を選べます。カスタムは `1, 0.7, 0.3, 0` のように、0〜1の値を降順で2個以上入力します。ステップ数は値の個数より1少なくなります。 ステップ数を手入力すると **ステップ数・Shiftから計算** に切り替わり、サンプラーとLoRAはそのままです。
- **高速化** でAttention精度、Spark、VRAM予算を指定します。Sparkの対象外の寸法ではDenseになる場合があります。Spectral Tracingは低解像度から段階的に生成します。設定によって細部が変わるので、同じシードでオフの場合と見比べてください。DnA参照キャッシュ、Step Cache、CUDA Graph、GPU負荷上限やRAM予算も調整できます。

<details>
<summary>高速化の画面</summary>

<img src="docs/screenshots/studio-performance-ja.png" width="450" alt="SparkとSpectral Tracingの設定例">

</details>

### エンコード再利用とメモリ管理

**高速化 → メモリ・再利用** を開きます。

- **エンコード再利用** は初期値でオンです。同じプロンプトや素材の変換結果を再利用できます。入力処理も含めて時間を比較するときはオフにします。**履歴 → 詳細** で実際に再利用された項目を確認できます。
- **コーデック常駐** は常駐方式でテキストエンコーダーとVAEをシステムメモリに保持します。**DiT配置** を **RAM退避** にすると、処理の合間にVRAMを空ける代わりに転送が増えます。
- **Refiner配置** と **ディスク退避先** も個別に指定できます。ディスクを使う場合は空きのある既存フォルダーを選びます。Plato Key、ControlNet、RefinerのRAM配置を使う場合はSteppeをオフにします。

<details>
<summary>エンコード再利用とメモリの配置</summary>

<img src="docs/screenshots/studio-native-memory-ja.png" width="420" alt="エンコード再利用とメモリの配置">

</details>

出力音声は **音声・参照 → 音声** で選びます。標準の生成音声、発話向けの生成音声、ガイド動画や別ファイルの音を使う **素材の音声を使う** が選べます。

<img src="docs/screenshots/studio-audio-refs-ja.png" width="450" alt="生成音声と参照素材の設定">

## 6. 参照素材、キーフレーム、長尺生成

| 機能 | 操作 |
| --- | --- |
| 複数の参照素材 | 参照欄に画像、ガイド動画、音声を追加します。プロンプトでは、参照欄に表示された `<Video 1>` や `<Audio 1>` などの番号で区別します。長尺生成では **参照区間** に0から数えた区間番号を指定して、素材を使う区間を選べます。Ref2VAでガイド動画を使う場合は、**生成設定** の参照トークンで **すべて** と **CodecOPSD** を切り替えられます。 |
| 中間キーフレーム | タイムラインで位置を選び、**キーフレーム** を開きます。画像と、0から数えたフレーム位置を指定します。 |
| 前ショットから続ける | 次のショットを選択し、**前ショットから続ける** を押します。生成済みの前ショットの最終フレームが次の開始画像になります。 |
| 区間の継ぎ目補正 | 長尺動画で **区間の継ぎ目補正** をオンにします。前後の区間を重ねて、動きと音声をつなぎます。**長尺** に区間長、重複、継ぎ方、1行につき1区間のプロンプトを指定できます。区間プロンプトを空欄にするとショットのプロンプトを使います。 |
| RefMod | 素材棚の **RefModを作成** で名前を付け、画像・動画・音声を選びます。再利用するときはショットの **音声・参照 → RefMod** で登録済みの項目、強度、参照数を指定します。 |

<details>
<summary>キーフレーム、長尺設定、RefModの画面</summary>

<img src="docs/screenshots/studio-keyframes-ja.png" width="570" alt="画像とフレーム位置を指定する中間キーフレーム">

<img src="docs/screenshots/studio-windows-ja.png" width="580" alt="区間長、重複、継ぎ方、区間プロンプトを指定する長尺設定">

<img src="docs/screenshots/studio-refmod-ja.png" width="570" alt="画像素材を選択したRefMod作成画面">

</details>

### 連続生成

1. タイムラインに動画ショットを2つ以上並べ、**連続生成…** を開きます。
2. 2本目以降は、動きを続けるショットで **前の最終フレーム** を選びます。場面を切り替えるときは、そのショットの開始画像を残します。変更は今回の生成だけに適用されます。
3. 1本の動画にもまとめる場合は **完了後に連結** をオンにして **連続生成** を押します。各ショットの動画も残ります。

前のショットが失敗したり中止されたりすると、その映像が必要なショットと連結処理はスキップされます。独立したショットは続きます。

<details>
<summary>ショットごとの開始画像と完了後の連結</summary>

<img src="docs/screenshots/studio-native-chain-ja.png" width="510" alt="ショットごとの開始画像と完了後の連結">

</details>

### ControlNet

**音声・参照 → ControlNet** をオンにし、制御モデルと、奥行きやポーズなどを示す画像・動画を選びます。**強度** と、生成工程のどこで効かせるかを **開始比率** と **終了比率** で指定します。例えば0から0.75なら最初の75%に適用されます。

[対応条件](https://github.com/sfumato-ai/tela/blob/v0.6.3/docs/cli.md#L413-L423)は動画用のH3 INT8またはBF16、単一区間です。参照トークンは **すべて** を選び、参照専用LoRA、参照KVキャッシュとStep Cacheは外します。部分再生成、FaceFix、音声再生成との同時使用には対応していません。

<details>
<summary>ControlNetの制御素材・強度・適用範囲</summary>

<img src="docs/screenshots/studio-native-control-ja.png" width="420" alt="ControlNetの制御素材・強度・適用範囲">

</details>

## 7. 履歴、部分再生成、動画比較

- **履歴** で生成時間、実際に使ったモデルとLoRA、設定、保存先を確認できます。結果をショットに使うほか、設定を引き継いで再生成できます。MP4の削除後も **出力ファイルなし** から当時の設定を参照できます。
- **履歴から削除** は選んだ記録を一覧から外します。出力ファイル、元の素材、ショットへの割り当ては残ります。
- 保存した画像・動画の **部分再生成** でグレースケールのマスクを指定します。白は再生成、黒は保持、灰色は境界をなじませる部分です。**FaceFix** は指定領域の周囲を拡大して生成し、元の画像や動画へ戻します。動画では **元の音声を保持** も選べます。
- **動画を比較** で2本を選び、**左右で比較** を開きます。再生をそろえて動きを見比べ、聴く側の音声を切り替えられます。解像度とフレーム数をそろえると、フレーム数とRGB画素差を測れます。Windows x64向けの配布ZIPには、画素差を測るRust製の `tela-frame-inspect` が入っています。計測にはStudioで利用できるFFmpegを使います。ソースから起動する場合は `tools/frame-inspect/` に配置するか、`PATH` または環境変数 `TELA_FRAME_INSPECT_BIN` で実行ファイルの場所を指定します。

<details>
<summary>履歴、部分再生成、左右比較の画面</summary>

<img src="docs/screenshots/studio-history-ja.png" width="690" alt="サムネイル、生成時間、操作ボタンが並ぶ生成履歴">

<img src="docs/screenshots/studio-facefix-ja.png" width="570" alt="マスク、FaceFix、元の音声を選べる部分再生成">

<img src="docs/screenshots/studio-comparison-ja.png" width="700" alt="音声切替、フレーム数、RGB画素差を表示する左右比較">

</details>

### 動画延長と音声再生成

**履歴** で保存済みの動画を選び、使いたい操作を開きます。元の動画は残り、結果は新しい履歴に保存されます。

- **動画延長** では続きのプロンプトと **延長秒数** を入力します。追加分は17フレーム単位に丸められます。音声付きで39フレーム以上の動画なら、**音声の引き継ぎ** で末尾39フレームの映像と音声を使って続きを生成できます。オフでも元の区間の音声は残ります。
- **音声再生成** ではセリフや環境音をプロンプトに書きます。元動画の映像と尺はそのまま、音声だけを作り直します。

**元動画の設定** または **現在のショットの設定** からモデル、通常のLoRA、サンプラーを引き継ぎ、**保存尺** を確認して **キューに追加** を押します。開始画像や参照素材は引き継ぎません。

**beta.16の確認範囲**　CPUで設定の受け渡し、キューと履歴、模擬エンジンとの通信を確認しました。FFmpegで22フレームの動画3本を66フレームに連結し、2か所とも前の最終フレームが次の開始画像に一致しました。今回の新機能のGPU速度と画質は未計測です。

## CodecOPSDと発話向け音声

### CodecOPSDを使う

1. **参照素材**にガイド動画と参照画像を追加し、Ref2VAチェックポイントを選びます。**音声・参照 → 参照トークン**で **CodecOPSD** を選びます。
2. 初回は、不足しているファイルの導入確認が表示されます。CodecOPSDは公式Windows版のTela v0.6.3で動作します。Steppeを有効にしたショットは、CodecOPSD併用時も含め、選択したCUDAに対応する専用版v0.5.18を使います。専用の参照LoRA（**2.62 GB**）は必要に応じて取得し、ショットのモデルフォルダー内の `loras/` に保存します。
3. CodecOPSDを選んだショットは、セットアップ済みの対応エンジンで実行されます。手元に互換LoRAがあれば **参照LoRA** で指定できます。ライブラリ内に `codecopsd_minimax_h3_ref2va.safetensors` が1本あれば自動で選ばれます。Pika 6ステップで生成する場合は通常のRef2VA用Pika LoRAも使います。確認画面は **セットアップ…** から開き直せます。

**参照トークン → すべて**で、同じショットを全トークンに切り替えられます。CodecOPSDを使った場合は**履歴 → 詳細**に、参照専用LoRAと実際のトークン数が残ります。 [CodecOPSDの開発元](https://github.com/Kiteretsu77/CodecOPSD) · [参照専用LoRA](https://huggingface.co/HikariDawn/CodecOPSD-H3-Ref2VA) · [エンジンのソースとライセンス](https://github.com/ukr8b3g-cmyk/Tela-Studio/releases/download/v0.1.0-beta.16/Tela-Steppe-CodecOPSD-v0.5.18-source.zip)

### 生成した声を明瞭にする

**音声・参照 → 音声**で **生成音声（発話向け）**を選ぶと、**声を明瞭にする** がオンになります。チェックは手動で変更でき、ショットごとに保存されます。**生成音声（標準）**はオフで始まります。補正は出力を保存するときに生成音声にかかります。

**試聴は補正前 → 補正後の順です。** 同じRef2VAモデル、LCM＋Pika 6ステップ、プロンプト、seed `42`、無音のガイド動画で、676 × 888・24 fps・5.17秒を生成しました。試聴音量は約−23 LUFSに揃えています。この作例では声の輪郭に関わる2〜4 kHzの比率が **2.13% → 6.84%** に増えました。[同じ音量で聴き比べる](https://cdn.jsdelivr.net/gh/ukr8b3g-cmyk/Tela-Studio@v0.1.0-beta.6/docs/benchmarks/codecopsd-speech/listen-before-after.mp3) · [WAVと動画](https://github.com/ukr8b3g-cmyk/Tela-Studio/releases/tag/v0.1.0-beta.6#speech-comparison)

## AnyFlow T2VAの音声検証

RTX 5060 Ti 16 GB・Tela v0.5.18 cu134（`tela serve`）で初回起動から1本を生成しました。MP4保存まで **117.17秒**、GPU全体のピークVRAMは **15.23 GiB**（250 ms間隔の計測）でした。下記の4プリセット比較と同じ秋の橋の開始画像・英語プロンプト・シード42を使用。FL2VA INT8 ConvRot、AnyFlow T2VA LoRA（`fold`・強度1）、Euler 4ステップ、CFG 1、Shift 12/3、Sparkオンで、660 × 888・24 fps・124フレーム（5.17秒）を出力しました。生成音声を使用し、BGMは加えていません。

エンジンログでQKV分割オフを確認しました。Studioの再起動後も履歴には、指定・実行時のQKV分割と音声補正がすべて**オフ**と表示されました。音声認識で「The river carries the last light of autumn.」を確認しました。 [BGMなしの動画を再生](https://github.com/ukr8b3g-cmyk/Tela-Studio/releases/download/v0.1.0-beta.9/anyflow-t2va-no-bgm.mp4)

## 4つの生成プリセットのGPU計測

**計測環境** · RTX 5060 Ti 16 GB · Ryzen 9 3900X · RAM 64 GiB · Windows 11 Pro 26H2（26300.9974） · NVIDIAドライバー616.92。

すべて同じ開始画像（880 × 1184）、英語の発話プロンプト、シード42を使用。出力は素材と同じ55:74の660 × 888、24 fps・124フレーム、5.17秒。Tela v0.5.18 cu134、CFG 1、Sparkオン、Attention精度とVRAM予算は自動、NVFP4テキストエンコーダー、INT8 ConvRot動画VAE、FP32音声VAEで実行しました。PikaのFL2VA用LoRAはbranch、AnyFlowとLightX2Vはfoldを使用。LightX2Vは既存のv1.1 768p版です。ShiftはPikaとAnyFlowが12/3、LightX2Vが6/3です。各プリセットを初回と同じワーカーの常駐後に1回ずつ計測。時間はStudioの生成開始からMP4保存まで、VRAMは250 ms間隔で測ったGPU全体の最大値です。試聴用のBGMは同じ曲を生成後に重ねました。常駐後の4本すべてで、指定した英語のセリフを音声認識で確認しました。

| プリセット | チェックポイント | サンプラー | 初回（秒） | 常駐後（秒） | 初回ピーク（GiB） | 常駐後ピーク（GiB） |
| --- | --- | --- | ---: | ---: | ---: | ---: |
| Tela標準 · Pika 6 | FL2VA INT8 | LCM | 127.64 | 77.63 | 15.37 | 15.17 |
| AnyFlow 2.0 Ref2VA · 4ステップ | Ref2VA INT8 | Euler | 110.13 | 48.73 | 15.15 | 15.27 |
| AnyFlow 2.0 T2VA · 4ステップ | FL2VA INT8 | Euler | 112.57 | 47.75 | 15.27 | 15.28 |
| LightX2V · 8ステップ | FL2VA INT8 | Euler | 150.34 | 89.59 | 15.13 | 15.13 |

## Ref2VAの比較 · 全トークンとCodecOPSD

| 参照トークン | 1回目 | 2回目 | 3回目 | 平均生成時間 | 平均ピークVRAM |
| --- | ---: | ---: | ---: | ---: | ---: |
| 全トークン | 153.09秒 | 152.36秒 | 152.96秒 | 152.80秒 | 15.20 GiB |
| CodecOPSD | 121.95秒 | 121.23秒 | 121.77秒 | **121.65秒** | **14.92 GiB** |

[<img src="docs/benchmarks/ref2va-codecopsd-0518/comparison.jpg" width="360" alt="全トークンとCodecOPSDの音声付き比較を再生">](https://cdn.jsdelivr.net/gh/ukr8b3g-cmyk/Tela-Studio@v0.1.0-beta.7/docs/benchmarks/ref2va-codecopsd-0518/comparison.mp4)

サムネイルをクリックすると音声付きで再生します。左が全トークン、右がCodecOPSDで、音声も左、右の順に流れます。CodecOPSDは平均で **31.16秒（20.4%）短縮**しました。平均ピークVRAMは0.28 GiB下がり、試行ごとの測定範囲は重なっています。各方式で常駐後の3本の映像と音声が一致し、両方式で指定の台詞を確認しました。この動画で音声認識が推定した発話終了は全トークンが3.76秒、CodecOPSDが3.86秒でした。

**計測PC** · GeForce RTX 5060 Ti 16 GB · Ryzen 9 3900X · RAM 64 GiB · Windows 11 Pro 26H2（ビルド26300.9974） · NVIDIAドライバー616.92。

**生成条件** · Tela v0.5.18 cu134の `tela serve`。両方式とも比較用に同じSteppe・CodecOPSD対応バイナリを使用。Ref2VA INT8 ConvRot、Ref2VA用 Pika H3 Flex LoRA（branch、強度1）、LCM・6ステップ、CFG 1、Shift 12/3、Dense Attention、VRAM予算は自動、シード42。テキストエンコーダーはNVFP4 AWQ、動画VAEはINT8 ConvRot、音声VAEはFP32。参照画像、無音のガイド動画、プロンプト、生成音声の発話補正、後から重ねたBGMは共通です。CodecOPSDでは参照専用LoRAが加わり、ガイド動画の9,324トークンのうち2,286を使いました。

保存したMP4は **672 × 882、24 fps・124フレーム（5.17秒）** です。内部生成は672 × 896です。各方式で1本ウォームアップし、同じプロセスで参照素材とプロンプトのキャッシュが効いた状態の3本を計測しました。時間はジョブ開始からMP4保存までで、BGMは保存後に重ねています。ピークVRAMは250 ms間隔で測ったGPU全体の最大値です。 [全試行の数値と設定](docs/benchmarks/ref2va-codecopsd-0518/measurements.json) · [プロンプト](docs/benchmarks/ref2va-codecopsd-0518/prompt.txt)。

## これまでの開始画像からの生成比較（0.6 MP）

**計測環境** NVIDIA GeForce RTX 5060 Ti 16 GB、AMD Ryzen 9 3900X、RAM 64 GiB、Windows 11 Pro（ビルド 26300）、ドライバー 616.92、Tela v0.5.8。

FL2VAとRef2VAの両方で、同じ写真を **開始画像** の枠に置き、同じプロンプトとシード `1428771543` を使用。各モデル用のPika H3 Flex LoRA（強度1・branch）、LCM 6ステップ、CFG 1、Shift 12/3、Sparkオン、AttentionとVRAM予算は自動です。NVFP4テキストエンコーダー、INT8 ConvRot動画VAE、FP32音声VAEを使用し、素材の縦横比を保って704 × 896で内部生成、676 × 888・24 fpsで保存しました。

15秒の補正オンでは、141フレームずつの3区間を22フレーム重ねて生成し、362フレームに整えています。各条件を1回ずつ、`tela serve` のモデル未ロード状態から計測しました。太字は生成開始からMP4保存まで、VRAMは250 ms間隔で観測したGPU全体の最大値です。サムネイルから音声付き動画を開けます。

| モデル | 5秒・補正オフ | 15秒・補正オフ | 15秒・補正オン |
| --- | :---: | :---: | :---: |
| FL2VA INT8 ConvRot | [<img src="docs/benchmarks/start-image-06mp/fl2va-5s-off-cold.jpg" width="126" alt="FL2VA 5秒・補正オフ">](https://cdn.jsdelivr.net/gh/ukr8b3g-cmyk/Tela-Studio@main/docs/benchmarks/start-image-06mp/fl2va-5s-off-cold.mp4)<br>**104.7秒** · 15.50 GiB<br>676 × 888 · 5.17秒 | [<img src="docs/benchmarks/start-image-06mp/fl2va-15s-off-cold.jpg" width="126" alt="FL2VA 15秒・補正オフ">](https://cdn.jsdelivr.net/gh/ukr8b3g-cmyk/Tela-Studio@main/docs/benchmarks/start-image-06mp/fl2va-15s-off-cold.mp4)<br>**315.5秒** · 15.53 GiB<br>676 × 888 · 15.08秒 | [<img src="docs/benchmarks/start-image-06mp/fl2va-15s-on-cold.jpg" width="126" alt="FL2VA 15秒・補正オン">](https://cdn.jsdelivr.net/gh/ukr8b3g-cmyk/Tela-Studio@main/docs/benchmarks/start-image-06mp/fl2va-15s-on-cold.mp4)<br>**264.0秒** · 15.50 GiB<br>676 × 888 · 15.08秒 |
| Ref2VA INT8 ConvRot | [<img src="docs/benchmarks/start-image-06mp/ref2va-5s-off-cold.jpg" width="126" alt="Ref2VA 5秒・補正オフ">](https://cdn.jsdelivr.net/gh/ukr8b3g-cmyk/Tela-Studio@main/docs/benchmarks/start-image-06mp/ref2va-5s-off-cold.mp4)<br>**100.0秒** · 15.49 GiB<br>676 × 888 · 5.17秒 | [<img src="docs/benchmarks/start-image-06mp/ref2va-15s-off-cold.jpg" width="126" alt="Ref2VA 15秒・補正オフ">](https://cdn.jsdelivr.net/gh/ukr8b3g-cmyk/Tela-Studio@main/docs/benchmarks/start-image-06mp/ref2va-15s-off-cold.mp4)<br>**308.7秒** · 15.50 GiB<br>676 × 888 · 15.08秒 | [<img src="docs/benchmarks/start-image-06mp/ref2va-15s-on-cold.jpg" width="126" alt="Ref2VA 15秒・補正オン">](https://cdn.jsdelivr.net/gh/ukr8b3g-cmyk/Tela-Studio@main/docs/benchmarks/start-image-06mp/ref2va-15s-on-cold.mp4)<br>**258.2秒** · 15.50 GiB<br>676 × 888 · 15.08秒 |

この素材では、15秒の補正オフでも、両モデルとも窓枠とメニュー板の形を終盤まで保ちました。

[開始画像](examples/first-shot.webp) · [プロンプト](docs/benchmarks/start-image-06mp/prompt.txt) · [全6試行の計測データ](docs/benchmarks/start-image-06mp/measurements.json)

### 6本の再現手順

測定時と同じVRAM予算の自動設定で再現するには、[beta.12](https://github.com/ukr8b3g-cmyk/Tela-Studio/releases/tag/v0.1.0-beta.12)を使用します。

1. 新しい動画ショットの **開始画像** に作例の写真を置き、**参照素材を追加** と **終了画像** の枠は空欄にします。上のリンクからプロンプトを貼り付けます。FL2VAでもRef2VAでも、写真を置く枠は同じです。
2. **モデル・LoRA** でどちらかのINT8 ConvRotチェックポイントと、対応するPika H3 Flex LoRAを選びます。LoRAは強度 **1**、適用方式 **branch**。テキストエンコーダーとVAEは上記の共通構成を使います。
3. **生成設定** で **LCM**、**Pika H3 Flex（6ステップ）**、**CFG 1**、シード **1428771543**、**生成音声** を選びます。Sparkをオンにし、Attention精度とVRAM予算は自動にします。**縦横比** は **素材の比率**、**画素数（MP）** は **0.6** に設定します。
4. 各モデルで **目標秒数** と **区間の継ぎ目補正** を **5秒・オフ**、**15秒・オフ**、**15秒・オン** に設定します。初回起動の時間をそろえて測る場合は、各試行の前にStudioを完全に終了して起動し直し、**モデルを常駐（tela serve）** で **選択ショットを生成** を押します。24 fpsでの保存尺は **5.17秒** と **15.08秒** です。

### Tela v0.5.8で動作確認した作例

Windowsと **RTX 5060 Ti 16 GB** で、**Tela v0.5.8**、Ref2VA INT8 ConvRot、Ref2VA用Pika LoRAの生成と保存を確認しました。LCMの6ステップ、Shift 12/3、NVFP4テキストエンコーダー、INT8 ConvRot動画VAE、FP32音声VAEを使用。出力は **676 × 888、24 fps・124フレーム、5.17秒、32 kHzステレオAAC** でした。検証時の動画VAEは3.17 GBで、表のリンクはComfy-Org配布の2.81 GB版です。保存した動画で生成音声を確認しました。

[作例プロンプト](examples/first-shot.txt) · [Telaのモデル・サンプラー仕様](https://github.com/sfumato-ai/tela/blob/v0.6.3/docs/cli.md)

<details>
<summary>Beta.12の処理時間</summary>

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

</details>
