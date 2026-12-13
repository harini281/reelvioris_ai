@echo off
title REELFORGE AI
cd /d "%~dp0"
where python >nul 2>nul
if errorlevel 1 (
  echo Python is not installed. Install Python 3.10 or newer from https://www.python.org
  echo and tick "Add python.exe to PATH" during setup, then run this file again.
  pause
  exit /b 1
)
if not exist "apps\api\.venv\Scripts\python.exe" (
  echo First run: creating the Python environment...
  python -m venv "apps\api\.venv"
  if errorlevel 1 ( pause & exit /b 1 )
)
set PY="%~dp0apps\api\.venv\Scripts\python.exe"
echo Checking packages. The first run takes a minute or two...
%PY% -m pip install -q --disable-pip-version-check -r "apps\api\requirements.txt"
if errorlevel 1 ( echo Package install failed. Check your internet connection. & pause & exit /b 1 )
%PY% scripts\setup_env.py
%PY% scripts\build_web.py
%PY% scripts\run.py
pause
