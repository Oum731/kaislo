@echo off
rem Double-clic : affiche l'état du live IA (Node, fichiers, port 8780, serveur, journal), sans aucune clé
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0diagnostic.ps1"
pause
