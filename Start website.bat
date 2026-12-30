@echo off
cd /d "%~dp0"
if not exist node_modules call npm install
if not exist public-site\dist\index.html call npm run build
if not exist admin-site\dist\index.html call npm run build
start "" /min cmd /c "timeout /t 6 >nul & start http://localhost:4000 & start http://localhost:4001"
echo Keep this window open while you use the website. Close it to stop.
node server\src\index.js
pause
