@echo off
REM VISTORIA: le as planilhas da pasta (so leitura) e gera o relatorio de saude em HTML e Excel.
REM Ajuste PASTA para a pasta das planilhas (ex.: a pasta sincronizada do Controle Geral).
set PASTA=
if "%PASTA%"=="" set /p PASTA=Pasta das planilhas: 
cd /d "%~dp0"
title Vistoria
set PYTHONIOENCODING=utf-8
python vistoria.py --pasta "%PASTA%" %*
pause
