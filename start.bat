@echo off
rem Starts Penned locally and opens it in your browser. Close this window to stop.
cd /d "%~dp0"
start "" "http://localhost:5180"
node server.js
pause
