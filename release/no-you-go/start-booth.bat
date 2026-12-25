@echo off
rem  No, You Go: opens the game full screen, with sound from the first second.
rem  Put this file next to no-you-go.html. Close the game with Alt+F4.
setlocal DisableDelayedExpansion
set "HERE=%~dp0"
set "URL="
rem  Folders are called all kinds of things, and an address must not contain most of them.
for /f "usebackq delims=" %%U in (`powershell -NoProfile -Command "([uri](Join-Path $env:HERE 'no-you-go.html')).AbsoluteUri" 2^>nul`) do set "URL=%%U"
if not defined URL set "URL=file:///%HERE:\=/%no-you-go.html"
set "BROWSER="
for %%B in (
  "%ProgramFiles%\Google\Chrome\Application\chrome.exe"
  "%ProgramFiles(x86)%\Google\Chrome\Application\chrome.exe"
  "%LocalAppData%\Google\Chrome\Application\chrome.exe"
  "%ProgramFiles(x86)%\Microsoft\Edge\Application\msedge.exe"
  "%ProgramFiles%\Microsoft\Edge\Application\msedge.exe"
) do if not defined BROWSER if exist %%B set "BROWSER=%%~B"
if not defined BROWSER (
  echo Chrome or Edge is needed. Neither was found.
  pause
  exit /b 1
)
start "" "%BROWSER%" --app="%URL%" --start-fullscreen --user-data-dir="%LocalAppData%\NoYouGo" --autoplay-policy=no-user-gesture-required --no-first-run --no-default-browser-check --disable-pinch --hide-crash-restore-bubble
