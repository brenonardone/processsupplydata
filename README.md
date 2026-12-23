# Controle Geral

Painel de indicadores de armazém que roda inteiro no navegador: sem servidor e sem banco de dados. As planilhas são lidas no próprio aparelho e ficam salvas só naquele navegador.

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
│   ├── dados/              base local (memória e IndexedDB)
│   ├── ingest/             leitura das planilhas
│   ├── kpis/               cálculo dos indicadores e buscas
│   ├── exportar/           arquivos em Excel e HTML
│   └── telas/              telas em React (Resumo, Telemetria, Administração)
├── testes/conferir.ts      conferência dos indicadores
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
