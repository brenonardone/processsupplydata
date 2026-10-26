@echo off
REM ROBO CARRETAS: conta as viagens EG x GLP com menos de LIMITE paletes e gera o Excel.
REM Uso: dois cliques, ou arraste a planilha TRANSF. EG-GLP em cima deste arquivo.
REM Para nao perguntar mais, preencha PLANILHA com o caminho da planilha (ex.: pasta sincronizada do Controle Geral).
set PLANILHA=
set LIMITE=20
cd /d "%~dp0"
title Robo Carretas abaixo de %LIMITE% paletes
set PYTHONIOENCODING=utf-8
if not "%~1"=="" set PLANILHA=%~1
if "%PLANILHA%"=="" set /p PLANILHA=Arraste aqui a planilha TRANSF. EG-GLP e tecle Enter: 
set PLANILHA=%PLANILHA:"=%
python -c "import pandas, python_calamine, xlsxwriter" 2>nul || python -m pip install -q -r requirements.txt
python carretas_abaixo_paletes.py --entrada "%PLANILHA%" --limite %LIMITE% --abrir
pause
