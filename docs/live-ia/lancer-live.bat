@echo off
rem Double-clic : lance le live IA (demande la clé, ouvre la page, démarre le serveur)
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0lancer-live.ps1"
pause
