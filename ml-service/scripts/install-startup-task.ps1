# Registers a per-user Task Scheduler task that starts the ML service when YOU log in.
#   cd ml-service ; .\scripts\install-startup-task.ps1            install / update
#   .\scripts\install-startup-task.ps1 -Remove                    uninstall
# Runs as your own account with normal (non-elevated) rights; no administrator permission is normally needed.
# Only the script path is stored in the task. The API key stays in backend/.env and is read at start time.
param([switch]$Remove, [string]$LogFile = 'D:\hn-ml\logs\ml-service.log')
$name = 'HealthNova-ML-Service'

if ($Remove) { Unregister-ScheduledTask -TaskName $name -Confirm:$false -ErrorAction Stop; Write-Host "Removed task '$name'."; return }

$script = (Resolve-Path (Join-Path $PSScriptRoot 'start-service.ps1')).Path
$action = New-ScheduledTaskAction -Execute 'powershell.exe' -WorkingDirectory (Split-Path $PSScriptRoot) `
  -Argument "-NoProfile -NonInteractive -WindowStyle Hidden -ExecutionPolicy Bypass -File `"$script`" -LogFile `"$LogFile`""
$me = "$env:USERDOMAIN\$env:USERNAME"
$trigger = New-ScheduledTaskTrigger -AtLogOn -User $me
$settings = New-ScheduledTaskSettingsSet -MultipleInstances IgnoreNew -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries `
  -StartWhenAvailable -ExecutionTimeLimit ([TimeSpan]::Zero) -RestartCount 3 -RestartInterval (New-TimeSpan -Minutes 1)
$principal = New-ScheduledTaskPrincipal -UserId $me -LogonType Interactive -RunLevel Limited
Register-ScheduledTask -TaskName $name -Action $action -Trigger $trigger -Settings $settings -Principal $principal `
  -Description 'Starts the Health Nova ML service (127.0.0.1:8001) at logon.' -Force | Out-Null
Write-Host "Task '$name' registered for $me. Log: $LogFile"
Write-Host "Start it now with:  Start-ScheduledTask -TaskName $name"
