# Vídeo 30 s · Armazenagem 3D (dados fictícios)

Mesma maquete de `laboratorio/3d/armazenagem_3d`, com dados 100% inventados (semente fixa).
Roteiro: panorama (0–5 s) · planta + produtos (5–9,5) · drone ruas D, H, Z (9,5–19) · busca com feixes (19–23,6) · mouse num palete da rua B, com ficha (23,6–27,6) · afastamento (27,6–30).

1. `python3 gerar_ficticio.py` → dados_ficticios.json
2. copiar three.min.js e OrbitControls.js da pasta `_fonte` da maquete; `python3 montar.py`
3. `node rec.js <worker> 4` (4 workers em paralelo, 900 quadros, ~5 min) → `ffmpeg -framerate 30 -i fr/%04d.jpg -crf 28 ...`

`?rec` liga o modo vídeo: `__seek(t)` desenha o segundo t (determinístico). Sem `?rec` a página funciona normal.
