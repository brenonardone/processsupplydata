"""Varre a pasta do post atrás de termos e números originais do mapa privado e de metadados identificáveis."""
import json, re, subprocess, sys
from pathlib import Path
from PIL import Image
from pypdf import PdfReader

POST = Path(sys.argv[1]).resolve()
MAPA = json.loads(Path(sys.argv[2]).read_text(encoding="utf-8"))
termos = MAPA["termos_varredura"] + [f"Rua {k}" for k in MAPA.get("ruas", {}) if k != "R"]  # letras reais só contam como "Rua X"
achados = []

def checa(origem, texto):
    for t in termos:
        padrao = r"(?<![\w.])" + re.escape(t) + r"(?![\w])" if t[0].isalnum() else re.escape(t)
        if re.search(padrao, texto, flags=re.I if t.isalpha() else 0):
            achados.append((origem, t))

for f in sorted(POST.rglob("*")):
    if not f.is_file(): continue
    rel = str(f.relative_to(POST))
    checa("nome:" + rel, rel)
    s = f.suffix.lower()
    if s in {".html", ".md", ".json", ".py", ".csv", ".txt"}:
        texto = f.read_text(encoding="utf-8")
        checa(rel, texto)
        if s == ".html" and "<!--" in texto: achados.append((rel, "comentário HTML"))
    elif s == ".pdf":
        r = PdfReader(f)
        checa(rel, " ".join(p.extract_text() or "" for p in r.pages))
        meta = {k: v for k, v in (r.metadata or {}).items() if k not in ("/CreationDate", "/ModDate", "/Title")}
        if any(str(v).strip() for v in meta.values()): achados.append((rel, f"metadados {meta}"))
    elif s in {".png", ".jpg"}:
        im = Image.open(f)
        if im.info.keys() - {"dpi", "gamma", "srgb", "jfif", "jfif_version", "jfif_unit", "jfif_density"} or im.getexif():
            achados.append((rel, f"metadados de imagem {set(im.info)}"))
    elif s == ".mp4":
        out = subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format_tags", "-of", "json", str(f)], capture_output=True, text=True).stdout
        tags = json.loads(out).get("format", {}).get("tags", {})
        extra = {k: v for k, v in tags.items() if k not in ("major_brand", "minor_version", "compatible_brands", "encoder")}
        if extra: achados.append((rel, f"metadados {extra}"))
        checa(rel + " (tags)", json.dumps(tags))

print(f"Arquivos varridos em {POST.name}: {sum(1 for f in POST.rglob('*') if f.is_file())}; termos: {len(termos)}")
for a in achados: print("VAZAMENTO:", a)
print(f"{len(achados)} vazamentos")
