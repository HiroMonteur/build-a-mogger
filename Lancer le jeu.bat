@echo off
cd /d "%~dp0"
start "" http://localhost:3000
node start.js
pause
