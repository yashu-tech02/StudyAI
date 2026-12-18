@echo off
title StudyAI Frontend Server
cd /d "%~dp0frontend"
echo Starting StudyAI Frontend on http://localhost:5173 ...
call npm.cmd run dev
pause
