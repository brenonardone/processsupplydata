@echo off
REM Gera o relatorio de KPIs com 1 clique. Ajuste ENTRADA para a pasta das planilhas.
set ENTRADA=%~dp0..\..\..
python "%~dp0robo_kpis.py" --entrada "%ENTRADA%" %*
pause
