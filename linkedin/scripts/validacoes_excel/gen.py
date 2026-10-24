import base64, os
C = os.path.dirname(os.path.abspath(__file__)); F = C + '/../v3/f2/'
ff = lambda fam, fn, w: "@font-face{font-family:'%s';font-weight:%s;src:url(data:font/woff2;base64,%s)}" % (fam, w, base64.b64encode(open(F+fn,'rb').read()).decode())
FONTS = ff('Oswald','oswald.woff2','200 700') + ff('Inter','inter.woff2','100 900') + ff('JBM','jbm.woff2','100 800')
CSS = open(C+'/../s1/gen.py').read().split('CSS = """')[1].split('"""')[0]
CSS += """
.xl{background:#fff;border:1px solid #C9C1BC;border-radius:16px;overflow:visible;box-shadow:0 18px 40px -20px rgba(34,26,22,.35);font:20px Inter}
.xl .bar1{background:#1D6F42;color:#fff;font:600 18px Inter;padding:10px 18px;display:flex;gap:20px}
.xl .fx{display:flex;border-bottom:1px solid #E0DCD9;font:18px JBM}.xl .fx b{width:90px;padding:10px;border-right:1px solid #E0DCD9;color:#6B5F58}.xl .fx span{padding:10px 14px;color:#221A16}
.xl table{border-collapse:collapse;width:100%}.xl td,.xl th{border:1px solid #E6E1DE;padding:9px 12px;height:46px;white-space:nowrap}
.xl th{background:#F3F1EF;font:600 16px Inter;color:#6B5F58}.xl td.rn{background:#F3F1EF;color:#6B5F58;font-size:16px;width:44px;text-align:center}
.xl td.sel{outline:3px solid #1D6F42;outline-offset:-2px;position:relative}
.dd{position:absolute;left:-3px;top:44px;width:calc(100% + 6px);background:#fff;border:1px solid #9C928C;box-shadow:0 10px 24px rgba(0,0,0,.18);z-index:3;font-size:18px}.dd div{padding:8px 12px}.dd div.h{background:#DCEFE3}
.arrow{position:absolute;right:-30px;top:8px;width:26px;height:28px;background:#F3F1EF;border:1px solid #9C928C;font-size:14px;text-align:center;line-height:28px}
.err{position:absolute;width:520px;background:#fff;border:1px solid #9C928C;border-radius:10px;box-shadow:0 20px 40px rgba(0,0,0,.25);font:20px Inter;z-index:4}
.err .h{background:#F3F1EF;padding:12px 16px;font-weight:600;border-bottom:1px solid #E0DCD9;border-radius:10px 10px 0 0}.err .b{padding:18px;display:flex;gap:16px;align-items:flex-start}.err .x{width:38px;height:38px;border-radius:50%;background:#DC2626;color:#fff;font:700 24px Inter;text-align:center;line-height:38px;flex:none}
.err .bt{display:flex;gap:10px;justify-content:flex-end;padding:0 18px 16px}.err .bt span{border:1px solid #9C928C;border-radius:6px;padding:6px 18px;font-size:17px}
.how{margin-top:26px;font:600 24px JBM;font-variant-ligatures:none;font-feature-settings:"calt" 0,"liga" 0;color:#221A16;background:#fff;border:1px dashed #C9C1BC;border-radius:14px;padding:18px 22px;line-height:1.5}.how i{font-style:normal;color:#6D28D9}"""
def grid(cols, rows, extra=''):
    th = '<tr><th></th>' + ''.join(f'<th>{c}</th>' for c in cols) + '</tr>'
    tr = ''.join(f'<tr><td class="rn">{n}</td>' + ''.join(f'<td{a}>{v}</td>' for v, a in r) + '</tr>' for n, r in rows)
    return f'<table>{th}{tr}</table>{extra}'
def xl(fx_ref, fx_val, body):
    return f'<div class="xl" style="position:relative"><div class="bar1"><span>Página Inicial</span><span>Inserir</span><span style="text-decoration:underline">Dados</span><span>Exibir</span></div><div class="fx"><b>{fx_ref}</b><span>{fx_val}</span></div>{body}</div>'
S = lambda v, a='': (v, a)
v1 = xl('D6', '', grid(['C · NF', 'D · MOTIVO', 'E · OFENSOR'], [
  (5, [S('100231'), S('DECURSO DE PRAZO'), S('COMERCIAL')]),
  (6, [S('100232'), S('<div class="arrow">▼</div><div class="dd"><div>ACORDO COMERCIAL</div><div class="h">DECURSO DE PRAZO</div><div>DESACORDO COMERCIAL</div><div>ERRO DE SEPARAÇÃO</div><div>VALIDADE CURTA</div></div>', ' class="sel"'), S('')]),
  (7, [S(''), S(''), S('')]), (8, [S(''), S(''), S('')]), (9, [S(''), S(''), S('')])]))
v2 = xl('J6', '12/03/2127', grid(['J · VALIDADE', 'P · CONFERÊNCIA'], [
  (5, [S('30/06/2027'), S('21/10/2026')]), (6, [S('12/03/2127', ' class="sel"'), S('22/10/2026')]), (7, [S(''), S('')]), (8, [S(''), S('')]), (9, [S(''), S('')])]),
  ) .replace('</table>', '</table><div class="err" style="left:200px;top:190px"><div class="h">Data inválida</div><div class="b"><div class="x">×</div><div>Validade entre 2 anos antes e 5 anos depois da conferência.</div></div><div class="bt"><span>Repetir</span><span>Cancelar</span></div></div>')
v3 = xl('O6', 'VENDAS', grid(['M · CONDIÇÃO', 'O · DESTINO'], [
  (5, [S('BOM'), S('VENDAS')]), (6, [S('DESCARTE'), S('<div class="arrow">▼</div><div class="dd"><div class="h">ATERRO</div><div>ARM40</div></div>', ' class="sel"')]), (7, [S(''), S('')]), (8, [S(''), S('')]), (9, [S(''), S('')])]))
SL = [
 ('3 validações no Excel<br><em>que barram o erro.</em>', 'No controle de devoluções, o histórico tinha <b>validade em 2127</b> e o mesmo motivo escrito de vários jeitos.', '<div class="vis" style="display:flex;flex-direction:column;gap:22px">' + ''.join(f'<div class="card" style="padding:30px 36px;display:flex;gap:26px;align-items:center"><div style="font:700 56px Oswald;color:#F97316;width:60px">{n}</div><div style="font-size:32px;line-height:1.3"><b>{t}</b><br><span style="color:#6B5F58;font-size:26px">{s}</span></div></div>' for n, t, s in [('1','Lista suspensa','motivo só da lista oficial'),('2','Data válida','nada de ano 2127'),('3','Regra entre colunas','descarte nunca vai para venda')]) + '</div>', None),
 ('1 · Lista<br><em>suspensa</em>', 'O motivo sai de uma lista oficial numa aba oculta. Acabou o "VENCIDO", "VENCIDOS" e "PEDIDO VENCIDO" contando separado.', f'<div class="vis">{v1}<div class="how">Dados › Validação de dados › Lista<br>Fonte: <i>=L_MOTIVO</i> · alerta: <i>Parar</i></div></div>', None),
 ('2 · Data<br><em>válida</em>', 'A validade só aceita datas de 2 anos antes a 5 anos depois da conferência. Digitou 2127, o Excel para na hora.', f'<div class="vis">{v2}<div class="how">Validação › Personalizado<br><i>=E(J5&gt;=P5-730;J5&lt;=P5+1825)</i></div></div>', None),
 ('3 · Regra entre<br><em>colunas</em>', 'A lista de destino muda conforme a condição. Produto em descarte só oferece aterro ou área de avaria.', f'<div class="vis">{v3}<div class="how">Lista · Fonte:<br><i>=SE($M5="DESCARTE";L_DESTINO_DESC;L_DESTINO)</i></div></div>', None),
 ('Três<br><em>detalhes</em>', 'É isso que faz a validação funcionar no dia a dia, e não só no papel.', '<div class="vis" style="display:flex;flex-direction:column;gap:22px">' + ''.join(f'<div class="card" style="padding:32px 36px"><div class="lb" style="color:#6D28D9">{t}</div><div style="font-size:30px;line-height:1.35;margin-top:12px">{s}</div></div>' for t, s in [('Alerta “Parar”','“Aviso” deixa passar. “Parar” não deixa.'),('Mensagem que ensina','Escreva o que é aceito: “Data entre 01/01/2026 e hoje”, e não só “valor inválido”.'),('Listas com nome','Aba oculta + nome definido (L_MOTIVO): muda a lista, todas as linhas atualizam.')]) + '</div>', None),
 ('O erro some<br><em>na digitação</em>', 'Não na auditoria do fim do mês. Três regras, nenhuma macro.', '<div class="vis"><div class="card" style="padding:48px;border:3px solid #6D28D9"><div class="lb" style="color:#6D28D9">Antes × depois</div><div style="display:grid;grid-template-columns:1fr 1fr;gap:30px;margin-top:26px;font-size:28px;line-height:1.4"><div><b style="color:#A3978F">Antes</b><br>corrigir no fechamento, linha a linha</div><div><b style="color:#6D28D9">Depois</b><br>o Excel recusa na hora, com a regra na tela</div></div></div></div>', 'Qual validação mais salvou a sua planilha?'),
]
for i, (h, p, v, q) in enumerate(SL, 1):
    html = f"""<!doctype html><html><head><meta charset=utf-8><style>{FONTS}{CSS}</style></head><body>
<div class=top><span>Dados na prática · Excel</span><span>{i}/6</span></div><h1 style="font-size:{84 if i==1 else 96}px">{h}</h1><p class=t>{p}</p>{v}{f'<div class=q>{q}</div>' if q else ''}
<div class=bar>{''.join(f'<i class={"on" if k<i else ""}></i>' for k in range(6))}</div>
<div class=foot><span>Dados fictícios/anonimizados para fins ilustrativos</span><span>{'arraste →' if i<6 else ''}</span></div></body></html>"""
    open(f'{C}/slide_{i:02d}.html','w').write(html)
