param(
    [ValidateRange(1, 65535)]
    [int]$MlPort = 8002,
    [ValidateRange(1, 65535)]
    [int]$BackendPort = 5000,
    [ValidateRange(1, 65535)]
    [int]$FrontendPort = 5175
)

$ErrorActionPreference = 'Stop'
$repoRoot = Split-Path -Parent $PSScriptRoot
$mlHealthUrl = "http://127.0.0.1:$MlPort/health"
$backendHealthUrl = "http://127.0.0.1:$BackendPort/api/health"
$frontendUrl = "http://127.0.0.1:$FrontendPort"
$logRoot = Join-Path ([System.IO.Path]::GetTempPath()) 'health-nova-ai'
New-Item -ItemType Directory -Path $logRoot -Force | Out-Null

function Test-HttpReady([string]$Url) {
    try {
        $response = Invoke-WebRequest -Uri $Url -UseBasicParsing -TimeoutSec 2
        return $response.StatusCode -eq 200
    } catch {
        return $false
    }
}

function Wait-ForHttp([string]$Url, [System.Diagnostics.Process]$Process, [string]$ServiceName) {
    for ($attempt = 0; $attempt -lt 60; $attempt++) {
        if ($Process -and $Process.HasExited) {
            throw "$ServiceName exited during startup. Check its log under $logRoot."
        }
        if (Test-HttpReady $Url) { return }
        Start-Sleep -Milliseconds 500
    }
    throw "$ServiceName did not become ready at $Url. Check its log under $logRoot."
}

if (-not (Test-HttpReady $mlHealthUrl)) {
    $mlLauncherLog = Join-Path $logRoot 'start-ml-service.out.log'
    $mlLauncherError = Join-Path $logRoot 'start-ml-service.err.log'
    $mlScript = Join-Path $PSScriptRoot 'start-ml-service.ps1'
    $mlLauncher = Start-Process -FilePath 'powershell.exe' -ArgumentList @(
        '-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', $mlScript, '-Port', [string]$MlPort
    ) -WorkingDirectory $repoRoot -WindowStyle Hidden -PassThru -Wait -RedirectStandardOutput $mlLauncherLog -RedirectStandardError $mlLauncherError
    if ($mlLauncher.ExitCode -ne 0) {
        throw "ML service startup failed. Check $mlLauncherError"
    }
}
Wait-ForHttp $mlHealthUrl $null 'ML service'

$backendProcess = $null
if (-not (Test-HttpReady $backendHealthUrl)) {
    $backendListener = Get-NetTCPConnection -State Listen -LocalPort $BackendPort -ErrorAction SilentlyContinue | Select-Object -First 1
    if ($backendListener) { throw "Backend port $BackendPort is already occupied but its health endpoint is not ready." }
    # Environment variables take precedence over backend/.env so the demo reliably
    # connects to this launcher's ML port and exposes only the two installed models.
    $env:PORT = [string]$BackendPort
    $env:ML_SERVICE_URL = "http://127.0.0.1:$MlPort"
    $env:ENABLE_SKIN_LESION_PREDICTION = 'true'
    $env:ENABLE_BREAST_ULTRASOUND_PREDICTION = 'true'
    $env:ENABLE_RETINAL_FUNDUS_PREDICTION = 'false'
    $env:ENABLE_CHEST_XRAY_PREDICTION = 'false'
    $env:ENABLE_LIVER_CT_ULTRASOUND_PREDICTION = 'false'
    $env:ENABLE_THYROID_ULTRASOUND_PREDICTION = 'false'
    $env:ENABLE_BRAIN_MRI_PREDICTION = 'false'
    $backendProcess = Start-Process -FilePath $env:ComSpec -ArgumentList @('/d', '/c', 'npm.cmd start') -WorkingDirectory (Join-Path $repoRoot 'backend') -WindowStyle Hidden -PassThru -RedirectStandardOutput (Join-Path $logRoot 'backend.out.log') -RedirectStandardError (Join-Path $logRoot 'backend.err.log')
    Wait-ForHttp $backendHealthUrl $backendProcess 'Backend'
}

$frontendProcess = $null
if (-not (Test-HttpReady $frontendUrl)) {
    $frontendListener = Get-NetTCPConnection -State Listen -LocalPort $FrontendPort -ErrorAction SilentlyContinue | Select-Object -First 1
    if ($frontendListener) { throw "Frontend port $FrontendPort is already occupied but Vite is not ready." }
    $env:VITE_API_URL = "http://127.0.0.1:$BackendPort/api"
    $env:VITE_DEV_PORT = [string]$FrontendPort
    $env:VITE_ENABLE_SKIN_LESION = 'true'
    $env:VITE_ENABLE_BREAST_ULTRASOUND = 'true'
    $env:VITE_ENABLE_RETINAL_FUNDUS = 'false'
    $env:VITE_ENABLE_CHEST_XRAY = 'false'
    $env:VITE_ENABLE_LIVER_CT_ULTRASOUND = 'false'
    $env:VITE_ENABLE_THYROID_ULTRASOUND = 'false'
    $env:VITE_ENABLE_BRAIN_MRI = 'false'
    $frontendProcess = Start-Process -FilePath $env:ComSpec -ArgumentList @('/d', '/c', "npm.cmd run dev -- --host 127.0.0.1 --port $FrontendPort") -WorkingDirectory (Join-Path $repoRoot 'frontend') -WindowStyle Hidden -PassThru -RedirectStandardOutput (Join-Path $logRoot 'frontend.out.log') -RedirectStandardError (Join-Path $logRoot 'frontend.err.log')
    Wait-ForHttp $frontendUrl $frontendProcess 'Frontend'
}

$backendPid = if ($backendProcess) { $backendProcess.Id } else { 'already-running' }
$frontendPid = if ($frontendProcess) { $frontendProcess.Id } else { 'already-running' }
Write-Output "ML service: $mlHealthUrl (skin lesion and breast ultrasound enabled; four imaging scaffolds remain 503-gated)."
Write-Output "Backend: $backendHealthUrl (PID $backendPid)."
Write-Output "Frontend: $frontendUrl (PID $frontendPid)."
