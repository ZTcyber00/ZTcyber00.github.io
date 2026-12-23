@echo off
chcp 65001 >nul
cd /d "%~dp0"
echo ============================================
echo   Tasyc PC Companion - Kurulum ve Baslatma
echo ============================================
echo.

if not exist ".venv\Scripts\python.exe" (
    echo [1/3] Sanal Python ortami (.venv) olusturuluyor...
    python -m venv .venv
    if errorlevel 1 (
        echo HATA: Python 3 bulunamadi! Lutfen https://python.org adresinden Python 3 kurun.
        pause
        exit /b 1
    )
)

echo [2/3] Gerekli kutuphaneler yukleniyor...
".venv\Scripts\python.exe" -m pip install --upgrade pip -q
".venv\Scripts\python.exe" -m pip install -r requirements.txt -q

echo [3/3] Tasyc PC Companion baslatiliyor (http://0.0.0.0:8765)...
echo.
if exist ".pcc_token" (
    set /p TOKEN=<.pcc_token
    echo Eslestirme Token'iniz: %TOKEN%
)
echo.
".venv\Scripts\python.exe" -m uvicorn app.main:app --host 0.0.0.0 --port 8765
pause
