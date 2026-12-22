@echo off
rem Double-clic : télécharge la dernière version du live IA et remplace les fichiers du dossier docs\live-ia
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0mettre-a-jour.ps1"
pause
