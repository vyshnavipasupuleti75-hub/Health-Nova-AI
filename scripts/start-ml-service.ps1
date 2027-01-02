param(
    [ValidateRange(1, 65535)]
    [int]$Port = 8002
)

$ErrorActionPreference = 'Stop'
$repoRoot = Split-Path -Parent $PSScriptRoot
$mlRoot = Join-Path $repoRoot 'ml-service'
$backendEnvPath = Join-Path $repoRoot 'backend\.env'

$listener = Get-NetTCPConnection -State Listen -LocalPort $Port -ErrorAction SilentlyContinue | Select-Object -First 1
if ($listener) {
    throw "Port $Port is already in use by PID $($listener.OwningProcess). Stop that process before starting this service."
}

$pythonCandidates = @()
if ($env:HN_ML_PYTHON) { $pythonCandidates += $env:HN_ML_PYTHON }
$pythonCandidates += @(
    (Join-Path $mlRoot '.venv\Scripts\python.exe'),
    (Join-Path $mlRoot '.env\Scripts\python.exe'),
    'D:\hn-ml\venv\Scripts\python.exe'
)
$systemPython = Get-Command python -ErrorAction SilentlyContinue
if ($systemPython) { $pythonCandidates += $systemPython.Source }

$python = $null
foreach ($candidate in ($pythonCandidates | Select-Object -Unique)) {
    if (-not (Test-Path -LiteralPath $candidate -PathType Leaf)) { continue }
    $probeInfo = [System.Diagnostics.ProcessStartInfo]::new()
    $probeInfo.FileName = $candidate
    $probeInfo.Arguments = '-c "import torch, torchvision, fastapi, uvicorn"'
    $probeInfo.UseShellExecute = $false
    $probeInfo.CreateNoWindow = $true
    $probeInfo.RedirectStandardOutput = $true
    $probeInfo.RedirectStandardError = $true
    $probe = [System.Diagnostics.Process]::Start($probeInfo)
    $null = $probe.StandardOutput.ReadToEnd()
    $null = $probe.StandardError.ReadToEnd()
    $probe.WaitForExit()
    if ($probe.ExitCode -eq 0) {
        $python = $candidate
        break
    }
}
if (-not $python) {
    throw 'No Python runtime with working torch, torchvision, FastAPI, and Uvicorn was found. Set HN_ML_PYTHON to that interpreter.'
}

$apiKey = $env:ML_SERVICE_API_KEY
if (-not $apiKey -and (Test-Path -LiteralPath $backendEnvPath -PathType Leaf)) {
    $keyLine = Get-Content -LiteralPath $backendEnvPath | Where-Object { $_ -match '^ML_SERVICE_API_KEY=' } | Select-Object -First 1
    if ($keyLine -match '^ML_SERVICE_API_KEY=(.*)$') {
        $apiKey = $Matches[1].Trim()
        if (($apiKey.StartsWith('"') -and $apiKey.EndsWith('"')) -or ($apiKey.StartsWith("'") -and $apiKey.EndsWith("'"))) {
            $apiKey = $apiKey.Substring(1, $apiKey.Length - 2)
        }
    }
}
if (-not $apiKey) {
    throw 'Set ML_SERVICE_API_KEY in the process environment or backend/.env before starting the ML service.'
}

$env:ML_SERVICE_API_KEY = $apiKey
$env:ENABLE_SKIN_LESION_MODEL = 'true'
$env:ENABLE_BREAST_ULTRASOUND_MODEL = 'true'
$env:ENABLE_RETINAL_FUNDUS_MODEL = 'false'
$env:ENABLE_CHEST_XRAY_MODEL = 'false'
$env:ENABLE_LIVER_CT_ULTRASOUND_MODEL = 'false'
$env:ENABLE_THYROID_ULTRASOUND_MODEL = 'false'
$env:ENABLE_BRAIN_MRI_MODEL = 'false'

$logRoot = Join-Path ([System.IO.Path]::GetTempPath()) 'health-nova-ai'
New-Item -ItemType Directory -Path $logRoot -Force | Out-Null
$stdoutPath = Join-Path $logRoot "ml-service-$Port.out.log"
$stderrPath = Join-Path $logRoot "ml-service-$Port.err.log"
$arguments = @('-m', 'uvicorn', 'hn_ml.service:app', '--host', '127.0.0.1', '--port', [string]$Port)
$process = Start-Process -FilePath $python -ArgumentList $arguments -WorkingDirectory $mlRoot -WindowStyle Hidden -PassThru -RedirectStandardOutput $stdoutPath -RedirectStandardError $stderrPath

$healthUrl = "http://127.0.0.1:$Port/health"
$ready = $false
for ($attempt = 0; $attempt -lt 40; $attempt++) {
    Start-Sleep -Milliseconds 500
    if ($process.HasExited) {
        throw "ML service exited during startup. Check $stderrPath"
    }
    try {
        $response = Invoke-RestMethod -Uri $healthUrl -TimeoutSec 2
        if ($response.status -eq 'ok') { $ready = $true; break }
    } catch { }
}
if (-not $ready) {
    Stop-Process -Id $process.Id -Force -ErrorAction SilentlyContinue
    throw "ML service did not become healthy at $healthUrl. Check $stderrPath"
}

Write-Output "ML service is healthy at $healthUrl (PID $($process.Id))."
Write-Output 'Enabled: skin lesion, breast ultrasound. Disabled: retinal fundus, chest X-ray, liver CT/ultrasound, thyroid ultrasound, brain MRI.'
