# Constituição do Maker Lab — v4

Documento **vinculante**. Toda decisão técnica responde primeiro a este texto.
Conflito entre SPEC e constituição: a SPEC é inválida e precisa ser reescrita.

Contexto de produto (mudou em v4): **plataforma de referência (physical AI / robótica educacional)**.
Uso real: projetar peças de robótica para impressão 3D (Bambu Lab A1), programar a eletrônica
(visual e textual), validar em simulação física e gráfica, e comissionar diretamente no hardware
físico (ESP32 / Raspberry Pi). Habilita demonstrações comerciais e licenciamento para cursos e escolas.
Fica registrado explicitamente na v4: a mudança de contexto de produto não implica, por si só,
mudança para multi-tenant (permanece fora de escopo até decisão futura explícita).
Preservam-se os 8 princípios de engenharia e as 12 decisões arquiteturais inalterados.

---

## Os 8 princípios (P-1 a P-8)

Estes princípios são citáveis em code review. "Viola P-4" é argumento suficiente
para rejeitar um PR.

### P-1 — Simplicidade de código

A solução mais simples que resolve o problema é a solução correta. Sem firulas,
sem abstração especulativa, sem "vai que um dia precisa".

- Função que faz uma coisa. Se precisa de "e" no nome, são duas funções.
- Sem camada de indireção sem consumidor real hoje.
- Sem padrão de projeto (Factory, Strategy, Observer) sem duas implementações
  concretas já existindo.
- Duplicar duas vezes é aceitável. Na terceira, abstrai.

### P-2 — Legibilidade de código

O código é lido muito mais vezes do que é escrito. Otimize para o leitor.

- Nome de variável diz o que é, não o tipo. `distanciaCm`, não `d` nem `strDist`.
- Função com mais de ~40 linhas é suspeita. Com mais de 80, quebra.
- Aninhamento máximo de 3 níveis. Mais que isso: early return ou extrai função.
- Comentário explica **por quê**, nunca **o quê**. Se precisa explicar o quê,
  o código está ruim.
- Sem abreviação críptica. `cfg` é aceito, `usrCircDtSvc` não.

### P-3 — Manutenibilidade de código

Mudar uma coisa não pode exigir tocar em sete arquivos.

- Uma responsabilidade por arquivo. Um arquivo > 400 linhas precisa de justificativa.
- Constantes centralizadas (`config/`), nunca espalhadas como número mágico.
- Contrato entre camadas explícito e documentado.
- Sem estado global além de `useMakerStore` (frontend) e do banco (backend).
- Dependência nova exige justificativa escrita na SPEC.

### P-4 — Segurança zero trust

Nada é confiável por padrão. Nem o usuário (que é você), nem o próprio código.

- **Toda entrada é validada na borda**: WebSocket, HTTP, arquivo importado,
  variável de ambiente. Sem exceção por ser "uso pessoal".
- **Segredos nunca no código.** `os.environ["X"]` sem fallback. `KeyError` em
  dev é feature, não bug.
- **Código do usuário roda em sandbox sempre**, mesmo sendo o seu próprio.
  AST guard + isolamento de execução.
- **Nada de `localStorage` para token.** Memória ou httpOnly cookie.
- **Origem verificada**: `CheckOrigin` no WebSocket, CORS explícito no Flask.
- **Limites de recurso sempre**: timeout, memória, iterações, tamanho de payload.
- **Falha fecha** (fail closed): se a validação não conseguiu rodar, bloqueia.
  Nunca "não consegui verificar, então deixa passar".

### P-5 — Testes sempre

Toda implementação e toda correção vem com teste. Sem exceção.

- **Bug fix**: teste que reproduz o bug **antes** do fix. O teste falha, o fix
  faz passar. Sem isso, não há prova de que o bug foi corrigido.
- **Feature nova**: teste dos caminhos feliz, de borda e de erro.
- **Lógica pura** (codegen, parser, validador, cálculo): cobertura obrigatória.
- **UI**: smoke test de render + teste de interação crítica. Não perseguir 100%.
- Teste que não falha quando o código quebra é teste inútil — não conta.
- CI roda tudo. PR com CI vermelho não entra.

### P-6 — Complexidade justificada

Complexidade só entra se o simples não resolve ou é comprovadamente inadequado.

Antes de adicionar biblioteca, abstração ou serviço, responder por escrito na SPEC:

1. O que o simples não resolve? (com evidência, não intuição)
2. Qual o custo de manutenção do complexo?
3. O que acontece se não fizermos?

Sem as três respostas, a resposta é não. Mudança de stack exige ADR.

### P-7 — Bugs alertam, nunca silenciam

Erro engolido é bug que volta depois, pior e sem rastro.

- **Proibido**: `except: pass`, `catch {}`, `if err != nil { }` vazio,
  `.catch(() => {})`.
- Todo erro vira uma de três coisas: **corrigido**, **propagado** ou
  **logado + visível ao usuário**. Nunca a quarta opção (sumir).
- Erro de sandbox aparece no console do Estúdio, não só no stderr do servidor.
- Se um catch é legitimamente vazio (raro), comentário explica por quê.
- Estado impossível: `throw` / `panic` / `log.Fatal`. Não continue com estado inválido.
- Warning de lint é erro. Não desabilitar regra sem comentário justificando.

### P-8 — Não quebrar o que já funciona

O que está rodando bem é patrimônio. Refatorar sem motivo é destruir valor.

- Refatoração precisa de motivo: bug crítico, gargalo **medido**, ou bloqueio
  de feature. "Ficaria mais bonito" não é motivo.
- Toda SPEC tem critérios de não-regressão explícitos.
- Mudança de contrato entre camadas = breaking change = ADR + migração coordenada.
- Feature nova não pode degradar feature existente. Se degrada, não entra.

---

## Stack (fixa — mudança exige ADR)

| Camada | Tecnologia | Observação |
|---|---|---|
| Bancada visual | React 19 + React Flow 11 | fonte da verdade do circuito |
| Estado volátil | Zustand 5 | socket, motores, sinais instantâneos |
| Física 2D | matter.js 0.20 | Arena de comportamento do robô |
| Física/render 3D | three.js | **novo** — Arena 3D, validação de peça |
| Editor de código | Monaco 4.7 | |
| Build | Vite 7 | |
| Estilo | Tailwind CSS 4 | |
| Sandbox Python | Pyodide (WASM) | **alvo** — substitui Docker (SPEC-012) |
| Orquestrador | Go 1.22 + gorilla/websocket | reduzido após Pyodide; fica p/ Digital Twin |
| API | Flask 3 + SQLAlchemy 2 | persistência e catálogo |
| Banco | Supabase (Postgres 15 gerenciado) | **novo** — free tier |
| Auth | JWT + bcrypt | single-user; trava simples, não multi-tenant |

## Decisões arquiteturais (lei)

### D-001 — Separação de responsabilidades
- **Frontend**: bancada, arenas (2D e 3D), Folha de Eventos, execução Python (Pyodide).
- **Flask**: persistência, catálogo, auth. Não orquestra simulação.
- **Go**: hub WebSocket para Digital Twin (hardware físico). Nada mais após SPEC-012.

### D-002 — Protocolo Universal de Sinais
```
PIN_<pino>_D_<0|1>
PIN_<pino>_A_<float>
PIN_<pino>_PWM_<valor>_<duty>
```
Validado na borda (P-4). Construído sempre via store, nunca por string solta.

### D-003 — Sandbox em duas camadas, fail closed
AST guard valida **antes** da execução. Isolamento de execução (Pyodide/Docker)
é a segunda camada. Se o AST guard não conseguir rodar → **bloqueia** (P-4).

### D-004 — Fonte da verdade do circuito
React Flow (`nodes`/`edges`) → persistido em `projects.circuit_data`.
Zustand nunca duplica nodes/edges (P-3).

### D-005 — Contrato Python ↔ runtime é imutável
Adicionar função ao mock: compatível. Mudar assinatura existente: breaking (P-8).

### D-006 — Segredos via ambiente, sem fallback
```python
SECRET = os.environ["JWT_SECRET"]   # correto
SECRET = os.getenv("JWT_SECRET", "dev")  # PROIBIDO — viola P-4
```

### D-007 — Pinos centralizados
Nenhum número de pino fora de `frontend/src/config/pinDefaults.js` (P-3).
Lookup: `node.data.pin ?? PIN_DEFAULTS[nome]`.

### D-008 — Arenas 2D e 3D coexistem
- **Arena 2D** (matter.js): comportamento do robô — motores, colisão, raycast de sensor.
- **Arena 3D** (three.js): validação dimensional — chassi STL × footprint de componente.

Propósitos distintos. Não unificar (P-6: qual problema a unificação resolve?).

### D-009 — Workspace com abas (pop-out fica para SPEC futura)
Bancada é a tela base. Arena 2D, Arena 3D, Folha de Eventos e Editor abrem em
**abas** do workspace, ocupando a área inteira do painel — nada de painel
espremido dividindo espaço com a bancada. Único painel que compartilha tela
com a bancada: **Terminal de output**.

Pop-out para janela nativa (`window.open` + `createPortal`) é adiado
deliberadamente (P-6: complexidade real — sincronizar Tailwind, canvas e
estado entre janelas — sem consumidor confirmado ainda). Fica registrado
como SPEC-017 no backlog, não descartado.

### D-010 — Sem motor de CAD próprio
O Maker Lab **não modela** geometria 3D. Ele **valida** geometria importada (STL)
contra footprints de componentes e **exporta** templates de furação.
Modelagem acontece em Fusion/OnShape/Bambu Studio. (P-6 — construir kernel
geométrico não é complexidade justificada.)

### D-011 — Banco: Supabase Postgres
`DATABASE_URL` aponta para o pooler do Supabase (porta 6543, modo transaction).
Sem `DATABASE_URL` → SQLite local para dev offline.
Pooler em modo transaction **não suporta** prepared statements — usar
`NullPool` no SQLAlchemy.

### D-012 — Custo operacional zero é requisito
Frontend estático (Cloudflare Pages / Vercel) + Supabase free + Pyodide no browser.
Nenhum servidor de compute 24/7 no caminho crítico. Qualquer feature que exija
VPS paga precisa de justificativa (P-6).

## Fora de questão

- Blockly (substituído pela Folha de Eventos).
- Redis / Kafka / broker enquanto WebSocket direto resolve (P-6).
- Next.js / SSR — Vite é a stack.
- Motor de CAD próprio (D-010).
- `except: pass` em qualquer linguagem (P-7).
- Token em `localStorage` (P-4).
- Dependência sem justificativa escrita (P-6).

## ADR

Mudança na constituição ou em contrato entre camadas exige
`docs/adr/NNN-titulo.md`: contexto, decisão, consequências, status.
ADR é PR separado, aprovado **antes** da SPEC que depende dele.
