# SPEC-015 — Arena 3D: validação de chassi impresso × footprint de componentes

> **Status**: ✅ CONCLUÍDA
> **Evidência**: Implementado em `components/Arena3D.jsx` (Three.js WebGL, STLLoader), `utils/footprintCollision.js` (`checkAABBCollision`, `isFullyContained`), `utils/drillTemplateExport.js` e validado em `tests/footprint.test.js`. RF-1 a RF-6 presentes e funcionais.
> **Prioridade**: P2
> **Branch**: `spec/015-arena-3d-footprint`
> **Princípios em foco**: P-1, P-6, D-010

## Contexto

Rodrigo vai projetar peças de robótica para impressão na Bambu Lab A1.
Modelagem acontece em ferramenta externa (Fusion 360, OnShape, Bambu Studio
— decisão dele, fora do escopo do Maker Lab, ver D-010: **o Maker Lab não
modela geometria, valida geometria**).

O problema real que essa SPEC resolve: hoje, ao desenhar um chassi, não há
como saber se o Arduino, o servo e o sensor cabem e encaixam sem imprimir
e testar fisicamente — ciclo caro (horas de impressão, material perdido).

A Arena 3D permite importar o STL do chassi e sobrepor os footprints
dimensionais reais dos componentes do catálogo, detectando colisão antes
de imprimir.

## Não-objetivos (D-010, P-6)

- **Não modela geometria.** Sem sketch, sem extrude, sem boolean operation
  criando peça nova. Isso é o trabalho do CAD externo.
- Não faz fatiamento (slicing) — isso é o Bambu Studio.
- Não simula resistência mecânica, tensão ou estresse do material.
- Não implementa import de formatos além de STL nesta primeira versão
  (STEP, OBJ ficam para SPEC futura, se houver necessidade real).

## Requisitos funcionais

### RF-1 — Campo `footprint` no catálogo

```python
# models.py — Component ganha campo opcional
footprint = db.Column(db.JSON, nullable=True)
# formato: { "width_mm": 68.6, "height_mm": 53.4, "depth_mm": 13.5,
#            "mount_holes": [{"x": 2.5, "y": 2.5}, {"x": 66.1, "y": 2.5}, ...],
#            "hole_diameter_mm": 3.0 }
```

Preenchido em `brain/seed_lab.py` para os componentes que Rodrigo mais usa
em chassi (Arduino Uno, Raspberry Pi 4, servo SG90, motor DC). Componentes
sem footprint definido simplesmente não aparecem na Arena 3D — não é erro,
é ausência de dado (comportamento explícito, não falha silenciosa — P-7:
UI avisa "sem footprint cadastrado para este componente").

### RF-2 — Import de STL na Arena 3D

```jsx
// Botão "Importar chassi (.stl)" na Arena 3D
import { STLLoader } from 'three/examples/jsm/loaders/STLLoader.js';

function loadChassisSTL(file, scene) {
  const reader = new FileReader();
  reader.onload = (e) => {
    const geometry = new STLLoader().parse(e.target.result);
    const material = new THREE.MeshStandardMaterial({ color: 0x64748b, opacity: 0.85, transparent: true });
    const mesh = new THREE.Mesh(geometry, material);
    scene.add(mesh);
  };
  reader.readAsArrayBuffer(file);
}
```

Arquivo é lido localmente no browser — nunca sobe para servidor (D-012,
custo zero; também P-4, menos superfície de dados trafegando).

### RF-3 — Posicionar footprints sobre o chassi

Componentes presentes na bancada (React Flow) que têm `footprint` definido
aparecem como caixas semi-transparentes (`BoxGeometry` com as dimensões do
footprint) na Arena 3D. Usuário arrasta cada caixa para posicioná-la sobre
o chassi importado (drag via `three.js` raycaster + plano de arrasto).

### RF-4 — Detecção de colisão

```js
// Checagem simples de AABB (Axis-Aligned Bounding Box) — P-1: suficiente
// para o caso de uso, não precisa de colisão de mesh exata
function checkCollision(componentBox, chassisBoundingBox) {
  const compBB = new THREE.Box3().setFromObject(componentBox);
  return !chassisBoundingBox.containsBox(compBB); // true = parte do componente sai da área do chassi
}
```

Componente cuja caixa ultrapassa os limites do chassi (ou colide com outro
componente já posicionado) fica com contorno vermelho. Dentro dos limites
e sem colisão: contorno verde.

**Justificativa de simplicidade (P-6)**: colisão exata de mesh-a-mesh (ex:
via biblioteca de física 3D como cannon-es ou rapier) é complexidade não
justificada para este caso de uso — o objetivo é um alerta visual rápido de
"não vai caber", não uma simulação de encaixe mecânico preciso. AABB resolve
isso com o three.js que já está no projeto, sem dependência nova.

### RF-5 — Export de template de furação

Botão "Exportar furação (.svg)" gera um SVG 2D (vista de cima) com:
- Contorno do chassi (projeção da bounding box ou do STL visto de cima)
- Círculos nas posições de `mount_holes` de cada componente posicionado,
  com o diâmetro correto (`hole_diameter_mm`)

```js
function exportDrillTemplate(chassisSize, placedComponents) {
  const svg = [`<svg viewBox="0 0 ${chassisSize.w} ${chassisSize.h}" xmlns="http://www.w3.org/2000/svg">`];
  placedComponents.forEach(comp => {
    comp.footprint.mount_holes.forEach(hole => {
      const cx = comp.position.x + hole.x;
      const cy = comp.position.y + hole.y;
      svg.push(`<circle cx="${cx}" cy="${cy}" r="${comp.footprint.hole_diameter_mm / 2}" fill="none" stroke="red" stroke-width="0.2"/>`);
    });
  });
  svg.push('</svg>');
  return svg.join('\n');
}
```

Esse SVG é importável em qualquer CAD (Fusion, OnShape, Bambu Studio via
conversão) como referência de onde furar/encaixar — fecha o ciclo: valida
no Maker Lab, volta pro CAD com a posição certa, imprime de primeira.

### RF-6 — Aba "Arena 3D" no workspace (integra com SPEC-016)

Segue o mesmo padrão de aba definido em SPEC-016 — não é painel separado,
é uma aba do workspace, ocupando 100% do espaço quando ativa.

## Critérios de aceitação

### CA-1 — Import de STL funciona

```gherkin
Given arquivo chassi.stl no computador do Rodrigo
When ele clica "Importar chassi" e seleciona o arquivo
Then o modelo 3D aparece na Arena 3D, renderizado corretamente
And nenhum upload para servidor ocorre (arquivo processado localmente)
```

### CA-2 — Footprint aparece para componente com dados cadastrados

```gherkin
Given Arduino Uno R3 na bancada, com footprint cadastrado
When usuário abre a Arena 3D
Then uma caixa semi-transparente do tamanho do Arduino aparece na cena
And pode ser arrastada com o mouse
```

### CA-3 — Componente sem footprint não quebra a UI, apenas avisa (P-7)

```gherkin
Given um Motor DC na bancada sem footprint cadastrado
When usuário abre a Arena 3D
Then o Motor DC não aparece como caixa 3D
And uma mensagem discreta indica "1 componente sem dados dimensionais"
And a Arena 3D continua funcional para os demais componentes
```

### CA-4 — Colisão é detectada visualmente

```gherkin
Given footprint do Arduino posicionado parcialmente fora do chassi
When a posição é ajustada
Then o contorno da caixa fica vermelho enquanto fora dos limites
And fica verde quando totalmente dentro e sem sobreposição com outro componente
```

### CA-5 — Export gera SVG válido

```gherkin
Given Arduino e Servo posicionados corretamente sobre o chassi
When usuário clica "Exportar furação"
Then um arquivo .svg é baixado
And o SVG contém círculos nas posições corretas dos mount_holes
And o SVG abre corretamente em um editor vetorial (Inkscape/Illustrator)
```

## Plano técnico

### Dependência nova (justificativa por escrito — P-6)

`three.js` — já está listado na constituição v3 (D-008) como parte da
stack fixa para Arena 3D. Não é dependência nova desta SPEC, é a
materialização de uma decisão já tomada.

`STLLoader` vem do pacote `three/examples/jsm/loaders/` — parte do próprio
three.js, sem pacote adicional.

Pergunta de P-6 respondida: "o que o simples não resolve?" — desenhar um
viewer 3D com WebGL puro sem three.js seria reimplementar câmera, raycaster
e loader de STL do zero. three.js é a ferramenta padrão da indústria para
isso, madura, sem alternativa mais simples que resolva o mesmo escopo.

### Arquivos a criar

```
frontend/src/components/
  Arena3D.jsx                 # cena three.js, câmera, controles orbitais
  ComponentFootprintBox.jsx   # caixa 3D arrastável representando um componente
frontend/src/utils/
  footprintCollision.js       # checagem AABB, pura e testável
  drillTemplateExport.js      # gerador de SVG, puro e testável
```

### Arquivos a modificar

| Arquivo | Mudança |
|---|---|
| `models.py` | Adiciona campo `footprint` (JSON) ao Component |
| `brain/seed_lab.py` | Preenche footprint para Arduino, Pi, Servo, Motor DC |
| `frontend/src/components/workspace/WorkspacePanel.jsx` (SPEC-016) | Registra aba `arena3d` |

## Tasks

1. `feat(backend): adiciona campo footprint ao modelo Component`
2. `feat(backend): preenche footprint de Arduino Uno, Pi 4, Servo SG90, Motor DC no seed`
3. `feat(frontend): cria Arena3D.jsx com cena three.js básica e OrbitControls`
4. `feat(frontend): import de STL local via STLLoader, sem upload ao servidor`
5. `feat(frontend): ComponentFootprintBox — caixa arrastável por componente com footprint`
6. `feat(frontend): footprintCollision.js — checagem AABB pura`
7. `feat(frontend): feedback visual de colisão (contorno vermelho/verde)`
8. `feat(frontend): drillTemplateExport.js — gera SVG de furação`
9. `feat(frontend): botão de export baixa o SVG gerado`
10. `feat(frontend): aviso não-bloqueante para componente sem footprint (P-7)`
11. `test(frontend): footprintCollision.js cobre dentro/fora/sobreposição`
12. `test(frontend): drillTemplateExport.js gera SVG com furos nas posições corretas`

## Validação

```bash
cd frontend && npm test && npm run lint && npm run build

# E2E manual
# 1. Exporta um STL de teste do Fusion/Bambu Studio (ex: placa retangular 100x80mm)
# 2. Abre aba Arena 3D no Maker Lab, importa o STL
# 3. Coloca Arduino Uno na bancada, volta para Arena 3D — caixa do Arduino aparece
# 4. Arrasta a caixa para dentro da área do chassi — fica verde
# 5. Arrasta parcialmente pra fora — fica vermelho
# 6. Adiciona Motor DC (sem footprint) — aviso aparece, não quebra nada
# 7. Exporta furação — abre o SVG no Inkscape, confere posição dos furos
```

## Definição de Pronto

- [ ] STL importado localmente, sem passar pelo servidor
- [ ] Footprints de pelo menos 4 componentes cadastrados no seed
- [ ] Caixas de footprint arrastáveis na cena 3D
- [ ] Colisão detectada visualmente (AABB, vermelho/verde)
- [ ] Componente sem footprint gera aviso, não quebra a Arena (P-7)
- [ ] Export de SVG de furação funcional e correto
- [ ] Testes cobrem `footprintCollision.js` e `drillTemplateExport.js`
- [ ] Integra como aba do workspace (SPEC-016), não painel separado
- [ ] `npm test`, `npm run lint`, `npm run build` passam
- [ ] PR linkado a esta SPEC

## Riscos

- **R-1**: STL de peças grandes (chassi complexo) pode ter muitos triângulos
  e pesar no navegador. Mitigação: aviso se o arquivo > 10MB, sem bloquear
  (P-7 — alerta, não decide por você).
- **R-2**: AABB pode dar falso-negativo em geometrias não-retangulares
  (chassi com furo no meio, por exemplo). Aceito e documentado como
  limitação conhecida — é checagem rápida, não substituto de teste físico.
