$ErrorActionPreference = "Stop"
Set-Location $PSScriptRoot

$venvPython = Join-Path $PSScriptRoot ".venv\Scripts\python.exe"
if (-not (Test-Path $venvPython)) {
    Write-Host "Creating Python virtual environment..."
    & "C:\Users\tahaa\AppData\Local\Python\pythoncore-3.15-64\python.exe" -m venv .venv
    & $venvPython -m pip install --upgrade pip
    & $venvPython -m pip install -r requirements.txt
}

$tokenFile = Join-Path $PSScriptRoot ".pcc_token"
if (Test-Path $tokenFile) {
    $token = (Get-Content $tokenFile -Raw).Trim()
    Write-Host "Pairing Token: $token"
}

& $venvPython -m uvicorn app.main:app --host 0.0.0.0 --port 8765
