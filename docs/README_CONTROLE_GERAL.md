# Controle Geral GLP — BI

Aplicação web (backend + frontend na mesma aplicação, TypeScript + Vite +
Express) que substitui o pipeline estático em Python (`../src`,
`../dashboard`) por um sistema com login, banco de dados MySQL e upload de
planilhas pelo próprio usuário — sem precisar rodar nenhum script local.

- **Login** obrigatório para tudo.
- **Painel administrativo** (`/admin`, só para usuários `admin`): cadastro de
  usuários, upload das planilhas oficiais (.xlsx/.xlsm) e **preenchimento
  manual** (grade estilo planilha, com suporte a colar um bloco copiado do
  Excel) para quem preferir digitar/colar os dados em vez de montar um
  arquivo.
- **Dashboard** (`/dashboard` e `/ritmo`, para qualquer usuário autenticado):
  as páginas originais **Controle Geral GLP** (15 abas: Recebimento,
  Armazenagem, Devolução, Avarias, Expedição/Pedidos, Buscar Pedido,
  Conferentes, Movimentação, Estoque Marketing, Recebimento Terceiros,
  Conferentes/Recebimento e Devolução, Inventário Cíclico,
  Condições Ambientais, ARM3D, Planta do Galpão)
  e **Ritmo Operacional** (Conferentes,
  Pedidos Expedição, Recebimento, Recebimento Total, Devolução, Movimentação, Operadores), com
  layout e dados idênticos aos dashboards estáticos que o time já usa — ver
  "Arquitetura do dashboard" abaixo.
- **Resumo** (`/resumo`): o BI inteiro consolidado por mês, em
  formato de apresentação para a diretoria — ver seção própria abaixo.
- **Telemetria** (`/telemetria`): gera a telemetria animada (missão espacial)
  do Resumo, de áreas do Controle Geral ou do Ritmo Operacional — ver
  seção própria abaixo.
- **Mapa do Galpão** (dentro da aba Armazenagem, logo abaixo dos KPIs) e
  **Mapa das Prateleiras** (dentro de Estoque Marketing): maquetes visuais
  clicáveis das posições físicas de armazenagem, ver seção própria abaixo.
- **ARM3D**: mapa 3D do galpão em canvas 2D (sem lib gráfica), com
  racks/docas/frota — ver seção própria abaixo.
- **Tesseract 3D** (grupo Armazenagem): visualização 3D da Filial GLP em arquivo único (`server/views/tesseract3d.html`, rota `/paginas/tesseract-3d`), aberta num iframe; só ao vivo (não vai no HTML exportado, como o ARM3D).
- **Marketing App** (grupo Armazenagem): app do Estoque de Marketing (mapa 3D, dashboard, estoque, endereços, ficha técnica, etiqueta 10×10, entrada/saída/transferência, contagem, histórico, relatórios e **Planilha x Protheus**) em `server/views/estoqueMktApp.html`, aberto num iframe (só ao vivo). O saldo vem de `GET /api/dashboard/estoque-marketing/app-dados` (`server/kpis/estoqueMarketingApp.ts`), na ordem: **relatórios do sistema**, se já foram enviados (uploads *Marketing App — Endereços* = saldo por endereço, *— Estoque atual* = saldo por produto/Protheus, *— Entradas e saídas* = histórico, mesmo upload para os dois arquivos), senão o upload *Estoque — Material de Marketing* (planilha oficial). Endereços: `W##` = chão, `CF##` = `W.CHAO.FORA.##`; do saldo do Estoque atual que não está em nenhum endereço o app cria uma linha "Sem endereço"; entrada, palete, caixa e NF vêm da planilha oficial quando o código+endereço bate. Subiu relatório novo, o app recarrega sozinho. Catálogo, medidas e layout do galpão continuam os embutidos no arquivo. Lançamentos feitos no app ficam no navegador (localStorage) e a carga nova substitui o saldo, guardando o anterior. Tabelas `mkt_enderecos`, `mkt_estoque_atual`, `mkt_movimentos` (migration 038).
- **Planta do Galpão** (grupo Armazenagem, ao lado do ARM3D): planta baixa
  vista de cima com o projeto de extensão e a ocupação de hoje por corredor
  — ver seção própria abaixo.
- **Exportar HTML**: gera uma foto offline do dashboard (dados atuais já
  embutidos, abre sem servidor nem login) direto do painel administrativo —
  ver seção própria abaixo.
- **MySQL** guarda usuários, histórico de uploads e os dados já tratados de
  cada planilha. As migrations rodam automaticamente a cada deploy.

## Stack

- **TypeScript** em 100% do código (backend e frontend).
- **Vite + React** no frontend, **Express** no backend — mesma aplicação,
  mesmo `package.json`, um único `npm run build`.
- **MySQL** via `mysql2`, migrations em SQL puro (`server/db/migrations`).
- **exceljs** para ler os `.xlsx`/`.xlsm` enviados pelo admin (não usamos o
  pacote `xlsx`/SheetJS porque a versão publicada no npm tem vulnerabilidades
  sem correção disponível).
- Autenticação por cookie httpOnly assinado com JWT (`jsonwebtoken` +
  `bcryptjs` para as senhas).

## Configuração

```bash
cd webapp
npm install
cp .env.example .env
```

Edite `.env` com as credenciais reais do MySQL (as informadas foram usadas
como padrão em `.env.example`):

```
DB_HOST=<host>
DB_PORT=3306
DB_USER=<banco>
DB_PASSWORD=<preencher>
DB_NAME=<banco>
JWT_SECRET=<gerar um valor aleatório longo, ex.: openssl rand -hex 32>
```

> Este ambiente de desenvolvimento (sandbox usado para gerar este código) só
> tem saída HTTPS liberada — não foi possível abrir uma conexão MySQL real
> para `<host>` a partir daqui. Todo o pipeline foi validado de
> ponta a ponta (migrations, login, upload das planilhas reais da pasta
> `../data`, cálculo dos KPIs e renderização do dashboard) contra um MySQL
> local (MariaDB) neste mesmo container. Rode os passos abaixo no servidor
> real antes de considerar o deploy concluído.

## Banco de dados / migrations

```bash
npm run migrate   # (dev, via tsx) cria/atualiza todas as tabelas — idempotente
npm run seed      # (dev, via tsx) cria o primeiro usuário admin, se ainda não existir nenhum
```

Em produção (depois de `npm run build`) use as variantes compiladas:

```bash
npm run migrate:prod   # node dist-server/db/migrate.js
npm run seed:prod      # node dist-server/db/seed.js
```

`npm start` já roda `migrate:prod` sozinho antes de subir o servidor — a
cada deploy o schema é atualizado automaticamente, sem passo manual. Há
também um script `deploy` (`build` + `migrate:prod` + inicia o servidor) útil
para plataformas que rodam um único comando de deploy.

As migrations ficam em `server/db/migrations/*.sql`, aplicadas em ordem e
registradas na tabela `_migrations` (nunca reaplicadas). Para adicionar uma
mudança de schema no futuro, crie um novo arquivo `008_*.sql` — nunca edite
um arquivo já aplicado em produção.

> `npm run build` roda `node scripts/copy-migrations.mjs` no final: o `tsc`
> só compila `.ts` -> `.js`, então os arquivos `.sql` das migrations
> precisam ser copiados manualmente para `dist-server/db/migrations` — sem
> isso, `migrate:prod` não encontra nenhum arquivo para aplicar.

## Rodando em desenvolvimento

```bash
npm run dev
```

Sobe o Vite (porta 5173, com proxy de `/api` para o Express) e o Express
(porta 3070, `tsx watch`) juntos.

## Build e produção

```bash
npm run build   # gera dist/ (frontend) e dist-server/ (backend compilado)
npm start       # roda migrate + inicia o servidor Express (serve API + dist/ estático)
```

Em produção o Express escuta em `APP_PORT` (padrão 3070, com fallback para
`PORT` se `APP_PORT` não estiver definido) e serve tanto a API (`/api/*`)
quanto os arquivos estáticos do build do Vite — uma aplicação só, um
processo só.

## Notas para deploy em painel PM2 / hospedagem compartilhada

Dois problemas específicos de ambientes que rodam a aplicação como processo
filho de um painel de deploy automático (ex.: painéis PM2 em VPS/hospedagem
compartilhada) já foram resolvidos neste projeto:

- **O processo herda variáveis de ambiente do painel** com os mesmos nomes
  usados aqui (`DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD`, `DB_NAME`,
  `PORT`), apontando para o banco/porta do painel, não deste projeto. Sintoma
  típico: login sempre dá 401 porque a aplicação conectou no banco errado
  (o do painel, não o deste projeto) mesmo com o `.env` correto no lugar. A
  correção é `server/env.ts`, que carrega o `.env` com `override: true` —
  importado antes de qualquer código que leia `process.env`
  (`server/index.ts`, `server/db/pool.ts`, `server/db/migrate.ts`,
  `server/db/seed.ts`). **Sempre importe `./env.js` (ou `../env.js`) como a
  primeira linha de um novo entrypoint**, nunca `dotenv/config` direto.
- **Colisão de porta**: pelo mesmo motivo, o valor herdado de `PORT` pode já
  estar em uso por outra aplicação do painel (`EADDRINUSE`). Por isso o
  servidor usa `APP_PORT` como variável dedicada (ver `.env.example`) —
  configure o proxy/nginx do domínio para apontar para esse valor.

## Solução de problemas

**Login mostra "Access denied, this account is locked" (ou, a partir desta
versão, "O sistema está sem acesso ao banco de dados: o usuário do banco ...
está bloqueado")** — não é a conta da pessoa: é o **usuário do banco**
(`DB_USER` do `.env` do servidor) que o MariaDB travou com `ACCOUNT LOCK`
(erro 4151). Qualquer login falha até desbloquear. Quem administra o banco
(painel da hospedagem, phpMyAdmin → Contas de usuário, ou o usuário root)
roda `ALTER USER '<DB_USER>'@'<host>' ACCOUNT UNLOCK;` — o sistema volta na
hora, sem reiniciar. O código não bloqueia contas do banco em lugar nenhum;
o bloqueio vem de fora (painel, política da hospedagem ou alguém com acesso
root). Se a mensagem for de excesso de senhas erradas (erro 4150,
`max_password_errors`), confira `DB_PASSWORD` no `.env` e rode
`FLUSH PRIVILEGES`. `server/dbErros.ts` traduz esses erros de conexão
(bloqueio, usuário/senha recusados, banco fora do ar) numa mensagem em
português com status 503 e grava a dica técnica no log (`[banco] ...`).

**Login funciona mas tudo depois dá 401 "Não autenticado" (ex.: upload de
planilha, abrir o dashboard)** — quase sempre é o cookie de sessão sendo
marcado como `Secure` (`NODE_ENV=production`) enquanto o site ainda é
acessado por `http://` (sem HTTPS configurado no domínio/proxy ainda). O
navegador recebe o cookie no login, mas descarta silenciosamente por não
estar em conexão segura — nenhuma requisição seguinte carrega a sessão.
Diagnóstico rápido: abra o DevTools do navegador (F12) → aba
Application/Cookies → veja se o cookie `session` aparece depois do login. Se
não aparecer, defina `COOKIE_SECURE=false` no `.env` até o HTTPS estar
pronto (depois volte para `true`). Se o app estiver atrás de um proxy/nginx
que já termina HTTPS, confirme que ele envia o cabeçalho
`X-Forwarded-Proto: https` — o `app.set("trust proxy", 1)` já está
configurado em `server/index.ts` para confiar nesse cabeçalho.

**Upload dá 403 "Acesso restrito a administradores"** — o usuário logado
tem `role = viewer`. Só usuários `admin` podem usar `/admin` (cadastro de
usuários e upload de planilhas); qualquer usuário autenticado pode ver os
dashboards. Promova o usuário para admin em `/admin` → Usuários (com outra
conta admin) ou diretamente no banco: `UPDATE users SET role='admin' WHERE
email='...'`.

## Segurança — nunca commitar o `.env`

O `.gitignore` deste projeto já ignora `.env`, mas se você copiar os
arquivos manualmente para outro repositório (em vez de clonar/fazer fork),
**confira se o `.gitignore` novo também tem essa linha antes do primeiro
commit**. Um `.env` commitado expõe a senha do banco e o `JWT_SECRET` a
qualquer pessoa com acesso ao repositório. Se isso acontecer:

1. Remova a linha que falta no `.gitignore` e commite a remoção do `.env`
   do repositório (`git rm --cached .env`).
2. Trate a senha do banco e o `JWT_SECRET` como comprometidos — o ideal é
   trocá-los, mesmo em repositório privado.
3. Removê-lo de um commit não apaga do histórico do git — se o repositório
   já foi compartilhado/é público, é necessário reescrever o histórico
   (`git filter-repo` ou similar) além de trocar as credenciais.

## Upload de planilhas

No painel `/admin`, aba **Upload de planilhas**, cada cartão aceita um tipo
de arquivo (mesmos arquivos/abas hoje usados em `../data`). O resultado do
envio (linhas carregadas ou o erro) aparece no topo **e dentro do próprio
cartão**, e cada cartão mostra a **última carga** com sucesso (data/hora,
linhas, quem enviou, arquivo) e, se o último envio falhou, a mensagem do erro
(histórico em `GET /api/uploads`). Depois de um envio com sucesso, recarregue o
painel (F5) para ver os dados novos. A aba Estoque Marketing mostra "Planilha
carregada em …" (`estoque_marketing.ultima_carga`), para conferir se a carga
nova entrou. O nome do arquivo é lido em UTF-8 (`defParamCharset: "utf8"` no
multer, aqui e na ficha de inventário): antes, "movimentações.xlsx" ficava
"movimentaÃ§Ãµes.xlsx" no histórico.

| Tipo                        | Arquivo esperado                                             | Comportamento |
|-----------------------------|----------------------------------------------------------------|---------------|
| Expedição — Pedidos         | `expedicao.xlsx` (BASE B2B/BASE B2C) ou o relatório combinado atual (`Planilha1`, coluna `ORIGEM PV`) | **soma** — pedido que reaparece é atualizado, novo entra, antigos ficam |
| Expedição — Itens           | `expedicao.xlsx` (PROD B2B/PROD B2C) ou o extrato combinado de conferência | **soma** por OS+item — envie os Pedidos antes |
| Armazenagem — Capacidade    | `armazenagem.xlsx`, aba Capacidade                             | substitui tudo |
| Armazenagem — Estoque atual | Relatório de Posições Ocupadas (snapshot) — ver nota abaixo    | substitui por área (GLP/ARM40/Bloqueados) |
| Movimentação de estoque     | Extrato de movimentação: uma filial (aba "Movimentação de estoque") **ou** arquivo combinado com as abas GLP / ARM40 / Bloqueados (todas são lidas) | **soma** ao histórico (reenviar um período substitui só aquele período **da mesma filial** — o ARM40 não apaga o GLP) |
| Recebimento — Itens por carreta | `recebimento.xlsm` (aba CONTROLE DE TRANSF. EG X GLP; a aba MP-ME GLP é ignorada) — log item-a-item (1 linha por produto/lote); também alimenta as **Caixas (volumes)** (ver nota abaixo) | **soma** por NF |
| Recebimento — Resumo por carreta (R$) | `recebimento.xlsm`, aba CONTROLE DE TRANSF - ENVIO — 1 linha por NF/carreta, com valor total em R$ e qtd de paletes | **soma** por NF |
| Devolução                   | `controle_devolucao.xlsx`, aba DEVOLUÇÃO                       | **soma** por documento (CD/ANO + NF/NFD) |
| Avarias & Vencidos          | `avarias.xlsx`, aba BASE                                       | **soma** — os dias do arquivo são substituídos |
| Estoque — Material de Marketing | `Controle_Estoque_Marketing.xlsx`, **todas** as abas de estoque (`Mk - Mkt`/`ESTOQ` **e** `MR`), achadas pelo cabeçalho | substitui tudo |
| Armazenagem — ARM40 unidades (caixas) | `arm40_unid.xlsx`, aba BASE (unidades avulsas por caixa: código, lote, validade, quantidade, data, caixa) | substitui tudo |
| Recebimento — Terceiros     | `recebimento_terceiros.xlsx`, aba BASE — log item-a-item (1 linha por produto/lote recebido de operador logístico terceiro) | **soma** por NF + empresa |
| Inventário Cíclico por Rua  | `invent_rio_ciclico_rua.xlsx`, aba BASE                        | **soma** ao histórico (reenviar um período já existente substitui só aquele período) |
| Condições Ambientais do Galpão | Relatório de condições ambientais, abas A-ESTOQUE PA e B-ESTOQUE MP E ME (temperatura/umidade por zona) | **soma** ao histórico (reenviar um período já existente substitui só aquele período, por zona) |

**Caixas (volumes) no Recebimento**: caixas = unidades recebidas (`QTDA RECEB.`,
ou `QTD. ENVIADA` se vazia) ÷ unidades por caixa do produto (`Qtd.Embalag.` das
bases de separação PROD B2B/PROD B2C, gravado em `itens_separacao.qtd_embalag`),
cruzando pelo código normalizado (sem espaços, maiúsculo) — regra única em
`server/kpis/caixas.ts`. As unidades por NF × produto ficam em
`recebimento_itens` (o log agregado por NF em `carretas` perdia o produto).
Produto sem fator é estimado pela média un/cx do recorte filtrado. Depois do
deploy que criou isso (migration 018), é preciso **reenviar o Recebimento e as
bases de separação** uma vez pra preencher as tabelas novas — até lá o card
mostra "—" com uma nota explicando.

**Resumo do dia no Recebimento**: bloco com campo de data + botão Aplicar que
mostra, carreta a carreta (cubo `recebimento_nf`, 1 linha por NF), hora de
saída da EG, placa, paletes, unidades e caixas do dia escolhido, com frase-resumo
e total. Caixas pela mesma regra do card (média un/cx do próprio dia), então o
total do dia bate com o card filtrado naquele dia. A aba Recebimento Terceiros
tem o mesmo bloco (cubo `recebimento_terceiros_nf`), com hora de chegada e
empresa no lugar de paletes (a planilha de terceiros não tem palete); as duas
abas usam a mesma função (`setupResumoDia`/`renderResumoDia` com uma config
por aba). Os cards do topo do Recebimento Terceiros são Registros, **Paletes
(≈, estimados)**, **Volumes (caixas)**, **Unidades**, Transportadoras e
Empresas distintas: paletes e caixas saem do mesmo cubo por NF, no filtro da
barra (paletes = unidades ÷ palete padrão do produto, com a cobertura das
unidades na sub-linha; caixas pela regra da aba Recebimento).

`recebimento.xlsm` alimenta dois tipos diferentes a partir de abas
diferentes do mesmo arquivo: "Itens por carreta" (log item-a-item, usado
para o ranking de produtos e a maioria dos indicadores da aba Recebimento)
e "Resumo por carreta" (1 linha por NF já pronta, única fonte com o valor
em R$ recebido — o log item-a-item não tem preço). São tabelas separadas no
banco (`carretas` / `recebimento_resumo`) porque não há uma coluna comum
100% confiável para casar as duas automaticamente linha a linha.

**Ritmo › Recebimento Total.** Aba que soma, dia a dia, o Recebimento
(transferências EG → GLP) e o Recebimento Terceiros. Usa os cubos por NF que
já existem (`recebimento_nf` e `recebimento_terceiros_nf`, carregados no
`DATA` do `ritmo.html`). Filtro de métrica (Carretas/NFs, Unidades, Caixas ≈,
Paletes) e período; KPIs (total com a divisão Rec. + Terc., média por dia,
melhor dia, dias com registro) da métrica escolhida; **gráficos de linhas**
(`drawPaineisLinhas`), um painel por medida -- Cargas (carretas/NFs),
Paletes (Terceiros ≈), Unidades e Volumes (caixas ≈) --, um embaixo do outro,
cada um na própria escala (as medidas vão de dezenas a dezenas de milhares;
numa escala só as pequenas virariam uma reta no zero, e eixo duplo engana).
Em todo painel as mesmas três linhas e cores: Recebimento, Terceiros e Total
do dia (`--rt-l1/2/3`, trocadas por tema, trio validado para daltonismo em
todas as combinações), com o valor do dia escrito em cima de cada ponto na
cor da linha (rótulo que bateria em outro vai para baixo, para o lado ou um
pouco mais longe do ponto -- a largura de cada rótulo é medida com a fonte
real; zero não ganha rótulo; duas linhas no mesmo ponto com o mesmo valor --
dia sem Terceiros, Total = Recebimento -- mostram o número uma vez só).
Cabeçalho de cada painel com os totais do período (Total · Recebimento ·
Terceiros) e "Tela cheia" (Recebimento + Terceiros empilhados, com a tabela).
Os painéis dividem o mesmo eixo de dias, alinhados e rolando juntos (um
rolador só; cada dia ganha espaço para o rótulo mais comprido de todos os
painéis; cabe na tela quando dá, senão rola e abre nos dias mais recentes,
com cabeçalho e eixo Y presos à esquerda). Linha suave monótona (o pico
desenhado é o pico real). Passar o mouse/tocar num dia marca o dia em todos
os painéis e mostra um quadro com as 4 medidas x Receb./Terc./Total do dia.
A métrica do filtro define os KPIs e fica destacada no painel dela. Abaixo,
a tabela diária Recebimento | Terceiros | Total com rodapé.
Carretas = nº de NFs; unidades = QTD. ENVIADA / QUANTIDADE (mesma base dos
cards do Controle Geral); paletes só existem no Recebimento; caixas usam a
regra de `kpis/caixas.ts`, com a média un/cx do período escolhido (≈), por
recebimento. Os totais do período batem com os cards do Controle Geral.

**Paletes de Terceiros são ESTIMADOS (≈).** A planilha de Recebimento
Terceiros não informa palete. `server/kpis/paletes.ts` aprende o **palete
padrão de cada produto** no histórico que já existe -- estoque de paletes
(`estoque`: cada linha é 1 palete) + entradas de estoque (`movimentos`
STOCKENTRY: cada linha é 1 palete guardado, cumulativo) -- como a quantidade
mais frequente por palete, e estima por NF `Σ ceil(unidades do produto ÷
palete padrão)`. Regras de segurança: só vale com ≥ 3 amostras e a
quantidade mais comum em ≥ 60% delas, e linha que "daria" mais de 34 paletes
(uma carreta leva ~28; máx. real no Recebimento) fica de fora -- produto sem
histórico confiável não entra (cobertura aparece na nota da tela). Conferido:
80% das linhas de Terceiros são múltiplos exatos do palete padrão; um
teste no Recebimento (paletes reais conhecidos) mostrou que somar
`unidades ÷ palete` sem essas travas erra 16–25% pra mais, por isso é
sempre exibido como estimativa. Aparece no Resumo do dia do Recebimento
Terceiros (coluna "Paletes ≈") e na aba Ritmo › Recebimento Total
(coluna "Paletes ≈" e métrica de paletes). Campos novos em
`recebimento_terceiros_nf`: `paletes` (estimado) e `un_sem_palete`.

**Movimentação é substituída por filial.** Cada movimentação guarda a
`filial` do extrato (GLP, ARM40, BLOQUEADOS; migration 023). Reenviar um
período apaga só as movimentações das filiais presentes no arquivo (mais
as antigas sem filial) -- antes, subir o extrato do ARM40 depois do GLP
apagava o GLP do mesmo período (o banco caía de ~19 mil para ~1,5 mil
linhas). Arquivo sem coluna Filial mantém a regra antiga (período inteiro).

**Planilhas .xlsx de qualquer origem.** Exports do WMS (e de outras
ferramentas que não o Excel) gravam as planilhas antes do índice das abas
dentro do arquivo, e o leitor em streaming falhava de forma INTERMITENTE
("Cannot read properties of undefined (reading 'sheets')" -- o mesmo
arquivo ora subia, ora não) ou lia a aba como "Sheet1" e importava 0
linhas. `reordenarEntradasXlsx` (`server/ingest/xlsxUtil.ts`) reordena o
zip em memória antes da leitura (índice das abas primeiro; sem
descomprimir nem alterar dados); arquivo já na ordem do Excel passa
intacto.

**Estoque atual nunca "conclui" com 0 linhas.** Se o envio de
"Armazenagem — Estoque atual" não ler nenhuma linha (aba sem a coluna
`Codigo do produto`, arquivo vazio, aba que o leitor em streaming não
reconhece pelo nome -- acontece com planilhas gravadas por ferramentas que
não são o Excel, onde a aba vira "Sheet1"), o envio é recusado com
mensagem clara e o estoque anterior é mantido (a transação desfaz tudo).
Com uma área só no arquivo, a leitura cai no caminho "primeira aba com a
coluna certa" em vez de ler 0 linhas. E a busca de produto mostra, na
linha de status, **quando o estoque foi carregado e quantas linhas
vieram** ("Estoque carregado em 05/10/2026 12:51 (6.930 linhas)") -- se a
planilha do dia ainda não subiu, isso aparece na hora.

**Lote sempre sem zero à esquerda.** Umas exportações trazem o lote com
zero na frente ("08472901001") e outras não ("84036"), o que furava a
ordem FIFO (alfabética por lote). Toda importação com lote (Estoque de
paletes, ARM40 unidades, Recebimento Terceiros, Devolução) grava o lote
sem os zeros à esquerda (`normalizaLote` em `server/ingest/xlsxUtil.ts`;
lote só de zeros vira "0"), e a migration 022 corrige o que já estava
gravado.

**Matéria-prima e material de embalagem ficam fora do dashboard.**
- A aba **"MP-ME GLP"** do `recebimento.xlsm` é descartada pelo nome na
  importação (`ehAbaMpMe` em `server/ingest/xlsxUtil.ts`) e não entra em
  métrica nenhuma (carretas, quantidades, paletes, caixas, Top produtos,
  Resumo do dia). No resumo em R$ (aba CONTROLE DE TRANSF - ENVIO) saem as
  NFs que só existem na aba MP-ME; NF que também tem produto acabado fica,
  porque o valor da NF não vem separado por item.
- Em **todas** as importações com código de produto (Recebimento,
  Recebimento Terceiros, Expedição — Itens, Armazenagem — Estoque,
  Movimentação, Devolução, Avarias, Estoque Marketing), linhas com código
  **ME**/**MP** seguido de número (ex.: "ME3743.3", "MP 1020") são
  descartadas (`ehMaterialMeMp`). A migration 020 apaga o que já estava
  gravado com o mesmo critério; para tirar também as linhas da aba MP-ME
  com outros códigos (PI, "-"), reenvie o `recebimento.xlsm` nos dois tipos
  de Recebimento.

**Armazenagem — Estoque atual cobre 3 áreas físicas num envio só.** O
galpão tem GLP (área principal), ARM40 (armazém drive-in, inclui o
corredor R com posições em profundidade A-D) e Bloqueados
(quarentena/bloqueio) — as 3 usam o mesmo grid físico de corredores da
Capacidade, mas vêm de relatórios "Posições Ocupadas" separados. Em vez de
3 botões de upload, um único envio já procura, pelo NOME de cada aba do
arquivo (não precisa ser exato — busca por palavra-chave, case/acento-
insensível: qualquer aba com "arm40"/"arm 40" vira ARM40, qualquer aba com
"bloque..." vira Bloqueados, o resto vira GLP), e ingere cada área na sua
fatia da tabela `estoque` (coluna `origem`), sem apagar as outras duas —
ver `server/ingest/armazenagem.ts::resolverAbasPorOrigem`. Uma área cuja
aba não aparece no envio simplesmente fica como estava (não assume "sem
aba = zerou"). Arquivo antigo com uma aba só ("Relatório de Posições
Ocupadas", sem nome de área) continua funcionando: tudo vira GLP.

Planilhas grandes (`expedicao.xlsx`, `recebimento.xlsm`) podem levar mais de
um minuto para processar — o servidor tem timeout de 5 minutos para isso.

## Preenchimento manual (sem planilha)

Na aba **Preenchimento manual** (`/admin`), cada um dos 11 tipos de dado acima
também pode ser digitado ou colado direto numa grade estilo planilha, em vez
de subir um arquivo:

- Selecione o tipo de dado no campo "Tipo de dado" — as colunas mudam para
  bater com as mesmas colunas da planilha original daquele tipo.
- **Cole um bloco copiado do Excel** (Ctrl+C na planilha, clique numa célula
  da grade, Ctrl+V) — preenche várias linhas e colunas de uma vez, na mesma
  ordem das colunas da grade. Ou digite célula por célula.
- Datas usam o mesmo formato das planilhas (`dd/mm/aaaa`, ou `dd/mm/aaaa
  hh:mm` para Movimentação) — são campos de texto, não seletores de
  calendário, exatamente para aceitar o texto colado do Excel sem conversão.
- "Tipo" (Movimentação) é um seletor porque o backend precisa de um valor
  exato (STOCKENTRY/STOCKOUT).
- "Ocupado"/"Inoperante" (Armazenagem — Capacidade) são caixas de marcação.
- **Expedição — Pedidos e Itens não têm coluna de Canal na grade.** Não existe
  nenhuma coluna 100% confiável pra inferir B2B/B2C automaticamente (uma
  investigação real mostrou que a coluna "Tipo OS" do arquivo de itens
  parece indicar tipo de processo de separação, não o canal — ela diverge do
  canal real em ~8,6% dos casos contra os dados de produção). Em vez disso,
  há duas abas **Área B2B / Área B2C** acima da grade: você escolhe a área
  antes de preencher, e todas as linhas daquele envio já vão com o canal
  certo. Cada envio substitui só os registros daquele canal específico —
  enviar a área B2C não apaga o que já foi enviado como B2B, e vice-versa
  (`scopeToChannel` em `server/ingest/expedicao.ts`).
- O botão **Enviar** manda só as linhas preenchidas (linhas em branco no fim
  da grade são ignoradas) e roda exatamente a mesma limpeza/normalização do
  upload de arquivo (`server/ingest/*FromRows`) — o mesmo comportamento de
  "substitui tudo" vs. "soma ao histórico" da tabela acima se aplica aqui
  (com o ajuste de canal acima para Expedição).
- Cada envio é registrado no histórico de uploads como "Preenchimento
  manual".

Tecnicamente, cada arquivo em `server/ingest/*.ts` expõe duas entradas: uma
que lê um `.xlsx` (parseia com `exceljs` e monta as linhas) e uma
`ingestXFromRows` que recebe as linhas já prontas — usada tanto pelo parser
de planilha quanto pela rota `/api/uploads/manual/:kind`, que aceita
`{ rows: Record<string, unknown>[] }`. As chaves de cada linha são
exatamente os nomes de coluna da planilha original (ver
`src/lib/manualEntryColumns.ts` para a lista completa por tipo), então a
mesma função de mapeamento/limpeza vale para os dois caminhos.

## Barra de abas do Controle Geral

Duas linhas: a de cima tem os **grupos** e a de baixo as **sub-abas** do
grupo ativo (some quando o grupo tem uma aba só). Grupos: **Recebimento**
(Recebimento, Terceiros), **Armazenagem** (Armazenagem, Estoque Mkt, Arm40
un., Movimentação, ARM3D, Planta do Galpão), **Devolução** (Devolução, Cruzamento, Avarias),
**Expedição** (Expedição, Buscar pedido), **Transportadoras** (B2B,
Destinos, Kms EG X GLP), **Clientes** (Ficha do cliente, Serviço), **Conferentes** (Conferentes,
Rec./Dev.) e **Controles** (Inventário, Contagem, Condições ambientais). Cada grupo
reabre a última sub-aba que você estava vendo. Em `TODAS_ABAS`
(`server/views/dashboard.html`) cada aba tem `label` (nome completo — vai no
`title` e na seleção de abas da exportação), `curto` (texto do botão) e
`grupo`; o parser de `abasExportaveis` só lê `id` e `label`. No HTML
exportado só aparecem os grupos/abas escolhidos. O link `#id-da-aba` abre
direto na aba. No celular as linhas rolam na horizontal.

O **filtro de período** fica logo abaixo das abas (e some nas abas sem
filtro): assim a barra de abas nunca muda de altura ao trocar de aba — antes
o filtro ficava acima e empurrava as abas para baixo nas abas que o têm.

## Gráficos de evolução diária (Controle Geral)

`evolucaoDiariaChart` (uma série) e `evolucaoDiariaChartEmpilhado` (turno,
canal, com/sem divergência) em `server/views/dashboard.html` desenham pelo
mesmo núcleo, `evoDesenhar` / `evoRender`, no visual das prévias "novas
visões":

- largura cheia do cartão, redesenhando quando ele muda de largura
  (`ResizeObserver`, sem repetir a animação de entrada); com dias demais
  (menos de 9px por dia) a área do gráfico rola na horizontal, aberta nos dias
  mais recentes, com o eixo Y num svg parado à esquerda. A área que rola tem
  `contain: inline-size`, então o svg não alarga a grade no celular (antes o
  gráfico tinha 560px fixos e a página rolava de lado);
- colunas finas (até 28px) de cor chapada com só o topo arredondado (4px) e
  2px de respiro entre as faixas empilhadas; faixa com menos de 1px de altura
  real não ganha respiro nem altura mínima (não vira uma "tampa" colorida);
- datas deitadas `DD/MM`, uma a cada N dias quando não cabem, contando do
  último dia; valor escrito só no melhor dia;
- **média móvel de 7 dias**: média dos dias com registro nos últimos 7 dias
  corridos, linha com halo da cor do cartão. Só aparece com 8+ dias e quando
  60%+ dos dias corridos do período têm registro (em série esparsa, como
  Avarias ou Estoque Marketing, a linha enganaria); `opts.media = false`
  desliga (Dashboard das contagens). Cor: `--evo-tend` na série única
  (contraste validado com a cor das colunas: azul no IM, laranja no Clean,
  `--ink` nos escuros) e `--ink` no empilhado;
- legenda acima com o total de cada série no período (+ Total no empilhado) e
  o botão ⛶ Tela cheia dentro dela;
- hover/toque: faixa de destaque no dia, ponto na média e tooltip com dia da
  semana (os chamadores passam o dia `AAAA-MM-DD` inteiro; o ano aparece
  quando o gráfico cruza anos), cada série, total e média de 7 dias.

Cores categóricas por tema em `--cat-1/2/3` (trios validados com o
`validate_palette.js` da skill de dataviz contra a superfície de cada tema —
CVD, contraste e distinção normal): Clean `#eb6834 #1baf7a #2F5FA8`, IM
`#2a78d6 #c98500 #e60000`, Future/Orbital/Falcon `#d95926 #199e70 #3987e5`.
Usadas pelos turnos do Recebimento (ordem alfabética; "Carretas por turno" e
o empilhado com a mesma cor por turno) e pelo B2B × B2C do Financeiro.

## Demonstração offline do sistema inteiro (`npm run demo`)

Gera uma pasta que abre com dois cliques no `index.html`, **sem servidor**:
o mesmo app (login, Controle Geral, Ritmo Operacional, Resumo, Telemetria,
Administração, chat), com os dados de um servidor já rodando. Serve para
mostrar o sistema a quem não tem acesso (ex.: o TI antes da hospedagem
nova). Login com qualquer e-mail e senha; nada é gravado.

```
DEMO_EMAIL=admin@... DEMO_SENHA=... [DEMO_URL=http://localhost:3070] \
[DEMO_SAIDA=./demo-saida] [DEMO_SEM_ABAS=recebimento,transp_km] npm run demo
```

- `vite.demo.config.ts` compila o app num `.js` IIFE + `.css` (abre de
  `file://`, onde módulo ES não carrega) com três trocas só neste build:
  `react-router-dom` → `src/demo/router.ts` (HashRouter no lugar do
  BrowserRouter), iframes → `paginas/*.html` e o link da Telemetria →
  `telemetria/*.html`. Se o trecho trocado mudar no código, o build falha.
- `src/demo/mockApi.ts` troca o `fetch`: responde `/api` com as respostas
  gravadas (`dados-api.js`), aceita qualquer login (na sessão da aba) e
  bloqueia toda escrita (upload, usuários, links, chat) com um aviso; uma
  faixa no rodapé avisa que é demonstração.
- `scripts/gerar-demo.mjs` grava as respostas (Resumo de todos os meses,
  opções da Telemetria, uploads, usuários, configuração, chat), baixa o
  Controle Geral e o Ritmo exportados, gera as telemetrias (Resumo e
  Controle Geral de cada mês, foto da Armazenagem e Ritmo do mês corrente)
  e escreve `index.html` + `LEIA-ME.txt`. `DEMO_SEM_ABAS` deixa abas/áreas
  de fora pelo id (ex.: as que estão sem dados). Os links compartilhados
  não vão para a demo.
- **Leva dados de verdade** (inclusive R$ do Financeiro e do Resumo): mande
  só para quem pode ver. Abas que dependem do sistema ao vivo (Buscar
  pedido, Ficha do cliente, ARM3D, Contagem por posição) não entram, como
  no HTML exportado.

## Gráficos de evolução em tela cheia

Todo gráfico de evolução diária tem o botão **⛶ Tela cheia**: no Controle
Geral (`evolucaoDiariaChart` / `evolucaoDiariaChartEmpilhado`, botão no canto
— dentro da legenda quando o gráfico é empilhado) e no Ritmo Operacional
(`drawBarChart` / `drawStackedBarChart`, barrinha acima do gráfico). Abre uma
sobreposição em tela cheia (API de tela cheia do navegador quando permitida —
os iframes do app têm `allow="fullscreen"`; senão ocupa a página) com:

- gráfico grande: valor de cada dia em cima da coluna (girado quando não cabe
  deitado), número de cada faixa dentro dela nos empilhados quando cabe (texto
  branco ou escuro pela cor da faixa), linha tracejada da média e eixo em
  números redondos. As colunas seguem o visual do gráfico da página: no Ritmo
  Operacional (`drawBarChart` passa `degrade: true`) saem em degradê — no IM,
  bordô que se dissolve e o melhor dia em vermelho vivo com brilho; nos outros
  temas `--maroon → --red` e o melhor dia em `--red` (degradês próprios
  `#evo-tc-g*` dentro do svg da tela cheia); no Controle Geral, cor chapada;
- resumo: total no período, média por dia, melhor dia e dias com registro;
  legenda com total e % de cada série;
- tabela **Dados dia a dia** (dia × séries + total), com o melhor dia
  destacado, dias zerados em cinza e linhas de total e média.

Fecha no ✕, no Esc ou ao sair da tela cheia do navegador; o foco volta ao
botão. O módulo `EVO_TC` (JS + CSS) é **o mesmo código** em
`server/views/dashboard.html` e `server/views/ritmo.html` — as páginas são
independentes e o HTML exportado precisa dele embutido; ao mudar um, mude o
outro. `EVO_TC.ticks(max)` também passou a dar os números redondos do eixo
dos gráficos normais (passo 1/2/2,5/5 × 10ⁿ, antes saíam 0/3/5/8/10).

## Tema IM com o acabamento da Telemetria

No tema **IM** (só nele) o Controle Geral, o Ritmo Operacional e o topo do app
(`src/styles.css`) usam o mesmo acabamento da Telemetria/Resumo: fundo de
papel quente com brilho vermelho esfumaçado e grade sutil (`body::before`),
cards de vidro com sombra avermelhada e raio 20px (cards, gráficos, filtro e
indicadores), faixa vermelha no topo de cada indicador, rótulos em
JetBrains Mono espaçado, barras de seção em degradê vermelho→bordô e tooltip
escuro arredondado. No Ritmo Operacional as colunas dos gráficos de evolução
de série única seguem em degradê bordô que se dissolve, com o melhor dia em
vermelho vivo e brilho (degradês SVG `#im-bar` / `#im-bar-pico` no começo da
página, usados via CSS `fill`); no Controle Geral as colunas são chapadas em
todos os temas (ver "Gráficos de evolução diária"). Barras horizontais
mantêm a cor de cada série (só ganham brilho/arredondado). Tudo em blocos `[data-theme="im"]`
("TEMA IM -- acabamento da Telemetria") — os outros temas não mudam.

## Motion (animações)

Princípios de motion graphics aplicados às duas páginas (Controle Geral e
Ritmo), sem biblioteca — CSS + um objeto `MOTION` em cada `.html`, só
`transform`/`opacity`/`filter`:

- **Easing**: tokens `--ease-out` (expo, saída suave) e `--ease-spring`
  (overshoot = antecipação/follow-through) em tudo.
- **Cascata na entrada de cada aba** (`MOTION.enter`): filhos diretos do
  painel entram em sequência (`--i`, máx. 9 passos) com fade + subida + blur;
  a classe `.enter` é removida/recolocada com reflow para reiniciar a cada
  troca de aba.
- **Barras crescem da base** (`.bar-fill` em X, barras SVG `.evo-bar`/`.evo-b`
  em Y, com mola), **torres sobem** (Mapa do Galpão/Prateleiras) e **linhas
  de tabela** entram em escada — atrasos por `nth-child` (limitados).
- **Números contam** (expo-out, 1 s, escalonados); no Ritmo um
  `MutationObserver` nas faixas de KPI dispara a contagem a cada render.
- **Pílula/linha deslizante** entre grupos e sub-abas (`MOTION.place`,
  posição por `offsetLeft`; "snap" sem transição na carga e ao trocar de grupo).
- **Título palavra por palavra** e **ondulação do mapa de Destinos a partir
  de SP** (atraso proporcional à distância; só na 1ª vez por visita).
- Micro-interações: card/KPI sobe no hover, botões "apertam" no clique.
- **Desligar**: botão "✦ Animações" no topo (guarda em `localStorage`,
  `glp-motion`) e `prefers-reduced-motion` desligam tudo.

## Financeiro (grupo Financeiro)

Aba com tudo o que as planilhas trazem em R$ (`server/kpis/financeiro.ts`,
cubos `fin_*` no `/api/dashboard/cube`; tela `renderFinanceiro`), filtrada
pela barra de período e canal como as outras abas (entra no HTML exportado).
Fontes: o valor do pedido (`pedidos.valor_pedido`, com cliente, canal, UF,
transportadora, representante e segmento) e o valor das NFs de transferência
da fábrica (`recebimento_resumo.valor_nf`, BRG → GLP).

- **Eventos** (`fin_eventos`, cada um na sua data): *faturado* = status
  FATURADO/FATURADO-PARCIAL pela data da NF; *pedido* = emissão; *aberto*
  (carteira a faturar) = ainda não faturado, pela emissão; *expedido* (cargas
  expedidas) = pedido com romaneio, pelo dia do romaneio — valor da
  mercadoria transportada.
- **Intercompany**: pedidos para a própria BRG Suplementos (`INTERNO_SQL`,
  cliente "BRG SUPLEMENTOS…") — ~18% do faturado na base de teste; caixa
  "Incluir intercompany" liga/desliga em todos os números (padrão: incluído).
- **Indicadores**: faturamento (B2B/B2C), ticket médio, carteira a faturar,
  cargas expedidas, clientes B2B faturados (curva A e % do top 10),
  intercompany, transferências da fábrica e **frete = não calculável**
  (nenhuma planilha traz o valor do frete/CT-e).
- **Gráficos e tabelas**: faturamento por dia (R$ mil, B2B × B2C), por UF,
  por segmento, por representante (B2B); cargas expedidas por transportadora
  (pedidos, volumes, valor, %, valor médio); clientes B2B com **curva ABC**
  (A = primeiros 80% do faturamento, B = até 95%, C = resto; nomes em
  `fin_clientes_nomes`).
- Cubos compactos: colunas de texto repetidas (dia, canal, nomes) vão como
  índice numa lista `d` e o `expandeCubo` do dashboard expande. Totais
  conferidos com SQL direto (faturado, expedido, carteira, intercompany).
- Não calculáveis por falta de preço na fonte: valor do estoque e das avarias.

## Clientes (só B2B)

Migration 030 grava, nos pedidos, `LOJA`, `PED.VALOR`, `REP.NOME` e `Descri
Segmento` (pedidos antigos ficam sem essas colunas até o relatório ser
reenviado — o upload é cumulativo por pedido). No B2C os "clientes" são
marketplaces (código 0, "NAO LOCALIZADO"), então só o B2B entra. Cliente =
código + loja (`server/kpis/clientes.ts`).

- **Ficha do cliente** (`cliente_busca`, só ao vivo como Buscar Pedido, fora
  do HTML exportado): busca por nome/código (`/api/dashboard/buscar-cliente`)
  e ficha 360 (`/api/dashboard/cliente`): pedidos, unidades, valor, 1º/último
  pedido, prazo de entrega (mediana, P90, pior), pedidos entregues
  incompletos, transportadoras usadas, produtos mais comprados (itens de
  separação ligados aos pedidos) e os últimos 40 pedidos.
- **Serviço por cliente** (`clientes_servico`): cubo colunar dia de emissão ×
  cliente × UF, respondendo ao filtro de período e UF. Mostra clientes
  atendidos, % de pedidos entregues incompletos (`qtd_entregue/qtd_pedido <
  0,999`, a mesma regra da qualidade), prazo **médio** e pior prazo (a mediana
  não é somável num cubo), cobertura de data de entrega e agendamentos, dois
  rankings (mais incompletos, maior prazo) e uma tabela ordenável/filtrável.
  Clientes com menos de 3 pedidos no filtro ficam fora do ranking.

## Devolução × pedidos (cruzamento)

Sub-aba **Cruzamento** do grupo Devolução (`dev_cruzamento`): responde "quais
clientes compram e devolvem mais, e por quê". Cruza o cubo colunar
`dev_clientes` (devolução: dia da conferência × cliente × motivo × ofensor)
com `clientes_servico` (pedidos B2B) por uma **chave de nome**
(`chaveCliente()` em `server/kpis/clientes.ts`: sem acento/pontuação, sem
LTDA/S.A./ME, sem DE/DA/DO/E e com plural simples tirado). A planilha de
devolução não traz código de cliente, então a ligação é por nome — e a **NF**
acerta a grafia: o NF/NFD da devolução quase sempre é a **nossa** nota fiscal
(`NR. NF` do relatório de pedidos, guardada em `pedidos.nr_nf` — migration 032).
Cada NF confirmada (cliente de nome parecido, pedido emitido antes da
devolução) ensina um apelido de nome (ex.: `HORTUS … AS` → `HORTUS … SA`) usado
nas demais devoluções do cliente (`cuboDevolucaoCruzamento()`).
`dev_clientes.casou` marca se o cliente (já com apelido) aparece em algum pedido
B2B carregado.

Mostra cobertura do cruzamento (com pedidos de jul–ago + set–out e as
devoluções de teste: 81% das linhas e 83% das unidades; o resto é cliente com
nome diferente do cadastro, B2C ou pedido anterior ao histórico carregado), **índice de devolução** (unidades devolvidas ÷ pedidas no
mesmo período — passa de 100% quando a devolução é de pedido anterior ao
período), quem mais devolve, maior índice (clientes com 3+ pedidos), dispersão
compra × devolve, comparação do quarto de clientes de maior índice com os
demais (incompletos, prazo, agendamento, ofensor — correlação, não causa),
ranking filtrável com detalhe por cliente (motivos e ofensor) e a lista de
devoluções sem cliente identificado. Data filtra os dois lados; Motivo e
Ofensor, só as devoluções.

**Itens devolvidos e pedido de origem** (cubo `dev_linhas`, mesma função):
uma linha por item da planilha de devolução (conferência, cliente, NF/NFD,
pedido, produto, lote, qtd NF/recebida, condição, destino, motivo, ofensor,
conferente) com busca por cliente/NF/pedido/produto/lote; clicar num cliente
do ranking filtra a tabela. O pedido vem de duas fontes:

1. **NF exata** (`ped_conf = 'nf'`): `NF/NFD` da devolução = `pedidos.nr_nf`,
   com cliente de nome parecido (`nomesParecidos()`) e pedido emitido até a
   data da devolução — senão é coincidência com a nota do próprio cliente. Na
   amostra de teste, 42 de 142 documentos (45% das linhas) ligaram assim, e em
   98% dessas linhas o produto devolvido estava nos itens do pedido ligado.
2. **Inferido pelo produto** (sem NF que bata): pedidos B2B do mesmo cliente
   que tinham o produto nos itens de separação, emitidos até a conferência.
   **Alta** = candidato único (ou único com a mesma quantidade da NF);
   **média** = 2 a 5 candidatos (vai o mais recente ou o de mesma quantidade);
   com mais de 5 candidatos nenhum pedido é apontado ("baixa").

Para a NF funcionar, o relatório de pedidos precisa ter sido (re)enviado depois
da migration 032 — pedidos antigos ficam com `nr_nf` vazio até reaparecerem num
envio. Datas de conferência no futuro (erro de digitação, ex.: 2027) ficam no
fim da tabela com ⚠.

## Resumo

Página `/resumo` (menu **Resumo**, ao lado do Ritmo
Operacional; `src/pages/Resumo.tsx` + `src/components/ResumoGraficos.tsx`).
Anos → meses, a partir de **setembro de 2026** (`INICIO_RESUMO` em
`server/kpis/resumo.ts`) até o mês corrente (marcado "em andamento"). Abre no
último mês fechado; a seleção fica na URL (`?ano=2026&mes=9`, ou só `?ano=2026`
para a visão do ano).

**Layout de painel ("torre de controle"):** barra lateral com ano, meses,
Apresentar e Imprimir; cada mês é uma sequência de **painéis** — cabeçalho,
**faixa de indicadores com ícones** (valor + variação) e uma grade de cartões
(`Board`/`Painel`, `grid-template-areas`) com velocímetros, colunas diárias,
rankings e **mapa do Brasil por UF** (rampa sequencial da cor de destaque;
contornos © @svg-maps/brazil, CC BY 4.0, em `src/lib/mapaBrasil.ts`).

- **Mês — 11 painéis:** Visão geral (velocímetros de pedidos faturados,
  faturados completos e pedidos com data de entrega;
  pedidos e unidades separadas por dia; pedidos por UF), Recebimento (faixa com
  unidades, volumes/caixas e paletes; gráfico diário empilhado **fábrica ×
  terceiros** com seletor **Unidades / Volumes / Paletes**; tabela **Recebimento
  por dia** com paletes, volumes e unidades de cada dia com recebimento + total;
  empresas e transportadoras de terceiros), Expedição (pedidos por dia,
  produtos mais expedidos, pedidos por UF e a tabela **pedidos por canal de
  venda** — BASE B2B/B2C → ORIGEM PV, igual à aba Expedição), Conferentes
  (unidades separadas **B2B e B2C** na faixa; ranking e unidades separadas por
  dia empilhados por canal), **Operadores e Movimentação** (relatório de
  movimentação do WMS pela data do movimento: movimentações, operadores
  ativos, movimentações por operador/dia, entradas, saídas e transferências
  de endereço; ranking de operadores com entradas/saídas/transferências e
  média por dia trabalhado; movimentações por dia com seletor Todas /
  Entradas / Saídas / Transf.; operações por tipo; movimentações por hora do
  dia com o pico), **Inventário — contagens** (fichas da aba Controles ›
  Contagem pela data da contagem, com as **mesmas contas do Dashboard geral
  das contagens** -- `server/kpis/resumoContagens.ts` replica `ivdCalcular`:
  fichas finalizadas/abertas, paletes contados, acuracidade, paletes com
  divergência com falta/sobra, unidades contadas com picking e granel,
  diferença nos paletes e, quando houver, a acurácia do inventário cíclico;
  paletes contados por dia sem × com divergência, conferentes, produtos com
  maior diferença e a tabela das fichas do mês), Devolução
  (motivos, clientes, ofensor, unidades por dia), Avarias (**só avarias
  físicas — registros com motivo VENCIDO não entram** em nenhum número do
  resumo, nem no mês nem no ano; motivos, produtos, unidades por dia),
  Transportadoras (ranking com prazo mediano e mapa do prazo
  mediano B2B por UF — só UFs com 10+ pedidos com data), Clientes (maiores
  clientes, quem mais devolveu, clientes B2B por UF) e **Financeiro** (as
  definições da aba Financeiro, `FATURADO_SQL`/`DIA_NF`/`INTERNO_SQL` de
  `server/kpis/financeiro.ts`: faturamento pela data da NF com B2B/B2C,
  ticket médio, carteira a faturar, cargas expedidas em R$, intercompany BRG
  -- incluído nos totais, como na aba -- e transferências da fábrica;
  faturamento por dia empilhado B2B × B2C, mapa do faturamento por UF,
  maiores clientes B2B faturados e valor transportado por transportadora;
  valor em R$ só no mês em que a maioria dos pedidos traz VALOR.PEDIDO). A
  Visão geral ganha o faturamento na faixa (a faixa cabe até 8 indicadores
  numa linha, `--rs-n`). Cada indicador mostra a
  variação vs o mês anterior (▲/▼ + texto; verde/vermelho só quando um sentido
  é "melhor"); no mês em andamento, volumes são comparados pelo **ritmo
  diário** (valor ÷ dias até o último pedido do mês vs valor ÷ dias do mês
  anterior) e contagens de distintos (clientes, conferentes…) não são
  comparadas. Cada gráfico tem "Ver dados" (tabela).
- **Ano:** faixa com os totais (inclusive faturamento com ticket médio e
  acuracidade das contagens), pequenos gráficos mês a mês (mês em andamento
  mais claro; faturamento e acuracidade das contagens incluídos) e o quadro
  indicador × mês, com link para cada mês (linhas de faturamento, ticket,
  carteira, cargas expedidas, intercompany, fichas, paletes contados,
  divergências, acuracidade e unidades contadas).
- **Apresentar:** um painel por slide em tela cheia (← → / Page Up/Down / Esc),
  com **motion graphics** só dentro do slide (a tela normal não muda): o
  cabeçalho desliza, os indicadores sobem em sequência e os números contam de
  0 até o valor (`PalcoSlide`, restaura o texto final), os painéis entram um a
  um, as colunas crescem da base, as barras avançam, os velocímetros se
  desenham e o mapa acende estado por estado (CSS `.rs-slide` em
  `src/styles.css`; atrasos por `--i`). Cada troca de slide reinicia a
  animação (`key={slide}`). Respeita `prefers-reduced-motion`: sem movimento,
  o slide aparece pronto.
  O painel é desenhado em 1600 px de largura (mín. 900 px de altura, linhas da
  grade esticadas) e **escalado para caber na tela** (`PalcoSlide`) — nada
  corta nem sobra. **Imprimir / PDF:** paisagem, um painel por página.
- **API** (`server/routes/resumo.ts`, exige login): `GET /api/resumo/periodos`,
  `GET /api/resumo/mes/:ano/:mes`, `GET /api/resumo/ano/:ano`. Os números de
  cabeçalho saem de `serieMensal()` (uma consulta por área agrupada por mês,
  intervalos `[início do mês, início do seguinte)`), usada tanto pelo mês quanto
  pelo ano — os dois sempre batem.
- **Definições** (iguais às abas, salvo onde dito): pedidos e clientes pela data
  de emissão; **faturados incompletos** = faturados (FATURADO/FATURADO-PARCIAL)
  com entregue < 99,9% do pedido, sobre os faturados (no Controle Geral a
  qualidade usa todos os pedidos); conferentes pela data do **apontamento**
  (produtividade = unidades apontadas ÷ conferente-dias; B2B/B2C pelo canal do
  item de separação); recebimento por dia: fábrica = carretas (unidades e
  paletes reais), terceiros = NFs de terceiros (paletes **≈ estimados** pelo
  palete padrão do produto, como no Ritmo › Recebimento Total); volumes = caixas
  pelo Qtd. Embalag. do produto (sem fator → média un/cx do mês, marcado ≈);
  rankings com desempate fixo (mesma ordem a cada abertura); movimentação:
  movimentações = registros do WMS, igual à aba Movimentação (cada
  transferência de endereço gera 2 registros, TRANSFERLOCATION_OUT e _ENTRY,
  e conta uma vez em "operações por tipo" e em "transferências"),
  produtividade = registros com operador ÷ operador-dias, operador mostrado
  sem o domínio do e-mail; transportadoras B2B
  pela data do romaneio, sem retirada/motorista próprio, prazo = mediana
  romaneio → entrega informada (só transportadoras com 30+ pedidos com data no
  ranking); km fábrica ↔ CD = carretas (lacres BRG → GLP) × distância de ida ×
  2; clientes novos = 1º pedido B2B do histórico no mês (não calculado no 1º mês
  com pedidos); valor B2B só aparece se a maioria dos pedidos do mês tem
  PED.VALOR.
- **Armazenagem por mês (migration 033, `armazenagem_fotos`):** estoque e
  capacidade são substituídos a cada envio, então cada envio da planilha de
  armazenagem grava uma **foto** (ocupação, SKUs, unidades, paletes, lotes,
  unidades vencendo em 90 dias e bloqueadas) com a data do envio
  (`sincronizarFotoArmazenagem()`, chamada no upload e ao abrir o resumo). O mês
  usa a última foto dentro dele (gráfico/quadro e faixa da visão do
  ano); mês sem envio de armazenagem fica "sem foto". Não há seção de
  Armazenagem no painel do mês. A **migration 034** acrescenta à foto as
  posições de **picking** e a **ocupação por corredor** (`corredores`, JSON),
  guardadas a cada envio para manter o histórico do mês (a capacidade é
  substituída a cada upload; hoje não aparecem em tela). Picking não tem
  coluna própria na capacidade: é a posição **inoperante do nível 1 nos
  corredores Z, A–G e no H até a vaga 32** (o "túnel"), regra do protótipo do
  gêmeo digital (`PICKING_SQL` em `server/kpis/resumo.ts`).

## Telemetria (aba própria)

Página `/telemetria` (menu **Telemetria**, depois do Resumo;
`src/pages/Telemetria.tsx`). Gera a telemetria animada — a operação contada
como uma missão espacial: ignição com foguete, capítulos com transições,
trilha da missão no rodapé e pouso — num **HTML único** que abre sem sistema e
sem internet. Três passos: **fonte**, **o que entra** e **período**; depois
**Abrir** (nova aba) ou **Baixar telemetria**.

| Fonte | O que entra | Período | Capítulos |
|---|---|---|---|
| **Resumo** | o mês inteiro | um mês do histórico | 7 fixos: Ignição, Trajetória, Pulso, Canais, Tripulação, Alcance, Retorno (`server/export/telemetriaHtml.ts`, modelo `telemetria.tpl.html`) |
| **Controle Geral** | as áreas marcadas: Recebimento, Expedição, Conferentes, Movimentação, Armazenagem, Devolução, Avarias, Transportadoras, Clientes | um mês do histórico | Ignição → um capítulo por área (Expedição tem 2: relógio radial dos dias e canais/produtos/UF) → Pouso |
| **Ritmo Operacional** | as áreas marcadas: Conferência, Expedição, Recebimento, Devolução, Movimentação | De/Até (até 92 dias; atalhos mês atual, mês passado, 7 e 30 dias) | Ignição → um capítulo por área → Pouso |

- **Controle Geral** usa os números de `resumoDoMes()` (os mesmos do Resumo
  Mensal e Anual). **Armazenagem** não acumula por mês (cada envio da
  planilha substitui estoque e capacidade), então usa sempre a **última
  foto** (`ultimaFotoArmazenagem()`: ocupação, livres, picking, ocupação por
  corredor, SKUs, unidades, paletes, vencendo em 90 dias, bloqueadas —
  migrations 033/034), com a data da foto no título, mais a acurácia do
  inventário do mês. Marcando **só Armazenagem**, a página não pede mês
  (`mes` é opcional na rota; o inventário usa o mês da foto) e o arquivo sai
  como `telemetria-armazenagem-AAAA-MM-DD-im.html` (data da foto).
- **Ritmo** consulta direto as bases por dia (mesmas das abas do Ritmo):
  total no período, média por dia com registro, melhor dia, dias com
  registro (ou o indicador próprio da área), colunas diárias e ranking
  (conferentes, canal, origem do recebimento, motivos, operadores).
- **Ignição**: o destaque da 1ª área no número grande, os indicadores (uma
  área) ou os destaques das demais (várias) e o foguete com a telemetria de
  cada área. **Pouso**: **pontos de atenção** por regra (completude
  ≥ 5%, tempo de separação > 24 h, 3 operadores com ≥ 80% das movimentações,
  corredores ≥ 95%, unidades vencendo em 90 dias, devolução logística ≥ 10%,
  motivo de avaria ≥ 40%, transportadora com prazo > 8 d, cliente com ≥ 20% do
  valor B2B; no Ritmo, 2+ dias úteis sem registro — sinal de planilha não
  enviada); sem alertas, mostra o resumo da missão.
- **Encaixada na tela, sem rolagem** (como a apresentação do Resumo), nos dois
  modelos: cada capítulo é desenhado numa largura fixa — 1320 px, ou 760 px
  com grade de 6 colunas quando a tela é estreita ou em pé (largura/altura
  < 1,15) — e escalado (`encaixar()`) para caber inteiro entre o topo e a
  trilha da missão; reencaixa ao redimensionar a janela. As fontes não
  dependem mais da largura da janela. **Sem rodapé de "Leitura"**: o
  capítulo mostra só os números.
- Motor: `server/export/telemetriaCapitulos.ts` monta os capítulos como
  **blocos** (hero, lançamento, kpi, ticker, ranking, colunas, radial, split,
  mapa por UF, anel, tabela, prazos, ofensores, atenção, pouso) e o modelo
  `server/views/motion/telemetria-capitulos.tpl.html` desenha — mesmo visual,
  foguete, estrelas, trilha e transições do Resumo, para qualquer
  número de capítulos. Nomes vindos do banco são escapados.
- Rota `GET /api/telemetria` (login): `?fonte=resumo&mes=AAAA-MM` ·
  `?fonte=areas&areas=armazenagem,devolucao&mes=AAAA-MM` (só `armazenagem`:
  sem `mes`) ·
  `?fonte=ritmo&areas=…&de=AAAA-MM-DD&ate=AAAA-MM-DD`; `&baixar=1` devolve o
  arquivo (`telemetria-AAAA-MM-im.html`, `telemetria-armazenagem-AAAA-MM-im.html`,
  `telemetria-ritmo-…-im.html`). `GET /api/telemetria/opcoes` lista meses,
  áreas e a data da última foto da armazenagem. Dados reais: sem link público.

## Chat entre usuários

Balão flutuante no canto inferior direito de todas as telas logadas
(`src/components/ChatWidget.tsx`, montado em `AppLayout`): lista os usuários
ativos, abre uma conversa 1:1 e mostra o total de não lidas no balão. Mensagens
de texto (até 2000 caracteres; Enter envia, Shift+Enter quebra linha), hora,
✓ enviada / ✓✓ lida e busca por nome.

- **API** (`server/routes/chat.ts`, exige login): `GET /api/chat/contatos`,
  `GET /api/chat/resumo` (só o total de não lidas), `GET /api/chat/conversa/:id?depois=<id>`
  (polling incremental; abrir marca as recebidas como lidas) e
  `POST /api/chat/conversa/:id` (`{texto}`).
- **Tempo real por polling**, sem WebSocket: 15 s com o chat fechado, 8 s na
  lista, 4 s numa conversa aberta; pausa com a aba em segundo plano.
- **Privacidade:** toda consulta é restrita a mensagens em que o usuário logado é
  remetente ou destinatário — nem o admin lê conversas alheias. Excluir o usuário
  apaga as mensagens dele (migration 031, `chat_mensagens`, FK `ON DELETE CASCADE`).
- Texto é renderizado como texto puro (sem HTML); limite de 30 envios por minuto
  por usuário (memória do processo). Só destinatários ativos recebem.
- Fora do chat: os HTML exportados e os links públicos (`/c/...`) não têm chat
  (não passam pelo `AppLayout`).

## Exportar HTML (foto offline do dashboard)

Na aba **Exportar Dados** (`/admin`), abaixo da exportação de Excel por tipo
de dado, dois botões — **Exportar Controle Geral (HTML)** e **Exportar
Ritmo Operacional (HTML)** — baixam a página inteira como um `.html` com
os dados atuais já embutidos (`server/export/exportHtml.ts`), servido com
`Content-Disposition: attachment` pela rota `GET /api/export/*.html`
(`server/routes/export.ts`, só admin). O arquivo baixado abre em qualquer
navegador, sem servidor rodando e sem login — é uma foto congelada do
momento do download.

**Escolher as abas (Controle Geral e Ritmo Operacional).** A seção tem um
cartão por página; cada aba é um "chip" marcável (com "Marcar todas" /
"Limpar", contador de abas marcadas e o botão de exportar mostrando o
recorte; começa com todas marcadas). As listas vêm de
`GET /api/export/abas` (`{controle_geral, ritmo}`), lidas do próprio HTML
de cada página -- `TODAS_ABAS` do `dashboard.html` (sem Buscar Pedido e
ARM3D, que dependem do servidor ao vivo) e os botões `data-tab` do
`ritmo.html` -- então aba nova aparece sozinha. O recorte vai em
`?abas=id1,id2` nas rotas `controle-geral.html` / `ritmo-operacional.html`;
o export injeta `window.__EXPORT_TABS__` e a página mostra só essas abas
(dashboard: `TABS` = `TODAS_ABAS` filtrada; ritmo: `aplicarAbasExport()`
remove os botões/painéis das outras). No Controle Geral os dados pesados
só entram se alguma aba escolhida usa: Mapa do Galpão completo
(Armazenagem) e Mapa das Prateleiras (Estoque Marketing). Nome do
arquivo: `<pagina>_AAAA-MM-DD.html` (todas), `..._<aba>.html` (1 aba) ou
`..._N-abas.html` (recorte).

Tecnicamente, o export lê o mesmo template servido ao vivo
(`server/views/dashboard.html`/`ritmo.html`) e injeta um `<script>` com
`window.__EXPORT__ = true` e `window.__EXPORT_DATA__ = {...}` logo antes do
`<script>` principal da página. O `bootstrap()` de cada página (e as
funções do Mapa do Galpão/Mapa das Prateleiras) checam `window.__EXPORT__`
primeiro: se estiver setado, usam os dados já embutidos; senão, fazem o
`fetch()` normal contra a API ao vivo — o mesmo arquivo HTML funciona nos
dois modos (servido pelo Express com sessão, ou aberto como arquivo local).
O Mapa do Galpão/Mapa das Prateleiras são exportados **completos** (todos
os corredores/endereços pré-buscados), diferente do modo ao vivo (que só
busca a grade de 1 corredor/endereço por vez, sob demanda) — sem isso, o
clique num corredor não teria como buscar dado nenhum depois de baixado.
Busca de produto e de pedido (consultas pontuais no banco) não funcionam
no arquivo exportado, por não terem como ser pré-computadas por completo.

**Resumo (terceiro cartão).** Os "chips" são os períodos:
cada mês do histórico e a "Visão do ano" (`GET /api/export/abas` → `resumo`,
ids `AAAA-MM` e `ano-AAAA`). Como o Resumo é uma página React (não um
template HTML), o export usa um **pacote à parte**: `vite.export.config.ts`
empacota `src/export/resumoOffline.tsx` (a mesma página `Resumo`, dentro de
um `MemoryRouter`) num único `dist-export/resumo.js` (IIFE) + `resumo.css`,
gerados pelo `npm run build`. `buildResumoExportHtml()` monta um HTML com esse
JS/CSS inline e os dados dos períodos escolhidos em
`window.__RESUMO_EXPORT__` (`resumoDoMes`/`resumoDoAno`); a página detecta o
modo offline (`buscar()` em `Resumo.tsx`), mostra na lateral só os períodos
exportados e a data de geração, e mantém Apresentar e Imprimir. Rota
`resumo-mensal.html`; nome `resumo_AAAA-MM-DD[_N-periodos].html`.
Sem `dist-export` (build não rodado) o export responde com erro claro.

### Link compartilhável (iPhone / WhatsApp)

O iOS não abre `.html` anexado (WhatsApp/e-mail mostram só o ícone, e o
Safari não roda os scripts do arquivo salvo). Por isso cada cartão de
exportação tem **Gerar link** (validade de 1, 7 ou 30 dias): o servidor
gera o mesmo HTML do export e guarda esse snapshot na tabela
`links_compartilhados` (migration 024); ele é servido em `/c/<token>` **sem
login** (`publicLinkRouter` em `server/routes/export.ts`), com token
aleatório de 192 bits, `noindex` e sem cache. O link mostra a foto do
momento da geração (não atualiza sozinho). Os links ativos aparecem em
"Links ativos" (copiar/revogar); vencidos dão 404 e são apagados na próxima
geração. Só admin cria/revoga (`/api/export/links`).

## Arquitetura do dashboard: páginas originais servidas via iframe

As páginas **Controle Geral GLP** (`/dashboard`) e **Ritmo Operacional**
(`/ritmo`) não são uma reimplementação em React dos dashboards estáticos
originais — são os arquivos HTML/CSS/JS **originais**
(`server/views/dashboard.html` e `server/views/ritmo.html`, cópias quase
inalteradas de `../dashboard/dashboard.html` e
`../dashboard/ritmo_operacional_julagost.html`) servidos atrás de login por
`server/routes/pages.ts`. As rotas React (`src/pages/ControleGeral.tsx` e
`RitmoOperacional.tsx`) só embutem essas páginas num `<iframe>`.

Isso garante fidelidade total de layout e comportamento com os dashboards
que o time já usa — a única mudança nos arquivos HTML foi a forma de
carregar os dados: em vez de um `<script type="application/json">` embutido
no build Python, cada página faz `fetch()` para os endpoints abaixo (usando
o cookie de sessão do navegador, mesma origem):

- `GET /api/dashboard/bundle` — o objeto `DATA` (KPIs "estáticos", sempre do
  período completo dos dados atuais no banco — ver `server/kpis/bundle.ts`).
- `GET /api/dashboard/cube` — o cubo granular dia × dimensão por área (ver
  `server/kpis/cube.ts`, porta fiel de `../src/cube.py`), usado pelo filtro
  de data/turno/transportadora/etc. **inteiramente no cliente**, igual ao
  pipeline Python original (`cube_data.json`).
- `GET /api/dashboard/ritmo-bundle` — equivalente a `SLIM_DATA_JSON` +
  `RUA_JSON` do Ritmo Operacional.

Diferenças que continuam existindo em relação ao pipeline Python
(`../src`):

- **Ingestão/limpeza** (`server/ingest/*.ts`) segue as mesmas regras de
  `ingest.py`/`clean.py` (nomes de abas, colunas, normalização de código de
  produto, classificação B2B/B2C pela coluna `ORIGEM PV`, etc.), validada
  rodando contra as planilhas reais em `../data`.
- **Ranking de Conferentes** (B2B/B2C): embaixo de cada nome, dias
  trabalhados e média por dia. Os dias vêm do cubo `conferentes_dias`
  (dia de **apontamento** × conferente × canal) -- a data de geração do
  item inflava os dias (conta o dia em que o item foi gerado, não em que
  foi conferido); média/dia = quantidade apontada do ranking ÷ dias
  distintos com apontamento no período filtrado.
- **Arm40 unidades** (aba nova, logo após Armazenagem): unidades avulsas
  guardadas em caixas numeradas no ARM40 (tabela `arm40_unidades`,
  migration 021, ingestão `server/ingest/arm40Unidades.ts`). A base é
  pequena e vai inteira no bundle (`DATA.arm40_unidades.linhas`); o
  cliente agrega tudo: KPIs, cartões por caixa (clique filtra), faixas de
  validade, top produtos e tabela. A validade da planilha é mês/ano
  (sempre dia 1), então a faixa é calculada por mês em relação ao mês de
  quem abre: mês anterior = vencido, mês atual = vence este mês, 1–3,
  4–6, +6 meses.
- **Pedidos por canal de venda** (aba Expedição): a coluna `ORIGEM PV`
  também é gravada em `pedidos.origem_pv` (migration 019, espaços/tabs
  internos normalizados), entra no cubo `expedicao` e alimenta a tabela
  "BASE B2B / BASE B2C → canal (ex.: 20-SHOPEE) → nº de pedidos", com % da
  base em cada canal e % do total em cada BASE. Responde aos filtros do
  topo. Pedidos carregados antes da migration aparecem como "Origem não
  informada" até o relatório de pedidos ser reenviado.
- **Aba Expedição sem a seção "Qualidade / divergências"**: os cards de
  pedidos incompletos, itens com divergência e exceções de transporte e os 3
  quadros "não calculável" (cancelamentos, retrabalho, taxa de erro) saíram
  da aba. `DATA.qualidade` continua sendo calculado (usado nos alertas do
  ARM3D); pedidos incompletos por cliente seguem em Clientes › Serviço.
- **Transportadoras** (grupo de abas, migration 025): `NOME.TRANSP` e
  `MUNICIPIO` do relatório de pedidos são gravados em `pedidos.transportadora`
  / `pedidos.municipio` (pedidos carregados antes ficam sem transportadora até
  o relatório ser reenviado). Dois cubos novos, por **dia de romaneio**
  (`DT.ROMANEIO`) e em formato colunar `{c, r}` (expandido no cliente por
  `expandeCubo`): `transportadoras` (só B2B: dia × transportadora × UF × prazo
  em dias, `DATEDIFF(DATA.ENTREGA.TRANSP, DT.ROMANEIO)`, nulo se sem data ou
  negativa) e `destinos` (dia × canal × UF × município; só os 80 municípios
  mais frequentes têm linha própria, o resto soma na UF).
  - *Aba B2B*: pedidos, volume, participação, prazo mediano/média/P90
    (ponderado por pedidos, nearest-rank), distribuição por faixa de dias,
    cobertura (% de pedidos com data de entrega) e ranking. Retirada na
    fábrica, motorista próprio e "só faturamento" (`NAO_TRANSP_RE`) entram no
    volume mas ficam fora do prazo; menos de 30 pedidos com prazo = "baixa
    amostra". **Não usa** `STATUS.ENTREGA` ("entregue com atraso" em ~2/3 dos
    pedidos, valor praticamente fixo) nem a data sugerida de entrega (vazia
    em ~89%), e o B2C fica de fora do prazo (marketplaces não devolvem a data
    de entrega: <2% dos pedidos têm).
  - *Aba Kms EG X GLP* (migration 027, tabela `configuracoes`): carretas da
    **fábrica** (origem `BRG` = Embu-Guaçu) rumo ao GLP, do resumo por NF do
    recebimento (`recebimento_resumo`, aba "CONTROLE DE TRANSF - ENVIO").
    Cubo `carretas_fabrica` (dia × turno): uma carreta = um **lacre** distinto
    (NF sem lacre = uma carreta); terceiros ficam de fora. Km do dia =
    carretas × distância de ida × 2 (ida e volta; botão alterna "só ida" — não presumimos se a volta é vazia ou carregada).
    A **distância de ida** é configurável na própria aba (`PUT
    /api/config/km-fabrica-cd`, só admin; vai em `DATA.config` e no HTML
    exportado) e nasce como **estimativa de 15 km** com selo "distância
    estimada" até um admin salvar o valor medido no mapa. A cena animada (`.km-scene`) tem céu, colinas em paralaxe (2
    camadas), fábrica com fumaça e CD, estrada de 2 faixas e carretas em SVG
    com rodas girando, suspensão (bob), faróis e rastro de velocidade, cada uma com o nome de um motorista no baú
    (`MOTORISTAS`: Nelson, João, Diego e Manoel, os 4 com mais viagens na planilha); todas
    na mesma duração (espaçamento constante) e com pulso (`.km-pulse`) na
    saída/chegada. Mostra tantas carretas quanto a média diária (1–4) por
    faixa, a de cima indo e a de baixo voltando (`.km-run`, desligável pelo botão Animações).
  - *Aba Destinos*: mapa do Brasil por UF (SVG de `@svg-maps/brazil`, CC BY
    4.0, embutido no `dashboard.html`) com métrica alternável (pedidos /
    volume / prazo mediano B2B), detalhe da UF clicada (transportadoras e
    municípios), ranking por UF, por região e top municípios. O filtro de
    canal do topo vale aqui; prazo e transportadoras só existem no B2B.
- **Índice de eficiência**: só `indice_armazenagem` (`src/eficiencia.py`)
  foi portado (`server/kpis/eficiencia.ts`) — é o único consumido pelo
  dashboard. `indice_expedicao` e `indice_produtividade` não têm
  equivalente aqui por não serem usados por nenhuma página.
- `analysis.py` (gargalos, alertas, hipóteses de atraso) não tem
  equivalente — o dashboard original também não consome esses dados.
- **Data de corte do histórico** (migration 029, chave
  `data_inicio_historico` em `configuracoes`, padrão **01/09/2026**):
  registros datados **antes** dela são ignorados. Depois de cada envio
  (planilha ou manual), `aplicarCorte(conn, kind)` (`ingest/corte.ts`) apaga
  das tabelas daquele tipo o que ficou antes da data — a resposta do upload
  traz `ignoradas` e a tela avisa. Em Administração › **Configurações**, o
  admin altera a data (vazia = sem corte) e **Salvar e aplicar** remove na
  hora o que já estava gravado (`PUT /api/config/data-inicio`, com
  confirmação). Colunas usadas: `ped_emissao` (pedidos), `data_geracao`
  (itens), `data_valor` (movimentação), `data` (recebimento, resumo, avarias,
  inventário, condições), `data_conferencia` (devolução), `data_recebimento`
  (terceiros); itens/produtos do recebimento seguem as NFs que sobram.
  Estoque atual (Armazenagem, Marketing, ARM40) e registros sem data não são
  afetados. O dashboard mostra o selo "Dados a partir de …" no topo.
- **Uploads cumulativos** (migration 028): Pedidos, Itens de separação,
  Recebimento (itens e resumo), Devolução, Avarias, Terceiros e, como já era,
  Movimentação, Inventário e Condições Ambientais **somam ao histórico** —
  o envio atualiza o que reaparece, acrescenta o novo e **nunca apaga o que
  não veio no arquivo**. A unidade de substituição (`mergeByKey` /
  `mergeByDays` em `ingest/dbInsert.ts`):
  - **Pedidos**: nº do pedido. **Itens**: Ord. Separac + ITEM (um envio com
    só parte de uma OS não apaga os outros itens; mas o envio deve trazer
    **todos os apontamentos** de um item que reenviar — o mesmo item pode ter
    mais de uma linha, uma por apontamento). Linhas antigas sem OS gravada
    saem, dentro do período de geração do envio, na primeira carga nova.
  - **Recebimento**: NF de transferência (carreta, produtos por NF —
    `recebimento_produtos` agora guarda a NF e o ranking soma por código — e
    caixas); **Resumo**: NF. O ranking antigo (agregado, sem NF) é descartado
    na primeira carga nova.
  - **Devolução**: documento CD/ANO + NF/NFD. **Terceiros**: empresa + NF.
  - **Avarias** (sem nº de documento): os **dias** presentes no arquivo são
    substituídos — só esses dias, não a faixa min–max, para uma data errada
    (ex.: 2027) não apagar o intervalo.
  - Continuam **foto completa** (substituem tudo): Armazenagem (capacidade e
    estoque), Estoque Marketing, ARM40 unidades.
  O preenchimento manual segue a mesma regra (não apaga mais o canal inteiro).

## Inventário — Contagem por posição de baixa (Controles > Contagem)

Fichas de inventário montadas do estoque atual, no layout da ficha em Excel do
time (`server/kpis/inventarioContagem.ts`, rotas em `server/routes/inventario.ts`,
tela `renderInventarioContagem` em `server/views/dashboard.html`, migration
`035_inventario_contagem.sql`, `036_inventario_conferente.sql`).

- **Contagem** = as posições de baixa escolhidas **avulsas** (até 100; a ficha
  sai na ordem natural A01 < A02 < … < A10 < B01). Na tela: busca (letra +
  dígitos = início da posição, ex. "D" = corredor D, "A0" = A01–A09; o resto
  procura em código e produto), marcar uma a uma, **Marcar os filtrados** e
  **Sortear N** (troca a seleção por N posições sorteadas entre as da lista,
  respeitando a busca). `POST /contagens` recebe `{posicoes: [...], data}`
  (aceita `{de, ate}` por compatibilidade). Título: "Inventário A01–A05" se
  forem seguidas, senão "Inventário A01, A07, B15 +9". Ao criar, grava o snapshot em `inventario_itens`: por posição, a linha
  **PICKING** (posição + `01`, ex. A0101), a linha **GRANEL** (o picking do
  B2C, contado à parte; migration `037_inventario_granel.sql` acrescentou a
  linha às contagens antigas) — as duas com sistema nulo, o relatório de
  estoque não traz esse saldo, o "X" da ficha — e uma linha **PALETE** por linha
  do `estoque` com aquela `posicao_baixa` (endereço = `alocado`, lote,
  validade, origem, sistema = quantidade — coluna **BIHANDS** na tela, na
  ficha e no relatório), em ordem de endereço. A
  divergência é sempre contra esse snapshot.
- **Conferente, Início e Término** (colunas da contagem): linha 2 da ficha
  (Conferente: B2:D2, Início: F2, Término: H2, células amarelas; hora no
  formato hh:mm) e campos no topo da contagem na tela, com a duração
  calculada (passa da meia-noite: +24h). Vão no "Salvar lançamentos"
  (`dados` no `PUT …/itens`) e são lidos na importação da ficha (o valor fica
  na célula depois do rótulo; aceita 08:30, 8h30, hora do Excel). A lista de
  contagens mostra o conferente e o horário.
- **Ficha em Excel** (`GET /api/inventario/contagens/:id/ficha.xlsx`, baixa como `ficha<id>.xlsx`, exceljs):
  mesmas colunas, cores, fórmulas (`SUM`, `IF(COUNT(...))`), formatação
  condicional da Dif., cabeçalho repetido na impressão, ajuste de largura da
  página e coluna I oculta com o id de cada linha (+ `INV#id` em I1).
  PICKING e GRANEL têm o tipo na coluna A e o endereço na B (granel: "picking
  B2C"); Lote e Validade (C:D) ficam mescladas em cinza com "—" — essas linhas
  só têm Contado e Obs. (na tela, idem).
- **Relatório em HTML** (`GET /api/inventario/contagens/:id/relatorio.html`,
  `server/export/inventarioHtml.ts`, baixa como `ficha<id>.html`): só da
  contagem **finalizada** (aberta = 409); botão "Baixar relatório (HTML)" na
  tela. Arquivo único, sem nada externo, abre sem login: título e número da
  ficha, conferente, início/término/duração, os indicadores da tela e a ficha
  inteira com sistema/contado/dif. (passar o mouse no contado mostra quem
  lançou), tema claro/escuro e versão de impressão. Sem filtros nem
  "posições com divergência" (picking e granel não têm saldo no sistema, a
  posição sempre diverge).
- **Lançamento**: na tela (`PUT /api/inventario/contagens/:id/itens`, qualquer
  usuário logado; Enter pula pra próxima linha; **colar uma coluna do Excel**
  (Ctrl+V com várias linhas) preenche as linhas de baixo de uma vez — uma linha
  da colagem por linha da tabela, a do produto conta e é pulada, como na ficha;
  se a coluna copiada começa no total do produto e foi colada no picking, recua
  uma linha (detecta pelo total = soma do grupo e pelos "X" da coluna BIHANDS
  caindo no picking/granel); vazio e "X" não mexem, inválido é avisado; só
  com o filtro "Todas as linhas" (`ivcColar`); **coluna BIHANDS**: o botão
  "BIHANDS ⧉" do cabeçalho copia a coluna inteira e arrastar a partir de uma
  célula dela seleciona só essa coluna (Ctrl+C copia um valor por linha, para
  colar no Contado ou no Excel);
  "Salvar lançamentos" envia só o que mudou; a tabela, redesenhada a cada
  campo, não usa a animação de entrada do painel) ou pela ficha preenchida (`POST …/ficha`, multipart `file`): casa
  as linhas pelo id da coluna I ou, sem ele, por posição + tipo
  (PICKING/GRANEL na coluna A, ou na B nas fichas antigas e na do time) ou
  posição + endereço + lote (palete);
  contado em branco não apaga; ficha de outra contagem é recusada.
- **Contas**: palete dif = contado − sistema; produto: sistema = soma dos
  paletes, contado = picking + granel + paletes, dif = contado − sistema — no
  resumo e na tela só para posição **completa** (picking, granel e todos os
  paletes lançados); acuracidade = paletes contados sem divergência ÷
  contados. Na ficha em Excel o GRANEL é célula de digitar (nas fichas antigas
  era fórmula = soma dos paletes; a importação ignora esse valor).
- **Permissões**: criar, finalizar/reabrir e excluir contagens = admin
  (`POST /contagens`, `POST /contagens/:id/status`, `DELETE`); ver e lançar =
  qualquer usuário logado. Finalizada = só leitura. A aba não entra no HTML
  exportado (`ABAS_SO_AO_VIVO`).

## Inventário — Dashboard geral das contagens (Controles > Dashboard geral das contagens)

Visão de todas as fichas da aba Contagem juntas (qualquer usuário logado). O
servidor manda as fichas **em forma bruta**
(`server/kpis/inventarioDashboard.ts::dadosDashboardContagens`, rota
`GET /api/inventario/dashboard`: cabeçalhos, itens em formato colunar,
descrição por produto e rótulos dos conferentes) e **as contas ficam num
lugar só, na tela** (`ivdCalcular` em `server/views/dashboard.html`; o Resumo
Mensal repete as mesmas regras no servidor, em `server/kpis/resumoContagens.ts`)
— o mesmo cálculo ao vivo e no **HTML exportado**, onde as fichas vão embutidas
(`INV_DASH`) e os filtros funcionam offline. Ao vivo recarrega as fichas ao
entrar na aba; os filtros recalculam na página, sem buscar de novo. A aba
Contagem, de lançamento, continua só ao vivo; por isso, **no arquivo
exportado clicar numa contagem abre a ficha ali mesmo, só leitura**
(`ivdFicha`, montada das fichas embutidas -- inclusive a obs. de cada linha):
o mesmo conteúdo do relatório HTML da ficha (conferente e horários, os
indicadores da aba Contagem e as linhas com BIHANDS, contado e dif.), com
"← Dashboard" (ou Esc) para voltar ao ponto onde estava. **Exportado só com
esta aba**, o arquivo vira uma página própria: sem o cabeçalho do painel
(título, logo, selos, aba Controles), começando direto no dashboard.

- **Filtros**: período pela data da contagem (sem data: o dia em que a ficha
  foi criada) e status (todas / finalizadas / abertas).
- **Indicadores**: contagens (finalizadas/abertas), paletes contados ÷ paletes
  das fichas (+ nº de produtos), acuracidade (paletes sem divergência ÷
  contados), paletes com divergência (falta e sobra em un.), unidades contadas
  (paletes + picking + granel), diferença nos paletes (contado − BIHANDS só dos
  paletes contados — picking e granel não têm saldo no BIHANDS, então nunca
  entram na diferença), posições completas e conferentes (tempo total e médio
  por ficha = término − início).
- **Gráficos**: paletes contados por dia (sem divergência em neutro
  `--ivd-ok`, com divergência em `--critical`; par validado para
  daltonismo, com tela cheia e tabela) e acuracidade por corredor (letra da
  posição de baixa).
- **Tabelas**: conferentes (pelo conferente da ficha: fichas, posições,
  paletes, divergentes, acuracidade, unidades, dif., tempo, paletes/hora),
  paletes com divergência (maiores |dif.| primeiro, até 200), produtos
  contados (busca; maior |dif.| primeiro; picking e granel à parte) e
  contagens (clique abre a ficha na aba Contagem; no exportado, a ficha só
  leitura).

## Contagem guiada por rua (Controles > Contagem guiada)

O conferente escolhe a **rua** e o app mostra **um endereço por vez**, em ordem de módulo e nível, separado em **lado ímpar e lado par**, com código, lote, posição de baixa e quantidade do estoque atual (origem GLP). Toca em **✓ Bate** (verde) ou **✗ Divergência** (vermelho, digita a quantidade encontrada); há **← Anterior** e **Pular →**, a lista **Contados** (com busca e "Abrir") e o botão **Baixar Excel** (planilha da rua com situação, contado e diferença; usa a biblioteca SheetJS por CDN). Arquivo `server/views/contagemGuiada.html` (aberto num iframe, só ao vivo), rotas `server/routes/contagemGuiada.ts` em `/api/contagem-guiada` (`GET /ruas`, `GET /rua/:rua`, `PUT /rua/:rua/resultados`, `DELETE /rua/:rua/resultados` só admin), lógica em `server/kpis/contagemGuiada.ts`, tabela `contagem_guiada` (migration 039).

- **Compartilhado:** o resultado de cada palete fica no servidor (chave `endereço|código|lote`, estável entre envios do estoque) e a tela se atualiza sozinha a cada 30 s, então dois conferentes podem contar os lados ímpar e par da mesma rua. Cada toque também é guardado no aparelho e reenviado se a conexão cair.
- **Conferente:** vem do usuário logado e pode ser trocado no topo; o nome é padronizado (`padronizarNome`).
- **Dashboard geral das contagens:** ganhou o cartão **Contagem guiada por rua** (`resumoGuiada` em `server/kpis/contagemGuiada.ts`, campo `guiada` de `GET /api/inventario/dashboard`, vai também no HTML exportado): por rua (paletes, contados, bateram, divergentes, acuracidade, falta e sobra em unidades), por conferente e os paletes com maior divergência. Compara o contado com a quantidade do estoque atual e só conta paletes que ainda existem nele; não segue o filtro de período.
- **Zerar a rua** (botão em Contados) é só de administrador. Mudar o estoque (novo envio de Armazenagem — Estoque atual) não apaga o que já foi contado: paletes que continuam com o mesmo endereço, código e lote mantêm o resultado.

## Nomes de operadores e conferentes

Operadores e conferentes aparecem **sempre pelo primeiro nome** ("Wesley",
"Rafael", "Sergio"...) em todo o sistema (`server/nomes.ts`): tira o login
`integral.` e o domínio do e-mail, separa o nome das iniciais grudadas do login
do WMS (`integral.gabrielrs` → "Gabriel", pela lista de nomes comuns; nome fora
da lista fica o login inteiro) e, quando duas pessoas da mesma lista têm o
mesmo primeiro nome, desempata com a inicial do sobrenome ("Gabriel N." /
"Gabriel R.", "Rafael L."). O servidor manda o mapa nome cru → rótulo em
`DATA.nomes` (painel) e `nomes` no ritmo-bundle (`mapaNomesOperadores`); as
telas usam `nomeOp()`. O Resumo, a Telemetria, o dashboard das contagens e o
relatório HTML da contagem já recebem os rótulos prontos.

**Mesma pessoa, outra caixa = um nome só.** Antes de agrupar, todo nome de
conferente/operador passa por `padronizarNome()` (`server/nomes.ts`):
"johnata", "JOHNATA" e " Johnata " viram "Johnata" (1ª letra de cada palavra
maiúscula, espaços normalizados); variações só de acento caem na primeira
forma vista (`chaveNome` = sem caixa, acento e espaços extras). Aplicado nos
cubos (`cube.ts`: conferentes, conferentes por dia, movimentação,
indicadores de conferentes), nos rankings de Expedição, Movimentação e
Recebimento Terceiros, no Inventário Cíclico, nas fichas de contagem
(`dadosDashboardContagens`, que alimenta o dashboard das contagens e o
Resumo) e no mapa `DATA.nomes` (`mapaNomesOperadores`, chaves já
padronizadas). A ficha de contagem grava o conferente padronizado.
`rotulosNomes` também trata variações de caixa/acento como a mesma pessoa
(mesmo rótulo, sem desempate). Antes, o MySQL (collation `_ci`) juntava as
variações num `GROUP BY` mas devolvia qualquer uma delas, e o painel
separava "johnata" e "Johnata" em duas linhas. No dashboard das contagens a
tela também agrupa por `padNome()` (espelho de `padronizarNome` em
`dashboard.html`), então junta os nomes mesmo com dado antigo. A tabela de
Conferentes desse dashboard (e a do Resumo) não tem mais a linha "Sem
conferente": ficha sem conferente preenchido segue nos totais e na lista de
fichas, só não vira linha na tabela.

> Em produção, `server/views/*.html` é copiado para `dist-server/` no
> `npm run build`: mudança nas telas ou no servidor só aparece depois de
> `npm run build` + reiniciar o processo (ou o script `deploy`).

## Busca na aba Movimentação

No topo da aba Movimentação há uma busca no mesmo estilo da busca do estoque
da Armazenagem (`server/kpis/buscarMovimentacao.ts::buscarMovimentacoes`,
rota `GET /api/dashboard/buscar-movimentacao?q=…&de=&ate=&usuario=&tipo=`).
Acha por:

- **código** ou **descrição** do produto (qualquer parte) — traz todas as
  movimentações do produto;
- **endereço** — início da locação (ex. "G2901", "G29", "CHAO"): traz só as
  movimentações naquele endereço;
- **posição de baixa** — início de `estoque.posicao_baixa` (ex. "C13"): traz
  as movimentações dos produtos que baixam ali (esses produtos vêm primeiro).

Respeita o **filtro da aba** (período De/Até, Usuário e Tipo): trocar o
filtro roda a busca de novo com o mesmo termo. Mostra um bloco por produto
(código · descrição, total de movimentações e unidades, chips por tipo —
Entrada, Saída, Transf. entrada, Transf. saída — e a posição de baixa) com
a lista Data · Tipo · Endereço · Qtd. · Usuário · Área, mais recentes
primeiro; o endereço que casou com a busca fica destacado. Até 100 produtos e
3.000 linhas por busca (a contagem por tipo é sempre completa). Não funciona
no HTML exportado (precisa do banco).

## Mapa do Galpão e Mapa das Prateleiras

Duas maquetes visuais clicáveis, sem biblioteca de gráficos (SVG/CSS puro,
mesmo padrão hand-rolled do resto do dashboard), que mostram literalmente
onde cada produto está guardado — não só quanto tem em estoque.

**Indicadores do topo** (aba Armazenagem), na mesma ordem da planilha de
armazenagem: Capacidade total, Inoperantes (Picking/Túnel), Cap. operacional
(total − inoperantes), Ocupadas, Livres e Taxa de ocupação (ocupadas ÷ cap.
operacional) — `kpiArmazenagem()` em `server/kpis/armazenagem.ts`.

**Taxa de ocupação por corredor (cap. operacional)** (aba Armazenagem,
logo abaixo dos KPIs, `ocupacaoOrigemChart` em `server/views/dashboard.html`):
uma coluna por corredor, em ordem alfabética, com ocupadas ÷ capacidade
operacional e o % no topo — o mesmo gráfico da planilha de armazenagem —,
dividida pela **origem do palete** em cada posição ocupada: **GLP verde**,
**ARM40 amarelo** e **Bloqueados vermelho**. A origem vem do cruzamento
`capacidade.posicao` × `estoque.alocado` (`por_origem` em
`ocupacao_por_corredor`, `server/kpis/armazenagem.ts`); origem vazia e posição
ocupada na capacidade sem palete no relatório de estoque contam como GLP, então
a coluna sempre soma a taxa de ocupação. Visual: trilho claro atrás de cada
coluna = 100% da capacidade operacional (o vazio é o livre), colunas finas com
topo arredondado e 2px de respiro entre as faixas, linha tracejada da **média do
galpão**, % de cada corredor numa linha acima das colunas, legenda em chips com
o total de cada origem e de livres, e no hover/foco (teclado) a coluna em
destaque com o detalhe por origem. Cores em `--oc-glp/--oc-arm40/--oc-bloq`,
validadas para daltonismo e contraste — nos temas escuros (Future, Orbital,
Falcon) amarelo e vermelho usam um tom ajustado. Vai junto no HTML exportado
(está no `DATA`).

**Mapa do Galpão** (aba Armazenagem, logo abaixo do gráfico de ocupação):

- **Busca de produto** (acima do mapa, `server/kpis/buscarProduto.ts::buscarEstoque`,
  rota `/api/dashboard/buscar-estoque`): procura em **todo o estoque** --
  paletes do relatório de Posições Ocupadas (GLP, ARM40, Bloqueados),
  unidades avulsas em caixas do ARM40 (`arm40_unidades`) e Estoque
  Marketing -- e soma tudo. Acha por código ou descrição em qualquer base
  e também pelo local: prefixo do `alocado`/`posicao_baixa` (ex. "A0102",
  "E45"), prateleira do Marketing ou "caixa 22"/"cx 22" (ARM40 unidades);
  nesse caso traz todos os locais do produto encontrado. Mostra **um bloco
  por produto**: total geral (e paletes), um chip por área com o subtotal
  (GLP, ARM40, Bloqueados, ARM40 unidades, Marketing) e a lista
  Área · Endereço · Qtd. · Lote · Baixa, ordenada por área e, dentro dela,
  conforme o seletor **Ordenar endereços por**: **Lote (FIFO)** (padrão: lote
  em ordem alfabética, depois alocado) ou **Alocado** (endereço em ordem
  natural — G0302, G0303… — depois lote, pra percorrer o galpão na
  sequência). A coluna da ordem ganha "↓"; a escolha fica salva no navegador
  (`localStorage` `glp-be-ordem`) e a troca não refaz a busca. O cabeçalho da
  lista fica fixo ao rolar (tabela `border-collapse: separate` — com
  `collapse` a linha de trás vazava no celular). Endereço = Alocado do palete,
  "Caixa N" nas unidades do ARM40 ou a prateleira do Marketing. Os códigos
  são casados entre as bases sem espaços e em maiúsculas. A lista tem
  rolagem própria e cabe no celular.
- **Nível 1 — corredores** (`server/kpis/mapaArmazenagem.ts::listarCorredores`):
  um gráfico de colunas 3D **empilhadas**, uma coluna por corredor (A–P, Q,
  R, Z), altura proporcional à capacidade total daquele corredor e pintada
  por faixas proporcionais à quantidade de posições: ocupadas (vermelho,
  embaixo), inoperantes (cinza) e livres (verde, em cima), com legenda;
  em cima de cada coluna,
  a **% de ocupação** do corredor (ocupadas ÷ operacionais, sem as
  inoperantes — mesma conta do card Ocupadas). Clique abre o corredor.
- **Nível 2 — grade 3D do corredor** (`mapaDoCorredor` + `render3DCorredor()`
  em `dashboard.html`): visão isométrica em `<canvas>` 2D (mesma técnica de
  projeção/z-sorting do ARM3D, só que simplificada — sem lib gráfica), uma
  "torre" por vaga empilhando os níveis, coloridas por status
  (livre/ocupada/inoperante). Nas caixas ocupadas, a face de cima mostra a
  **Posição de baixa** do produto ali guardado (o código curto que a
  operação já usa no dia a dia, ex. "D01", "B22" — diferente do `posicao`/
  Código da Capacidade, usado só para o cruzamento interno). Ângulo da
  câmera fixo (giro livre virou ilegível em corredores com 30+ vagas — a
  fila inteira espremia numa faixa fina); em vez disso, arraste navega
  (pan) pelas vagas, a roda do mouse (ou os botões +/−/⟲) dá zoom, e
  passar o mouse numa caixa mostra uma dica com a posição completa antes
  de clicar. Os rótulos de posição de baixa somem sozinhos quando a caixa
  fica pequena demais na tela pra não virar uma sopa de texto. No chão de
  cada torre fica o número da vaga (ex. "A01", "A02"...), sempre visível,
  pra achar rápido em qual coluna está um palete.
- **Nível 3 — paletes** (clique numa posição ocupada): tabela com Palete,
  Lote, Produto, Descrição, Quantidade e Posição de baixa de cada palete
  guardado ali.

O cruzamento produto × posição é feito por `estoque.alocado`, que usa o
mesmo formato de código de `capacidade.posicao` (ex. "A0102"; no corredor
R, drive-in, o Código/Alocado tem um sufixo de profundidade A-D, ex.
"R3301A") — nunca por `posicao_baixa`, que tem outro formato e já é usada
em outro lugar (busca do Estoque de Marketing). A grade (Vaga/Nível) vem de
colunas próprias na Capacidade; se não existirem com o nome esperado, o
sistema recalcula a partir do Código (formato Corredor + 2 dígitos de vaga
+ 2 dígitos de nível) — nunca fica sem preencher por causa de uma variação
de nome de coluna entre exportações.

**Mapa das Prateleiras** (aba Estoque Marketing, logo abaixo dos KPIs):
mesma ideia, mas com 1 nível só (`server/kpis/mapaEstoqueMarketing.ts`).
Não existe aqui uma planilha de "layout" listando todas as posições
possíveis (só o `Endereço Prat.` de quem já tem estoque), então o mapa
mostra os endereços já ocupados como uma linha compacta e rolável de
colunas 3D, e um clique já lista direto os produtos guardados ali — sem
grade intermediária de vaga × nível.

As torres usam a mesma geometria do Mapa do Galpão, com **altura única e cor
única** (só há endereços com estoque, nada de livre/inoperante pra
empilhar) e vêm agrupadas por rua (letra do endereço), cada rua numa linha
rolável com o total de endereços e unidades. Endereços fora do padrão
(`PENDENTE`, `ZCHÃO`) e linhas ainda sem endereço (`(sem endereço)`, ex.:
recebido no GLP e aguardando alocação) ganham grupos próprios no fim; nesses
grupos a vaga da torre é mais larga e o nome quebra em até 2 linhas
(`ZCHÃO (PLT02)`), com o nome inteiro no tooltip, para um rótulo não
encavalar no outro.

A planilha oficial tem **duas abas de estoque** com o mesmo cabeçalho:
`Mk - Mkt` (antiga `ESTOQ`) e `MR` (vestuário/coqueteleiras, geralmente na
rua Y, com `N° do palete`, `N° Caixa` e `Observação`). As duas entram
(migration 026: `estoque_marketing.aba` = `Mkt`/`MR`, `palete`, `caixa`,
`observacao`) e a tabela do endereço mostra palete/caixa/observação quando
existem. O MR tem linhas sem endereço; elas contam no total e na busca de
produto como "(sem endereço)".

**Leitura das abas pelo cabeçalho, não pelo nome**
(`ingestEstoqueMarketing` + `loadSheetsByHeader` em `xlsxUtil.ts`): entra
toda aba cujo cabeçalho (nas 15 primeiras linhas) tem `Quantidade` e mais
`Código`, `Descrição` ou `Endereço` -- o `Catálogo` não tem Quantidade e o
`Listas` nada disso, então ficam de fora. **Coluna do código sem o título**
(caso real: na planilha de 16/10 a célula B1 da `Mk - Mkt` tinha virado um
link do SharePoint colado por cima de "Código", e as 979 linhas da Mkt eram
descartadas por "sem código"): `acharColunaCodigo` acha a coluna pelo
conteúdo -- a coluna antes de `Descrição` ou outra de título desconhecido
com 80%+ dos valores com cara de código (MK1537, MR5534, IM002, 6099587) --,
usa ela. O link no título da coluna B é o **formato atual da planilha
oficial** (a operação manteve assim): é lido sem aviso nenhum. Outro título
desconhecido ou em branco também é lido, só com uma observação na tela de
upload. Coluna de título em branco não some mais (vira "(coluna N)" nesse
modo de leitura). Os nomes das colunas são casados sem
depender da grafia (acento, `Endereço Prat`/`Endereço Prat.`/`Endereço`,
maiúsculas, acentos em NFD de arquivo salvo no Mac). `aba` = `MR` quando o
nome da aba tem "MR"; qualquer outra aba de estoque conta como `Mkt`. Antes
a aba principal só era achada com o nome `ESTOQ`/`Mk - Mkt` e a coluna
`Endereço Prat.` escritos exatamente assim: qualquer diferença (nome, ponto,
linha de título, ordem das abas) fazia cair na primeira aba com a coluna --
a MR --, que entrava como Mkt, e o estoque Mkt ficava de fora. Arquivo que
grava o índice das abas depois das planilhas (outro programa) também tinha
os nomes trocados por "Sheet2"...; agora o nome real vem do rels. A tela de
upload mostra **quantas linhas vieram de cada aba** ("Linhas por aba — Mk -
Mkt: 1.039 · MR: 357") -- o campo `detalhe` da resposta de
`POST /api/uploads/:kind`.

## ARM3D (mapa 3D do galpão)

Aba `digital_twin` (rótulo "ARM3D"), visual próprio (fundo escuro, estilo
"central de operações"), separada do resto do dashboard. Só o mapa 3D — sem
cartões de indicador ao redor. Motor 3D em `<canvas>` 2D puro (sem
three.js/WebGL) — projeção isométrica calculada à mão, com z-sorting manual
(`collectObjects()` monta a cena inteira a cada frame e ordena por
profundidade antes de desenhar).

- Backend: `server/kpis/digitalTwin.ts::buildDigitalTwinExtra()`, exposto em
  `GET /api/dashboard/digital-twin`. `DATA`/`CUBE` são os mesmos já
  carregados pelo `bootstrap()` de todas as outras abas (não duplica
  fetch); só o que é exclusivo desta aba (grade posição-a-posição de todos
  os corredores, endereços de marketing, RUA do Ritmo) é buscado à parte,
  lazily, quando a aba é aberta — reaproveitando `mapaDoCorredor`,
  `listarEnderecosMarketing`/`produtosDoEnderecoMarketing` e
  `buildRitmoBundle` (nenhuma query SQL nova).
- Frontend: todo o motor e o CSS ficam escopados sob `#tw3d-root` dentro de
  `renderDigitalTwin()`, em `dashboard.html`, pra não vazar estilo/nome de
  variável pras outras abas. O `<canvas>` usa `ResizeObserver` (não
  `window.resize`), então funciona certo mesmo tendo sido renderizado
  enquanto a aba estava escondida (`display:none`) — o padrão do dashboard
  é renderizar todas as abas uma vez no load e só esconder/mostrar via CSS.
  O painel do mapa (`#p-twin`) precisa de `display:flex` **inline** — a
  regra global `section.panel{display:none}` (usada pra trocar de aba) tem
  mais especificidade que qualquer seletor escopado sob `#tw3d-root` que não
  seja um id direto, então sem o inline o canvas fica com 0×0.
- **O que é dado real**: ocupação/cor dos racks e corredores, endereços de
  marketing.
- **O que é ilustrativo**: o instante exato de cada manobra de doca e o
  trajeto exato de cada empilhadeira são simulados (a base não tem
  doca/GPS por carreta ou operador) — mas a quantidade de chegadas e a
  proporção de tipos de tarefa (entrada/saída/transferência) respeitam os
  números reais do dia. Isso fica indicado na própria tela.
- Não entra na Exportar HTML (seção acima): os dados de posição-a-posição
  são pesados demais pra embutir numa foto offline, e a simulação de
  docas/frota não faz sentido sem o replay dia a dia.
- **Filtro de período do replay**: campos De/Até + botão "Aplicar" no topo
  restringem quais dias entram no `DAYS`/`RD`/`MD`/... que alimentam o
  replay de docas/frota (`buildDayState()`, reconstrói tudo a partir do
  `CUBE` já carregado, sem nova chamada ao servidor). O filtro só roda ao
  clicar "Aplicar" (nunca sozinho enquanto o usuário digita); um intervalo
  inválido (De depois de Até) deixa os campos com borda vermelha e não
  aplica nada. `buildDayState()` também recalcula, a partir do
  `CUBE.devolucao`/`CUBE.avarias`/`CUBE.recebimento_terceiros` já
  carregados, os totais das zonas do mapa (`DEV_F`/`AVA_F`/`RT_F`)
  restritos ao período filtrado — os labels no mapa 3D (ex. "DEVOLUÇÃO
  N reg.") deixaram de mostrar sempre o período completo mesmo com filtro
  ativo, que era o bug original reportado. Não afeta os racks (não há
  histórico de ocupação por dia) nem o Estoque de Marketing (não tem data
  por registro, é sempre o estoque atual).

## Planta do Galpão (projeto de extensão)

**Planta 2D / Simulação 3D:** no topo da aba há dois botões. A **Simulação
3D** (`server/views/galpao3d.html`, servida em `/paginas/galpao-3d`, num
iframe criado só ao abrir) é o mesmo galpão em 3D com a montagem animada
(hoje, ocupação, extensão, E-COM) e **modo livre** (arrastar, zoom). O
cartão **"Ocupadas hoje" (Lado A e Lado B)** é editável: ao digitar, os
paletes do 3D são refeitos na hora e os cartões de paletes alocados e de
ocupação recalculam (% de cada lado, hoje e com o projeto); o último valor
fica guardado no navegador. Os valores de partida e a data estão em
`DATA_ATUALIZACAO` e `OCUP_A / OCUP_B` do arquivo (hoje 7.334 e 3.929,
23/10/2026). No HTML exportado o mesmo arquivo vai embutido (`GALPAO_3D`
em `window.__EXPORT_DATA__`, iframe `srcdoc`); por isso `injectExportData`
agora escapa `<` no JSON.

Sub-aba **Planta do Galpão** do grupo Armazenagem, logo depois do ARM3D
(`renderPlantaGalpao`/`desenharPlanta` em `server/views/dashboard.html`,
`#planta_galpao`). Só o mapa, em SVG: a planta vista de cima — fundo do
galpão em cima, docas 88→53 embaixo; **Lado A · Expedição** (Drive R, Q,
P…A, Z, Y), **E-COM** e **Lado B · Almoxarifado** (J…A, Drive M), com túnel,
colunas e salas (Marketing, Escritório, Recepção, Área de descanso,
Máquinas, Sala ADM, Qualidade 1/2, Limpeza). Em vermelho tracejado, o que
ainda vai ser montado: a extensão dos porta-paletes para o fundo (ruas O–Y no
A, J–B no B; 162 vagas por lado de rua) e as 6 linhas novas do E-COM (234
vagas por face, coluna em L1 e L5).

- **Ocupação de hoje** só no Lado A: cada corredor mostra o % (ocupadas ÷
  operantes, mesma conta do card Ocupadas) e fica mais escuro quanto mais
  cheio. Fonte: `GET /api/dashboard/mapa-armazenagem/corredores` (a mesma do
  Mapa do Galpão da aba Armazenagem — capacidade atual). Corredor da planta
  que não está na planilha de capacidade (hoje, o **Y** do recebimento) usa
  o número do projeto e fica sem %.
- Passe o mouse (ou toque) num corredor, rua ou linha para ver brutas,
  inoperantes, operantes e, no Lado A, ocupadas. Extensão, E-COM e Lado B
  usam os números do projeto, fixos no próprio HTML.
- Cores derivadas do tema (classe `.planta`: `--maroon` para o porta-palete
  atual, `--red` para o projeto, `--warning` para coluna), então repinta
  junto com Clean/Future/Orbital/IM/Falcon. Sem filtro de período (é uma
  foto atual, como o ARM3D).
- Entra na **exportação HTML**: com a aba marcada, o arquivo leva a ocupação
  por corredor (`MAPA_CORREDORES`), sem a grade posição-a-posição.

## Regra de ouro do projeto

- **O manual em PDF (`docs/Manual_Controle_Geral_GLP.pdf`, gerado por
  `docs/build_manual.py`) é atualizado e regerado junto com QUALQUER
  mudança de funcionamento** (nova coluna esperada numa planilha, novo
  cálculo, nova tela) — nunca fica defasado em relação ao código, e sempre
  vai no mesmo commit da mudança que documenta.
- **Nunca duplicar a lógica de ingestão.** Todo tipo de dado expõe uma
  função `ingestXFromRows` reutilizada tanto pelo upload de planilha
  (`.xlsx`/`.xlsm`) quanto pelo preenchimento manual e por `.csv`/`.json` —
  criar um novo tipo de dado sempre segue esse padrão (`ingest.ts` →
  `registry.ts` → rota em `routes/uploads.ts`).
- **Cada envio de planilha é testado localmente com dados reais** (MySQL
  local, upload via API, verificação visual com Playwright quando a
  mudança é de UI) antes de qualquer coisa ser considerada pronta — nunca
  "deve funcionar", sempre "testei e funcionou".
- **Toda mudança de schema é uma migration nova** (`server/db/migrations/
  0NN_*.sql`), nunca uma edição de migration já aplicada em produção.

## Segurança

- Senhas com `bcryptjs` (10 rounds).
- Sessão em cookie `httpOnly` + `sameSite=lax`, JWT assinado com
  `JWT_SECRET` (troque o valor padrão antes de ir para produção).
- Toda rota de API (exceto `/api/auth/login`) exige sessão válida; rotas de
  administração (`/api/users`, `/api/uploads`) exigem `role = admin`. O chat
  (`/api/chat`) exige sessão e só devolve mensagens do próprio usuário.
- `npm audit` está limpo, exceto duas vulnerabilidades de baixo risco real
  neste contexto: (1) `esbuild` no `vite dev` (só afeta o servidor de
  desenvolvimento local, não o build de produção) e (2) `uuid` usado
  internamente pelo `exceljs` para gerar IDs aleatórios sem entrada externa
  (o cenário do CVE exige um buffer controlado pelo atacante, que não é o
  caso aqui).
