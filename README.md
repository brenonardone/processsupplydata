# Controle Geral

Painel de indicadores de armazém que roda inteiro no navegador: sem servidor e sem banco de dados. As planilhas são lidas no próprio aparelho e ficam salvas naquele navegador. Se você quiser, a sincronização guarda os dados também num repositório seu do GitHub.

## Estrutura

```text
.
├── index.html              página inicial do app
├── telas.html              Resumo, Telemetria e Administração
├── public/paginas/
│   ├── dashboard.html      Controle Geral (28 abas)
│   ├── ritmo.html          Ritmo Operacional
│   ├── tesseract-3d.html   Tesseract 3D, posição a posição
│   ├── galpao-3d.html      simulação 3D da Planta do Galpão
│   ├── estoque-mkt-app.html  Marketing App
│   ├── contagem-guiada.html  contagem guiada por rua
│   ├── ponte.js            liga cada página ao app
│   └── three-r128.js       biblioteca 3D
├── src/
│   ├── main.ts             navegação, uploads e ajustes
│   ├── estilo.css          visual do app
│   ├── api.ts              consultas e gravações que as páginas usam
│   ├── trabalhador.ts      Web Worker: leitura e cálculos fora da tela
│   ├── motor.ts            une planilhas, base e painéis
│   ├── exemplo.ts          dados fictícios de demonstração
│   ├── nomes.ts            padronização de nomes
│   ├── dados/              base local (memória e IndexedDB) e cópias de segurança
│   ├── sincronia/          sincronização com o GitHub
│   ├── ingest/             leitura das planilhas
│   ├── kpis/               cálculo dos indicadores e buscas
│   ├── exportar/           arquivos em Excel e HTML
│   └── telas/              telas em React (Resumo, Telemetria, Administração)
├── testes/
│   ├── conferir.ts         conferência dos indicadores
│   └── sincronia.cjs       sincronização no navegador, com o GitHub simulado
├── vite.config.ts          configuração do build
├── vite.exportar.config.ts build do Resumo exportado
└── .github/workflows/
    ├── ci.yml              tipos, conferência e build
    └── publicar.yml        publicação manual no GitHub Pages
```

## Abas do Controle Geral

| Grupo | Abas |
|---|---|
| Recebimento | Recebimento, Terceiros |
| Armazenagem | Armazenagem, Estoque Marketing, Arm40, Movimentação, ARM3D, Planta do Galpão, Tesseract 3D, Marketing App |
| Devolução | Devolução, Cruzamento com pedidos, Avarias |
| Expedição | Expedição, Buscar pedido |
| Transportadoras | B2B, Destinos, Kms fábrica × CD |
| Clientes | Ficha do cliente, Serviço por cliente |
| Financeiro | Financeiro |
| Conferentes | Conferentes, Recebimento e Devolução |
| Controles | Inventário, Contagem, Dashboard das contagens, Contagem guiada, Condições ambientais |

## Comandos

Requer Node.js 20.

| Comando | O que faz |
|---|---|
| `npm ci` | instala as dependências |
| `npm run dev` | abre o app para desenvolvimento |
| `npm run typecheck` | confere os tipos |
| `npm run conferir` | confere os indicadores com dados fictícios |
| `npm run build` | gera o site em `dist/` |
| `npm run preview -- --port 4179` | abre o site gerado |
| `node testes/sincronia.cjs` | testa a sincronização no site aberto acima (precisa do Playwright instalado) |

## Sincronização com o GitHub

Opcional, em **Dados e ajustes › Sincronização**. Os dados vão para o arquivo `dados.json`, numa branch separada (padrão `dados`), para não se perderem ao limpar o navegador ou trocar de aparelho.

> **Atenção: em repositório público, qualquer pessoa vê os dados no github.com**, inclusive as versões antigas no histórico. Use um repositório **privado** só para os dados. O app avisa e pede confirmação antes de enviar para um repositório público.

**Para ligar:**

1. Crie um repositório privado com um arquivo README.
2. No GitHub, em Settings › Developer settings › Fine-grained tokens, crie um token com acesso só a esse repositório e a permissão **Contents: Read and write**.
3. No app, preencha repositório, branch e token, e toque em **Conectar**.

**Como funciona:**

- **Envio:** alguns segundos depois de cada alteração e ao sair do app. Sem internet, a alteração fica pendente e vai depois.
- **Busca:** ao abrir o app, ao voltar para ele e quando a internet volta.
- **Conflito:** se os dois lados mudaram, vale a versão alterada por último, inteira. As versões não são misturadas.
- **Cópias de segurança:** as últimas 8 versões substituídas ficam no aparelho, com botão Restaurar.
- **Token:** fica só no aparelho. Não entra no backup, nas cópias nem no arquivo enviado.
- **Branch principal:** o app se recusa a gravar nela e na `gh-pages`, que publicam o site.
- **Não sincroniza:** tema, animações, seu nome nas contagens (quando já preenchido no aparelho) e os dados de exemplo.
- **Tamanho:** cada envio grava o arquivo inteiro. O GitHub não aceita arquivos acima de 100 MB.
