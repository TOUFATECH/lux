# Installation de LUX sous Windows (PowerShell 5.1 ou 7).
#   irm https://raw.githubusercontent.com/TOUFATECH/lux/main/install/install.ps1 | iex
#   ou, avec un nom de projet : & ([scriptblock]::Create((irm https://raw.githubusercontent.com/TOUFATECH/lux/main/install/install.ps1))) mon-site
# 1. Vérifie Node.js (22 minimum, 26 LTS conseillé) et propose de l'installer s'il manque (winget).
# 2. Crée le projet avec « npm create @toufatech/lux@latest ».
$ErrorActionPreference = "Stop"
$NodeMin = 22
$NodeConseille = 26

Write-Host ""
Write-Host "  LUX — installation (Windows $([Environment]::OSVersion.Version), $env:PROCESSOR_ARCHITECTURE)" -ForegroundColor Magenta
Write-Host ""

function Get-NodeMajor {
  $node = Get-Command node -ErrorAction SilentlyContinue
  if (-not $node) { return 0 }
  return [int](& node -p "process.versions.node.split('.')[0]")
}

# Recharge le PATH après une installation (sans rouvrir le terminal).
function Update-Path {
  $env:Path = [Environment]::GetEnvironmentVariable("Path", "Machine") + ";" + [Environment]::GetEnvironmentVariable("Path", "User")
}

$major = Get-NodeMajor
if ($major -lt $NodeMin) {
  if ($major -eq 0) { Write-Host "  ✗ Node.js n'est pas installé." -ForegroundColor Red }
  else { Write-Host "  ✗ Node.js $(node -v) est trop ancien (minimum $NodeMin)." -ForegroundColor Red }

  $winget = Get-Command winget -ErrorAction SilentlyContinue
  $reponse = ""
  if ($winget -and [Environment]::UserInteractive -and -not $env:CI) {
    $reponse = Read-Host "  Installer Node.js LTS maintenant avec winget ? (o/n)"
  }
  if ($reponse -match "^[oOyY]") {
    winget install --id OpenJS.NodeJS.LTS --exact --accept-source-agreements --accept-package-agreements
    Update-Path
  } else {
    Write-Host ""
    Write-Host "  Installe Node.js $NodeConseille LTS puis relance ce script :"
    Write-Host "    winget install OpenJS.NodeJS.LTS"
    Write-Host "    ou https://nodejs.org (installeur .msi)"
    Write-Host ""
    exit 1
  }
  if ((Get-NodeMajor) -lt $NodeMin) {
    Write-Host "  Node.js installé : ferme et rouvre PowerShell, puis relance ce script." -ForegroundColor Yellow
    exit 1
  }
}
Write-Host "  ✓ Node.js $(node -v) — npm $(npm -v)" -ForegroundColor Green
if ((Get-NodeMajor) -lt $NodeConseille) { Write-Host "    (conseillé : Node.js $NodeConseille LTS)" -ForegroundColor DarkGray }

# Création du projet (LUX_CREATE_PACKAGE : paquet local, pour les tests).
if ($env:LUX_CREATE_PACKAGE) {
  & npm exec --yes --package="$env:LUX_CREATE_PACKAGE" -- create-lux @args
} else {
  & npm create "@toufatech/lux@latest" -- @args
}
exit $LASTEXITCODE
