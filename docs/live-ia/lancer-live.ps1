# Lance le live IA : demande la clé API (masquée), ouvre la page puis démarre le serveur.
# Facultatif : lit aussi le chat de ton live TikTok (bibliothèque non officielle, voir LISEZMOI.md).
# Les clés restent seulement dans ces fenêtres et disparaissent quand tu les fermes.
$ErrorActionPreference = 'Stop'
$racine = Split-Path -Parent (Split-Path -Parent $PSScriptRoot)
Set-Location $racine
if (-not (Get-Command node -ErrorAction SilentlyContinue)) { Write-Host "Node.js n'est pas installé (nodejs.org, version LTS)."; exit 1 }
function Lire-Secret($invite) {
  $s = Read-Host $invite -AsSecureString
  return [Runtime.InteropServices.Marshal]::PtrToStringAuto([Runtime.InteropServices.Marshal]::SecureStringToBSTR($s))
}
$maj = Read-Host "Mettre a jour le live depuis GitHub avant de lancer ? (O/N)"
if ($maj -match '^[oOyY]') { & "$PSScriptRoot\mettre-a-jour.ps1" }
$env:ANTHROPIC_API_KEY = Lire-Secret "Colle ta cle API Claude (elle ne s'affiche pas)"

$compte = Read-Host "Compte TikTok dont lire le chat, sans @ (laisse vide pour le chat manuel)"
if ($compte) {
  $env:TIKTOK_COMPTE = $compte.TrimStart('@').Trim()
  $euler = Lire-Secret "Cle Euler Stream (facultative, Entree pour passer)"
  if ($euler) { $env:EULER_API_KEY = $euler }
  if (-not (Test-Path "docs/live-ia/node_modules/tiktok-live-connector")) { npm install --prefix docs/live-ia }
  Start-Process node -ArgumentList "docs/live-ia/lecteur-chat.mjs"
}

$vertical = Read-Host "Mode diffusion vertical pour TikTok LIVE Studio mobile ? (O/N)"
$adresse = "http://127.0.0.1:8780/"
if ($vertical -match '^[oOyY]') { $adresse = $adresse + "?diffusion=1" }
Start-Job -ArgumentList $adresse { param($u) Start-Sleep -Seconds 2; Start-Process $u } | Out-Null
node docs/live-ia/serveur.mjs
