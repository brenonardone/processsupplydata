# -*- coding: utf-8 -*-
"""Gera docs/Manual_Controle_Geral_GLP.pdf a partir deste script.
Rode com `python3 docs/build_manual.py` a partir da raiz do repo sempre que o
funcionamento do app mudar (nova aba, novo calculo, nova coluna esperada
numa planilha) -- o conteudo abaixo e' texto plano, edite as secoes
correspondentes e rode de novo.
"""
import os
from reportlab.lib.pagesizes import A4
from reportlab.lib.units import cm
from reportlab.lib.styles import getSampleStyleSheet, ParagraphStyle
from reportlab.lib.enums import TA_LEFT, TA_CENTER
from reportlab.lib import colors
from reportlab.platypus import (
    SimpleDocTemplate, Paragraph, Spacer, PageBreak, Table, TableStyle,
    ListFlowable, ListItem, KeepTogether, HRFlowable
)
from reportlab.platypus.tableofcontents import TableOfContents
from reportlab.platypus.flowables import Flowable

RED = colors.HexColor('#C0392B')
MAROON = colors.HexColor('#7A1414')
INK = colors.HexColor('#1F2328')
INK_SOFT = colors.HexColor('#667085')
LINE = colors.HexColor('#E3E6EC')
PANEL = colors.HexColor('#F6F7F9')

styles = getSampleStyleSheet()

styles.add(ParagraphStyle(name='CoverTitle', fontName='Helvetica-Bold', fontSize=28, leading=34,
                           textColor=RED, spaceAfter=6, alignment=TA_LEFT))
styles.add(ParagraphStyle(name='CoverSub', fontName='Helvetica', fontSize=14, leading=20,
                           textColor=INK_SOFT, spaceAfter=4))
styles.add(ParagraphStyle(name='H1', fontName='Helvetica-Bold', fontSize=18, leading=22,
                           textColor=colors.white, backColor=MAROON, spaceBefore=0, spaceAfter=14,
                           leftIndent=0, borderPadding=(8, 10, 8, 10)))
styles.add(ParagraphStyle(name='H2', fontName='Helvetica-Bold', fontSize=13, leading=16,
                           textColor=MAROON, spaceBefore=14, spaceAfter=6))
styles.add(ParagraphStyle(name='H3', fontName='Helvetica-Bold', fontSize=11, leading=14,
                           textColor=INK, spaceBefore=10, spaceAfter=4))
styles.add(ParagraphStyle(name='Body', fontName='Helvetica', fontSize=9.3, leading=13.2,
                           textColor=INK, spaceAfter=5, alignment=TA_LEFT))
styles.add(ParagraphStyle(name='BodySmall', fontName='Helvetica', fontSize=8.5, leading=11.5,
                           textColor=INK_SOFT, spaceAfter=4))
styles.add(ParagraphStyle(name='Mono', fontName='Courier', fontSize=8.3, leading=11,
                           textColor=MAROON, backColor=PANEL, spaceAfter=4, leftIndent=6, borderPadding=4))
styles.add(ParagraphStyle(name='BulletItem', fontName='Helvetica', fontSize=9.3, leading=13,
                           textColor=INK, spaceAfter=3, leftIndent=12, bulletIndent=0))
styles.add(ParagraphStyle(name='Note', fontName='Helvetica-Oblique', fontSize=8.6, leading=12,
                           textColor=INK_SOFT, spaceAfter=6, borderColor=LINE, borderWidth=0,
                           leftIndent=8, borderPadding=6, backColor=colors.HexColor('#FDF3F0')))
styles.add(ParagraphStyle(name='TocEntry', fontName='Helvetica', fontSize=10, leading=16, textColor=INK))
styles.add(ParagraphStyle(name='TocEntry2', fontName='Helvetica', fontSize=9, leading=14,
                           textColor=INK_SOFT, leftIndent=14))
styles.add(ParagraphStyle(name='Footer', fontName='Helvetica', fontSize=7.5, textColor=INK_SOFT))

OUT_PATH = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'Manual_Controle_Geral_GLP.pdf')

def section_bar(text):
    p = Paragraph(text, styles['H1'])
    return p

def h2(text):
    return Paragraph(text, styles['H2'])

def h3(text):
    return Paragraph(text, styles['H3'])

def body(text):
    return Paragraph(text, styles['Body'])

def note(text):
    return Paragraph('<b>Nota:</b> ' + text, styles['Note'])

def bullets(items):
    return ListFlowable(
        [ListItem(Paragraph(i, styles['BulletItem']), leftIndent=10) for i in items],
        bulletType='bullet', start='•', leftIndent=14, spaceBefore=2, spaceAfter=8
    )

def kv_table(rows, col_widths=(4.6*cm, 11.5*cm)):
    data = [[Paragraph(f'<b>{k}</b>', styles['BodySmall']), Paragraph(v, styles['Body'])] for k, v in rows]
    t = Table(data, colWidths=col_widths, hAlign='LEFT')
    t.setStyle(TableStyle([
        ('VALIGN', (0, 0), (-1, -1), 'TOP'),
        ('LINEBELOW', (0, 0), (-1, -1), 0.5, LINE),
        ('TOPPADDING', (0, 0), (-1, -1), 4),
        ('BOTTOMPADDING', (0, 0), (-1, -1), 4),
    ]))
    return t

def kpi_table(header, rows, col_widths):
    data = [[Paragraph(f'<b>{c}</b>', styles['BodySmall']) for c in header]]
    for r in rows:
        data.append([Paragraph(str(c), styles['BodySmall']) for c in r])
    t = Table(data, colWidths=col_widths, hAlign='LEFT')
    t.setStyle(TableStyle([
        ('BACKGROUND', (0, 0), (-1, 0), MAROON),
        ('TEXTCOLOR', (0, 0), (-1, 0), colors.white),
        ('VALIGN', (0, 0), (-1, -1), 'TOP'),
        ('GRID', (0, 0), (-1, -1), 0.4, LINE),
        ('ROWBACKGROUNDS', (0, 1), (-1, -1), [colors.white, PANEL]),
        ('TOPPADDING', (0, 0), (-1, -1), 4),
        ('BOTTOMPADDING', (0, 0), (-1, -1), 4),
        ('LEFTPADDING', (0, 0), (-1, -1), 6),
    ]))
    return t

def area_section(title, subtitle, kind_info, columns, tabela, kpis, dashboard_items, filtros, extra_notes=None):
    flow = []
    flow.append(section_bar(title))
    if subtitle:
        flow.append(Paragraph(subtitle, styles['BodySmall']))
        flow.append(Spacer(1, 6))
    if kind_info:
        flow.append(h2('Como enviar os dados'))
        flow.append(kv_table(kind_info))
        flow.append(Spacer(1, 6))
    if columns:
        flow.append(h2('Colunas da planilha de origem'))
        flow.append(Paragraph(', '.join(f'<b>{c}</b>' for c in columns), styles['Body']))
        flow.append(Spacer(1, 6))
    if tabela:
        flow.append(h2('Tabela no banco de dados'))
        flow.append(body(tabela))
        flow.append(Spacer(1, 6))
    if kpis:
        flow.append(h2('Cálculos e indicadores (KPIs)'))
        for label, formula in kpis:
            flow.append(Paragraph(f'<b>{label}</b>', styles['H3']))
            flow.append(Paragraph(formula, styles['Body']))
        flow.append(Spacer(1, 4))
    if dashboard_items:
        flow.append(h2('O que aparece na tela'))
        flow.append(bullets(dashboard_items))
    if filtros:
        flow.append(h2('Filtros disponíveis'))
        flow.append(body(filtros))
    if extra_notes:
        for n in extra_notes:
            flow.append(note(n))
    return flow


doc_elements = []

# ============================================================
# CAPA
# ============================================================
doc_elements.append(Spacer(1, 6*cm))
doc_elements.append(Paragraph('GLP | Controle Geral', styles['CoverTitle']))
doc_elements.append(Paragraph('Manual Prático de Funcionamento', styles['CoverSub']))
doc_elements.append(Paragraph('Dashboard operacional de logística — IntegralMedica', styles['CoverSub']))
doc_elements.append(Spacer(1, 1*cm))
doc_elements.append(HRFlowable(width='100%', thickness=1, color=LINE))
doc_elements.append(Spacer(1, 0.4*cm))
doc_elements.append(Paragraph(
    'Este manual documenta, tela a tela, como o Controle Geral GLP funciona: quais colunas cada '
    'planilha precisa ter, o que cada indicador calcula e de onde vêm os números mostrados no '
    'dashboard e no Ritmo Operacional. Serve tanto para quem sobe as planilhas quanto para quem '
    'lê os relatórios no dia a dia.', styles['Body']))
doc_elements.append(PageBreak())

# ============================================================
# SUMÁRIO
# ============================================================
doc_elements.append(Paragraph('Sumário', styles['H2']))
toc_items = [
    '1. Visão geral — como o sistema funciona',
    '2. Autenticação e permissões',
    '3. Como subir dados (upload de planilhas)',
    '3b. Exportar HTML (foto offline do dashboard)',
    '4. Temas visuais',
    '5. Recebimento (transferências EG × GLP)',
    '6. Armazenagem (capacidade e estoque)',
    '6b. Mapa do Galpão (dentro da aba Armazenagem)',
    '7. Devolução',
    '8. Avarias & Vencidos',
    '9. Expedição / Pedidos',
    '10. Buscar Pedido',
    '11. Conferentes',
    '12. Movimentação',
    '13. Estoque — Material de Marketing',
    '14. Recebimento Terceiros',
    '15. Conferentes / Recebimento e Devolução',
    '15b. Inventário Cíclico por Rua',
    '15b2. Inventário — Contagem por posição de baixa',
    '15b3. Inventário — Dashboard geral das contagens',
    '15c. Condições Ambientais do Galpão',
    '15d. ARM3D (mapa 3D do galpão)',
    '15e. Planta do Galpão (projeto de extensão)',
    '15f. Financeiro',
    '16. O "cubo" de dados — como o filtro por período funciona',
    '17. Ritmo Operacional (página separada)',
    '17b. Resumo (página separada)',
    '17c. Telemetria (página separada)',
    '18. Tabelas do banco de dados (referência técnica)',
    '19. Limitações conhecidas e indicadores não calculáveis',
]
for item in toc_items:
    doc_elements.append(Paragraph(item, styles['TocEntry']))
doc_elements.append(PageBreak())

# ============================================================
# 1. VISÃO GERAL
# ============================================================
doc_elements.append(section_bar('1. Visão geral — como o sistema funciona'))
doc_elements.append(body(
    'O Controle Geral GLP acompanha a operação logística de ponta a ponta: recebimento de '
    'mercadoria, armazenagem, separação/expedição de pedidos, devoluções, avarias e a '
    'movimentação diária de estoque. Tudo isso é alimentado por planilhas Excel que a equipe '
    'já usa no dia a dia — o sistema não pede nenhum formato novo, só lê as mesmas planilhas.'))
doc_elements.append(h2('O caminho dos dados, passo a passo'))
doc_elements.append(bullets([
    '<b>1. Upload</b> — um administrador sobe a planilha .xlsx (ou cola os dados manualmente) na tela de Administração.',
    '<b>2. Leitura e limpeza</b> — o sistema encontra a aba certa dentro do arquivo (mesmo que o nome da aba mude, ele procura pela coluna que sempre existe naquele tipo de dado) e lê linha a linha, descartando rodapés/subtotais.',
    '<b>3. Gravação</b> — os dados tratados são gravados no banco de dados MySQL. Na maioria dos tipos, cada envio <b>substitui</b> os dados anteriores daquele tipo (é sempre a "foto" mais recente). A única exceção é a Movimentação de estoque, que é cumulativa (ver seção 12).',
    '<b>4. Cálculo</b> — nada fica pré-calculado. Toda vez que alguém abre o dashboard, os indicadores são recalculados na hora, direto do banco.',
    '<b>5. Exibição e filtro</b> — o navegador recebe um "cubo" de dados já agrupado por dia (ver seção 16) e aplica os filtros de data/categoria localmente, sem precisar voltar ao servidor a cada clique — por isso o filtro responde na hora.',
]))
doc_elements.append(note(
    'Como o cálculo é sempre feito na hora a partir dos dados mais recentes, o dashboard nunca '
    'mostra números "desatualizados" — mas também não guarda histórico de versões: cada envio '
    'de planilha nova sobrescreve o anterior (exceto Movimentação).'))
doc_elements.append(PageBreak())

# ============================================================
# 2. AUTENTICAÇÃO
# ============================================================
doc_elements.append(section_bar('2. Autenticação e permissões'))
doc_elements.append(body('O acesso é protegido por login (e-mail + senha). Existem dois perfis de usuário:'))
doc_elements.append(bullets([
    '<b>Administrador</b> — pode fazer upload/envio manual de planilhas, além de visualizar todo o dashboard.',
    '<b>Visualizador (viewer)</b> — só visualiza o dashboard e o Ritmo Operacional; não tem acesso à tela de Administração/upload.',
]))
doc_elements.append(body(
    'A sessão fica guardada num cookie seguro por 12 horas; depois disso é preciso logar de novo.'))
doc_elements.append(note(
    'Se o login mostrar "O sistema está sem acesso ao banco de dados" (antes aparecia em inglês: "Access denied, this '
    'account is locked"), o problema não é a sua conta: o servidor do banco de dados bloqueou o usuário que o sistema usa '
    'para se conectar, e ninguém consegue entrar até ele ser desbloqueado. Quem administra a hospedagem/banco desbloqueia '
    'esse usuário (no painel, no phpMyAdmin ou com o comando ACCOUNT UNLOCK) e o sistema volta na hora.'))
doc_elements.append(PageBreak())

# ============================================================
# 3. UPLOAD
# ============================================================
doc_elements.append(section_bar('3. Como subir dados (upload de planilhas)'))
doc_elements.append(body(
    'Na tela de Administração, cada tipo de dado (Recebimento, Devolução, Avarias etc.) tem seu '
    'próprio botão de envio. É só selecionar o arquivo .xlsx (ou .xlsm/.csv) correspondente e enviar. '
    'O sistema mostra quantas linhas foram gravadas ou, se algo der errado (coluna faltando, aba não '
    'encontrada), uma mensagem explicando o que falhou — no topo e dentro do próprio cartão enviado. Cada cartão '
    'mostra também a <b>última carga</b> (data e hora, linhas, quem enviou e o arquivo) e, se o último envio falhou, o '
    'motivo. Depois de enviar, recarregue o painel (F5) para ver os dados novos; na aba Estoque Marketing aparece '
    '"Planilha carregada em ..." para conferir.'))
doc_elements.append(body(
    '<b>Nomes</b>: operadores e conferentes aparecem sempre pelo <b>primeiro nome</b> (Wesley, Rafael, Sergio...), em '
    'todas as telas, venha o nome como vier na planilha (login "integral.gabrielrs", e-mail, nome completo em '
    'maiúsculas). Se duas pessoas da mesma lista têm o mesmo primeiro nome, aparece a inicial do sobrenome '
    '("Gabriel N." e "Gabriel R."). O mesmo nome escrito com maiúsculas/minúsculas diferentes ("johnata", "JOHNATA", '
    '"Johnata") conta como <b>uma pessoa só</b> em todos os rankings, filtros e no dashboard das contagens; a ficha de '
    'contagem grava o nome já padronizado.'))
doc_elements.append(h2('Regra de substituição'))
doc_elements.append(bullets([
    '<b>Tipos cumulativos</b> (não apagam o histórico): <b>Expedição (Pedidos e Itens), Recebimento (itens e resumo), Devolução, Avarias, Recebimento Terceiros, Movimentação, Inventário Cíclico</b> e <b>Condições Ambientais</b>. Cada envio <b>atualiza o que reaparece, acrescenta o que é novo e mantém o que já estava</b> — você pode mandar só os dias novos, sem reenviar tudo. A regra de "o que reaparece" é: Pedidos pelo número do pedido; Itens pela ordem de separação + item (o envio deve trazer todos os apontamentos do item que reenviar); Recebimento e Resumo pela NF; Devolução pelo documento (CD/ANO + NF/NFD); Terceiros por empresa + NF; Avarias pelos <b>dias</b> presentes no arquivo (só esses dias são substituídos).',
    '<b>Tipos que são "foto completa"</b> e substituem 100% a cada envio: <b>Armazenagem</b> (capacidade e estoque atual), <b>Estoque Marketing</b> e <b>ARM40 unidades</b>. Na Armazenagem, o estoque atual só substitui as áreas (GLP/ARM40/Bloqueados) cuja aba está no arquivo (ver seção 6).',
    'Na primeira carga nova depois desta mudança, o ranking antigo de produtos do Recebimento (que não tinha NF) e as linhas antigas dos Itens (sem ordem de separação) dentro do período do arquivo são refeitos a partir do arquivo enviado: reenvie o período que quiser ver.',
]))
doc_elements.append(h2('Data de corte do histórico'))
doc_elements.append(bullets([
    'O sistema ignora registros datados <b>antes</b> de uma data de corte — hoje <b>01/09/2026</b>. Vale para pedidos, itens, recebimento, devolução, avarias, movimentação, terceiros, inventário e condições ambientais. O estoque atual (Armazenagem, Marketing, ARM40) não é afetado.',
    'Ao enviar uma planilha com datas antigas, o sistema grava só o que é da data de corte em diante e avisa quantas linhas foram ignoradas. No topo do dashboard aparece o selo "Dados a partir de 01/09/2026".',
    'Para mudar: Administração › <b>Configurações</b> › "Dados a partir de" › <b>Salvar e aplicar</b> (só administrador). Atenção: ao salvar, o que já estava gravado antes da nova data é <b>removido na hora</b> (há uma confirmação). Deixar a data vazia desliga o corte. Para recuperar dados removidos, baixe a data de corte e reenvie as planilhas.',
]))
doc_elements.append(h2('Preenchimento manual'))
doc_elements.append(body(
    'Para os tipos mais simples também é possível colar os dados direto numa grade na tela '
    '(copiar do Excel e colar), sem precisar gerar o arquivo — útil para correções pontuais.'))
doc_elements.append(PageBreak())

# ============================================================
# 3b. EXPORTAR HTML
# ============================================================
doc_elements.append(section_bar('3a. Barra de abas'))
doc_elements.append(body(
    'As abas do Controle Geral são organizadas em <b>grupos</b>. A linha de cima mostra os grupos '
    'e a linha de baixo as abas do grupo escolhido: <b>Recebimento</b> (Recebimento, Terceiros), '
    '<b>Armazenagem</b> (Armazenagem, Estoque Mkt, Arm40 un., Movimentação, ARM3D, Planta do Galpão), '
    '<b>Devolução</b> (Devolução, Cruzamento, Avarias), <b>Expedição</b> (Expedição, Buscar pedido), '
    '<b>Conferentes</b> (Conferentes, Rec./Dev.) e <b>Controles</b> (Inventário, Contagem, Condições '
    'ambientais). Ao voltar para um grupo, abre a última aba que você estava vendo. No celular as '
    'linhas rolam para o lado.'))
doc_elements.append(body(
    'O filtro de período aparece logo abaixo das abas (e some nas abas que não usam filtro), então '
    'a barra de abas fica sempre na mesma posição ao trocar de aba.'))
doc_elements.append(section_bar('3a2. Animações'))
doc_elements.append(body(
    'As telas têm animações curtas para facilitar a leitura: ao trocar de aba o conteúdo entra em sequência; '
    'as barras crescem a partir da base, as torres dos mapas sobem, os números contam até o valor, '
    'a marca da aba ativa desliza de um botão para o outro e o mapa de Destinos "ondula" a partir de São Paulo. '
    'Se atrapalhar (computador mais fraco, preferência pessoal), clique em <b>✦ Animações</b> no topo da página para '
    'desligar; a escolha fica guardada no navegador. Quem usa o sistema com "reduzir movimento" ativado no '
    'Windows/Android/iOS já vê tudo sem animação. Os arquivos HTML exportados também têm o botão.'))
doc_elements.append(section_bar('3a2a. Gráficos de evolução diária (visual novo)'))
doc_elements.append(body(
    'Os gráficos de evolução diária do Controle Geral (Recebimento por turno, Devolução, Avarias, Recebimento Terceiros, '
    'Estoque Marketing, Transportadoras, Kms, Financeiro e Dashboard das contagens) usam o visual das prévias "novas visões":'))
doc_elements.append(bullets([
    'ocupam a <b>largura inteira do cartão</b> e se ajustam quando a janela muda de tamanho; com dias demais para caber, '
    'a área do gráfico rola para o lado (já aberta nos dias mais recentes) e o eixo da esquerda fica parado;',
    'colunas finas de <b>cor chapada com o topo arredondado</b> e, nos empilhados, um respiro entre as faixas; '
    'datas deitadas (DD/MM), uma a cada N dias quando não cabem todas;',
    'o valor aparece escrito só no <b>melhor dia</b>; os demais ficam no passar do mouse (ou no toque, no celular), que '
    'mostra o <b>dia da semana</b>, cada série, o total e a média de 7 dias;',
    'linha da <b>média móvel de 7 dias</b> (média dos dias com registro nos últimos 7 dias corridos) sobre as colunas — '
    'aparece só quando o período tem 8 dias ou mais e os dias são contínuos (em séries com poucos dias soltos, como Avarias, '
    'ela enganaria e fica de fora; no Dashboard das contagens também não aparece);',
    'legenda acima com o <b>total de cada série no período</b> e o botão ⛶ Tela cheia;',
    'cores por tema com contraste testado: os turnos do Recebimento (1º, 2º, 3º) e o B2B × B2C do Financeiro usam cores '
    'bem diferentes entre si (no IM: azul, âmbar e vermelho), e o gráfico "Carretas por turno" usa as mesmas cores do '
    'empilhado.',
]))
doc_elements.append(section_bar('3a2b. Gráficos de evolução em tela cheia'))
doc_elements.append(body(
    'Todo gráfico de evolução diária (Controle Geral e Ritmo Operacional) tem o botão <b>⛶ Tela cheia</b> no canto do '
    'gráfico. Ele abre o gráfico grande, ocupando a tela, com:'))
doc_elements.append(bullets([
    'o <b>valor de cada dia</b> em cima da coluna (em pé quando há muitos dias) e, nos gráficos empilhados (por turno, '
    'Recebimento × Terceiros etc.), o número de cada faixa dentro dela quando cabe;',
    'a <b>linha da média</b> do período e o eixo em números redondos (0, 2, 4, 6…);',
    'as colunas com o <b>mesmo visual do gráfico da página</b>: no Ritmo Operacional, em degradê (no tema IM, bordô que '
    'se dissolve e o melhor dia em vermelho vivo com brilho); no Controle Geral, de cor chapada;',
    'um resumo no topo: <b>total no período, média por dia, melhor dia e dias com registro</b>, e a legenda com o total e o % de '
    'cada série;',
    'a tabela <b>Dados dia a dia</b> (uma linha por dia, uma coluna por série e o total), com o melhor dia destacado, dias '
    'sem registro em cinza e as linhas de total e média no fim.',
]))
doc_elements.append(body(
    'Passe o mouse numa coluna para ver o detalhe do dia. Para sair: <b>✕ Fechar</b> ou a tecla <b>Esc</b>. Funciona também '
    'no celular e nos arquivos HTML exportados. Os gráficos normais também passaram a usar números redondos no eixo.'))
doc_elements.append(section_bar('3a3. Chat entre usuários'))
doc_elements.append(body(
    'Em qualquer tela depois do login há um <b>balão de mensagens</b> no canto inferior direito. Clique nele, escolha o usuário (há busca por nome) e escreva: '
    '<b>Enter</b> envia e <b>Shift+Enter</b> quebra a linha. As conversas são diretas entre duas pessoas; o balão mostra quantas mensagens ainda não foram lidas, '
    'e na conversa o ✓ indica enviada e o ✓✓ indica que a pessoa já leu.'))
doc_elements.append(bullets([
    'As mensagens chegam sozinhas em poucos segundos (a tela consulta o servidor a cada 4 s com a conversa aberta e a cada 15 s com o chat fechado). Não é preciso atualizar a página.',
    '<b>Privacidade</b>: só quem envia e quem recebe enxerga a conversa — nem o administrador lê mensagens de outras pessoas. Se um usuário for excluído, as mensagens dele também são apagadas.',
    'Só texto (até 2000 caracteres) e só para usuários ativos. Os arquivos HTML exportados e os links públicos não têm chat.',
]))
doc_elements.append(section_bar('3a4. Demonstração do sistema (sem servidor)'))
doc_elements.append(body(
    'Para mostrar o sistema a quem ainda não tem acesso (por exemplo, o TI antes de liberar a hospedagem), dá para gerar '
    'uma <b>demonstração completa</b>: uma pasta que abre com dois cliques no arquivo <b>index.html</b>, sem servidor e '
    'sem internet, com as mesmas telas do sistema — login, Controle Geral, Ritmo Operacional, Resumo, Telemetria e '
    'Administração. Na tela de login entra-se com qualquer e-mail e senha; envios de planilha, cadastro de usuários, chat '
    'e exportações ficam desativados e nada é gravado (uma faixa no rodapé avisa que é demonstração). A demonstração é '
    'gerada pela equipe técnica com o comando <b>npm run demo</b> (ver README) e leva os dados reais do momento, inclusive '
    'valores em R$: mande só para quem pode ver esses dados.'))
doc_elements.append(section_bar('3b. Exportar HTML (foto offline do dashboard)'))
doc_elements.append(body(
    'Na tela de Administração, aba "Exportar Dados", abaixo da exportação de Excel por tipo de '
    'dado, há dois botões — <b>Exportar Controle Geral (HTML)</b> e <b>Exportar Ritmo Operacional '
    '(HTML)</b> — que baixam um arquivo .html com os dados atuais já embutidos dentro do próprio '
    'arquivo. Esse arquivo abre em qualquer navegador, em qualquer computador, sem precisar do '
    'sistema rodando nem de login — é uma foto congelada do dashboard no momento do download.'))
doc_elements.append(body(
    'Nas duas páginas (Controle Geral e Ritmo Operacional) dá para <b>escolher quais abas vão no '
    'arquivo</b>: cada página tem um cartão com as abas como botões marcáveis, os atalhos "Marcar '
    'todas" e "Limpar", um contador (ex. "9/12") e o botão de exportar mostrando o recorte ("Exportar '
    '2 abas" ou "Exportar ... completo"). Começa com todas marcadas. O arquivo abre só com as abas '
    'marcadas. Buscar Pedido e ARM3D não aparecem na lista porque dependem do sistema ao vivo. O nome '
    'do arquivo indica o recorte (ex. "ritmo-operacional_2026-10-03_recebimento.html" ou '
    '"controle-geral-glp_2026-10-03_3-abas.html").'))
doc_elements.append(body(
    'Há também um terceiro cartão, <b>Resumo</b>: em vez de abas, você marca os <b>meses</b> e a <b>visão do ano</b> '
    'que vão no arquivo. O arquivo abre a mesma página do Resumo (barra lateral só com os períodos exportados, painéis, '
    'Apresentar e Imprimir/PDF), mostrando a data em que foi gerado. O botão "Gerar link" funciona igual para mandar pelo WhatsApp.'))
doc_elements.append(h2('O que vai dentro do arquivo'))
doc_elements.append(bullets([
    'Todos os indicadores e gráficos normais de cada aba, com os dados de hoje.',
    'O Mapa do Galpão e o Mapa das Prateleiras <b>completos</b> — diferente da tela ao vivo (que só '
    'busca a grade de um corredor/endereço quando o usuário clica nele), o arquivo exportado já '
    'traz TODOS os corredores e TODOS os endereços prontos, porque depois de baixado não há mais '
    'como consultar o banco.',
    'O tema visual vem sempre fixo em <b>IM</b> (cores oficiais da IntegralMedica) — o seletor de '
    'tema mora na barra do app (fora deste arquivo), então o HTML exportado não tem como trocar de '
    'tema depois de baixado.',
]))
doc_elements.append(note(
    'A busca de produto (Estoque Marketing) e a busca de pedido (Buscar Pedido) não funcionam no '
    'arquivo exportado — são buscas que consultam o banco na hora que o usuário digita, e o '
    'arquivo baixado não tem mais conexão com o banco. Pra isso, é preciso usar o dashboard ao '
    'vivo.'))
doc_elements.append(h2('Link para celular (iPhone / WhatsApp)'))
doc_elements.append(body(
    'O iPhone não abre um arquivo .html recebido pelo WhatsApp ou e-mail (aparece só o ícone, e o '
    'navegador não executa os gráficos do arquivo salvo). Para esses casos, cada cartão de '
    'exportação tem o botão <b>Gerar link</b>, com validade de 1, 7 ou 30 dias. O sistema guarda '
    'uma foto da página (com as abas marcadas) e devolve um endereço do tipo '
    '".../c/AbC123..." — é só copiar e enviar. Quem receber abre direto no navegador do celular, '
    'com gráficos e abas funcionando, <b>sem login</b>.'))
doc_elements.append(bullets([
    'O link mostra a foto do momento em que foi gerado; para dados novos, gere outro link.',
    'Quem tem o link vê o conteúdo até o vencimento: envie só a quem deve ver. Em '
    '"Links ativos" é possível copiar ou <b>Revogar</b> (corta o acesso na hora).',
    'Link vencido ou revogado mostra "Link expirado ou inexistente".',
]))
doc_elements.append(PageBreak())

# ============================================================
# 4. TEMAS
# ============================================================
doc_elements.append(section_bar('4. Temas visuais'))
doc_elements.append(body(
    'O dashboard tem 5 aparências diferentes, trocadas no menu "Tema" no topo da tela: '
    '<b>IM</b> (padrão, cores oficiais da IntegralMedica — vermelho/preto/branco), '
    '<b>Clean</b> (claro), <b>Future</b>, <b>Orbital</b> e <b>Falcon</b> (HUD de caça furtivo — '
    'âmbar sobre preto fosco, cantos retos, tipografia monoespaçada em tudo). O HTML exportado '
    '(seção 3b) sempre abre no tema IM, fixo — não tem seletor de tema dentro do arquivo baixado. No <b>IM</b>, o Controle '
    'Geral, o Ritmo Operacional e o topo do sistema têm o mesmo acabamento da Telemetria: fundo claro com brilho vermelho '
    'esfumaçado, cards de vidro com sombra e títulos em letra mono espaçada. As colunas dos gráficos de evolução do Controle '
    'Geral são de cor chapada em todos os temas (seção 3a2a); no Ritmo Operacional seguem em degradê bordô (o melhor dia em '
    'vermelho vivo).'))
doc_elements.append(note(
    'A troca de tema é só visual (cores, fontes, efeitos). Nenhum dado, cálculo ou comportamento '
    'muda entre os temas — é só uma questão de preferência/identidade visual.'))
doc_elements.append(PageBreak())

# ============================================================
# 5. RECEBIMENTO
# ============================================================
doc_elements.extend(area_section(
    '5. Recebimento (transferências EG × GLP)',
    'Acompanha as carretas que chegam transferindo mercadoria do CD EG para o galpão GLP.',
    [('Arquivo esperado', 'recebimento.xlsm, aba "CONTROLE DE TRANSF. EG X GLP" (1 linha por produto/lote). A aba '
      '"MP-ME GLP" (matéria-prima / material de embalagem) é ignorada e não entra em métrica nenhuma; no resumo '
      'em R$ saem as NFs que só existem nela. Em todas as importações, códigos ME/MP (ex. "ME3743.3") são descartados.'),
     ('Aba alternativa (R$)', 'aba "CONTROLE DE TRANSF - ENVIO" (1 linha por NF já resumida, com valor em R$) — tipo separado "Recebimento — Resumo por carreta"')],
    ['NFT', 'DATA', 'TURNO', 'PLACA', 'MOTORISTA', 'TRANSPORTADORA', 'HORA SAÍDA',
     'RESPONSÁVEL', 'RESPONSÁVEL RECEB.', 'LACRE', 'QTD. ENVIADA', 'QTDA RECEB.', 'PALETE', 'CÓDIGO', 'DESCRIÇÃO'],
    'Tabela <b>carretas</b> (1 linha por NF, já agregada), <b>recebimento_produtos</b> (ranking por produto) e '
    '<b>recebimento_itens</b> (NF × produto × unidades recebidas, base das caixas). '
    'A aba de resumo em R$ grava em <b>recebimento_resumo</b>.',
    [
        ('Total de carretas', 'contagem de NFs recebidas no período.'),
        ('Qtd. total / Paletes', 'soma de QTD. ENVIADA e contagem de paletes distintos por carreta.'),
        ('Caixas (volumes)', 'unidades recebidas (QTDA RECEB.; se vazia, QTD. ENVIADA) ÷ unidades por caixa do produto '
         '(Qtd.Embalag. das bases de separação PROD B2B/PROD B2C, cruzado pelo código do produto sem espaços e em '
         'maiúsculo). Produto sem Qtd.Embalag. não é descartado: suas caixas são estimadas pela média de unidades por '
         'caixa do período filtrado (total de unidades ÷ total de caixas dos produtos que têm fator), e a nota abaixo '
         'dos cards informa quantos produtos foram estimados. Arredondado só na exibição. Responde aos mesmos filtros '
         '(período, turno, transportadora) dos outros cards — como a média de estimativa é do recorte filtrado, a soma '
         'dos turnos separados pode diferir levemente do total sem filtro.'),
        ('Média por carreta', 'quantidade total ÷ nº de carretas: unidades em destaque, paletes e caixas na linha de baixo.'),
        ('Resumo do dia', 'escolha um dia e clique em Aplicar: frase-resumo (carretas, paletes, caixas, unidades) e tabela '
         'carreta a carreta com NF, hora de saída da EG, placa, paletes, unidades e caixas, com linha de total. O horário é '
         'o HORA SAIDA da planilha (o log não tem hora de chegada); unidades = QTD. ENVIADA, igual ao card "Qtd. total '
         'transferida"; caixas = mesma regra do card de caixas, com a média do próprio dia. Respeita os filtros de Turno e '
         'Transportadora da barra de cima. Abre no dia mais recente com carretas.'),
        ('Carretas por turno / hora de saída', 'contagem agrupada por TURNO e pela hora extraída de HORA SAÍDA.'),
        ('Top transportadoras / motoristas', 'ranking pelas 10 com mais carretas.'),
        ('Top produtos transferidos', 'ranking pelos 20 produtos com maior quantidade enviada, com as caixas de cada '
         'um (marcado "(est.)" quando estimado pela média, por não ter Qtd.Embalag.) e % sobre o total.'),
        ('Valor total recebido (R$)', 'vem da aba de resumo separada: total de NFs, valor total e valor médio por NF.'),
    ],
    ['5 indicadores no topo: Carretas, Qtd. total transferida, Paletes, Caixas (volumes), Média por carreta — com uma '
     'nota logo abaixo explicando a conta das caixas.',
     'Bloco "Resumo do dia" logo abaixo dos indicadores, com campo de data e botão Aplicar.',
     'Gráfico de barras "Carretas por turno".',
     'Gráfico de evolução diária empilhado por turno, com a média móvel de 7 dias (seção 3a2a) — cada turno com a '
     'mesma cor do gráfico "Carretas por turno".',
     'Tabelas "Top transportadoras" e "Top produtos transferidos" — sempre do período completo, não mudam com o filtro de data.'],
    'Turno, Transportadora e intervalo de datas.',
))
doc_elements.append(PageBreak())

# ============================================================
# 6. ARMAZENAGEM
# ============================================================
doc_elements.extend(area_section(
    '6. Armazenagem (capacidade e estoque)',
    'Mostra a ocupação do galpão e a saúde do estoque (giro, produtos parados, classificação ABC).',
    [('Arquivo — Capacidade', 'armazenagem.xlsx, aba "Capacidade" (layout de posições/vagas)'),
     ('Arquivo — Estoque atual', 'Relatório de Posições Ocupadas (retrato do estoque num dado momento) — um único envio, um único botão. O sistema procura pelas PALAVRAS "ARM40"/"ARM 40" e "Bloque..." no nome de cada aba (não precisa ser um nome exato — "Posições Ocupadas ARM40", "Relatório ARM40 09-2026" etc. funcionam) e trata o que sobrar como GLP; se nenhuma aba bater com nenhum dos padrões, o arquivo inteiro entra como GLP (comportamento anterior, sem quebrar arquivos antigos com uma aba só)')],
    ['Corredor', 'Vaga', 'Nível', 'Código (ou Corredor-Vaga-Nível)', 'Ocupado', 'Inoperante (marque X)',
     '— e —', 'Código do produto', 'Descrição', 'Quantidade', 'Posição de baixa', 'Alocado', 'Lote',
     'Número Palete', 'Depósito', 'Data Requisição', 'Data Validade'],
    'Tabelas <b>capacidade</b> (layout de posições, com Vaga/Nível gravados como colunas próprias '
    'além do Código, pra desenhar a grade do Mapa do Galpão) e <b>estoque</b> (snapshot atual, com '
    'Alocado/Lote/Número Palete — uma coluna <b>origem</b> marca GLP/ARM40/BLOQUEADOS, lida a partir '
    'da aba de cada área dentro do mesmo arquivo enviado). Cruza também com a tabela <b>movimentos</b> '
    '(seção 12) para calcular giro e entradas/saídas.',
    [
        ('Capacidade total / operacional', 'total de posições cadastradas menos as marcadas como inoperantes.'),
        ('Ocupadas / Livres', 'posições ocupadas (e não inoperantes) e a diferença para a capacidade operacional.'),
        ('Taxa de ocupação', 'posições ocupadas ÷ capacidade operacional (também calculada por corredor).'),
        ('Origem do palete por posição', 'cada posição ocupada é cruzada com o relatório de estoque pelo endereço (Alocado) '
         'para saber se o palete é GLP, ARM40 ou Bloqueados; posição ocupada sem palete no relatório conta como GLP.'),
        ('Entradas / Saídas / Saldo', 'somas de quantidade movimentada com tipo ENTRADA/SAÍDA na base de Movimentação; saldo = entradas − saídas.'),
        ('Classificação ABC', 'produtos e endereços ordenados por volume/frequência; classe A = até 80% do total acumulado, B = até 95%, C = o restante.'),
        ('Giro aproximado', 'saídas do período ÷ estoque atual, por produto (só produtos com estoque > 0). Usado para listar os de maior e menor giro.'),
        ('Estoque potencialmente parado', 'produtos com estoque mas nenhuma saída registrada no período coberto pela Movimentação, com os dias desde a última requisição.'),
        ('Índice de eficiência da Armazenagem', 'nota de 0 a 100 = 50% baseada na ocupação estar numa faixa saudável (70%–90% dá nota máxima; fora disso a nota cai) + 50% baseada no % de produtos que efetivamente giram (não ficam parados).'),
    ],
    ['Indicadores no topo, na mesma ordem da planilha: Capacidade total, Inoperantes (Picking/Túnel), Cap. operacional, '
     'Ocupadas, Livres e Taxa de ocupação.',
     'Gráfico "Taxa de ocupação por corredor (cap. operacional)" logo abaixo dos indicadores: uma coluna por corredor '
     '(ocupadas ÷ capacidade operacional, com o % no topo), dividida pela origem do palete em cada posição ocupada — '
     '<b>GLP em verde</b>, <b>ARM40 em amarelo</b> e <b>Bloqueados em vermelho</b>. O trilho claro atrás de cada coluna é 100% da '
     'capacidade operacional (o vazio é o que está livre) e a linha tracejada marca a média do galpão. A legenda traz o total de '
     'cada origem e de livres; passe o mouse numa coluna para ver os números do corredor.',
     'Mapa do Galpão logo abaixo dos indicadores (ver seção 6b) -- coluna 3D por corredor; ao '
     'clicar, mostra a grade vaga × nível daquele corredor (livre/ocupada/inoperante), com a '
     'Posição de baixa em cada posição ocupada; clicando numa posição, lista os paletes '
     'armazenados nela (número do palete, lote, produto, quantidade).',
     'Gráfico "Ocupação por corredor".',
     'Card do Índice de Eficiência, com o peso de cada componente.',
     'Indicadores de Entradas/Saídas/Saldo.',
     'Gráficos de classificação ABC (produtos e endereços).',
     'Tabelas de produtos de baixo/alto giro e de estoque parado.'],
    'Esta aba não tem filtro de data — é sempre uma foto do estoque no momento do último envio.',
    extra_notes=['O Índice de Eficiência não é um número "oficial" da empresa — é uma fórmula construída para dar uma leitura rápida combinando ocupação saudável e giro; pode ser recalibrado se a faixa de ocupação ideal (hoje 70%–90%) mudar.']
))
doc_elements.append(PageBreak())

doc_elements.append(section_bar('6a0. Clientes (B2B)'))
doc_elements.append(body(
    'O grupo <b>Clientes</b> usa os dados do relatório de pedidos (só B2B: no B2C os clientes são marketplaces, sem cadastro individual). '
    'Para aparecerem valor, representante e segmento, reenvie o relatório de pedidos uma vez após a atualização.'))
doc_elements.append(h2('Ficha do cliente'))
doc_elements.append(bullets([
    'Digite o nome ou o código do cliente e clique no resultado. A ficha mostra: pedidos, unidades, valor total e por pedido, primeira e última compra, '
    'prazo de entrega (mediana, P90 e pior prazo), pedidos entregues incompletos, transportadoras usadas, produtos mais comprados e os últimos 40 pedidos.',
    'É uma consulta ao vivo (como Buscar Pedido): não vai no HTML exportado.',
]))
doc_elements.append(h2('Serviço por cliente'))
doc_elements.append(bullets([
    'Responde ao filtro de período e de UF. Indicadores: clientes atendidos, pedidos entregues <b>incompletos</b> (quantidade entregue menor que a pedida), '
    'prazo médio e cobertura de data de entrega, agendados.',
    'Dois rankings (mais pedidos incompletos e maior prazo médio) e uma tabela de clientes que pode ser ordenada por % incompletos, prazo médio ou pedidos, com campo para filtrar por nome. '
    'Clientes com menos de 3 pedidos no filtro não entram no ranking. O prazo usa só pedidos que têm data de entrega informada.',
]))
doc_elements.append(PageBreak())

doc_elements.append(section_bar('6a. Transportadoras (B2B e Destinos)'))
doc_elements.append(body(
    'O grupo <b>Transportadoras</b> tem duas abas, alimentadas pelo relatório de pedidos de Expedição '
    '(colunas NOME.TRANSP e MUNICIPIO). Se você carregava a planilha antes dessa atualização, reenvie '
    'o relatório de pedidos uma vez para preencher a transportadora.'))
doc_elements.append(h2('B2B'))
doc_elements.append(bullets([
    'Pedidos, volume e participação de cada transportadora (por data de romaneio, respeitando o filtro de período).',
    '<b>Prazo</b> = dias entre o romaneio e a data de entrega informada pela transportadora: mediana, média e P90. '
    'Só entram pedidos que têm essa data; a <b>cobertura</b> mostra a % de pedidos com data (quanto menor, menos confiável).',
    'Transportadoras com menos de 30 pedidos com prazo aparecem como "baixa amostra" e ficam fora do ranking de prazo.',
    'Retirada na fábrica, motorista próprio e "só faturamento" aparecem no volume, mas não entram no prazo.',
    'Não exibimos "% no prazo" nem o status de entrega: o status da origem marca quase tudo como "entregue com atraso" '
    'e a data sugerida de entrega vem vazia em ~89% dos pedidos. O B2C também fica de fora: os marketplaces '
    '(Shopee, Mercado Envios etc.) não devolvem a data de entrega.',
]))
doc_elements.append(h2('Kms EG X GLP (km rodados fábrica → CD)'))
doc_elements.append(bullets([
    'Mede quantos km as carretas da fábrica (Embu-Guaçu) rodam por dia até o CD GLP (Itapecerica da Serra), '
    'a partir do controle de transferência EG × GLP do recebimento (origem BRG; terceiros não entram). '
    'Uma carreta = um lacre.',
    '<b>Km do dia = carretas × distância de ida × 2</b> (ida e volta). O botão "Só ida" mostra apenas a ida.',
    'A <b>distância de ida</b> é um campo na própria aba (só administrador salva). Ela começa com uma <b>estimativa de 15 km</b>, '
    'marcada com o selo "distância estimada": meça a rota real no mapa (da fábrica ao CD), digite e salve — o selo some e todos os números se recalculam.',
    'Mostra carretas e km no período, médias por dia (só dias com envio), dia de pico, km e carretas por dia, média por dia da '
    'semana e tabela com km acumulado. Uma cena animada (fábrica, estrada de duas faixas, carretas com rodas girando, faróis e rastro de velocidade, colinas ao fundo; cada carreta leva o nome de um motorista — Nelson, João, Diego e Manoel) mostra as carretas indo e voltando; o botão "✦ Animações" a congela.',
]))
doc_elements.append(h2('Destinos'))
doc_elements.append(bullets([
    'Mapa do Brasil colorido por estado (mais escuro = maior valor), com 3 métricas: pedidos, volume ou prazo mediano (B2B).',
    'Clique num estado para ver pedidos, unidades, prazo, transportadoras (B2B) e principais municípios dele; clique de novo para limpar.',
    'Ranking por UF, participação por região e tabela dos principais municípios. O filtro "Canal" do topo escolhe B2B, B2C ou todos '
    '(prazo e transportadoras só existem no B2B). Os 80 municípios mais frequentes aparecem individualmente; os demais ficam somados na UF.',
    'Mapa: © @svg-maps/brazil, licença CC BY 4.0.',
]))
doc_elements.append(PageBreak())

# ============================================================
# 6b. MAPA DO GALPÃO
# ============================================================
doc_elements.append(section_bar('6b. Mapa do Galpão (dentro da aba Armazenagem)'))
doc_elements.append(body(
    'Maquete visual do galpão, logo abaixo dos indicadores no topo da aba Armazenagem: mostra os corredores como '
    'quarteirões clicáveis e, ao entrar num corredor, a grade de posições (vaga × nível) com os '
    'paletes armazenados em cada uma.'))
doc_elements.append(h2('Como funciona o cruzamento de dados'))
doc_elements.append(bullets([
    'A grade (coluna = Vaga, linha = Nível) vem das colunas <b>Vaga</b> e <b>Nível</b> da planilha '
    'de Capacidade, gravadas como números na tabela. Se essas colunas não forem encontradas com o '
    'nome exato esperado (variação entre exportações, ex. "Nível" com acento), o sistema recalcula '
    'automaticamente a partir do Código (formato Corredor + 2 dígitos de vaga + 2 dígitos de nível, '
    'ex. "B3306" = vaga 33, nível 06) — a grade nunca fica sem preencher por causa disso.',
    'O corredor R é drive-in (paletes guardados em profundidade, não numa vaga só): a Capacidade '
    'lista até 4 posições por vaga/nível ali (Profundidade A/B/C/D, ex. Código "R0101A", "R0101B" '
    '...), e o estoque do ARM40 usa o mesmo sufixo de letra no Alocado (ex. "R3301A") — por isso o '
    'envio de Estoque atual precisa trazer a aba do ARM40 (mesmo arquivo, aba separada), senão essas '
    'posições nunca cruzam com nenhum estoque.',
    'Os paletes de cada posição vêm da coluna <b>Alocado</b> do Relatório de Posições Ocupadas, '
    'cruzada com <b>capacidade.posicao</b> (mesmo formato de código, ex. "A0102"). Essa coluna é '
    'diferente de <b>Posição de baixa</b>, que usa outro formato de código (ex. "D01", "B22") e é a '
    'mesma coluna usada pela busca de produto desta seção — os dois não devem ser confundidos como '
    'chave de cruzamento, mas a Posição de baixa também é exibida no mapa (ver abaixo), como rótulo '
    'de apoio pra quem já reconhece esse código no dia a dia.',
    'Lote e Número Palete (colunas próprias no Relatório de Posições Ocupadas) dão o nível de '
    'detalhe de "quais paletes estão numa posição", mostrado ao clicar numa posição ocupada.',
]))
doc_elements.append(h2('O que aparece na tela'))
doc_elements.append(bullets([
    'Uma busca de produto em <b>todo o estoque</b>, logo acima do mapa: soma o produto nos paletes de '
    '<b>GLP, ARM40 e Bloqueados</b> (relatório de Posições Ocupadas), nas <b>unidades avulsas em caixas do '
    'ARM40</b> e no <b>Estoque Marketing</b>. Para cada produto mostra o total geral, um selo por área com o '
    'subtotal e a lista de onde está cada parte (Área, Endereço, Qtd., Lote e Posição de baixa), ordenada por '
    'área e, dentro dela, pelo botão <b>Ordenar endereços por</b>: <b>Lote (FIFO)</b> — lote em ordem alfabética '
    '(o lote é sempre gravado sem zeros à esquerda, pra não misturar "08472901001" com "84036") e depois o alocado — '
    'ou <b>Alocado</b> — endereço em sequência (G0302, G0303, G0304…) e depois o lote, para percorrer o galpão na '
    'ordem dos endereços. A coluna usada na ordem ganha uma seta (↓) e a escolha fica guardada no aparelho. Endereço é o Alocado do palete, "Caixa N" nas '
    'unidades do ARM40 ou a prateleira do Marketing. Também acha pelo local: endereço ou posição de baixa '
    '(ex. "A0102", "E45"), prateleira do Marketing ou "caixa 22". Na linha de status a busca mostra '
    '<b>quando o estoque foi carregado e quantas linhas vieram</b> — se a planilha do dia ainda não foi '
    'enviada em Administração, aparece na hora. Um envio de estoque que não lê nenhuma linha é recusado '
    'com mensagem de erro e o estoque anterior é mantido.',
    'Um seletor por corredor (A–P, Q, R, Z), desenhado como uma coluna 3D empilhada (apoiada numa '
    'base), pintada por faixas proporcionais às posições do corredor: <b>ocupadas em vermelho</b> '
    '(embaixo), inoperantes em cinza e <b>livres em verde</b> (em cima), com legenda acima do '
    'gráfico — a altura da coluna inteira é proporcional à capacidade '
    'total daquele corredor (nº de posições cadastradas), com a <b>% de ocupação</b> do corredor '
    'impressa em cima (ocupadas ÷ posições operacionais, sem as inoperantes — mesma conta do card '
    'Ocupadas) e a letra do corredor embaixo.',
    'Ao clicar num corredor: visão isométrica 3D com uma "torre" por vaga empilhando os níveis, '
    'colorida por status (livre / ocupada / inoperante). Ângulo de câmera fixo — arraste navega '
    '(pan) pelas vagas em vez de girar (corredores com muitas vagas ficavam ilegíveis girando '
    'livremente), roda do mouse ou os botões +/−/⟲ no canto dão zoom. Nas posições ocupadas, a '
    'própria caixa mostra a <b>Posição de baixa</b> do produto ali guardado (ex. "D01", "B22", '
    '"G29") — some sozinha se a caixa ficar pequena demais na tela — e passar o mouse numa caixa '
    'mostra a posição completa antes de clicar. No chão de cada torre, o número da vaga (ex. '
    '"A01", "A02"...) fica sempre visível, pra achar rápido em qual coluna está um palete sem '
    'precisar contar caixas.',
    'Ao clicar numa posição ocupada: tabela com os paletes armazenados ali (Palete, Lote, Produto, '
    'Descrição, Quantidade, Posição de baixa).',
]))
doc_elements.append(note(
    'Uma posição marcada como ocupada pode aparecer "sem paletes cadastrados nela" se o código em '
    'Alocado daquele envio de Estoque não bater com nenhum Código gravado na Capacidade (planilhas '
    'de momentos diferentes) — não é um erro do sistema, é uma divergência entre os dois arquivos '
    'enviados.'))
doc_elements.append(note(
    'No corredor R (drive-in, com Profundidade A-D), cada quadrado da grade representa uma vaga/'
    'nível que na prática tem até 4 posições físicas empilhadas em profundidade. A grade mostra só '
    'uma delas por quadrado (a taxa de ocupação total do corredor já soma as 4 corretamente); pra '
    'ver os paletes das 4 profundidades de uma vaga/nível, é preciso consultar a tabela `estoque` '
    'diretamente (seção 18) ou pedir a evolução dessa visão como próximo passo.'))
doc_elements.append(PageBreak())

# ============================================================
# 6c. ARM40 UNIDADES
# ============================================================
doc_elements.extend(area_section(
    '6c. Arm40 unidades',
    'Unidades avulsas guardadas em caixas numeradas no ARM40 — foto atual, sem filtro de período.',
    [('Arquivo esperado', 'arm40_unid.xlsx, aba "BASE" (título "ARM40 un" no topo; cabeçalho achado pela coluna CAIXA)'),
     ('Tipo de upload', '"Armazenagem — ARM40 unidades (caixas)" — cada envio substitui o anterior por inteiro')],
    ['CÓDIGO', 'DESCRIÇÃO', 'LOTE', 'VALIDADE', 'QUANTIDADE', 'DATA', 'CAIXA', 'OBS'],
    'Tabela <b>arm40_unidades</b> (1 linha por caixa × produto × lote). A DESCRIÇÃO vem de fórmula na '
    'planilha (busca na aba Produtos) — é lido o resultado já calculado. Linhas sem código (linhas vazias '
    'pré-formatadas) e códigos ME/MP são descartados.',
    [
        ('Unidades', 'soma de QUANTIDADE; o subtítulo mostra em quantas caixas estão.'),
        ('Produtos / lotes', 'códigos distintos e pares código × lote distintos.'),
        ('Faixa de validade', 'a validade da planilha é mês/ano (sempre dia 1). Comparada com o mês de hoje: mês '
         'anterior = <b>Vencido</b>; mês atual = <b>Vence este mês</b>; 1 a 3 meses; 4 a 6 meses; mais de 6 meses.'),
        ('Vencidas / Vencem este mês', 'soma das unidades nessas faixas e o % sobre o total.'),
    ],
    ['Busca por código, descrição, lote ou caixa — filtra tudo abaixo dela.',
     '4 indicadores: Unidades, Produtos, Vencidas e Vencem este mês.',
     'Caixas: um cartão por caixa (unidades e nº de produtos), com a borda na cor da validade mais próxima '
     'dentro da caixa; clicar numa caixa filtra a aba por ela (clicar de novo tira o filtro).',
     'Unidades por validade (barras nas cores das faixas) e Top produtos por unidades.',
     'Tabela de itens: Caixa, Código, Descrição, Lote, Validade (selo colorido mês/ano), Qtd. e Entrada, '
     'ordenada por caixa e validade.'],
    'Sem filtro de período (foto atual). Busca e seleção de caixa.',
))
doc_elements.append(PageBreak())

# ============================================================
# 7. DEVOLUÇÃO
# ============================================================
doc_elements.extend(area_section(
    '7. Devolução',
    'Acompanha os produtos devolvidos por clientes/parceiros, motivo e destino (descarte, retorno ao estoque etc.).',
    [('Arquivo esperado', 'controle_devolucao.xlsx, aba "DEVOLUÇÃO"')],
    ['CD/ANO', 'NF/NFD', 'CÓDIGO', 'DESCRIÇÃO', 'LOTE', 'CLIENTE', 'DATA CONFERÊNCIA',
     'QUANTIDADE NF', 'QUANTIDADE RECEBIDA', 'CONDIÇÃO', 'DESTINO DO PRODUTO',
     'MOTIVO DA DEVOLUÇÃO', 'OFENSOR', 'CONFERENTE'],
    'Tabela <b>devolucoes</b>.',
    [
        ('Registros / Qtd. recebida', 'contagem de linhas e soma de QUANTIDADE RECEBIDA no período.'),
        ('Taxa de descarte', 'soma da quantidade recebida com CONDIÇÃO = "DESCARTE" ÷ quantidade total recebida.'),
        ('Por motivo / Por ofensor', 'ranking (top 15) por número de registros, com quantidade somada.'),
        ('Top produtos devolvidos', 'ranking top 15 por quantidade.'),
    ],
    ['4 indicadores: Registros, Qtd. recebida, Motivos distintos, Taxa de descarte.',
     'Gráfico "Por motivo" e gráfico de evolução diária.',
     'Gráfico "Por ofensor (responsável)".',
     'Tabela "Top produtos devolvidos".'],
    'Motivo, Ofensor e intervalo de datas.',
    extra_notes=['A Taxa de descarte é sempre calculada sobre o período completo — não recalcula ao aplicar um filtro de data, porque é um indicador estrutural da operação, não um recorte temporal.']
))
doc_elements.append(h2('Cruzamento com pedidos (sub-aba Cruzamento)'))
doc_elements.append(body(
    'Mostra quais clientes compram e devolvem mais e o que eles têm em comum. A planilha de devolução não traz o código do cliente, '
    'então o cruzamento com os pedidos B2B é feito pelo <b>nome</b>, já normalizado (sem acento, sem LTDA/S.A., sem "de/da/do"). '
    'Quando o NF/NFD da devolução é a nossa nota fiscal (o que costuma ser), o sistema acerta sozinho a grafia do nome do cliente. '
    'Devoluções cujo cliente não aparece nos pedidos carregados não entram no índice — a <b>cobertura do cruzamento</b> diz quanto ficou de fora.'))
doc_elements.append(bullets([
    '<b>Índice de devolução</b> = unidades devolvidas ÷ unidades pedidas no mesmo período. A devolução costuma se referir a pedidos anteriores; '
    'por isso o índice pode passar de 100% em períodos curtos. Use janelas longas. Clientes com menos de 3 pedidos no período saem do ranking de índice (aparecem com *).',
    'Gráficos: quem mais devolve, maior índice, dispersão compra × devolve (cliente que compra muito e devolve muito aparece em vermelho forte).',
    '<b>O que quem mais devolve tem em comum</b>: compara o quarto de clientes de maior índice com os demais — pedidos entregues incompletos, prazo médio, '
    'entregas agendadas, ofensor (Comercial/Logística) e porte. É correlação, não prova de causa.',
    'Ranking filtrável; clique numa linha para ver os motivos e o ofensor das devoluções do cliente. No fim, a lista de devoluções sem cliente identificado nos pedidos.',
    'O filtro de data vale para devoluções e pedidos; Motivo e Ofensor filtram só as devoluções.',
    '<b>Itens devolvidos e pedido de origem</b>: tabela com um item por linha (conferência, cliente, NF/NFD, pedido, produto, lote, quantidades, condição, destino, motivo, ofensor, conferente) '
    'e busca por cliente, NF, pedido, produto ou lote; clicar num cliente do ranking filtra a tabela. O pedido vem de duas fontes: '
    '<b>NF exata</b> — o NF/NFD da devolução é a nossa nota fiscal de um cliente de nome parecido, emitida antes da devolução (é a ligação mais confiável); '
    'e, quando nenhuma NF bate, <b>inferido pelo produto</b> — pedido do mesmo cliente que tinha o item: <b>alta</b> = candidato único, '
    '<b>média</b> = de 2 a 5 candidatos (vai o mais recente ou o de mesma quantidade); com mais de 5 candidatos nenhum pedido é apontado. Confira os inferidos antes de agir. '
    'A NF só funciona para pedidos enviados depois desta atualização (reenvie o relatório de pedidos). '
    'Datas de conferência no futuro (erro de digitação) vão para o fim da tabela, marcadas com ⚠.',
]))
doc_elements.append(PageBreak())

# ============================================================
# 8. AVARIAS
# ============================================================
doc_elements.extend(area_section(
    '8. Avarias & Vencidos',
    'Registra produtos avariados (amassados, furados, vazando etc.) ou vencidos/próximos do vencimento.',
    [('Arquivo esperado', 'avarias.xlsx, aba "BASE"')],
    ['CÓDIGO', 'DESCRIÇÃO', 'DATA', 'VALIDADE', 'QUANTIDADE', 'OBS (usado como motivo)'],
    'Tabela <b>avarias</b>.',
    [
        ('Registros / Quantidade total', 'contagem de linhas e soma de QUANTIDADE no período.'),
        ('Por motivo', 'agrupado pela coluna OBS (ex.: AMASSADO, FURADO, VENCIDO) — ranking top 15.'),
        ('Top produtos afetados', 'ranking top 15 por quantidade.'),
    ],
    ['4 indicadores: Registros, Quantidade total, Motivos distintos, Motivo mais frequente.',
     'Gráfico "Por motivo" e gráfico de evolução diária.',
     'Tabela "Produtos mais afetados".'],
    'Motivo e intervalo de datas.',
))
doc_elements.append(PageBreak())

# ============================================================
# 9. EXPEDIÇÃO / PEDIDOS
# ============================================================
doc_elements.extend(area_section(
    '9. Expedição / Pedidos',
    'A aba mais completa: acompanha o funil de pedidos (emissão → faturamento → entrega), tempo de ciclo e qualidade.',
    [('Arquivo — Pedidos', 'expedicao.xlsx (abas BASE B2B/BASE B2C) ou o relatório combinado atual, com coluna ORIGEM PV'),
     ('Arquivo — Itens de separação', 'expedicao.xlsx (abas PROD B2B/PROD B2C) ou o extrato de conferência combinado — enviar Pedidos antes, para o canal (B2B/B2C) ser identificado por cruzamento')],
    ['PEDIDO', 'CLIENTE', 'CLI NOME', 'STATUS.PEDIDO', 'STATUS.ENTREGA', 'STATUS.TRANSP',
     'QTD.PEDIDO', 'QTD.ENTREGUE', 'VOLUME', 'PED.EMISSAO', 'DT.LIB.PED.', 'NF EMISSAO',
     'DT.ROMANEIO', 'DATA.ENTREGA.TRANSP', 'DATA.STATUS.TRANSP', 'AGENDA ENTREGA?',
     'Risco', 'UF_ENTREGA', '— itens —', 'Produto', 'Desc Prod', 'Qtd Liberada', 'Qtd Apontada',
     'Conferente', 'Status', 'Data Geracao', 'Dt Apontamet', 'Data Liberac'],
    'Tabelas <b>pedidos</b> (cabeçalho do pedido) e <b>itens_separacao</b> (item a item, ligado ao pedido).',
    [
        ('Canal (B2B/B2C)', 'se a coluna CANAL vier preenchida usa direto; senão classifica pela origem do pedido (ORIGEM PV).'),
        ('Ciclo Emissão → Romaneio', 'dias entre PED.EMISSAO e DT.ROMANEIO (média, mediana e "p90" — o valor que 90% dos pedidos não ultrapassam).'),
        ('Ciclo Emissão → Entrega', 'dias entre PED.EMISSAO e DATA.ENTREGA.TRANSP, mesmas 3 métricas.'),
        ('Faturados / Pendentes de faturamento', 'contagem por STATUS.PEDIDO (FATURADO/FATURADO-PARCIAL) e o restante.'),
        ('Atrasados', 'pedidos com STATUS.ENTREGA = "ENTREGUE COM ATRASO" ou "EM TRANSPORTE ATRASADO", em % sobre os que já têm status de entrega definido.'),
        ('Top clientes / produtos / pedidos mais complexos', 'rankings por nº de pedidos, quantidade liberada e nº de produtos distintos num mesmo pedido.'),
        ('Aging por item', 'tempo entre a liberação do item e o apontamento da conferência, em horas — só calculado quando o item está com Status = 2 (conferência concluída).'),
        ('Ranking de conferentes', 'itens apontados por conferente e o desvio (%) em relação à média geral.'),
    ],
    ['Funil de pedidos: Recebidos, Faturados, Pendentes de faturamento, Atrasados.',
     'Gráfico "Pedidos por canal" (B2B/B2C).',
     'Tabela "Pedidos por canal de venda (Origem PV)": linha BASE B2B / BASE B2C com o total e o % do '
     'total, e embaixo cada canal (coluna ORIGEM PV, ex. "20-SHOPEE") com o nº de pedidos e o % da base, '
     'do maior para o menor. Responde aos filtros do topo.',
     'Card "Tempo de ciclo" com as 3 métricas dos dois ciclos.',
     'Gráfico "Top clientes" e tabelas de pedidos mais complexos / produtos mais pedidos.',
     'A antiga seção "Qualidade / divergências" (pedidos incompletos, itens com divergência, exceções de transporte e os 3 '
     'quadros "não calculável") foi retirada da aba. Pedidos incompletos por cliente continuam na aba Clientes › Serviço.'],
    'Canal, Status de Entrega e intervalo de datas.',
))
doc_elements.append(PageBreak())

# ============================================================
# 10. BUSCAR PEDIDO
# ============================================================
doc_elements.append(section_bar('10. Buscar Pedido'))
doc_elements.append(body(
    'Diferente das outras abas (que mostram indicadores agregados), esta é uma consulta pontual: '
    'busca um pedido específico e mostra o processo completo dele, sem filtro de período.'))
doc_elements.append(h2('Como buscar'))
doc_elements.append(bullets([
    'Digite pelo menos 2 caracteres: pode ser o <b>número do pedido</b>, o <b>código do cliente</b> (ex.: "ABKFPO") ou o <b>nome do cliente</b>.',
    'A busca aparece automaticamente enquanto você digita, com os resultados mais recentes primeiro.',
    'Clique num resultado para abrir o processo completo daquele pedido.',
]))
doc_elements.append(h2('O que aparece no detalhe do pedido'))
doc_elements.append(bullets([
    'Cliente, Canal (B2B/B2C), UF de entrega, Risco.',
    'Status do pedido, status de entrega e situação da transportadora.',
    'Quantidade pedida, quantidade entregue, volume e se tem agenda de entrega.',
    '<b>Linha do tempo</b>: emissão do pedido → liberação → emissão da NF → romaneio → entrega ao transporte → última atualização da transportadora, cada etapa com sua data.',
    '<b>Itens do pedido</b>: cada produto separado, com quantidade liberada/apontada, quem conferiu, as datas e o aging (tempo de espera) daquele item.',
    'Aging médio e máximo dos itens do pedido, e os dois ciclos (emissão→romaneio, emissão→entrega) já calculados.',
]))
doc_elements.append(PageBreak())

# ============================================================
# 11. CONFERENTES
# ============================================================
doc_elements.extend(area_section(
    '11. Conferentes',
    'Usa os mesmos dados de Itens de Separação da Expedição (seção 9), mas com foco no desempenho de quem confere.',
    None, None,
    'Mesma tabela <b>itens_separacao</b> da Expedição — não tem ingestão própria.',
    [
        ('% Concluído (B2B/B2C)', 'quantidade apontada ÷ quantidade liberada, por canal.'),
        ('Aging médio (dentro do filtro)', 'soma do aging de todos os itens com aging válido ÷ quantidade desses itens, convertido de horas para dias.'),
        ('Aging mediano (período completo)', 'mostrado ao lado do aging médio filtrável, para deixar claro que esse número não muda com o filtro de data.'),
        ('Ranking de conferentes', 'soma da quantidade apontada por conferente, separado por canal B2B/B2C.'),
        ('Sem apontamento', 'quantidade de itens já liberados mas que ainda não têm data de apontamento.'),
    ],
    ['4 indicadores: Apontado B2B, Apontado B2C, Aging médio B2B, Aging médio B2C.',
     'Duas colunas de ranking de conferentes (B2B e B2C), por quantidade apontada; embaixo de cada nome, '
     'os <b>dias trabalhados</b> (dias distintos com apontamento — pela data de apontamento, não a de geração '
     'do item — dentro do período filtrado) e a <b>média por dia</b> (quantidade apontada ÷ dias trabalhados).',
     'Cards de aging médio/mediano e de itens sem apontamento.'],
    'Conferente e intervalo de datas.',
))
doc_elements.append(PageBreak())

# ============================================================
# 12. MOVIMENTAÇÃO
# ============================================================
doc_elements.extend(area_section(
    '12. Movimentação',
    'Registra cada entrada/saída de produto no estoque, por operador — é a base usada também para calcular giro na Armazenagem.',
    [('Arquivo esperado', 'extrato de movimentação de estoque: um arquivo por filial ou o arquivo combinado com as abas GLP, ARM40 e Bloqueados (todas as abas são lidas)'),
     ('Regra de envio', '<b>único tipo cumulativo</b> — soma ao histórico; se o período do novo arquivo já tiver dados, só aquele intervalo é substituído, <b>separadamente por filial</b> (GLP, ARM40 e Bloqueados): subir o extrato do ARM40 não apaga o do GLP')],
    ['Data criação', 'Produto (ex.: "76785 - NT OMEGA 3 60 CAPS")', 'Quantidade', 'Locação', 'Usuário', 'Movimentação (tipo)', 'Filial'],
    'Tabela <b>movimentos</b>.',
    [
        ('Total de movimentações / Unidades movimentadas', 'contagem de linhas e soma de quantidade no período.'),
        ('Por tipo', 'contagem agrupada por tipo de movimentação (ex.: ENTRADA/SAÍDA).'),
        ('Horários de maior carga', 'mapa de calor por hora do dia, extraído da Data de criação.'),
        ('Top operadores por volume', 'ranking top 15 por nº de movimentações, destacando quem está acima da média do grupo.'),
        ('Produtos mais movimentados', 'ranking por número de registros.'),
        ('Tempo por movimentação', 'ver nota abaixo — não é calculável diretamente.'),
    ],
    ['<b>Busca de movimentações</b> (no topo): digite o código ou a descrição do produto, um endereço (ex.: G2901, G29, CHAO) '
     'ou uma posição de baixa (ex.: C13). Mostra um bloco por produto com o total de movimentações e unidades, a contagem por '
     'tipo (Entrada, Saída, Transf. entrada, Transf. saída), a posição de baixa e a lista Data · Tipo · Endereço · Qtd. · '
     'Usuário · Área, mais recentes primeiro. Pelo endereço, traz só o que mexeu ali; pela posição de baixa, traz as '
     'movimentações dos produtos que baixam ali. Respeita o filtro da aba (período, usuário e tipo).',
     '4 indicadores: Total de movimentações, Unidades movimentadas, Operadores ativos, Dia de maior volume.',
     'Gráfico "Movimentações por tipo".',
     'Mapa de calor de horários de maior carga.',
     'Gráfico "Top operadores por volume".',
     'Tabela de produtos mais movimentados.'],
    'Usuário, Tipo de movimentação e intervalo de datas.',
    extra_notes=[
        'O sistema NÃO consegue medir a duração real de cada movimentação individual, porque a '
        'planilha só registra o instante em que o movimento foi criado, sem hora de início/fim da '
        'tarefa. Como aproximação, calcula a "cadência": o intervalo (em minutos) entre movimentos '
        'consecutivos do mesmo operador no mesmo dia, descartando janelas maiores que 120 minutos '
        '(prováveis pausas ou trocas de turno). Isso é mostrado como mediana/média de minutos entre '
        'movimentações, não como "tempo gasto por movimentação".'
    ]
))
doc_elements.append(PageBreak())

# ============================================================
# 13. ESTOQUE MARKETING
# ============================================================
doc_elements.extend(area_section(
    '13. Estoque — Material de Marketing',
    'Controla o estoque de materiais de marketing (uniformes, bolsas, brindes etc.), separado do estoque de produtos.',
    [('Arquivo esperado', 'Controle_Estoque_Marketing.xlsx — todas as abas de estoque entram ("Mk - Mkt"/"ESTOQ" e "MR"), achadas pelas colunas, mesmo que a aba seja renomeada; o título da coluna de código pode ser o link do SharePoint (formato atual da planilha) ou qualquer outro — o sistema acha a coluna pelo conteúdo; ao terminar, a tela mostra quantas linhas vieram de cada aba')],
    ['Data entrada', 'Código', 'Descrição', 'Categoria', 'Marca', 'Quantidade', 'Endereço Prat.', 'NF', '(só na aba MR:) N° do palete, N° Caixa, Observação'],
    'Tabela <b>estoque_marketing</b>.',
    [
        ('Quantidade total em estoque', 'soma de Quantidade de todos os itens.'),
        ('Produtos distintos', 'contagem de códigos únicos.'),
        ('Por categoria / marca / endereço', 'top 20 agrupado por soma de quantidade.'),
        ('Entradas por data', 'série diária de entradas.'),
    ],
    ['Campo de busca de produto por código ou descrição (mínimo 2 caracteres).',
     '4 indicadores: Quantidade total, Produtos distintos, Categorias, Marcas.',
     'Mapa das Prateleiras logo abaixo dos indicadores (ver nota abaixo): torres iguais às do Mapa do '
     'Galpão da Armazenagem (mesma altura e cor única), agrupadas por rua — uma linha rolável por rua, '
     'com o total de endereços e unidades (a quantidade do endereço aparece ao passar o mouse); ao clicar, '
     'lista os produtos guardados ali (Código, Descrição, Categoria, Marca, Quantidade e, nos itens da '
     'aba MR, Palete, Caixa e Observação). Itens recebidos e ainda sem endereço aparecem no grupo '
     '"Sem endereço (aguardando alocação)". Endereços fora do padrão (ex.: PENDENTE, ZCHÃO (PLT02)) ficam no grupo '
     '"Outros", com o nome em até duas linhas embaixo da torre.',
     'Gráficos "por categoria", "por marca" e "por endereço (prateleira)".',
     'Gráfico "Entradas por data" e tabela "Top produtos em estoque".'],
    'Sem filtro de período na barra genérica — é uma foto do estoque atual.',
    extra_notes=['O Mapa das Prateleiras é mais simples que o Mapa do Galpão da Armazenagem (seção 6b): '
                 'não existe aqui uma planilha de "layout" que liste todos os endereços possíveis '
                 '(só o endereço de quem já tem estoque), então o mapa mostra só os endereços '
                 'ocupados, sem distinguir "livre" -- um clique já mostra os produtos, sem grade '
                 'intermediária de vaga × nível.']
))
doc_elements.append(PageBreak())

# ============================================================
# 14. RECEBIMENTO TERCEIROS
# ============================================================
doc_elements.extend(area_section(
    '14. Recebimento Terceiros',
    'Mesma lógica do Recebimento (seção 5), mas para mercadoria recebida via operador logístico terceirizado.',
    [('Arquivo esperado', 'recebimento_terceiros.xlsx, aba "BASE"')],
    ['NF', 'EMPRESA', 'TRANSPORTADORA', 'VEICULO', 'PLACA', 'MOTORISTA', 'DATA DO RECEBIMENTO',
     'HORÁRIO CHEGADA', 'HORÁRIO SAIDA', 'CÓDIGO', 'DESCRIÇÃO', 'LOTE', 'QUANTIDADE', 'VALIDADE',
     'DOCA', 'CONFERENTE'],
    'Tabela <b>recebimento_terceiros</b>.',
    [
        ('Registros / Unidades', 'contagem de linhas e soma de QUANTIDADE.'),
        ('Paletes (≈)', 'ESTIMADOS — a planilha não tem palete: por NF, unidades de cada produto ÷ palete padrão do produto '
         '(aprendido no histórico de estoque e de entradas, arredonda pra cima). Produto sem histórico confiável fica de fora; o '
         'card mostra quanto das unidades a estimativa cobre.'),
        ('Volumes (caixas)', 'unidades ÷ unidades por caixa do produto (Qtd.Embalag. das bases de separação); produto sem fator '
         'estimado pela média un/cx do recorte filtrado — mesma regra da aba Recebimento.'),
        ('NFs / Produtos distintos', 'contagem de valores únicos de NF e de CÓDIGO.'),
        ('Por transportadora / empresa / conferente', 'ranking top 15 por número de registros.'),
        ('Top produtos', 'ranking top 15 por quantidade.'),
    ],
    ['6 indicadores: Registros, Paletes (≈, estimados), Volumes (caixas), Unidades, Transportadoras distintas e Empresas '
     'distintas — todos respeitam o filtro de período, Transportadora e Empresa.',
     'Bloco "Resumo do dia" (mesmo da aba Recebimento): escolha um dia e clique em Aplicar — frase-resumo e tabela NF a '
     'NF com hora de chegada (HORÁRIO CHEGADA), empresa, placa, unidades (QUANTIDADE) e caixas (unidades ÷ Qtd.Embalag. '
     'das bases de separação; produto sem fator estimado pela média do dia), com total. Sem paletes: a planilha de '
     'terceiros não tem essa coluna. Respeita os filtros de Transportadora/Empresa da barra de cima.',
     'Gráficos "Por transportadora" e "Por empresa".',
     'Gráfico de evolução diária e tabela "Produtos mais recebidos".'],
    'Transportadora, Empresa e intervalo de datas.',
))
doc_elements.append(PageBreak())

# ============================================================
# 15. INDICADORES DE CONFERENTES (cruzada)
# ============================================================
doc_elements.append(section_bar('15. Conferentes / Recebimento e Devolução'))
doc_elements.append(body(
    'Aba cruzada, sem planilha própria: junta o nome de quem conferiu em três frentes diferentes '
    '(Devolução, Recebimento e Recebimento Terceiros) numa única visão por conferente, para '
    'comparar volume de trabalho entre áreas.'))
doc_elements.append(h2('De onde vem cada número'))
doc_elements.append(bullets([
    '<b>Devolução</b>: coluna CONFERENTE da planilha de Devolução.',
    '<b>Recebimento</b>: coluna RESPONSÁVEL RECEB. da planilha de Recebimento (quem confere a mercadoria na chegada — diferente de RESPONSÁVEL, que é quem despacha do lado de origem).',
    '<b>Recebimento Terceiros</b>: coluna CONFERENTE, que já existe nessa planilha.',
]))
doc_elements.append(h2('O que aparece na tela'))
doc_elements.append(bullets([
    '4 indicadores: Registros conferidos, Quantidade total, Conferentes ativos, Área com mais volume.',
    'Gráfico "Ranking por conferente" e gráfico "Por área".',
    'Tabela "Detalhe por conferente": uma linha por pessoa, com registros e quantidade em cada uma das 3 áreas mais o total.',
]))
doc_elements.append(body('<b>Filtros:</b> Conferente, Área e intervalo de datas.'))
doc_elements.append(PageBreak())

# ============================================================
# 15b. INVENTÁRIO CÍCLICO POR RUA
# ============================================================
doc_elements.append(section_bar('15b. Inventário Cíclico por Rua'))
doc_elements.append(body(
    'Auditoria periódica de contagem de estoque por corredor (rua) — a divergência e a '
    'acuracidade já vêm calculadas na própria planilha de origem, uma linha por auditoria '
    'realizada. Mesmo padrão cumulativo da Movimentação de estoque: cada envio soma ao '
    'histórico, mas reenviar um período que já tinha dados substitui só aquele intervalo, sem '
    'duplicar.'))
doc_elements.append(h2('O que aparece na tela'))
doc_elements.append(bullets([
    '4 indicadores: Auditorias, Ruas auditadas, Acuracidade média e Divergências — a acuracidade '
    'média é sempre recalculada a partir da soma bruta de itens contados e divergências (nunca '
    'como média simples das porcentagens já prontas da planilha), pra rua com mais itens pesar '
    'mais, do jeito que a operação lê o número.',
    'Tabela de detalhe com todas as auditorias: data, rua, total, limpar, dar entrada, '
    'divergência, acuracidade, conferente e status.',
]))
doc_elements.append(body('<b>Filtros:</b> Rua e intervalo de datas.'))
doc_elements.append(PageBreak())

# ============================================================
# 15b2. INVENTÁRIO — CONTAGEM POR POSIÇÃO DE BAIXA
# ============================================================
doc_elements.append(section_bar('15b2. Inventário — Contagem por posição de baixa'))
doc_elements.append(body(
    'Sub-aba <b>Contagem</b> do grupo Controles. Monta as <b>fichas de inventário</b> direto do estoque atual, no mesmo '
    'formato da ficha em Excel do time: uma faixa de posições de baixa (ex.: A01 a A05) e, para cada posição, o produto, a '
    'linha de <b>PICKING</b> (a própria posição no nível 01, ex.: A0101), a linha de <b>GRANEL</b> (o picking do B2C) e cada '
    'palete do produto no galpão (endereço, lote, validade e quantidade no sistema). Não precisa enviar planilha nova: usa o estoque que já está '
    'carregado (Armazenagem — Estoque atual).'))
doc_elements.append(h2('Passo a passo'))
doc_elements.append(bullets([
    '<b>1. Criar</b> (administrador): escolha as posições de baixa que vão ser contadas, na ordem que quiser — busque '
    '(ex.: "D" mostra o corredor D, "A0" mostra A01 a A09, "creatina" ou um código procura no produto), marque uma a uma, use '
    '<b>Marcar os filtrados</b> para pegar tudo o que a busca mostrou ou <b>Sortear</b> N posições (sorteia entre as da lista, '
    'respeitando a busca). As escolhidas aparecem embaixo (clique para tirar). Informe a data e clique em <b>Criar contagem</b>; '
    'a prévia mostra quantas posições, paletes e unidades vão na ficha (até 100 posições por ficha). A ficha guarda o estoque '
    'daquele momento: se o estoque mudar depois, a comparação continua contra o que a ficha mostrou.',
    '<b>2. Contar</b>: <b>Baixar ficha (Excel)</b> gera a ficha pronta para imprimir (mesmas cores, colunas e fórmulas, com o '
    'número da ficha no rodapé; o arquivo baixa com o nome da ficha, ex.: ficha3.xlsx). No topo da ficha há os campos <b>Conferente</b>, <b>Início</b> e <b>Término</b>. No galpão, '
    'anote quem contou, a hora de começo e de fim e o contado de cada linha (picking, granel e paletes). Picking e granel não '
    'têm lote nem validade: nessas linhas as colunas Lote e Validade ficam em cinza com "—" (na tela também) e só se preenche '
    'o Contado (e a Obs., se precisar).',
    '<b>3. Lançar</b> (qualquer usuário): preencha Conferente, Início e Término no topo da contagem (a duração aparece ao '
    'lado) e digite o contado na tela — <b>Enter</b> pula para a próxima linha. Para ir mais rápido, <b>copie a coluna '
    'Contado no Excel e cole (Ctrl+V) no primeiro campo</b>: preenche todas as linhas de baixo de uma vez, na mesma ordem '
    'da ficha (a linha do produto é pulada; se a cópia começou no total do produto, o sistema percebe e ajusta; célula vazia '
    'ou "X" não mexe; valor inválido é avisado). Funciona com o filtro "Todas as linhas". Para usar o saldo do BIHANDS como '
    'base, clique no cabeçalho <b>BIHANDS ⧉</b> (copia a coluna inteira) ou arraste o mouse a partir de um valor da coluna '
    'BIHANDS (seleciona só essa coluna) e copie com Ctrl+C; depois cole no Contado e ajuste o que for diferente. Confira e clique em '
    '<b>Salvar lançamentos</b>; ou '
    'suba a ficha preenchida em <b>Subir ficha preenchida</b>. A importação lê o conferente, os horários e as colunas '
    'Contado e Obs.; linha em branco não apaga o que já foi lançado; ficha de outra contagem é recusada. Também aceita a ficha '
    'montada fora do sistema no mesmo layout (casa as linhas por posição, endereço e lote).',
    '<b>4. Finalizar</b> (administrador): trava a contagem (só leitura); dá para reabrir. <b>Excluir</b> apaga a contagem e o '
    'que foi lançado.',
    '<b>5. Relatório em HTML</b>: com a contagem finalizada aparece <b>Baixar relatório (HTML)</b> (arquivo ficha3.html, por '
    'exemplo). É um arquivo único que abre em qualquer navegador, sem login e sem internet — bom para guardar ou mandar por '
    'e-mail. Traz o número da ficha, o conferente, os horários e a duração, os indicadores e a ficha inteira (sistema, contado '
    'e diferença); passando o mouse no contado aparece quem lançou. Imprime direto do navegador.',
]))
doc_elements.append(h2('Contas (as mesmas da ficha)'))
doc_elements.append(bullets([
    'A coluna <b>BIHANDS</b> é o saldo do sistema (WMS) no momento em que a ficha foi criada.',
    '<b>Palete</b>: Dif. = Contado − BIHANDS; diferente de zero fica destacado.',
    '<b>Produto (posição)</b>: BIHANDS = soma dos paletes; Contado = picking + granel + paletes; Dif. = Contado − BIHANDS. O '
    'relatório de estoque não traz o saldo do picking nem do granel (por isso o "X"), então eles entram só no contado. Na tela a '
    'diferença do produto aparece quando a posição está <b>completa</b> (picking, granel e todos os paletes lançados; picking ou '
    'granel vazio, lance 0) — antes disso aparece "parcial".',
    '<b>Acuracidade</b> = paletes contados sem divergência ÷ paletes contados.',
    'Indicadores da contagem: posições completas, paletes contados, paletes com divergência, acuracidade e diferença total '
    '(un.). Os filtros <b>Só divergências</b> e <b>Não contadas</b> ajudam na recontagem.',
    'A lista de contagens mostra, para cada ficha, data, status, posições completas, paletes contados, divergências, '
    'acuracidade e diferença. A aba Contagem (fichas e lançamento) não entra no HTML exportado; o Dashboard geral das '
    'contagens entra (seção 15b3).',
]))
doc_elements.append(PageBreak())

# ============================================================
# 15b3. INVENTÁRIO — DASHBOARD GERAL DAS CONTAGENS
# ============================================================
doc_elements.append(section_bar('15b3. Inventário — Dashboard geral das contagens'))
doc_elements.append(body(
    'Sub-aba <b>Dashboard geral das contagens</b> do grupo Controles: junta todas as fichas da aba Contagem num painel só — '
    'quantas contagens, quais itens, quantidades, conferentes, acuracidade e divergências. Atualiza sozinho ao entrar na aba '
    '(as contagens mudam enquanto se lança). Qualquer usuário logado vê. <b>Entra no HTML exportado</b>: o arquivo leva as '
    'fichas junto, os filtros funcionam offline e <b>clicar numa contagem abre a ficha completa</b>, só para ver (conferente, '
    'horários, indicadores e as linhas com BIHANDS, contado, diferença e observação), com o botão <b>← Dashboard</b> para voltar. '
    'Exportando <b>só esta aba</b>, o arquivo abre direto no dashboard, sem o cabeçalho do painel (título, logo e abas).'))
doc_elements.append(h2('Filtros'))
doc_elements.append(bullets([
    '<b>De / Até</b>: período pela data da contagem (ficha sem data entra pelo dia em que foi criada).',
    '<b>Status</b>: todas, só as finalizadas ou só as abertas. <b>Limpar filtros</b> volta para tudo.',
]))
doc_elements.append(h2('O que aparece'))
doc_elements.append(bullets([
    '<b>Indicadores</b>: contagens (finalizadas e abertas), paletes contados (de quantos tinham nas fichas), acuracidade, '
    'paletes com divergência (quanto faltou e sobrou em unidades), unidades contadas (paletes, picking e granel), diferença '
    'nos paletes (Contado − BIHANDS só dos paletes contados — picking e granel não têm saldo no BIHANDS, por isso não entram '
    'na diferença), posições completas e conferentes (com o tempo total e a média por ficha).',
    '<b>Paletes contados por dia</b>: barras com os paletes sem divergência (cinza) e com divergência (vermelho); botão '
    '<b>Tela cheia</b> com a tabela por dia.',
    '<b>Acuracidade por corredor</b>: pela letra da posição de baixa (A, B, C...), com quantos paletes foram contados.',
    '<b>Conferentes</b>: por conferente da ficha — fichas, posições, paletes contados, divergentes, acuracidade, unidades, '
    'diferença, tempo e paletes por hora. O mesmo nome com maiúsculas/minúsculas diferentes conta como uma pessoa só; '
    'fichas sem conferente preenchido não aparecem nesta tabela (continuam nos totais e na lista de fichas).',
    '<b>Paletes com divergência</b>: os de maior diferença primeiro (data, ficha, posição, produto, endereço, lote, validade, '
    'BIHANDS, contado, diferença e conferente); mostra 15 e o botão <b>Mostrar todos</b>.',
    '<b>Produtos contados</b>: por produto — fichas, posições, paletes contados, divergentes, acuracidade, BIHANDS e contado dos '
    'paletes, diferença, picking e granel; tem busca por código ou nome.',
    '<b>Contagens</b>: a lista das fichas com status, conferente, tempo, posições completas, paletes, acuracidade e diferença; '
    'clicar numa ficha abre ela na aba Contagem (no HTML exportado, abre a ficha ali mesmo, só leitura).',
]))
doc_elements.append(PageBreak())

# ============================================================
# 15c. CONDIÇÕES AMBIENTAIS DO GALPÃO
# ============================================================
doc_elements.append(section_bar('15c. Condições Ambientais do Galpão'))
doc_elements.append(body(
    'Leituras periódicas de temperatura e umidade relativa em dois pontos fixos do CD: '
    'Estoque PA (docas 79–88) e Estoque MP e ME (docas 53–65). Mesmo padrão cumulativo do '
    'Inventário Cíclico/Movimentação: cada envio soma ao histórico, mas reenviar um período que '
    'já tinha leituras de uma zona substitui só aquele intervalo daquela zona, sem duplicar.'))
doc_elements.append(h2('O que aparece na tela'))
doc_elements.append(bullets([
    '4 indicadores: Leituras no período, Zonas monitoradas, Temperatura média e Umidade média — '
    'as médias são sempre recalculadas a partir da soma bruta de temperatura/umidade e da '
    'contagem de leituras do período filtrado (nunca a média das médias já prontas), pra bater '
    'exatamente com o filtro de data aplicado.',
    'Resumo por zona: temperatura e umidade médias, mais o total de leituras de cada uma das '
    'duas zonas monitoradas, dentro do período filtrado.',
    'Tabela de leituras registradas: data, horário, zona, rua, local, temperatura e umidade de '
    'cada leitura enviada — período completo, sem aplicar o filtro de data (mesmo padrão da '
    'tabela de detalhe do Inventário Cíclico).',
]))
doc_elements.append(body('<b>Filtros:</b> Zona, Rua e intervalo de datas.'))
doc_elements.append(PageBreak())

# ============================================================
# 15d. ARM3D (MAPA 3D DO GALPÃO)
# ============================================================
doc_elements.append(section_bar('15d. ARM3D (mapa 3D do galpão)'))
doc_elements.append(body(
    'Aba visual à parte, num estilo diferente do resto do sistema (fundo escuro, tipo "central de '
    'operações"): só o mapa 3D do galpão desenhado em canvas (sem biblioteca gráfica externa) — '
    'racks coloridos por ocupação, docas, empilhadeiras e caminhões, com controles de câmera, '
    'zoom, modo de cor (Ocupação/Giro/Inventário) e camadas (Fluxos/Frota/Carretas/Térmico/'
    'Rótulos). Sem cartões de indicador — só o mapa.'))
doc_elements.append(h2('De onde vem cada coisa'))
doc_elements.append(bullets([
    'O mapa 3D dos racks é a grade real de capacidade × estoque (a mesma posição-a-posição do Mapa '
    'do Galpão) redesenhada em 3D.',
    'A movimentação de empilhadeiras e o atracamento de caminhões nas docas são <b>ilustrativos</b> '
    '— a quantidade de chegadas e o tipo de tarefa (entrada/saída/transferência) respeitam a '
    'proporção real do dia, mas o instante exato e o trajeto exato de cada uma são simulados, já '
    'que a base não tem doca nem GPS por carreta/empilhadeira. Isso fica indicado na própria tela.',
]))
doc_elements.append(h2('Réplica dia a dia'))
doc_elements.append(body(
    'Um controle de velocidade no topo ("Replay") percorre o histórico carregado dia a dia, '
    'recalculando a simulação de docas/frota para aquele dia — ou mostra o período completo de '
    'uma vez (botão "Total"). Clicar em qualquer elemento do mapa (um rack, uma doca, uma '
    'empilhadeira) abre um painel de detalhe com os números daquele item.'))
doc_elements.append(h2('Filtro de período do replay'))
doc_elements.append(body(
    'Os campos "Período do replay" (De/Até) no topo restringem quais dias o Replay percorre — '
    'útil pra assistir só uma janela específica em vez do histórico inteiro. Escolha as datas e '
    'clique em "Aplicar" (o filtro não muda nada sozinho enquanto você digita). O botão "×" limpa '
    'o filtro e volta ao período completo. Um intervalo inválido (De depois de Até) deixa os '
    'campos com borda vermelha e não aplica nada.'))
doc_elements.append(note(
    'O filtro de data recalcula o replay de docas/frota e os totais mostrados nas zonas do mapa '
    '(recebimento, conferência, separação, expedição, devolução, avarias, recebimento terceiros) '
    'a partir do cubo granular, restritos ao período escolhido. Os racks do mapa 3D continuam '
    'mostrando a ocupação <b>atual</b> — não existe histórico de ocupação por dia na Armazenagem, '
    'então esse filtro não muda a cor/estado dos racks. O Estoque de Marketing (zona "MARKETING") '
    'também não é filtrável — é sempre um retrato do estoque atual, sem data por registro.'))
doc_elements.append(note(
    'Essa aba não entra na exportação HTML offline (seção 3b) — o mapa 3D e a simulação de frota '
    'exigem os dados de posição-a-posição da Armazenagem (bem mais pesados que o resto do '
    'dashboard), buscados só quando a aba é aberta ao vivo.'))
doc_elements.append(PageBreak())

# ============================================================
# 15e. PLANTA DO GALPÃO
# ============================================================
doc_elements.append(section_bar('15e. Planta do Galpão (projeto de extensão)'))
doc_elements.append(body(
    'No topo da aba há dois botões: <b>Planta 2D</b> e <b>Simulação 3D</b>. A simulação mostra o galpão em 3D, montando '
    'passo a passo (hoje, ocupação, extensão, E-COM), e depois dá para girar e aproximar com o mouse (Modo livre). O cartão '
    '<b>"Ocupadas hoje"</b> tem dois campos, <b>Lado A</b> e <b>Lado B</b>: digite o número de paletes alocados de cada lado e '
    'os paletes do desenho e as porcentagens de ocupação (hoje e com o projeto) são atualizados na hora. O último valor '
    'digitado fica guardado no navegador. A simulação também vai dentro do HTML exportado da aba.'))
doc_elements.append(body(
    'Sub-aba do grupo Armazenagem, logo depois do ARM3D. Mostra só o mapa: a <b>planta do galpão vista de cima</b>, com o '
    'fundo em cima e as docas (88 a 53) embaixo — Lado A · Expedição, E-COM e Lado B · Almoxarifado, com túnel, colunas e '
    'salas. O que está em <b>vermelho tracejado</b> é o projeto de extensão, ainda não montado: os porta-paletes novos no '
    'fundo dos Lados A e B e as 6 linhas novas do E-COM.'))
doc_elements.append(bullets([
    '<b>Ocupação de hoje</b> (Lado A): cada corredor mostra o % de ocupação (ocupadas ÷ operantes, a mesma conta do card '
    'Ocupadas) e fica mais escuro quanto mais cheio. Vem da capacidade atual, a mesma do Mapa do Galpão da aba Armazenagem.',
    'O corredor <b>Y</b> (recebimento) não está na planilha de capacidade: aparece com o número do projeto e sem %.',
    'Passe o mouse (ou toque) num corredor, rua ou linha para ver posições brutas, inoperantes, operantes e ocupadas.',
    'Extensão, E-COM e Lado B usam os números do projeto (162 vagas por lado de rua na extensão; 234 por face nas linhas '
    'do E-COM; vagas perdidas por coluna e túnel já descontadas).',
    'Sem filtro de período (foto atual). Entra na exportação HTML quando marcada.',
]))
doc_elements.append(PageBreak())

# ============================================================
# 15f. FINANCEIRO
# ============================================================
doc_elements.append(section_bar('15f. Financeiro'))
doc_elements.append(body(
    'Grupo <b>Financeiro</b> do Controle Geral: reúne tudo o que as planilhas trazem em R$ — o valor de cada pedido (com '
    'cliente, canal, UF, transportadora, representante e segmento, do relatório de expedição) e o valor das NFs de '
    'transferência da fábrica para o GLP. Responde à barra de filtro (período e canal), como as outras abas.'))
doc_elements.append(h2('Indicadores'))
doc_elements.append(bullets([
    '<b>Faturamento</b>: soma do valor dos pedidos faturados (FATURADO e FATURADO-PARCIAL), pela data da NF, com a divisão B2B e B2C.',
    '<b>Ticket médio</b>: faturamento ÷ pedidos faturados (B2B e B2C separados).',
    '<b>Carteira a faturar</b>: valor dos pedidos emitidos no período que ainda não foram faturados.',
    '<b>Cargas expedidas</b>: valor da mercadoria dos pedidos com romaneio, pelo dia do romaneio.',
    '<b>Clientes B2B faturados</b>: quantos clientes compraram no período, quantos estão na curva A e quanto os 10 maiores representam.',
    '<b>Intercompany (BRG)</b>: pedidos para a própria BRG Suplementos (transferência entre empresas do grupo, não é venda a '
    'cliente). A caixa <b>Incluir intercompany</b> no topo da aba coloca ou tira esses pedidos de todos os números.',
    '<b>Transferências da fábrica</b>: valor das NFs de transferência BRG → GLP (aparece "—" quando a planilha do período não traz o valor).',
    '<b>Frete</b>: não calculável — nenhuma planilha enviada traz o valor do frete (CT-e/fatura da transportadora).',
]))
doc_elements.append(h2('Gráficos e tabelas'))
doc_elements.append(bullets([
    '<b>Faturamento por dia</b> (em R$ mil), B2B e B2C, com tela cheia e tabela por dia.',
    '<b>Faturamento por UF</b> e <b>por segmento</b> do cliente; <b>por representante</b> (B2B).',
    '<b>Cargas expedidas por transportadora</b>: pedidos, volumes, valor transportado, % e valor médio por pedido (é o valor da mercadoria, não o custo do frete).',
    '<b>Clientes B2B — curva ABC</b>: ranking por faturamento com % do B2B e % acumulado; A = clientes que somam os primeiros '
    '80% do faturamento, B = até 95%, C = o resto. Mostra os 20 maiores e o botão "Mostrar mais" (até 200).',
]))
doc_elements.append(note(
    'Valor do estoque e das avarias em R$ também não são calculáveis: os relatórios de estoque e de avarias não trazem preço. '
    'Se a operação passar a enviar o relatório de fretes (CT-e) ou uma tabela de preços, a aba pode incluir esses números.'))
doc_elements.append(PageBreak())

# ============================================================
# 16. CUBO GRANULAR
# ============================================================
doc_elements.append(section_bar('16. O "cubo" de dados — como o filtro por período funciona'))
doc_elements.append(body(
    'Todas as abas do dashboard (menos Armazenagem, Estoque Marketing e Buscar Pedido, que são '
    '"fotos" do momento) compartilham o mesmo mecanismo de filtro: os dados são agregados no banco '
    'por <b>dia × categoria</b> (turno, motivo, canal etc.) — nunca já como percentual pronto — e '
    'enviados ao navegador nesse formato granular. Quando você muda o período ou escolhe um filtro '
    'na tela, o navegador refaz a soma na hora, sem precisar buscar dados de novo no servidor. É por '
    'isso que a maioria dos filtros responde instantaneamente.'))
doc_elements.append(note(
    'Alguns números são calculados de um jeito que não permite esse recorte instantâneo (por '
    'exemplo, a mediana de aging dos conferentes, ou a taxa de descarte da Devolução). Esses '
    'aparecem marcados como "período completo — não recalculável por filtro", para deixar claro '
    'que mudar a data ali não altera aquele número específico.'))
doc_elements.append(PageBreak())

# ============================================================
# 17. RITMO OPERACIONAL
# ============================================================
doc_elements.append(section_bar('17. Ritmo Operacional (página separada)'))
doc_elements.append(body(
    'Página própria (menu "Ritmo Operacional" no topo), focada no ritmo diário da operação — os '
    'mesmos dados de Conferentes, Expedição, Recebimento, Devolução e Movimentação, mas '
    'organizados como gráficos de evolução dia a dia, com filtro por pessoa/dimensão.'))
doc_elements.append(h2('Abas'))
doc_elements.append(bullets([
    '<b>Conferentes</b> — evolução diária de um conferente específico (itens conferidos, pedidos, qtd apontada/liberada).',
    '<b>Pedidos Expedição</b> — evolução diária de pedidos/faturados/atrasados por canal, com o gráfico "Volumes emitidos x colocados para rua" (ver comparação abaixo).',
    '<b>Recebimento</b> — evolução diária de carretas por turno.',
    '<b>Recebimento Total</b> — evolução diária do <b>Recebimento (transferências EG → GLP) + Recebimento Terceiros somados</b>: '
    'filtro de métrica (Carretas/NFs, Unidades, Caixas ≈ ou Paletes) e de período; indicadores de total (com a divisão '
    'Recebimento + Terceiros), média por dia, melhor dia e dias com registro da métrica escolhida; <b>gráficos de linhas, um '
    'por medida</b> — Cargas (carretas/NFs), Paletes, Unidades e Volumes (caixas) —, um embaixo do outro, cada um na sua '
    'escala, com os dias alinhados e rolando juntos. Em todos, as mesmas três linhas de cores diferentes — Recebimento, '
    'Terceiros e o Total do dia — e o <b>valor do dia escrito em cima de cada ponto</b>, na cor da linha (quando duas linhas '
    'passam pelo mesmo ponto com o mesmo valor, como num dia sem Terceiros, o número aparece uma vez só). O cabeçalho de cada '
    'gráfico traz os totais do período e o botão Tela cheia; passar o mouse ou tocar num dia mostra as quatro medidas daquele '
    'dia (Recebimento, Terceiros e Total); período longo rola para o lado, com o eixo fixo, e abre nos dias mais recentes. '
    'Abaixo, uma tabela dia a dia com Carretas, Paletes, Unidades e Caixas de '
    'cada recebimento e o total somado. Os paletes de Terceiros são <b>estimados (≈)</b> — a planilha não tem palete: é '
    'unidades ÷ palete padrão do produto (a quantidade mais comum por palete no histórico de estoque e de entradas, arredondando '
    'para cima; produto sem histórico confiável fica de fora e a nota mostra a % das unidades cobertas). As caixas '
    'seguem a mesma regra do Controle Geral (Qtd.Embalag., com estimativa ≈ para produtos sem fator).',
    '<b>Devolução</b> — evolução diária de devoluções por motivo.',
    '<b>Movimentação</b> — evolução diária de movimentações por tipo.',
    '<b>Operadores</b> — evolução diária de um operador específico de Movimentação (mesmo padrão da aba Conferentes).',
]))
doc_elements.append(h2('Velocímetro de produtividade (topo da página)'))
doc_elements.append(body(
    'Mostra o percentual dos volumes liberados que já foram colocados para rua (romaneio) dentro '
    'do período filtrado na aba "Pedidos Expedição", comparado com a média histórica dessa mesma '
    'razão (todo o período carregado). O ponteiro nunca mira um "alvo" inventado — a referência é '
    'sempre a média histórica real dos dados carregados:'))
doc_elements.append(Paragraph(
    '% atual = (volume colocado para rua no período filtrado) ÷ (volume liberado no período filtrado)<br/>'
    '% histórico = (volume colocado para rua em todo o histórico) ÷ (volume liberado em todo o histórico)<br/>'
    'Ponteiro = (% atual ÷ % histórico) × 100', styles['Mono']))
doc_elements.append(body(
    'Faixas do ponteiro: abaixo de 70% do normal = crítico (vermelho), 70%–100% = atenção '
    '(amarelo), acima de 100% = bom (verde).'))
doc_elements.append(PageBreak())

# ============================================================
# 17b. RESUMO MENSAL E ANUAL
# ============================================================
doc_elements.append(section_bar('17b. Resumo (página separada)'))
doc_elements.append(body(
    'Página própria (menu "Resumo" no topo, ao lado do Ritmo Operacional) com o BI inteiro consolidado por mês, '
    'no formato de painéis de controle para apresentar à diretoria. O histórico começa em <b>setembro de 2026</b>. Na barra lateral, '
    'escolha o <b>ano</b> e depois o <b>mês</b>; o mês corrente aparece como "em andamento". A página abre no último mês fechado.'))
doc_elements.append(h2('Painéis do mês'))
doc_elements.append(bullets([
    'Cada mês tem <b>11 painéis</b>: Visão geral, Recebimento, Expedição, Conferentes, Operadores e Movimentação, Inventário — contagens, '
    'Devolução, Avarias, Transportadoras, Clientes e Financeiro. '
    'Todo painel começa com uma <b>faixa de indicadores</b> (ícone, valor e variação) e segue com cartões de gráficos.',
    '<b>Visão geral</b>: velocímetros de pedidos faturados, faturados completos e pedidos B2B com data de entrega; '
    'pedidos e unidades separadas por dia; mapa de pedidos por UF de entrega.',
    '<b>Recebimento</b>: faixa com unidades, volumes (caixas) e paletes; gráfico por dia empilhado <b>fábrica × terceiros</b> com o '
    'seletor <b>Unidades / Volumes / Paletes</b> no canto do cartão; e a tabela <b>Recebimento por dia</b> com paletes, volumes e '
    'unidades de cada dia com recebimento e o total do mês. Paletes de terceiros são estimados pelo palete padrão do produto e '
    'volumes sem fator de caixa usam a média do mês — por isso aparecem com "≈".',
    '<b>Conferentes</b>: unidades separadas <b>B2B e B2C</b> na faixa; o ranking de conferentes e as unidades separadas por dia '
    'vêm empilhados por canal (B2B e B2C, com legenda).',
    '<b>Operadores e Movimentação</b>: dados do relatório de movimentação do WMS — movimentações, operadores ativos, '
    'movimentações por operador por dia, entradas, saídas e transferências de endereço; ranking dos operadores (com entradas, saídas, '
    'transferências e média por dia trabalhado), movimentações por dia (botões Todas / Entradas / Saídas / Transf.), operações por '
    'tipo e movimentações por hora do dia, com o horário de pico. As movimentações contam os registros do WMS, como na aba '
    'Movimentação: cada transferência de endereço gera 2 registros (saída e entrada no endereço) e conta uma vez como transferência.',
    '<b>Inventário — contagens</b>: as fichas de contagem da aba Controles › Contagem pela data da contagem, com as mesmas contas '
    'do Dashboard geral das contagens — fichas (finalizadas e abertas), paletes contados, acuracidade, paletes com divergência (falta e '
    'sobra), unidades contadas (com picking e granel), diferença nos paletes e a acurácia do inventário cíclico quando houver; '
    'paletes contados por dia (sem e com divergência), conferentes, produtos com maior diferença e a lista das fichas do mês.',
    '<b>Financeiro</b>: os mesmos números da aba Financeiro — faturamento pela data da NF (B2B e B2C), ticket médio, carteira a '
    'faturar, cargas expedidas em R$, intercompany (pedidos para a própria BRG, incluídos nos totais como na aba) e transferências '
    'da fábrica; faturamento por dia, mapa do faturamento por UF, maiores clientes B2B faturados e valor transportado por '
    'transportadora. Frete continua não calculável (nenhuma planilha traz o valor). A <b>Visão geral</b> também mostra o faturamento do mês.',
    '<b>Avarias</b>: só avarias físicas (amassado, furado, vazando…). Registros com motivo <b>VENCIDO não entram</b> em nenhum número '
    'do resumo — nem no mês, nem na visão do ano.',
    '<b>Expedição</b> inclui a tabela <b>pedidos por canal de venda</b> (BASE B2B / BASE B2C e cada origem: WebServices, Manual, Shopee, '
    'Mercado Livre etc.), no mesmo formato da aba Expedição do Controle Geral.',
    'Nas áreas: colunas por dia, rankings (produtos, conferentes, motivos, ofensor, clientes, transportadoras, empresas de terceiros) '
    'e mapas por UF — pedidos (Expedição), <b>prazo mediano de entrega B2B</b> (Transportadoras; só UFs com 10+ pedidos com data) e '
    'clientes B2B (Clientes). No mapa, quanto mais escuro, maior o valor; passe o mouse para ver o número. Cada gráfico tem "Ver dados".',
    'Cada indicador mostra a <b>variação em relação ao mês anterior</b> (▲ subiu / ▼ caiu). Verde e vermelho só aparecem quando '
    'existe um sentido melhor (ex.: devolução menor é melhor); volumes sem sentido "bom" ficam em cinza.',
    '<b>Mês em andamento</b>: os volumes são comparados pelo <b>ritmo diário</b> (média por dia até o último pedido carregado contra '
    'a média por dia do mês anterior). Contagens de clientes e conferentes não são comparadas até o mês fechar.',
    '<b>Faturados incompletos</b> = pedidos faturados que saíram com quantidade menor que a pedida, sobre os faturados do mês.',
    '<b>Ocupação do armazém</b> (só na visão do ano): como o estoque é uma foto substituída a cada envio, o sistema guarda uma <b>foto por envio</b> '
    'da planilha de armazenagem. O mês usa a última foto feita dentro dele — mês sem nenhum envio de armazenagem fica sem ocupação.',
]))
doc_elements.append(h2('Visão do ano'))
doc_elements.append(bullets([
    'Faixa com os totais do ano (pedidos, unidades, recebimento, devolução, avarias, valor B2B, ocupação da última foto, '
    'faturamento com ticket médio e acuracidade das contagens).',
    'Gráficos mês a mês dos principais indicadores (o mês em andamento aparece mais claro) e o <b>quadro do ano</b> (indicador × mês) — '
    'clique no mês para abrir os painéis dele.',
]))
doc_elements.append(h2('Apresentar e imprimir'))
doc_elements.append(bullets([
    '<b>Apresentar</b>: abre o mês em tela cheia, um painel por slide, <b>ajustado ao tamanho da tela</b> (nada fica cortado). '
    'Use as setas do teclado (ou os botões ← →) para avançar e voltar, e Esc para sair. Cada slide entra com animação: os indicadores sobem e os números contam até o valor, as colunas crescem, as barras avançam, os velocímetros se desenham e o mapa acende estado por estado (se o computador estiver com "reduzir movimento" ligado, o slide aparece pronto, sem animação).',
    '<b>Imprimir / PDF</b>: imprime em paisagem, um painel por página (escolha "Salvar como PDF" na impressora para gerar o arquivo).',
    '<b>Arquivo para enviar</b>: em Administração › Exportar Dados, cartão "Resumo" — escolha os meses e baixe o .html '
    '(abre sem sistema e sem login) ou gere um link para celular.',
]))
doc_elements.append(PageBreak())

# ============================================================
# 17c. TELEMETRIA
# ============================================================
doc_elements.append(section_bar('17c. Telemetria (página separada)'))
doc_elements.append(body(
    'Página própria (menu "Telemetria" no topo, depois do Resumo) que gera a <b>telemetria animada</b>: a operação '
    'contada como uma missão espacial — ignição com o foguete, um capítulo por assunto e o pouso no fim. O arquivo é um .html único, '
    'que abre sem sistema e sem internet.'))
doc_elements.append(h2('Como gerar'))
doc_elements.append(bullets([
    '<b>1. Fonte</b>: <b>Resumo</b> (o mês inteiro em 7 capítulos), <b>Controle Geral</b> (só as áreas que você marcar) ou '
    '<b>Ritmo Operacional</b> (um intervalo de datas).',
    '<b>2. Áreas</b> (Controle Geral e Ritmo): marque uma ou várias. Exemplo: só <b>Armazenagem</b> gera uma telemetria só da '
    'armazenagem; só <b>Devolução</b>, só da devolução; "Marcar todas" gera o Controle Geral completo.',
    '<b>3. Período</b>: o mês (Resumo e Controle Geral) ou as datas De/Até (Ritmo, até 92 dias — há atalhos para mês atual, mês '
    'passado, últimos 7 e 30 dias).',
    'A barra "Vai gerar" mostra o que vai sair e quantos capítulos. <b>Abrir</b> mostra em outra aba; <b>Baixar telemetria</b> salva '
    'o arquivo.',
]))
doc_elements.append(h2('O que aparece'))
doc_elements.append(bullets([
    '<b>Ignição</b>: o número principal da primeira área, os indicadores (uma área) ou os destaques das demais (várias) e o foguete '
    'decolando.',
    '<b>Capítulos das áreas</b>: indicadores, gráficos por dia, rankings e mapa por estado — só os números, sem texto de rodapé.',
    'Cada capítulo aparece <b>inteiro na tela, sem rolar</b> (como a apresentação do Resumo): o desenho se ajusta ao tamanho da '
    'janela — em telas estreitas ou de celular em pé, os cartões ficam em 2 colunas.',
    '<b>Armazenagem</b>: como a planilha de armazenagem substitui o estoque a cada envio (não acumula por mês), a telemetria usa '
    'sempre a <b>última foto</b> (ocupação por corredor, picking, estoque), com a data no título. Marcando só Armazenagem, não é '
    'preciso escolher mês.',
    '<b>Pouso</b>: os <b>pontos de atenção</b> do período (por exemplo, corredores acima de 95%, pedidos incompletos, devolução por '
    'falha logística; no Ritmo, dias úteis sem registro — sinal de planilha não enviada). Sem alertas, mostra o resumo da missão.',
    'Navegação: setas ◀ ▶ (ou do teclado), espaço pausa, clique no nome do capítulo na trilha do rodapé.',
    'Os dados são reais (clientes, conferentes, valores): não publique o arquivo em link aberto.',
]))
doc_elements.append(PageBreak())

# ============================================================
# 18. TABELAS - REFERÊNCIA TÉCNICA
# ============================================================
doc_elements.append(section_bar('18. Tabelas do banco de dados (referência técnica)'))
doc_elements.append(body('Para quem precisa consultar o banco diretamente ou entender a estrutura por trás de cada aba:'))
tabelas_rows = [
    ('users', 'Usuários do sistema (login, perfil admin/viewer).'),
    ('uploads', 'Histórico de cada envio de planilha (tipo, arquivo, quem enviou, linhas gravadas).'),
    ('pedidos, itens_separacao', 'Expedição / Pedidos e Conferentes (seções 9 e 11).'),
    ('capacidade, estoque', 'Armazenagem — layout de posições e snapshot de estoque (coluna `origem`: GLP/ARM40/BLOQUEADOS), incl. Mapa do Galpão (seções 6 e 6b).'),
    ('movimentos', 'Movimentação de estoque (seção 12).'),
    ('carretas, recebimento_produtos', 'Recebimento — transferências EG × GLP (seção 5).'),
    ('armazenagem_fotos', 'Foto da armazenagem a cada envio (com picking e ocupação por corredor), usada pelo Resumo Mensal (seção 17b).'),
    ('chat_mensagens', 'Mensagens do chat entre usuários (seção 3a3).'),
    ('devolucoes', 'Devolução (seção 7).'),
    ('avarias', 'Avarias & Vencidos (seção 8).'),
    ('recebimento_resumo', 'Recebimento — resumo em R$ por carreta (seção 5).'),
    ('estoque_marketing', 'Estoque de Material de Marketing (seção 13).'),
    ('recebimento_terceiros', 'Recebimento Terceiros (seção 14).'),
    ('inventario_ciclico', 'Inventário Cíclico por Rua (seção 15b).'),
    ('inventario_contagens, inventario_itens', 'Inventário — Contagem por posição de baixa (seção 15b2): a ficha e o snapshot de cada linha com o contado.'),
    ('condicoes_ambientais', 'Condições Ambientais do Galpão (seção 15c).'),
]
doc_elements.append(kpi_table(['Tabela', 'Usada em'], tabelas_rows, col_widths=(5*cm, 11*cm)))
doc_elements.append(PageBreak())

# ============================================================
# 19. LIMITAÇÕES CONHECIDAS
# ============================================================
doc_elements.append(section_bar('19. Limitações conhecidas e indicadores não calculáveis'))
doc_elements.append(body(
    'Alguns indicadores que fariam sentido pedir simplesmente não existem na fonte de dados atual '
    '— o sistema não inventa números para preencher essas lacunas; em vez disso, mostra '
    'explicitamente que o cálculo não é possível e por quê:'))
doc_elements.append(h3('Na Expedição / Pedidos (não aparecem mais na aba)'))
doc_elements.append(bullets([
    '<b>Cancelamentos</b> — não existe status de "cancelado" nas planilhas atuais.',
    '<b>Retrabalho</b> — não existe marcação de reconferência/reprocesso de um pedido.',
    '<b>Taxa de erro / retrabalho</b> — depende dos dois indicadores acima, então também não é calculável.',
]))
doc_elements.append(h3('No Financeiro'))
doc_elements.append(bullets([
    '<b>Frete (R$)</b> — nenhuma planilha traz o valor do frete (CT-e/fatura da transportadora).',
    '<b>Valor do estoque e das avarias</b> — os relatórios de estoque e de avarias não trazem preço.',
]))
doc_elements.append(h3('Na Movimentação'))
doc_elements.append(bullets([
    '<b>Tempo real de cada movimentação</b> — a planilha só registra o instante de criação do '
    'movimento, sem hora de início/fim da tarefa. O sistema usa a "cadência" entre movimentos '
    'consecutivos do mesmo operador como aproximação, mas deixa claro que não é a duração real.',
]))
doc_elements.append(note(
    'Recomendação: se esses indicadores forem importantes para a operação, o caminho é o '
    'sistema de origem (WMS/planilha) passar a registrar esses campos — status de cancelamento, '
    'marcação de reconferência, e horário de início/fim de cada movimentação. O Controle Geral GLP '
    'está pronto para incorporá-los assim que existirem na fonte.'))

doc_elements.append(Spacer(1, 20))
doc_elements.append(HRFlowable(width='100%', thickness=0.5, color=LINE))
doc_elements.append(Spacer(1, 6))
doc_elements.append(Paragraph(
    'Manual gerado automaticamente a partir do código-fonte do sistema — reflete o funcionamento '
    'real do Controle Geral GLP na versão em produção no momento da geração.', styles['Footer']))


def add_page_number(canvas, doc):
    canvas.saveState()
    canvas.setFont('Helvetica', 8)
    canvas.setFillColor(INK_SOFT)
    canvas.drawRightString(A4[0] - 1.5*cm, 1.2*cm, f'Controle Geral GLP — Manual Prático  |  página {doc.page}')
    canvas.restoreState()


doc = SimpleDocTemplate(
    OUT_PATH, pagesize=A4,
    leftMargin=1.8*cm, rightMargin=1.8*cm, topMargin=1.6*cm, bottomMargin=1.8*cm,
    title='Controle Geral GLP — Manual Prático', author='Controle Geral GLP'
)
doc.build(doc_elements, onFirstPage=add_page_number, onLaterPages=add_page_number)
print('PDF gerado em', OUT_PATH)
