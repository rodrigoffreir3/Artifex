# SPEC-013 — Decomposição do App.jsx monolítico

> **Status**: ✅ CONCLUÍDA
> **Evidência**: O `App.jsx` monolítico foi inteiramente decomposto em componentes limpos e especializados sob `components/` (`MakerStudio`, `Toolbar`, `Sidebar`, `Terminal`, `EventSheet`, `MakerNode`, `PhysicsArena`, `Arena3D`, `workspace/TabBar`, `workspace/WorkspacePanel`).
> **Prioridade**: P2
> **Branch**: `spec/013-decomposicao-app`
> **Princípios em foco**: P-1, P-2, P-3, P-8

## Contexto

`App.jsx` tem 1536 linhas (verificado em `cc51ea4`). Viola P-3 (uma
responsabilidade por arquivo, arquivo >400 linhas exige justificativa —
esta claramente não tem). Contém `HardwareRenderer`, `MakerNode`,
`EventSheet`, `transpileEventsToPython`, `MakerStudio` inteiro, tudo junto.

**Recomendação de sequência**: executar esta SPEC **junto** com SPEC-016
(workspace de abas), já que as duas mexem na mesma área do App.jsx. Fazer
separado dobra o risco de merge conflict e retrabalho.

## Não-objetivos

- Não muda nenhum comportamento visível (P-8: refatoração pura).
- Não troca de estado global — Zustand permanece como está.
- Não migra para TypeScript.

## Estrutura alvo

```
frontend/src/
  App.jsx                          # < 120 linhas: auth + render do studio
  components/
    AuthModal.jsx                  # já existe
    PhysicsArena.jsx               # já existe
    Arena3D.jsx                    # SPEC-015
    LDRPanel.jsx, DHT11Panel.jsx, PIRPanel.jsx  # SPEC-002
    EventSheet.jsx                 # SPEC-003
    MakerNode.jsx                  # extraído aqui
    HardwareRenderer.jsx           # extraído aqui
    Sidebar.jsx                    # extraído aqui
    Toolbar.jsx                    # extraído aqui
    Terminal.jsx                   # extraído aqui
    MakerStudio.jsx                # orquestrador principal
    workspace/                     # SPEC-016
  utils/
    eventCodegen.js                # SPEC-003
    validation.js, physicsUtils.js, footprintCollision.js, drillTemplateExport.js
  config/pinDefaults.js
  hooks/useWebSocket.js, usePyodide.js
  store/useMakerStore.js
  workers/pyodide.worker.js        # SPEC-012
```

## Mapeamento de extração

| Componente | Linhas aprox. em App.jsx | Arquivo alvo |
|---|---|---|
| `HardwareRenderer` | ~100 | `components/HardwareRenderer.jsx` |
| `MakerNode` | ~300 | `components/MakerNode.jsx` |
| `EventSheet` + `transpileEventsToPython` | ~280 | já cobertos por SPEC-003 |
| `Sidebar` (catálogo) | ~150 | `components/Sidebar.jsx` |
| `Toolbar` | ~80 | `components/Toolbar.jsx` |
| `Terminal` | ~60 | `components/Terminal.jsx` |
| `MakerStudio` (resto) | ~500 | `components/MakerStudio.jsx` |

## Requisitos

### RF-1 — Zero regressão funcional (P-8)

Todos os critérios de aceitação das SPECs 001–007 continuam passando.
Todos os testes existentes continuam verdes.

### RF-2 — Prop drilling mínimo (P-3)

Componentes filhos recebem só o que precisam. Estado global via
`useMakerStore` direto — não repassar como prop através de 3 níveis.

### RF-3 — Colocação de estado

| Estado | Onde mora |
|---|---|
| `nodes`, `edges` | React Flow |
| `socket`, `motors`, `activeProjectId` | `useMakerStore` |
| `events`, `code`, `openTabs`, `activeTab` | `MakerStudio` via useState |
| `token`, `username` | `App.jsx` via useState (só auth) |

### RF-4 — App.jsx final

```jsx
import AuthModal from './components/AuthModal';
import MakerStudio from './components/MakerStudio';

export default function App() {
    const [token, setToken] = useState(null);
    const [username, setUsername] = useState('');

    if (!token) {
        return <AuthModal onSuccess={(t, u) => { setToken(t); setUsername(u); }} />;
    }
    return <MakerStudio token={token} username={username} onLogout={() => setToken(null)} />;
}
```

### RF-5 — MakerNode não usa closures de App.jsx

`MakerNode` chama `useMakerStore` diretamente para `sendAnalogSignal` /
`sendDigitalSignal`, não recebe via prop drilling.

## Critérios de aceitação

### CA-1 — App.jsx com menos de 120 linhas

```gherkin
When wc -l frontend/src/App.jsx
Then resultado é menor que 120
```

### CA-2 — Nenhum teste quebra (P-5, P-8)

```gherkin
Given todos os arquivos extraídos
When npm test
Then todos os testes passam, incluindo os pré-existentes
```

### CA-3 — Bundle size não explode

```gherkin
When npm run build
Then o bundle principal não aumenta mais de 5% em relação ao anterior
```

### CA-4 — Sem prop drilling desnecessário

```gherkin
Given MakerNode extraído
When precisa chamar sendAnalogSignal
Then chama useMakerStore diretamente, não recebe via prop de App.jsx
```

## Tasks

1. `refactor(frontend): extrai HardwareRenderer para components/HardwareRenderer.jsx`
2. `refactor(frontend): extrai MakerNode para components/MakerNode.jsx`
3. `refactor(frontend): extrai Sidebar para components/Sidebar.jsx`
4. `refactor(frontend): extrai Toolbar para components/Toolbar.jsx`
5. `refactor(frontend): extrai Terminal para components/Terminal.jsx`
6. `refactor(frontend): extrai MakerStudio para components/MakerStudio.jsx`
7. `refactor(frontend): App.jsx reduzido a auth + render (< 120 linhas)`
8. `test(frontend): roda suíte completa — sem regressão`
9. `chore(frontend): confirma bundle size dentro do limite`

## Validação

```bash
wc -l frontend/src/App.jsx     # deve ser < 120
cd frontend && npm test && npm run build && npm run lint
```

## Definição de Pronto

- [ ] App.jsx < 120 linhas
- [ ] Todos os componentes extraídos para arquivos próprios
- [ ] Nenhum teste quebrou (P-8)
- [ ] Bundle size dentro de ±5%
- [ ] Sem prop drilling de estado global
- [ ] `npm run lint` limpo
- [ ] PR linkado a esta SPEC

## Nota

Refatoração pura (P-8). Qualquer feature nova descoberta durante a extração
vira issue separada — não infla este PR (P-1).
