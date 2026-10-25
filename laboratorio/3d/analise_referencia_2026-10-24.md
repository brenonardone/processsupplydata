# 12 · Especialista 3D: análise da referência e plano de evolução
24/10/2026

## 1. O que o print faz (e como)
| Técnica no print | Como se faz em Three.js | Nosso galpão hoje |
|---|---|---|
| Racks realistas: montante azul treliçado + longarina laranja | 3 geometrias (montante, diagonal, longarina) em `InstancedMesh`, material PBR (`MeshStandardMaterial`, metalness 0.6) | racks em linhas (`LineSegments`) |
| Caixas de papelão variadas sobre palete | 1 textura procedural em canvas (papelão + fita + etiqueta), cor e escala variando por instância; palete de madeira embaixo | 1 cubo por palete (`MeshLambert`) |
| Luz de galpão (luminárias, piso de concreto refletindo) | `RoomEnvironment` + PMREM (gerado no código, offline), tone mapping ACES, sRGB, painéis emissivos no teto, piso com textura de concreto e leve rugosidade | hemisférica + direcional, sem tone mapping |
| Sombras de contato / profundidade | sombra calculada 1 vez (`shadowMap.autoUpdate=false`) + "AO fake" (gradiente sob cada rack) | sem sombras |
| Brilho ciano nos montantes | faixa emissiva + bloom seletivo (UnrealBloom só na camada neon) | sem pós-processamento |
| HUD translúcido nos cantos (gauges, barras, tabela) | HTML/CSS por cima do canvas: `backdrop-filter: blur`, SVG para gauges | já temos glass e hover |
| Empilhadeiras e paletes no chão | modelo low-poly montado em código (sem GLB externo), rotas em `CatmullRomCurve3` | só no protótipo Orbital Twin |
| "Three.js + WebGPU" | `WebGPURenderer` com volta automática para WebGL2 | WebGL |

Leitura honesta: o print tem cara de render gerado por IA (textos ilegíveis, dados de enfeite). O nível visual é alcançável no navegador; o nosso diferencial é que cada palete é real (rua/vaga/nível do WMS, 7.207 paletes), com busca e hover. O print não tem isso.

## 2. Plano priorizado
| # | Fase | Entrega | Peso no arquivo | Impacto |
|---|---|---|---|---|
| 1 | Realismo base | racks treliçados PBR, caixas com textura, piso concreto, luminárias, tone mapping, sombra única | +~150 KB | altíssimo |
| 2 | Atmosfera Interestelar | bloom só no neon, névoa leve, faixas amarelas de piso, vidro nos cantos | +~40 KB | alto |
| 3 | HUD real | gauges (ocupação %, operantes, ocupadas), barras por rua, mini-tabela de ofensores; clicar filtra a cena | +~20 KB | alto |
| 4 | Vida | 2 a 4 empilhadeiras low-poly em rotas docas → rua; vídeo drone 30 s novo | +~30 KB | médio |
| 5 | WebGPU opcional | `WebGPURenderer` com volta para WebGL2; selo "WebGPU" só se ativo | +~0 (troca de build) | baixo hoje |

Performance (máquina corporativa): LOD (caixas detalhadas só perto da câmera, longe vira 1 bloco), pixel ratio máx. 1,5, sombra calculada uma vez, tudo instanciado (~30 a 60 mil instâncias, WebGL2 aguenta folgado). WebGPU não é necessário nesse volume e muitas máquinas corporativas ainda vêm com ele desligado; por isso fica como opção, não como base.

## 3. Ideia criativa: "a coluna é a barra"
O montante de cada rua ganha uma faixa de luz ciano que sobe até a % de ocupação daquela rua (objeto como gráfico, igual à carreta como barra). De longe, o galpão vira um gráfico de barras em 3D; de perto, continua sendo um galpão real. No timelapse do dia, as luminárias acendem onde houve movimentação.

## 4. Base usada (sem regerar)
laboratorio/dev/galpao_3d_real/ (template.html, posicoes_ladoA.json). Saída nova planejada: laboratorio/3d/galpao_3d_v2/galpao_3d_v2.html (o original fica intacto).
