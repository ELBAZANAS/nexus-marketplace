param([switch]$CheckOnly)

$ErrorActionPreference = 'Stop'
Set-Location -LiteralPath $PSScriptRoot
$port = if ($env:PORT) { [int]$env:PORT } else { 3000 }
foreach ($file in '.env', '.env.local') {
    if (Test-Path -LiteralPath $file) {
        foreach ($line in Get-Content -LiteralPath $file) {
            if ($line -match '^\s*PORT\s*=\s*["'']?(\d+)') { $port = [int]$Matches[1] }
        }
    }
}
function Test-NexusServer {
    try {
        $health = Invoke-RestMethod -Uri "http://127.0.0.1:$port/api/health" -TimeoutSec 1
        return $health.app -eq 'nexus-marketplace'
    } catch { return $false }
}
try {
    if (-not (Test-NexusServer)) {
        if (-not (Test-Path -LiteralPath 'dist\client\index.html')) {
            throw 'Run npm ci and npm run build in the project folder first.'
        }
        $server = Start-Process -FilePath (Get-Command node.exe).Source -WorkingDirectory $PSScriptRoot -WindowStyle Hidden -ArgumentList 'dist/server.cjs','--production' -PassThru
        for ($i = 0; $i -lt 32; $i++) {
            Start-Sleep -Milliseconds 250
            if ((Test-NexusServer) -or $server.HasExited) { break }
        }
    }
    if (-not (Test-NexusServer)) { throw "Could not start Nexus Marketplace. Check port $port and the installed dependencies." }
    if ($CheckOnly) {
        Write-Output "Verified Nexus Marketplace on port $port"
    } else {
        Start-Process -FilePath "http://localhost:$port/"
    }
} catch {
    if ($CheckOnly) { throw }
    (New-Object -ComObject WScript.Shell).Popup($_.Exception.Message, 0, 'Nexus Marketplace', 16) | Out-Null
} finally {
    if ($CheckOnly -and $server -and -not $server.HasExited) { $server.Kill() }
}
