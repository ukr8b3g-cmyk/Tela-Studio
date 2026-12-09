@echo off
setlocal
cd /d "%~dp0"
if exist "%~dp0tools\ffmpeg\bin\ffmpeg.exe" set "PATH=%~dp0tools\ffmpeg\bin;%PATH%"
powershell.exe -NoLogo -NoProfile -ExecutionPolicy Bypass -File "%~dp0setup\bootstrap.ps1"
set "studioExit=%errorlevel%"
if not "%studioExit%"=="0" pause
exit /b %studioExit%
