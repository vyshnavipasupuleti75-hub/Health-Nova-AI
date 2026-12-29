# Session-only setup for the ML service on a machine whose C: drive is nearly full.
# Dot-source it (note the leading dot):   . .\scripts\dev-env.ps1
# - temp files and the pip cache go to D: for THIS terminal only (no machine-wide change)
# - the virtual environment lives OUTSIDE the OneDrive folder, so OneDrive never syncs ~hundreds of MB of packages
# - the execution policy is relaxed for THIS process only, so Activate.ps1 can load; it reverts when the terminal closes
param([string]$Root = 'D:\hn-ml', [string]$Python = '3.12')

New-Item -ItemType Directory -Force "$Root\tmp", "$Root\pipcache" | Out-Null
$env:TEMP = "$Root\tmp"; $env:TMP = "$Root\tmp"; $env:PIP_CACHE_DIR = "$Root\pipcache"
$env:PYTHONDONTWRITEBYTECODE = '1'
Set-ExecutionPolicy -Scope Process -ExecutionPolicy Bypass -Force

$venv = "$Root\venv"
if (-not (Test-Path "$venv\Scripts\python.exe")) { py "-$Python" -m venv $venv }
& "$venv\Scripts\Activate.ps1"
Write-Host "venv: $venv  |  $(python --version)  |  TEMP=$env:TEMP  |  pip cache=$env:PIP_CACHE_DIR"
Write-Host 'Next: python -m pip install -r requirements.txt ; python -m pytest tests -q'
