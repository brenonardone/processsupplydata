# Controle Geral GLP

Painel de indicadores de armazém que roda inteiro no navegador: sem servidor e sem banco de dados. As planilhas são lidas no próprio aparelho e ficam salvas só naquele navegador.

## Estrutura

```text
.
├── index.html              página inicial do app
├── public/paginas/         painéis (Controle Geral, Ritmo Operacional e galpão 3D)
├── src/
│   ├── main.ts             telas e navegação
│   ├── estilo.css          visual do app
│   ├── trabalhador.ts      Web Worker: leitura e cálculos fora da tela
│   ├── motor.ts            une planilhas, base e painéis
│   ├── exemplo.ts          dados fictícios de demonstração
│   ├── nomes.ts            padronização de nomes
│   ├── dados/              base local (memória e IndexedDB)
│   ├── ingest/             leitura das planilhas
│   └── kpis/               cálculo dos indicadores
├── testes/conferir.ts      conferência dos indicadores
├── vite.config.ts          configuração do build
└── .github/workflows/
    ├── ci.yml              tipos, conferência e build
    └── publicar.yml        publicação manual no GitHub Pages
```

## Comandos

Requer Node.js 20.

| Comando | O que faz |
|---|---|
| `npm ci` | instala as dependências |
| `npm run dev` | abre o app para desenvolvimento |
| `npm run typecheck` | confere os tipos |
| `npm run conferir` | confere os indicadores com dados fictícios |
| `npm run build` | gera o site em `dist/` |
