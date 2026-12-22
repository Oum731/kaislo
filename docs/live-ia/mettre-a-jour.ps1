# Met à jour le dossier docs/live-ia depuis GitHub (branche principale), sans toucher à node_modules.
# Les fichiers .bat et ce script ne sont pas remplacés pendant qu'ils tournent.
$ErrorActionPreference = 'Stop'
$racine = Split-Path -Parent (Split-Path -Parent $PSScriptRoot)
$tmp = Join-Path $env:TEMP ("kaislo-maj-" + [guid]::NewGuid().ToString('N'))
New-Item -ItemType Directory -Path $tmp | Out-Null
try {
  $zip = Join-Path $tmp 'kaislo.zip'
  Write-Host "Téléchargement de la dernière version..."
  Invoke-WebRequest -Uri 'https://codeload.github.com/Oum731/kaislo/zip/refs/heads/main' -OutFile $zip -UseBasicParsing
  Expand-Archive -Path $zip -DestinationPath $tmp
  $src = Join-Path $tmp 'kaislo-main\docs\live-ia'
  if (-not (Test-Path $src)) { throw "Dossier docs\live-ia introuvable dans l'archive." }
  $dest = Join-Path $racine 'docs\live-ia'
  robocopy $src $dest /E /XD node_modules /XF *.bat mettre-a-jour.ps1 /NFL /NDL /NJH /NJS | Out-Null
  if ($LASTEXITCODE -ge 8) { throw "Copie impossible (code $LASTEXITCODE)." }
  Write-Host "Mise à jour terminée."
} finally {
  Remove-Item -Path $tmp -Recurse -Force -ErrorAction SilentlyContinue
}
