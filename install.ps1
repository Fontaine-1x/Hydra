param(
    [switch]$Copy,
    [switch]$Uninstall
)

$ErrorActionPreference = 'Stop'
$source = $PSScriptRoot
$target = Join-Path $env:APPDATA 'Adobe\CEP\extensions\Hydra'

function Remove-Install {
    if (-not (Test-Path $target)) { return }
    $item = Get-Item $target -Force
    if ($item.Attributes -band [IO.FileAttributes]::ReparsePoint) {
        cmd /c rmdir "$target" | Out-Null
    } else {
        Remove-Item $target -Recurse -Force
    }
}

if ($Uninstall) {
    Remove-Install
    Write-Host 'Hydra removed.'
    return
}

foreach ($version in 10..13) {
    $key = "HKCU:\Software\Adobe\CSXS.$version"
    if (-not (Test-Path $key)) { New-Item -Path $key -Force | Out-Null }
    Set-ItemProperty -Path $key -Name PlayerDebugMode -Value '1' -Type String
}

New-Item -ItemType Directory -Force -Path (Split-Path $target) | Out-Null
Remove-Install

if ($Copy) {
    Copy-Item $source $target -Recurse
    Write-Host "Hydra copied to $target"
} else {
    New-Item -ItemType Junction -Path $target -Target $source | Out-Null
    Write-Host "Hydra linked to $target"
}

Write-Host 'Restart After Effects, then open Window > Extensions > Hydra.'
