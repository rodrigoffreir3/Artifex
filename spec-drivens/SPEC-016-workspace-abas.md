# SPEC-016 — Workspace com abas (Arena 2D, Arena 3D, Folha de Eventos, Editor)

> **Status**: ✅ CONCLUÍDA
> **Evidência**: Implementado em `components/workspace/TabBar.jsx`, `components/workspace/WorkspacePanel.jsx` e `components/MakerStudio.jsx`. Sistema com 5 abas operacionais (Bancada, Folha de Eventos, Monaco, Arena 2D, Arena 3D) com preservação de contexto DOM.
> **Prioridade**: P1
> **Branch**: `spec/016-workspace-abas`
> **Princípios em foco**: P-1, P-2, P-3, P-8

## Contexto

Hoje (`cc51ea4`) o layout é fixo e espremido:

- Arena 2D abre dividindo a bancada ao meio (`w-1/2`), encolhendo o React Flow.
- Folha de Eventos e Editor Python disputam um painel lateral de 450px
  (`w-112.5`) que também precisa caber o console.
- Não existe Arena 3D.
- Resultado: tudo pequeno, bancada nunca usa a tela toda.

Rodrigo pediu o modelo Construct 3: bancada é a tela base, cada ferramenta
(Arena 2D, Arena 3D, Folha de Eventos, Editor) abre em **aba** ocupando o
espaço inteiro do painel — não dividindo com a bancada. Único painel que
convive com a bancada é o **Terminal de output**.

Pop-out em janela nativa **não** entra nesta SPEC (ver D-009 da constituição
v3) — fica registrado como SPEC-017 no backlog.

## Não-objetivos

- Não implementar pop-out (`window.open`) — SPEC-017 futura.
- Não mudar a lógica interna de nenhuma ferramenta (Arena, EventSheet, Monaco)
  — só o container que as hospeda.
- Não adicionar biblioteca de layout/docking (P-6: Tailwind flexbox resolve
  isso sem dependência nova).
- Não tocar no comportamento do WebSocket, sandbox ou protocolo de sinais.

## Requisitos funcionais

### RF-1 — Layout base

```
┌─────────────────────────────────────────────────────────────┐
│ Toolbar (Simular, Salvar, Limpar, Comissionar...)             │
├───────────┬───────────────────────────────────────────────────┤
│           │  [Bancada] [Arena 2D] [Arena 3D] [Folha] [Editor] │
│  Sidebar  │                                                    │
│ (catálogo)│  ┌──────────────────────────────────────────────┐ │
│           │  │                                              │ │
│           │  │       conteúdo da aba ativa                  │ │
│           │  │       (100% largura/altura)                  │ │
│           │  │                                              │ │
│           │  └──────────────────────────────────────────────┘ │
├───────────┴───────────────────────────────────────────────────┤
│  Terminal de output (sempre visível, altura fixa ~30%)          │
└─────────────────────────────────────────────────────────────┘
```

A Bancada (React Flow) é a **primeira aba**, sempre presente, nunca fechável.
As demais abas abrem sob demanda.

### RF-2 — Abas disponíveis

| Aba | Ícone (lucide-react) | Conteúdo | Fechável |
|---|---|---|---|
| Bancada | `LayoutGrid` | React Flow (atual) | Não |
| Arena 2D | `Activity` | `PhysicsArena` (matter.js, atual) | Sim |
| Arena 3D | `Box` | Nova — three.js (SPEC-015) | Sim |
| Folha de Eventos | `Zap` | `EventSheet` (atual) | Sim |
| Editor | `Code2` | Monaco (atual) | Sim |

### RF-3 — Barra de abas estilo Construct 3

Faixa horizontal fina no topo do painel principal, abaixo da toolbar. Cada
botão tem ícone + label + (se fechável) `x` que aparece no hover. Aba ativa
tem destaque visual (borda inferior emerald, mesmo padrão já usado hoje em
`activeRightTab`).

### RF-4 — Estado de cada ferramenta persiste ao trocar de aba

Trocar de aba **não desmonta** o componente — só esconde via CSS, preservando
posição de câmera da Arena 3D, estado da Arena 2D, conteúdo do Editor e
regras da Folha de Eventos.

Fechar uma aba explicitamente **destrói** o componente (libera memória —
importante para Arena 3D com three.js).

Implementação: abas ficam montadas, controladas por
`className={activeTab === tab.id ? 'absolute inset-0' : 'hidden'}`.

### RF-5 — Botão de abrir aba nova

Botão `+` no fim da barra de abas abre dropdown com ferramentas ainda não
abertas. Clicar abre a aba e ativa.

### RF-6 — Terminal permanece fixo

Terminal de output continua na base do painel principal, altura fixa,
**abaixo** da área de abas, sempre visível independente da aba ativa.
Não é uma aba.

### RF-7 — Atalhos de teclado (opcional, baixo custo)

- `Ctrl+1` a `Ctrl+5`: alterna entre abas abertas na ordem em que aparecem.
- `Ctrl+W`: fecha a aba ativa (se fechável).

## Critérios de aceitação

### CA-1 — Bancada usa 100% do espaço quando é a única aba

```gherkin
Given nenhuma outra aba foi aberta
When o Estúdio carrega
Then a Bancada ocupa 100% da largura e altura do painel principal
And nenhuma Arena está visível
```

### CA-2 — Abrir Arena 2D não encolhe a Bancada permanentemente

```gherkin
Given Bancada é a aba ativa
When usuário clica "+" e seleciona "Arena 2D"
Then uma aba "Arena 2D" aparece na barra e fica ativa, ocupando 100%
And a Bancada continua montada em background com estado preservado

When usuário clica de volta na aba "Bancada"
Then a Bancada volta a ocupar 100%, com nodes/edges exatamente como estavam
```

### CA-3 — Fechar aba libera memória da Arena 3D

```gherkin
Given aba "Arena 3D" aberta e ativa
When usuário clica no "x" da aba
Then o componente Arena3D é desmontado (renderer.dispose(), scene limpa)
And a aba desaparece da barra
And a aba anterior (ou Bancada) fica ativa
```

### CA-4 — Terminal sempre visível

```gherkin
Given qualquer aba ativa
When simulação roda e gera logs
Then o Terminal na base do painel mostra os logs em tempo real
And o Terminal não é afetado por qual aba está ativa
```

### CA-5 — Estado da Folha de Eventos não se perde ao trocar de aba

```gherkin
Given aba "Folha de Eventos" com 3 regras criadas
When usuário troca para "Editor" e volta para "Folha de Eventos"
Then as 3 regras continuam lá, na mesma ordem
```

### CA-6 — Sem regressão de nenhuma feature existente (P-8)

```gherkin
Given todas as SPECs anteriores já implementadas
When workspace de abas é aplicado
Then simular, salvar, limpar, snap-to-grid, handles invisíveis,
  raycast do HC-SR04, painéis de sensores — tudo continua funcionando
```

## Plano técnico

### Novo estado no MakerStudio

```js
// Substitui showArena (boolean) e activeRightTab (events|code)
const [openTabs, setOpenTabs] = useState([
  { id: 'bancada', label: 'Bancada', icon: 'LayoutGrid', closable: false },
]);
const [activeTab, setActiveTab] = useState('bancada');

const TAB_CATALOG = {
  bancada:  { label: 'Bancada',          icon: 'LayoutGrid', closable: false },
  arena2d:  { label: 'Arena 2D',         icon: 'Activity',   closable: true },
  arena3d:  { label: 'Arena 3D',         icon: 'Box',        closable: true },
  events:   { label: 'Folha de Eventos', icon: 'Zap',        closable: true },
  code:     { label: 'Editor',           icon: 'Code2',      closable: true },
};

function openTab(id) {
  setOpenTabs(tabs => tabs.some(t => t.id === id) ? tabs : [...tabs, { id, ...TAB_CATALOG[id] }]);
  setActiveTab(id);
}

function closeTab(id) {
  setOpenTabs(tabs => tabs.filter(t => t.id !== id));
  if (activeTab === id) setActiveTab('bancada');
}
```

### Arquivos a criar

```
frontend/src/components/workspace/
  TabBar.jsx           # barra de abas + botão de adicionar
  TabButton.jsx         # botão individual de aba
  TabAddMenu.jsx         # dropdown de ferramentas disponíveis
  WorkspacePanel.jsx     # monta as abas e alterna visibilidade via CSS
```

### Arquivos a modificar

| Arquivo | Mudança |
|---|---|
| `frontend/src/App.jsx` | Remove `showArena`, `activeRightTab`; usa `WorkspacePanel` |
| `frontend/src/components/PhysicsArena.jsx` | Sem mudança de lógica — reencaixe no container novo |
| `EventSheet` (extraído em SPEC-003) | Sem mudança de lógica |

### WorkspacePanel — visibilidade sem desmontar

```jsx
function WorkspacePanel({ openTabs, activeTab, nodes, edges, ...rest }) {
  return (
    <div className="flex-1 relative overflow-hidden">
      {openTabs.map(tab => (
        <div key={tab.id} className={activeTab === tab.id ? 'absolute inset-0' : 'hidden'}>
          {tab.id === 'bancada' && <BancadaTab {...rest.bancadaProps} />}
          {tab.id === 'arena2d' && <PhysicsArena nodes={nodes} />}
          {tab.id === 'arena3d' && <Arena3D {...rest.arena3dProps} />}
          {tab.id === 'events' && <EventSheet events={rest.events} setEvents={rest.setEvents} />}
          {tab.id === 'code' && <Editor {...rest.monacoProps} />}
        </div>
      ))}
    </div>
  );
}
```

**Nota de performance (P-6)**: manter Bancada, Arena 2D, Folha e Editor
montados simultaneamente é aceitável — são leves. Arena 3D com three.js é
pesada, por isso RF-4 permite fechar explicitamente para liberar memória.
Proporcional ao custo real de cada ferramenta, não otimização prematura.

## Tasks

1. `refactor(frontend): cria components/workspace/ com TabBar e TabButton`
2. `feat(frontend): TabAddMenu com ferramentas disponíveis para abrir`
3. `refactor(frontend): App.jsx troca showArena/activeRightTab por openTabs/activeTab`
4. `feat(frontend): WorkspacePanel monta abas e alterna visibilidade via CSS`
5. `refactor(frontend): Bancada vira aba fixa, ocupa 100% quando sozinha`
6. `feat(frontend): fechar aba desmonta componente e libera memória`
7. `feat(frontend): atalhos Ctrl+1..5 e Ctrl+W (se sobrar tempo)`
8. `test(frontend): TabBar abre/fecha abas corretamente`
9. `test(frontend): estado da Folha de Eventos sobrevive à troca de aba`
10. `test(frontend): regressão — simular/salvar/limpar continuam funcionando`

## Validação

```bash
cd frontend && npm test && npm run lint && npm run build

# E2E manual
# 1. Abre o Estúdio — só a aba Bancada existe, ocupa tela toda
# 2. Monta circuito (Arduino + LED + HC-SR04)
# 3. Clica "+", abre "Arena 2D" — ocupa painel inteiro, Bancada some (mas viva)
# 4. Volta em "Bancada" — circuito intacto
# 5. Abre "Folha de Eventos", cria 2 regras
# 6. Abre "Editor" — vê o Python gerado
# 7. Volta para "Folha de Eventos" — as 2 regras continuam lá
# 8. Fecha aba "Arena 2D" — some, Bancada ou última aba ativa assume
# 9. Simula — Terminal na base mostra logs independente da aba ativa
```

## Definição de Pronto

- [ ] Bancada ocupa 100% do painel quando é a única aba
- [ ] Abrir ferramenta cria aba nova, não divide a tela
- [ ] Trocar de aba preserva estado (não desmonta, exceto ao fechar)
- [ ] Fechar aba desmonta e libera memória (crítico para Arena 3D)
- [ ] Terminal sempre visível, independente da aba ativa
- [ ] Nenhuma regressão das SPECs 001–007 (P-8)
- [ ] `npm test`, `npm run lint`, `npm run build` passam
- [ ] PR linkado a esta SPEC

## Riscos

- **R-1**: React Flow montado em `hidden` pode gerar warning de dimensão
  zero ao reativar. Mitigação: `reactFlowInstance.fitView()` no `onSelect`
  da aba Bancada se necessário.
- **R-2**: three.js com canvas em `display:none` pode perder o WebGL
  context em alguns browsers. Resolvido por design: Arena 3D desmonta ao
  fechar em vez de esconder (RF-4), não é gambiarra.
