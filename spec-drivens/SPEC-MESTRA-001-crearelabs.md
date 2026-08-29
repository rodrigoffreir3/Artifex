# SPEC-MESTRA-001 — CreareLabs: sequenciamento até a plataforma de referência

**Natureza deste documento:** spec de sequenciamento, não spec técnica. Ela
define **ordem, prioridade, escopo de lançamento e critério de pronto** entre
as specs que faltam. Não substitui nenhuma spec técnica existente e não
reescreve nada do que já está implementado.

**Vinculação:** subordinada à `constitution.md` (v3). Conflito entre esta
spec e a constituição: a constituição vence. Os oito princípios (P-1 a P-8)
e as decisões arquiteturais (D-001 a D-012) continuam sendo lei.

**Pré-condição de execução:** o polimento em andamento fica onde está e vem
primeiro. Esta spec mestra só entra em execução depois que ele terminar.

---

## 1. Mudança de contexto que motiva este documento

A constituição v3 declara o projeto como **ferramenta pessoal, não SaaS
comercial**, com "comercialização só se alguém pedir". Essa premissa mudou.

**Nova premissa de produto:** CreareLabs é uma **plataforma de referência em
simulação de robótica para a era da IA física**, cobrindo o ciclo completo
em uma ferramenta só: escrever código, simular o código na peça, montar em
ambiente digital, simular física real, e comissionar no hardware físico em
instantes. O valor não está em nenhuma dessas etapas isoladamente, está em
**nenhum concorrente educacional cobrir o ciclo inteiro**.

**Base competitiva verificada:** o Tinkercad (Autodesk, líder consolidado do
nicho educacional) simula comportamento elétrico de circuito, com instrumento
virtual, e para aí. Não tem digital twin bidirecional. Não tem comissionamento
em hardware real. O aluno nunca sai do navegador.

**Consequência para a constituição:** a premissa "usuário único, uso pessoal"
está superada, mas a mudança para multi-tenant **não entra nesta spec**
(ver seção 7, Fora de escopo). O que muda agora é a intenção de completude
do ciclo, não a arquitetura de contas.

**Ação requerida antes de executar qualquer fase:** atualizar o "Contexto de
produto" da `constitution.md` para v4, refletindo a nova premissa. A
constituição é vinculante; deixá-la dizendo "ferramenta pessoal" enquanto se
implementa uma plataforma de referência cria contradição normativa que vai
travar decisão de code review lá na frente.

---

## 2. Estado real do projeto (auditado no código, não nos cabeçalhos)

Os cabeçalhos de status das specs individuais estão **desatualizados**.
Auditoria do código atual mostra o seguinte:

| Spec | Cabeçalho diz | Código diz | Situação real |
|---|---|---|---|
| SPEC-002 painéis de sensores | 🟡 PARCIAL | `LDRPanel`, `PIRPanel`, `DHT11Panel`, `SensorControlPanel` existem | **Implementada** |
| SPEC-003 Folha de Eventos | 🟡 PARCIAL | `EventSheet.jsx` existe | **Verificar cobertura de blocos** |
| SPEC-008 Supabase | 🔲 PENDENTE | `DATABASE_URL` lido com fallback SQLite em `simulation_gateway.py` | **Implementada** |
| SPEC-012 Pyodide | 🔲 PENDENTE | `frontend/src/workers/pyodide.worker.js` existe | **Implementada** |
| SPEC-013 decomposição do App | 🔲 PENDENTE | `App.jsx` com 42 linhas, componentes separados | **Implementada** |
| SPEC-015 Arena 3D | 🔲 PENDENTE | `Arena3D.jsx` existe | **Verificar cobertura de footprint** |
| SPEC-016 workspace com abas | 🔲 PENDENTE | `workspace/TabBar`, `TabButton`, `TabAddMenu`, `WorkspacePanel` | **Implementada** |
| SPEC-019 comissionamento | 🔴 P0 | auditada linha a linha, Fases 1 e 2 completas, 13 testes passando | **Implementada** |
| SPEC-021 fix de auditoria | 🔴 EXECUTAR AGORA | — | **Confirmar com o polimento em andamento** |

### RF-0 — Sincronizar os cabeçalhos de status antes de tudo

Primeira tarefa da execução, antes de qualquer código novo: percorrer cada
spec em `spec-drivens/` e corrigir o cabeçalho de status para refletir o
código real. Spec com status mentiroso é documentação que induz a erro, e
viola o espírito de P-7 (nada fica em silêncio, inclusive a verdade sobre o
que já foi feito).

**CA-0:** nenhum cabeçalho de spec afirma PENDENTE para funcionalidade que
já está no código, nem PARCIAL para o que está completo.

---

## 3. Lacunas reais que separam o projeto do lançamento

Descontado o que já está pronto, restam quatro frentes. Em ordem de
importância para a tese de produto:

### L-1 — Digital twin bidirecional (SPEC-018)
Hoje o comissionamento é **disparar e esquecer**: valida na simulação, manda
rodar no ESP32, acabou. O twin bidirecional é loop contínuo: sensor físico
alimenta a simulação, simulação reage, comando volta ao hardware, em tempo
real. **É o diferencial central da nova tese de produto** e a maior lacuna
técnica em aberto. Registrada no `BACKLOG.md` como esboço, sem spec fechada.

### L-2 — Fidelidade da física da Arena 2D
A tese promete "simulação de física real". A Arena 2D usa matter.js e cobre
comportamento de robô (motor, colisão, raycast de sensor). Precisa de uma
avaliação honesta: o que está simulado hoje é suficiente para sustentar a
promessa de "física real" no material de lançamento, ou a promessa precisa
ser calibrada para o que a ferramenta de fato entrega?

### L-3 — Completude de cobertura (SPEC-003 e SPEC-015)
Duas specs cujo código existe mas cuja cobertura precisa ser auditada contra
o texto original: quais blocos da Folha de Eventos faltam, e quais requisitos
de footprint da Arena 3D estão de fato implementados.

### L-4 — Prontidão de lançamento
Licença, README voltado a usuário (não a você), documentação de primeiros
passos, e um caminho de instalação que funcione para alguém sem contexto.

---

## 4. Sequenciamento — quatro fases

### Fase A — Verdade e fundação (pré-requisito de tudo)

| # | Tarefa | Estimativa |
|---|---|---|
| A1 | RF-0: sincronizar cabeçalhos de status de todas as specs | 1–2h |
| A2 | Atualizar `constitution.md` para v4 com a nova premissa de produto (seção 1) | 1–2h |
| A3 | Auditoria de cobertura da SPEC-003 (Folha de Eventos): listar blocos especificados × implementados | 2–3h |
| A4 | Auditoria de cobertura da SPEC-015 (Arena 3D): listar RFs especificados × implementados | 2–3h |
| A5 | Fechar as lacunas encontradas em A3 e A4, se houver | variável |

**Por que primeiro:** sem A1 e A2, toda decisão posterior é tomada sobre
informação errada. A3 e A4 evitam construir coisa nova sobre base que você
acha completa e não está.

**CA-A:** cabeçalhos verdadeiros, constituição coerente com a nova premissa,
e relatório escrito de cobertura das duas specs auditadas.

---

### Fase B — Digital twin bidirecional (o diferencial)

Esta fase é **um projeto dentro do projeto**. Não é "mais um item do
backlog", é a peça que sustenta a tese inteira de produto.

| # | Tarefa | Estimativa |
|---|---|---|
| B1 | Escrever a SPEC-018 fechada (nos moldes da SPEC-019: contrato, RFs, CAs, decisões resolvidas, nada em aberto) | 4–6h |
| B2 | Implementar o transporte bidirecional (hub WebSocket em Go, já previsto em D-001) | 12–20h |
| B3 | Implementar o firmware de ponte no ESP32 (loop de leitura de sensor e escrita de atuador) | 8–14h |
| B4 | Integrar com a Arena 2D: sensor físico alimenta a simulação | 8–12h |
| B5 | Testes de ponta a ponta, incluindo os modos de falha | 6–10h |

**Decisões que a SPEC-018 obrigatoriamente precisa fechar em B1** (registradas
aqui para não virarem decisão improvisada durante a implementação):

1. **Frequência de sincronização** — qual taxa de atualização o loop precisa
   sustentar para ser útil didaticamente, e o que acontece quando a rede não
   entrega essa taxa.
2. **Comportamento sob desconexão** — o que a simulação faz quando o hardware
   some no meio do loop. P-7 é lei: não pode congelar em silêncio nem fingir
   que o último valor lido ainda é válido. Precisa de estado visível de
   "hardware desconectado" na interface.
3. **Autoridade em caso de divergência** — quando o valor simulado e o valor
   físico discordam, qual dos dois é a verdade exibida ao usuário, e como a
   discordância aparece na tela.
4. **Limite de recurso** (P-4) — timeout, tamanho máximo de payload, taxa
   máxima de mensagem por segundo, e o que acontece ao estourar.
5. **Validação na borda** (P-4, D-002) — todo pacote vindo do hardware é
   entrada não confiável e passa pela mesma validação do Protocolo Universal
   de Sinais. Hardware físico não ganha exceção de confiança.
6. **Custo operacional** (D-012) — o hub Go no caminho crítico contradiz
   "nenhum servidor de compute 24/7"? Se o hub roda na máquina local do
   usuário (não em VPS), a decisão precisa estar escrita, não presumida.

**CA-B:** um sensor físico (HC-SR04) conectado ao ESP32 altera, em tempo
real, o comportamento do robô simulado na Arena 2D; desconectar o cabo faz a
interface mostrar estado de desconexão explícito em menos de 3 segundos, sem
travar a simulação.

---

### Fase C — Calibragem da promessa de física

| # | Tarefa | Estimativa |
|---|---|---|
| C1 | Documentar honestamente o que a física da Arena 2D simula hoje e o que não simula | 2–3h |
| C2 | Decidir, por escrito, até onde a fidelidade física precisa ir para servir ao propósito educacional | 1–2h |
| C3 | Implementar apenas o que C2 concluir que falta | variável |

**Alerta explícito de tensão entre requisitos (P-6):** "simples, intuitivo,
leve" e "física real de alta fidelidade" puxam em direções opostas. Física
detalhada (torque real, atrito, inércia, deformação) é cara de simular e cara
de manter rápida no navegador. Sem C2 respondido por escrito, essa frente
vira poço sem fundo: sempre vai faltar mais um detalhe físico para simular.

**Critério sugerido para C2, a ser confirmado pelo Rodrigo:** a física é boa
o suficiente quando o comportamento simulado prevê corretamente o
comportamento do robô físico nos casos que o aluno vai encontrar em aula
(motor movendo, sensor detectando obstáculo, robô colidindo). Fidelidade
além disso é P-6 sem justificativa.

**CA-C:** existe documento declarando o escopo da simulação física, e o
material de lançamento (seção D) não promete nada além dele.

---

### Fase D — Prontidão de lançamento

| # | Tarefa | Estimativa |
|---|---|---|
| D1 | Criar `LICENSE` (MPL 2.0) na raiz | 15min |
| D2 | Renomear de Maker Lab para CreareLabs na interface, README e documentação | 3–5h |
| D3 | README voltado a usuário novo: o que é, o que resolve, como instalar, primeiros 15 minutos | 4–6h |
| D4 | Verificação de instalação limpa: subir o projeto do zero em máquina sem contexto, seguindo só o README | 2–4h |
| D5 | Uma demo gravada do ciclo completo: código → simulação → física → comissionamento → twin | 3–5h |

**Sobre D1:** MPL 2.0 é adequada aqui, diferente do caso do Imunno System.
MPL 2.0 concede licença de patente (seção 3 da licença); no CreareLabs não há
patente a proteger, então a cláusula não gera conflito. Criar o arquivo é
obrigatório: repositório sem `LICENSE` não está "aberto", está com todos os
direitos reservados por omissão.

**Sobre D2:** renomeação é mudança de superfície ampla (interface, docs,
possivelmente nome de repositório). P-8 se aplica: renomear não pode quebrar
import, rota, ou nome de tabela. Se a renomeação atingir contrato entre
camadas ou schema de banco, vira breaking change e exige ADR.

**Sobre D5:** a demo é o artefato que comunica a tese inteira em dois
minutos. Ela é o que você mostra para escola, para investidor, e no
portfólio. Sem ela, o diferencial existe no código mas não existe para quem
olha de fora.

**CA-D:** alguém sem nenhum contexto do projeto instala, roda, e completa o
ciclo do código ao hardware seguindo apenas a documentação; a demo mostra
esse ciclo de ponta a ponta sem corte.

---

## 5. Estimativa consolidada

| Fase | Faixa |
|---|---|
| A — Verdade e fundação | 6–10h + lacunas de cobertura |
| B — Digital twin bidirecional | 38–62h |
| C — Calibragem da física | 3–5h + implementação eventual |
| D — Prontidão de lançamento | 12–20h |
| **Total** | **~60–100h**, sem contar lacunas de A5 e C3 |

**Leitura honesta desse número:** a Fase B sozinha é mais da metade do
esforço total. Se em algum momento o tempo apertar frente às outras frentes
da sua vida (robótica, ensino, Imunno), a decisão correta **não** é fazer a
Fase B pela metade. É lançar sem ela, com o comissionamento (que já funciona)
como diferencial, e tratar o twin como versão seguinte. Digital twin
bidirecional entregue pela metade é pior que comissionamento entregue
inteiro.

---

## 6. Regras de execução

1. **Uma fase por vez, na ordem A → B → C → D.** Fase B não começa antes de
   A estar completa, porque B depende de saber o que realmente existe.
2. **Cada fase é entregue testada** (P-5). Sem exceção, inclusive na Fase A,
   onde "testado" significa a auditoria escrita, não código novo.
3. **Nada fora do escopo desta spec entra sem pedido explícito.** SPEC-017
   (pop-out) e SPEC-020 (catálogo nichado) continuam no backlog, congeladas.
4. **Toda decisão não prevista aqui é levada ao Rodrigo, não decidida pelo
   agente executor.** Esta spec fecha sequenciamento e prioridade; ela não
   autoriza improviso técnico dentro das specs individuais.
5. **P-8 vale sobre tudo que já funciona.** Comissionamento, abas, Pyodide,
   Arena 3D e painéis de sensor estão em produção do seu uso real. Nenhuma
   fase pode degradá-los.

---

## 7. Fora de escopo (não implementar, mesmo que pareça natural)

- **Multi-tenant, contas de múltiplos usuários, cobrança.** A nova premissa
  de produto muda a ambição, não a arquitetura de contas. Isso é decisão de
  modelo de negócio ainda não tomada, e implementar antecipadamente viola
  P-6 (complexidade sem consumidor real hoje).
- SPEC-017 (pop-out em janela nativa).
- SPEC-020 (catálogo nichado).
- Export STEP/OBJ na Arena 3D (só STL, conforme D-010 e não-objetivo da
  SPEC-015).
- Biblioteca de footprints da comunidade.
- Motor de CAD próprio (D-010, lei).
- Qualquer feature que exija VPS paga no caminho crítico (D-012), salvo
  justificativa escrita aprovada.

---

## 8. O que esta spec não resolve

Registrado para não gerar expectativa errada. São decisões suas, não tarefas
do agente executor:

- Se e como comercializar (licença de uso, SaaS, open core).
- Estratégia de distribuição e de adoção por escolas.
- Se o CreareLabs vira ferramenta operacional do seu próprio cursinho de
  robótica antes de virar produto para terceiros.
- Prioridade do CreareLabs frente às outras frentes suas em andamento.
