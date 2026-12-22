# Diagnostic du live IA : vérifie Node, les fichiers, le port 8780 et la réponse du serveur. N'affiche jamais de clé.
$racine = Split-Path -Parent (Split-Path -Parent $PSScriptRoot)
$dossier = Join-Path $racine 'docs\live-ia'
Write-Host "=== Diagnostic du live IA ==="
Write-Host "Dossier : $dossier"
try { Write-Host ("Node.js : " + (node -v)) } catch { Write-Host "Node.js : INTROUVABLE (installe la version LTS sur nodejs.org)" }
foreach ($f in 'serveur.mjs','cerveau.mjs','evenements.mjs','scene.html','connaissances\kaislo.md','connaissances\veille.json') {
  $ok = Test-Path (Join-Path $dossier $f)
  Write-Host ("Fichier {0,-28} : {1}" -f $f, $(if ($ok) { 'ok' } else { 'MANQUANT (re-télécharge le ZIP dans un nouveau dossier)' }))
}
$ecoute = Get-NetTCPConnection -LocalPort 8780 -State Listen -ErrorAction SilentlyContinue
if ($ecoute) { Write-Host ("Port 8780 : occupé par le processus " + (($ecoute | Select-Object -ExpandProperty OwningProcess -Unique) -join ', ')) } else { Write-Host "Port 8780 : personne n'écoute (le serveur n'est PAS lancé)" }
try { $e = Invoke-RestMethod -Uri 'http://127.0.0.1:8780/api/etat' -TimeoutSec 3; Write-Host ("Serveur : repond. IA : " + $(if ($e.cle) { 'clé présente' } else { 'PAS DE CLÉ' }) + ", chat TikTok : " + $(if ($e.chat) { 'connecté' } else { 'non connecté' }) + ", dernière erreur : " + $(if ($e.erreur) { $e.erreur } else { 'aucune' })) }
catch { Write-Host ("Serveur : PAS DE REPONSE (" + $_.Exception.Message + ")") }
$journal = Join-Path $dossier 'journal-live.log'
if (Test-Path $journal) { Write-Host "--- 15 dernières lignes du journal ---"; Get-Content $journal -Tail 15 } else { Write-Host "Journal : aucun (le serveur n'a jamais tourné avec cette version)" }
