# Starts the ML service on 127.0.0.1:8001 using the SAME key the backend uses (read from backend/.env, never printed or logged).
#   Manual:     cd ml-service ; .\scripts\start-service.ps1            (leave the terminal open; Ctrl+C stops it)
#   At logon:   run by the "HealthNova-ML-Service" scheduled task with -LogFile (see install-startup-task.ps1)
# Safe to run twice: if something already listens on the port, it exits without starting a second copy.
param([string]$LogFile = '', [int]$Port = 8001)

function Write-Log([string]$m) {
  $line = "$(Get-Date -Format 'yyyy-MM-dd HH:mm:ss') $m"
  if ($LogFile) { Add-Content -Path $LogFile -Value $line } else { Write-Host $line }
}
if ($LogFile) {
  New-Item -ItemType Directory -Force (Split-Path $LogFile) | Out-Null
  if ((Test-Path $LogFile) -and (Get-Item $LogFile).Length -gt 1MB) { Move-Item $LogFile "$LogFile.old" -Force }
}

try {
  if (Get-NetTCPConnection -State Listen -LocalPort $Port -ErrorAction SilentlyContinue) {
    Write-Log "Port $Port is already in use (ML service already running?). Not starting a second copy."
    exit 0
  }

  . "$PSScriptRoot\dev-env.ps1" *> $null              # D: venv, session-only temp/cache + execution policy

  $envFile = Join-Path $PSScriptRoot '..\..\backend\.env'
  $match = if (Test-Path $envFile) { Select-String -Path $envFile -Pattern '^ML_SERVICE_API_KEY=(.+)$' | Select-Object -First 1 }
  if (-not $match) { throw "ML_SERVICE_API_KEY is not set in backend/.env (see docs/ML.md, 'Configuration')." }
  $env:ML_SERVICE_API_KEY = $match.Matches[0].Groups[1].Value.Trim()

  Set-Location (Join-Path $PSScriptRoot '..')
  Write-Log "Starting ML service on 127.0.0.1:$Port"
  if ($LogFile) {
    # uvicorn's own output goes to <LogFile>.service.log (plain UTF-8); request lines never include headers or the key
    $svc = [IO.Path]::ChangeExtension($LogFile, '.service.log')
    $p = Start-Process -FilePath (Get-Command python).Source -ArgumentList "-m uvicorn hn_ml.service:app --host 127.0.0.1 --port $Port" `
      -NoNewWindow -Wait -PassThru -RedirectStandardOutput "$svc.out" -RedirectStandardError $svc
    $LASTEXITCODE = $p.ExitCode
  }
  else { python -m uvicorn hn_ml.service:app --host 127.0.0.1 --port $Port }
  Write-Log "ML service stopped (exit code $LASTEXITCODE)"
} catch {
  Write-Log "ERROR: $($_.Exception.Message)"      # messages name the problem, never the key
  exit 1
}
