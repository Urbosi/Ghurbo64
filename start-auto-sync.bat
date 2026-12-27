@echo off
title TripNest GitHub Auto-Sync
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0scripts\auto-sync-github.ps1"
pause
