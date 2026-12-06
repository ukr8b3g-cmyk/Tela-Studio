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
node.exe "%~dp0studio\server.mjs" --open
if errorlevel 1 pause
