# Lance le live IA : demande la clé API (masquée), ouvre la page puis démarre le serveur.
# La clé reste seulement dans cette fenêtre et disparaît quand tu la fermes.
$ErrorActionPreference = 'Stop'
$racine = Split-Path -Parent (Split-Path -Parent $PSScriptRoot)
Set-Location $racine
if (-not (Get-Command node -ErrorAction SilentlyContinue)) { Write-Host "Node.js n'est pas installé (nodejs.org, version LTS)."; exit 1 }
$cle = Read-Host "Colle ta cle API (elle ne s'affiche pas)" -AsSecureString
$env:ANTHROPIC_API_KEY = [Runtime.InteropServices.Marshal]::PtrToStringAuto([Runtime.InteropServices.Marshal]::SecureStringToBSTR($cle))
Start-Job { Start-Sleep -Seconds 2; Start-Process "http://127.0.0.1:8780/" } | Out-Null
node docs/live-ia/serveur.mjs
