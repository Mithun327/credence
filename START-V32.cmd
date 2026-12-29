@echo off
setlocal
cd /d "%~dp0"
echo Credence V32 - local practice with an isolated test database
echo Use the included examples only. No access to your Supabase project.
set "CREDENCE_DB_MODE=sqlite"
set "CREDENCE_ENV=local"
set "CREDENCE_LAB_ENABLED=true"
set "CREDENCE_SIGNUPS=open"
set "REQUIRE_EMAIL_VERIFICATION=false"
set "HOST=127.0.0.1"
set "PORT=8032"
if exist .env (
 echo Extract a fresh copy without .env for the practice launch. See V32.txt for your existing database.
 goto fail
)
if exist backend\credence.db if not exist .practice32 (
 echo This folder already contains a local database. Use a fresh extraction or see V32.txt.
 goto fail
)
docker info >nul 2>&1
if errorlevel 1 (
 echo Start Docker Desktop with Linux containers first.
 goto fail
)
py -m pip install -r requirements.txt || goto fail
docker build -t credence-lab:32 runner || goto fail
py tests\docker32.py || goto fail
py -c "import sys;sys.path.insert(0,'backend');import server" || goto fail
echo Local practice database>.practice32
start "Credence test worker" cmd /k py backend\worker32.py
echo Visit http://127.0.0.1:8032 after the server starts.
py backend\server.py
exit /b
:fail
echo Setup stopped. No build will be graded by this launcher.
pause
exit /b 1
