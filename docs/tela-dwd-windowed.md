# Tela v0.4.38 with windowed DWD

[日本語](#日本語)

With this build, the pi-H3 DWD 1.5 preset can use Tela B across overlapping windows. It combines the final hidden video features in the overlaps and decodes the assembled video with SolH3 DWD. The preset uses Tela B for long shots when this build is present. Choose **None** to render in one pass.

## Windows · RTX 50

1. Extract [Tela-DWD-Windowed-v0.4.38-win-sm120.zip](https://github.com/ukr8b3g-cmyk/Tela-Studio/releases/download/v0.1.0-beta.3/Tela-DWD-Windowed-v0.4.38-win-sm120.zip) inside the Studio folder. The executable goes in `engine/dwd-windowed/bin/tela.exe`.
2. From the [official v0.4.38 Windows package](https://github.com/sfumato-ai/tela/releases/tag/v0.4.38), copy `cublasLt64_12.dll` and `cudart64_12.dll` beside this executable. Copy the official `assets/` folder to `engine/dwd-windowed/assets/`. Leave the official engine in place for the regular presets.
3. Restart Studio. Apply **pi-H3 DWD 1.5** and select a compatible model and DWD adapter. **Long Video Engine** shows **Tela B**. History shows the selected route and the detected DWD decoder.

You can set `TELA_DWD_WINDOW_BIN` to the full path to your own build. This Windows binary targets SM120 and was tested on the RTX 5060 Ti.

## Build for your GPU

Extract the source for [Tela v0.4.38](https://github.com/sfumato-ai/tela/releases/tag/v0.4.38). In an x64 Visual Studio 2022 developer shell with CUDA Toolkit 12.8, CMake, and Ninja, run the following from the extracted source directory. Use `86` for RTX 30, `89` for RTX 40, or `120` for the tested RTX 50 architecture.

```powershell
git apply 'C:\path\to\Tela-Studio\docs\tela-dwd-windowed-v0.4.38.patch'
$cuda = 'C:\Program Files\NVIDIA GPU Computing Toolkit\CUDA\v12.8'
cmake -S native -B build-dwd -G Ninja -DCMAKE_BUILD_TYPE=Release -DH3_TESTS=OFF -DCMAKE_CUDA_ARCHITECTURES=120 "-DCMAKE_CUDA_COMPILER=$cuda\bin\nvcc.exe" -DCMAKE_CUDA_FLAGS=-Xcompiler=/Zc:preprocessor
cmake --build build-dwd --parallel --target h3-cli
```

Place `build-dwd/tela.exe` and the CUDA runtime DLLs in `engine/dwd-windowed/bin/`. Place the matching Tela assets in `engine/dwd-windowed/assets/`. The [windowed DWD patch](tela-dwd-windowed-v0.4.38.patch) and this engine build retain the [Sfumato Community License](tela-x2-LICENSE.txt). RTX 30 and RTX 40 are build targets. The published GPU measurements use the RTX 5060 Ti.

## 日本語

対応版を配置すると、**pi-H3 DWD 1.5** でもTela Bで長尺生成できます。重複区間の最終ステップの映像特徴を合成し、SolH3のDWDヘッドでまとめてデコードします。長尺方式の初期値は **Tela B** です。**なし** を選ぶと1回で生成します。

1. RTX 50では [DWD長尺対応版のZIP](https://github.com/ukr8b3g-cmyk/Tela-Studio/releases/download/v0.1.0-beta.3/Tela-DWD-Windowed-v0.4.38-win-sm120.zip) をStudioフォルダーに解凍します。実行ファイルの配置先は `engine/dwd-windowed/bin/tela.exe` です。
2. [公式Tela v0.4.38 Windows版](https://github.com/sfumato-ai/tela/releases/tag/v0.4.38) の `cublasLt64_12.dll` と `cudart64_12.dll` をその実行ファイルと同じフォルダーにコピーし、`assets/` を `engine/dwd-windowed/assets/` にコピーします。通常のプリセット用に公式版も残します。
3. Studioを再起動し、**pi-H3 DWD 1.5** を適用して、対応するモデルとDWDアダプターを選びます。**長尺方式** に **Tela B** が表示されます。生成履歴で実際の方式とDWDデコードを確認できます。

ビルド済みの実行ファイルを別の場所に置く場合は、`TELA_DWD_WINDOW_BIN` にフルパスを指定できます。RTX 30／40向けには、上のビルド手順の `CMAKE_CUDA_ARCHITECTURES` をそれぞれ `86`／`89` に変更します。実測機はRTX 5060 Ti（SM120）です。[ソース差分](tela-dwd-windowed-v0.4.38.patch)とエンジンには [Sfumatoのライセンス](tela-x2-LICENSE.txt) が適用されます。
