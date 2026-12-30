param(
    [int]$DebounceSeconds = 5
)

$RepoPath = Split-Path -Parent $PSScriptRoot
Set-Location -Path $RepoPath

Write-Host "=============================================" -ForegroundColor Cyan
Write-Host "  Ghurbo64 GitHub Auto-Sync Watcher" -ForegroundColor Cyan
Write-Host "  Watching: $RepoPath" -ForegroundColor Gray
Write-Host "  Remote  : origin (branch: main)" -ForegroundColor Gray
Write-Host "  Press Ctrl+C to stop watching." -ForegroundColor Gray
Write-Host "=============================================" -ForegroundColor Cyan

# Ensure we are inside a git repo
if (-not (Test-Path (Join-Path $RepoPath ".git"))) {
    Write-Host "[ERROR] Not a git repository: $RepoPath" -ForegroundColor Red
    exit 1
}

$IgnorePattern = '\\(\.git|node_modules|\.next|out|build|\.ghurbo64-data)\\|(^|\\)\.env($|\.)|\.(tmp|swp|lock~)$'
$Script:PendingSync = $false
$Script:LastEventTime = Get-Date

function Invoke-GitSync {
    $status = git status --porcelain
    if ([string]::IsNullOrWhiteSpace($status)) {
        return
    }

    $lines = $status -split "`n" | Where-Object { $_ -and $_.Trim().Length -gt 0 }
    $count = $lines.Count
    $timestamp = Get-Date -Format "yyyy-MM-dd HH:mm:ss"

    Write-Host "[$timestamp] Detected $count change(s). Syncing to GitHub..." -ForegroundColor Yellow

    git add -A | Out-Null

    # Check if there is still anything staged after .gitignore filtering
    $staged = git diff --cached --name-only
    if ([string]::IsNullOrWhiteSpace($staged)) {
        return
    }

    $commitMsg = "Auto-sync: update $count file(s) ($timestamp)"
    git commit -m $commitMsg | Out-Null
    $pushOutput = git push origin main 2>&1

    if ($LASTEXITCODE -eq 0) {
        Write-Host "[$timestamp] Synced successfully -> $commitMsg" -ForegroundColor Green
    } else {
        Write-Host "[$timestamp] Push failed! Check your connection or git credentials:" -ForegroundColor Red
        Write-Host $pushOutput -ForegroundColor DarkRed
    }
}

# Sync any existing uncommitted changes on startup
Invoke-GitSync

$Watcher = New-Object System.IO.FileSystemWatcher
$Watcher.Path = $RepoPath
$Watcher.IncludeSubdirectories = $true
$Watcher.EnableRaisingEvents = $true
$Watcher.NotifyFilter = [System.IO.NotifyFilters]::FileName -bor
                        [System.IO.NotifyFilters]::DirectoryName -bor
                        [System.IO.NotifyFilters]::LastWrite

$Action = {
    $fullPath = $Event.SourceEventArgs.FullPath
    if ($fullPath -notmatch $IgnorePattern) {
        $Script:PendingSync = $true
        $Script:LastEventTime = Get-Date
    }
}

$Handlers = @(
    Register-ObjectEvent $Watcher "Created" -Action $Action
    Register-ObjectEvent $Watcher "Changed" -Action $Action
    Register-ObjectEvent $Watcher "Deleted" -Action $Action
    Register-ObjectEvent $Watcher "Renamed" -Action $Action
)

try {
    while ($true) {
        Start-Sleep -Seconds 1
        if ($Script:PendingSync) {
            $elapsed = ((Get-Date) - $Script:LastEventTime).TotalSeconds
            if ($elapsed -ge $DebounceSeconds) {
                $Script:PendingSync = $false
                Invoke-GitSync
            }
        }
    }
} finally {
    $Watcher.EnableRaisingEvents = $false
    foreach ($h in $Handlers) {
        Unregister-Event -SubscriptionId $h.Id -ErrorAction SilentlyContinue
    }
    $Watcher.Dispose()
    Write-Host "Auto-sync stopped." -ForegroundColor Gray
}
