@echo off
setlocal
cd /d "%~dp0"
where node.exe >nul 2>&1
if errorlevel 1 (
  echo Node.js was not found. See README.md for installation and PATH setup.
  pause
  exit /b 1
)
if exist "%~dp0tools\ffmpeg\bin\ffmpeg.exe" set "PATH=%~dp0tools\ffmpeg\bin;%PATH%"
where ffmpeg.exe >nul 2>&1 || echo FFmpeg was not found. See README.md before generating video.
where ffprobe.exe >nul 2>&1 || echo FFprobe was not found. See README.md before generating video.
if not defined TELA_BIN if exist "%~dp0engine\v0.4.38\bin\tela.exe" set "TELA_BIN=%~dp0engine\v0.4.38\bin\tela.exe"
if not defined TELA_NVFP4_BIN if exist "%~dp0engine\v0.4.38\bin\tela.exe" set "TELA_NVFP4_BIN=%~dp0engine\v0.4.38\bin\tela.exe"
node.exe "%~dp0studio\server.mjs" --open
if errorlevel 1 pause
