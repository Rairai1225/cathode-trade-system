@echo off
where gradle >nul 2>nul
if errorlevel 1 (
    echo Build requires Gradle 8.13 on PATH. See ../README.md. 1>&2
    exit /b 1
)
call gradle --project-dir "%~dp0." %*
exit /b %errorlevel%
