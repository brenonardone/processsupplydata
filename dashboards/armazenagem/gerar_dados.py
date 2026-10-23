import pandas as pd, json, numpy as np
A='/mnt/project-files/armazenagem/analise_armazenagem_2026-10-23.xlsx'
x=pd.read_excel(A,sheet_name=None)
o=x['Ocupacao_por_rua']; ruas=o[o.Corredor!='TOTAL Lado A']; tA=o[o.Corredor=='TOTAL Lado A'].iloc[0]
assert ruas.operantes.sum()==8866==tA.operantes and ruas.ocupadas.sum()==7135==tA.ocupadas and ruas.livres.sum()==1731
occ=dict(ruas=[[r.Corredor,int(r.operantes),int(r.ocupadas),int(r.livres),int(r.paletes_marketing),int(r.inoperantes)] for r in ruas.itertuples()],
 A=[8866,7135],B=[4472,4061],posicoes=int(tA.posicoes),inop=int(tA.inoperantes))
g=x['Giro_ABC_GLP'].copy(); g['desc']=g.desc.fillna('(sem descrição no cadastro)').astype(str).str.strip()
g['abc']=g.abc.fillna('-').astype(str)
cls=g.groupby('abc').agg(skus=('cod','size'),saida=('saida_60d','sum'),est=('estoque_un','sum'),pal=('paletes','sum'))
print(cls)
sku=[[str(r.cod),r.desc,r.abc,int(r.estoque_un),int(r.paletes),int(r.saida_60d),None if pd.isna(r.cob_dias) or np.isinf(r.cob_dias) else float(r.cob_dias)] for r in g.itertuples()]
v=x['Validade_ate_90d'].rename(columns={'Descrição':'ds'}); venc=[[r.origem,str(r.cod),str(r.ds).strip(),str(r.end),int(r.Quantidade),pd.Timestamp(r.val).strftime('%d/%m/%Y'),int(r.dias_p_vencer)] for r in v.itertuples()]
p=x['Paletes_mais_180d'].rename(columns={'Descrição':'ds'}); p180=[[r.origem,str(r.cod),str(r.ds).strip(),str(r.end),int(r.Quantidade),int(r.idade_dias),bool(r.sem_mov_60d)] for r in p.itertuples()]
m=x['Marketing_no_WMS'].rename(columns={'Descrição':'ds'}); mk=[[r.origem,str(r.cod),str(r.ds).strip(),str(r.end),int(r.Quantidade),int(r.idade_dias),bool(r.sem_mov_60d)] for r in m.itertuples()]
print('mk',len(m),m.Quantidade.sum(),m.sem_mov_60d.sum(),'p180',len(p),'venc',len(v))
mv=pd.read_excel('/mnt/project-files/movimentações.xlsx',sheet_name='GLP')
mv['dt']=pd.to_datetime(mv['Data criação'],format='%d/%m/%Y, %H:%M:%S')
mv['tipo']=mv['Movimentação'].map(lambda s:'Entrada' if s=='STOCKENTRY' else 'Saída' if s=='STOCKOUT' else 'Troca' if 'TRANSFERLOCATION' in s else s)
print(mv['Movimentação'].value_counts())
mv['d']=mv.dt.dt.strftime('%Y-%m-%d')
tr_out=mv['Movimentação'].eq('TRANSFERLOCATION_OUT')
mv['peso']=1; mv.loc[mv.tipo=='Troca','peso']=0; mv.loc[tr_out,'peso']=1  # troca contada por par (OUT)
dia=mv.groupby(['d','tipo']).peso.sum().unstack(fill_value=0)
dias=[[d,int(r.get('Entrada',0)),int(r.get('Saída',0)),int(r.get('Troca',0))] for d,r in dia.iterrows()]
mv['wd']=mv.dt.dt.dayofweek; mv['h']=mv.dt.dt.hour
wd=mv.groupby('wd').agg(n=('peso','size'),dias=('d','nunique')); wds=[[int(i),int(r.n),int(r.dias)] for i,r in wd.iterrows()]
hr=[[int(h),int(n)] for h,n in mv.groupby('h').size().items()]
mv['sem']=mv.dt.dt.isocalendar().week
trs=[[int(s),int(n)] for s,n in mv[tr_out].groupby('sem').size().items()]
un=mv.groupby('tipo').Quantidade.apply(lambda s:int(s.abs().sum()))
tot=dict(entrada=int((mv.tipo=='Entrada').sum()),saida=int((mv.tipo=='Saída').sum()),troca=int(tr_out.sum()),linhas=len(mv),
 un_e=int(un['Entrada']),un_s=int(un['Saída']),un_t=int(mv.loc[tr_out,'Quantidade'].abs().sum()),dias_uteis=int(mv.d.nunique()))
print(tot, len(dias))
D=dict(occ=occ,cls={k:[int(r.skus),int(r.saida),int(r.est),int(r.pal)] for k,r in cls.iterrows()},sku=sku,venc=venc,p180=p180,mk=mk,mov=dict(dias=dias,wd=wds,hr=hr,trs=trs,tot=tot),
 pal=dict(GLP=7134,ARM40=33,BLOQ=56))
json.dump(D,open('arm.json','w'),ensure_ascii=False)
lpd=mv.groupby('d').size(); D['mov']['pico']=[lpd.idxmax(),int(lpd.max()),int(lpd.min())]
pm=mv['Produto'].str.split(' - ',n=1,expand=True).dropna().drop_duplicates(0).set_index(0)[1].str.strip().to_dict()
for r in D['sku']:
    if r[1]=='(sem descrição no cadastro)' and r[0] in pm: r[1]=pm[r[0]]
json.dump(D,open('arm.json','w'),ensure_ascii=False)
print(D['mov']['pico'])
