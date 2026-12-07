# Tela X2 runtime

[日本語](#windows-rtx-50向けの配布版)

## Windows RTX 50 download

Download [Tela-X2-v0.4.38-win-sm120.zip](https://github.com/ukr8b3g-cmyk/Tela-Studio/releases/download/v0.1.0-beta.2/Tela-X2-v0.4.38-win-sm120.zip) and extract it inside Studio. Copy cublasLt64_12.dll, cudart64_12.dll and assets/ from the official Tela v0.4.38 Windows package as shown in the ZIP instructions. See the [Sfumato Community License](tela-x2-LICENSE.txt). RTX 30 and 40 can build for their own architecture below.

## Build on Windows

Extract the [Tela v0.4.38 source archive](https://github.com/sfumato-ai/tela/releases/tag/v0.4.38). Apply [the X2 projection and decode patch](tela-x2-v0.4.38.patch) in the extracted source directory. Use the upstream license for the resulting Tela build.

In an x64 Visual Studio 2022 developer shell with CMake and Ninja, run the following with CUDA Toolkit 12.8. Set the architecture to `86` for RTX 30, `89` for RTX 40 or `120` for the tested RTX 5060 Ti.

```powershell
git apply 'C:\path\to\Tela-Studio\docs\tela-x2-v0.4.38.patch'
$cuda = 'C:\Program Files\NVIDIA GPU Computing Toolkit\CUDA\v12.8'
cmake -S native -B build-x2 -G Ninja -DCMAKE_BUILD_TYPE=Release -DH3_TESTS=OFF -DCMAKE_CUDA_ARCHITECTURES=120 "-DCMAKE_CUDA_COMPILER=$cuda\bin\nvcc.exe" -DCMAKE_CUDA_FLAGS=-Xcompiler=/Zc:preprocessor
cmake --build build-x2 --parallel --target h3-cli
```

Copy `build-x2/tela.exe` into `engine/x2/bin/` in Studio along with `cublasLt64_12.dll` and `cudart64_12.dll` from the CUDA 12.8 toolkit. Copy `native/assets/` to `engine/x2/assets/`. Run `engine/x2/bin/tela.exe --version` to check that Windows can load the executable. The X2 build logs which Attention ran at each step. Studio shows the Dense and Spark step counts in the generation details.

## Windows RTX 50向けの配布版

[Tela-X2-v0.4.38-win-sm120.zip](https://github.com/ukr8b3g-cmyk/Tela-Studio/releases/download/v0.1.0-beta.2/Tela-X2-v0.4.38-win-sm120.zip)をStudioフォルダー内に解凍します。公式v0.4.38 Windows版のcublasLt64_12.dll、cudart64_12.dll、assets/をZIP内の案内どおりに配置します。[Sfumatoのライセンス](tela-x2-LICENSE.txt)が適用されます。RTX 30／40向けのビルド手順は下にあります。

## Windowsでビルドする

[Tela v0.4.38のソースアーカイブ](https://github.com/sfumato-ai/tela/releases/tag/v0.4.38)を解凍し、その中で[X2の出力投影とデコードのパッチ](tela-x2-v0.4.38.patch)を適用します。ビルドしたTelaには本家のライセンスが適用されます。

CMakeとNinjaを用意したVisual Studio 2022のx64開発者シェルで、CUDA Toolkit 12.8を指定して上のコマンドを実行します。RTX 30ではアーキテクチャに`86`、RTX 40では`89`、検証に使ったRTX 5060 Tiでは`120`を指定します。

`build-x2/tela.exe`と、CUDA Toolkit 12.8の`cublasLt64_12.dll`・`cudart64_12.dll`をStudioの`engine/x2/bin/`へコピーします。`native/assets/`は`engine/x2/assets/`に配置します。`engine/x2/bin/tela.exe --version`で起動を確認してください。X2対応版はステップごとに実際に使ったAttentionを記録し、Studioの生成履歴の詳細でDenseとSparkの実行回数を確認できます。
