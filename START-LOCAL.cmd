@echo off
setlocal
cd /d "%~dp0"
echo Credence V33 - safe local launch
if exist .env (
 echo Use a fresh extraction with no .env. See LAUNCH-V33.md for deployment.
 goto fail
)
if exist backend\credence.db if not exist .practice33 (
 echo Existing database detected. Use a fresh extraction to preserve it.
 goto fail
)
where py >nul 2>&1 || (
 echo Install Python 3.12 or 3.13 with the Windows launcher from python.org.
 goto fail
)
set "CREDENCE_ENV=local"
set "CREDENCE_DB_MODE=sqlite"
set "CREDENCE_SIGNUPS=open"
set "CREDENCE_LAB_ENABLED=false"
set "REQUIRE_EMAIL_VERIFICATION=false"
set "GOOGLE_CLIENT_ID="
set "CREDENCE_ADMIN_IDS="
set "CREDENCE_ASSESSOR_IDS="
set "SMTP_HOST="
set "HOST=127.0.0.1"
set "PORT=8033"
if not exist .venv\Scripts\python.exe (
 py -3.13 --version >nul 2>&1
 if not errorlevel 1 (
  py -3.13 -m venv .venv || goto fail
 ) else (
  py -3.12 --version >nul 2>&1
  if errorlevel 1 (
   echo Install Python 3.12 or 3.13 and rerun this launcher.
   goto fail
  )
  py -3.12 -m venv .venv || goto fail
 )
)
.venv\Scripts\python.exe -m pip install -r requirements.txt || goto fail
echo Local test database>.practice33
echo Open http://127.0.0.1:8033 after startup.
.venv\Scripts\python.exe backend\server.py
if errorlevel 1 goto fail
exit /b
:fail
echo Setup stopped. Read the error above and send it to support.
pause
exit /b 1
