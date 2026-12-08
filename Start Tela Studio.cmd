@echo off
setlocal
cd /d "%~dp0"
if exist "%~dp0tools\ffmpeg\bin\ffmpeg.exe" set "PATH=%~dp0tools\ffmpeg\bin;%PATH%"
if not defined TELA_BIN if exist "%~dp0engine\v0.4.38\bin\tela.exe" set "TELA_BIN=%~dp0engine\v0.4.38\bin\tela.exe"
if not defined TELA_NVFP4_BIN if exist "%~dp0engine\v0.4.38\bin\tela.exe" set "TELA_NVFP4_BIN=%~dp0engine\v0.4.38\bin\tela.exe"
powershell.exe -NoLogo -NoProfile -ExecutionPolicy Bypass -File "%~dp0setup\bootstrap.ps1"
set "studioExit=%errorlevel%"
if not "%studioExit%"=="0" pause
exit /b %studioExit%
