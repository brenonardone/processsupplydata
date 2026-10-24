"""Dados do protótipo 'carreta como barra': aba CONTROLE DE TRANSF - ENVIO (1 linha por NF/carreta)."""
import pandas as pd, json, sys
SRC='/mnt/project-files/TRANSF. EG-GLP 2026.xlsx'
e=pd.read_excel(SRC,sheet_name='CONTROLE DE TRANSF - ENVIO',header=1,usecols='A:M')
e.columns=[c.strip() for c in e.columns]
lidas=len(e)
e=e[e['N° NF'].notna()].copy()
e['data']=pd.to_datetime(e['DATA'],errors='coerce')
e['pal']=pd.to_numeric(e['QTD PALETES'],errors='coerce')
e['vlr']=pd.to_numeric(e['TOTAL R$ NF'],errors='coerce')
print('lidas',lidas,'com NF',len(e),'NF dup',e['N° NF'].duplicated().sum(),'sem data',e.data.isna().sum(),'sem pal',e.pal.isna().sum())
print(e['VEICULO'].value_counts(dropna=False).to_dict()); print(e.pal.describe().to_dict()); print(e['TURNO'].value_counts().to_dict())
print('datas',e.data.min(),e.data.max(),'pal>24',(e.pal>24).sum(),'soma pal',e.pal.sum(),'soma R$',round(e.vlr.sum(),2))
rows=[[r.data.strftime('%Y-%m-%d') if pd.notna(r.data) else None,str(r.TURNO).strip(),str(r.PLACA).strip(),str(r.VEICULO).strip(),int(r._9) if False else int(r[9]) if False else None] for r in []]
out=[]
for _,r in e.iterrows():
    out.append([r.data.strftime('%Y-%m-%d') if pd.notna(r.data) else None,str(r['TURNO']).strip(),str(r['PLACA']).strip().upper(),str(r['VEICULO']).strip().upper(),
                str(r['N° NF']).split('.')[0],None if pd.isna(r.pal) else int(r.pal),None if pd.isna(r.vlr) else round(float(r.vlr),2),str(r['LACRE']).split('.')[0],str(r['ORIGEM']).strip()])
json.dump(dict(fonte='TRANSF. EG-GLP 2026.xlsx › CONTROLE DE TRANSF - ENVIO',lidas=lidas,cap=24,c=out),open('carreta.json','w'),ensure_ascii=False)
# --- consolidação: 1 viagem = NF + lacre + placa + data; linhas idênticas (só o turno muda) contam uma vez
e['TURNO']=e['TURNO'].fillna('').astype(str).str.strip(); e['PLACA']=e['PLACA'].fillna('').astype(str).str.strip().str.upper()
e['nf']=e['N° NF'].astype(str).str.split('.').str[0]; e['lac']=e['LACRE'].fillna('').astype(str).str.split('.').str[0]
dup=e.duplicated(subset=['nf','lac','PLACA','data','pal','vlr'])
print('linhas repetidas removidas',dup.sum(), e[dup].nf.tolist())
u=e[~dup]
g=u.groupby(['nf','lac','PLACA','data'],as_index=False).agg(turno=('TURNO','first'),pal=('pal',lambda s:s.sum(min_count=1)),vlr=('vlr','sum'),orig=('ORIGEM','first'),linhas=('nf','size'))
print('viagens',len(g),'juntadas',(g.linhas>1).sum(),g[g.linhas>1].nf.tolist(),'pal',g.pal.sum(),'R$',round(g.vlr.sum(),2))
V=[[r.data.strftime('%Y-%m-%d'),r.turno,r.PLACA,r.nf,None if pd.isna(r.pal) else int(r.pal),round(float(r.vlr),2),r.lac,str(r.orig).strip()] for r in g.sort_values(['data','turno']).itertuples()]
json.dump(dict(fonte='TRANSF. EG-GLP 2026.xlsx › CONTROLE DE TRANSF - ENVIO',lidas=int(lidas),repetidas=int(dup.sum()),juntadas=int((g.linhas>1).sum()),cap=24,v=V,
  soma_pal_bruta=int(e.pal.sum()),soma_vlr=round(float(e.vlr.sum()),2)),open('carreta.json','w'),ensure_ascii=False)
