@echo off
REM COMPARAR: confere se a copia (Espelho) bate com a original. Arraste ou digite os caminhos.
set /p ORIGINAL=Caminho da ORIGINAL: 
set /p COPIA=Caminho da COPIA: 
cd /d "%~dp0"
set PYTHONIOENCODING=utf-8
python comparar.py --original "%ORIGINAL%" --copia "%COPIA%" --abas "CONTROLE DE TRANSF. EG X GLP" "CONTROLE DE TRANSF - ENVIO"
pause
