@echo off
setlocal
set "LYSTO_ROOT=%~dp0.."
call "%LYSTO_ROOT%\node_modules\.bin\supabase.cmd" --profile "%LYSTO_ROOT%\supabase\lysto-owner.profile.yaml" --agent no %*
exit /b %ERRORLEVEL%
