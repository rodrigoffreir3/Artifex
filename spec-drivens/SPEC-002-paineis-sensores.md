# SPEC-002 — Painéis de sensores: LDR, DHT11 e PIR

> **Status**: ✅ CONCLUÍDA
> **Evidência**: Implementado em `LDRPanel.jsx`, `PIRPanel.jsx`, `DHT11Panel.jsx`, `SensorControlPanel.jsx` e `utils/pinDefaults.js` (`PIN_RANGES`, `getRangeForPin`). Todos os requisitos RF-1 a RF-6 validados.
> **Prioridade**: P1
> **Branch**: `spec/002-paineis-sensores`
> **Princípios em foco**: P-1, P-2, P-5

## Contexto

Snap-to-grid (15px) e handles invisíveis com hover já implementados
(`cc51ea4`). Faltam: LDR, DHT11, PIR sem painel de interação, catálogo
incompleto, `sendDigitalSignal` inexistente no store.

## Não-objetivos

- Não criar pasta `SensorPanels/` separada — aguarda SPEC-013 (decomposição
  geral do App.jsx) para não fazer reorganização parcial (P-3: uma mudança
  estrutural por vez, não duas misturadas).
- Não mudar o protocolo de sinais (D-002).
- Não mexer no runtime Python (sandbox atual ou Pyodide).

## Requisitos funcionais

### RF-1 — Novos componentes no catálogo

| Componente | Categoria | Pino default | Sinal | Range |
|---|---|---|---|---|
| LDR (sensor de luz) | sensor | 12 | analógico | 0–1023 |
| DHT11 (temperatura) | sensor | 13 | analógico | -40 a 80 °C |
| Sensor PIR HC-SR501 | sensor | 14 | digital | 0 ou 1 |

### RF-2, RF-3, RF-4 — Painéis LDR, DHT11, PIR

Mesmo padrão do HC-SR04 atual: slider para analógico, toggle para digital.
Ao interagir, chama `sendAnalogSignal` ou `sendDigitalSignal` do store.

### RF-5 — `sendDigitalSignal` no store

```js
// useMakerStore.js
sendDigitalSignal: (pin, value) => {
  const { socket, activeProjectId } = get();
  const cleanValue = value === 1 ? 1 : 0;  // P-4: nunca confia no input bruto
  if (socket && socket.readyState === WebSocket.OPEN) {
    socket.send(JSON.stringify({
      project_id: activeProjectId,  // P-8: nunca hardcoded — usa o real
      type: 'gpio_input',
      payload: `PIN_${pin}_D_${cleanValue}`
    }));
  } else {
    console.warn('[Zustand] WebSocket não conectado. Sinal descartado:', pin, cleanValue);
    // P-7: visível no console; se isto se tornar recorrente, promover a
    // alerta na UI numa iteração futura — registrar, não decidir sozinho agora
  }
}
```

Nota (P-8): a versão atual do store tem `project_id: activeProjectId || 1`
— o fallback `|| 1` é resquício e deve ser removido nesta SPEC junto com a
adição de `sendDigitalSignal`, já que ambos tocam o mesmo arquivo.

### RF-6 — `pinDefaults.js` atualizado

```js
export const PIN_DEFAULTS = Object.freeze({
  'HC-SR04': 11, 'LDR': 12, 'DHT11': 13, 'PIR': 14,
  'MOTOR_LEFT': 9, 'MOTOR_RIGHT': 10, 'SERVO': 15, 'LED': 13,
});
```

## Critérios de aceitação

### CA-1 — LDR ponta a ponta

```gherkin
Given LDR na bancada, simulação rodando
And código: print(f"luz={analogRead(12)}")
When usuário arrasta slider LDR para 700
Then terminal imprime "luz=700.0"
```

### CA-2 — PIR ponta a ponta

```gherkin
Given PIR na bancada, simulação rodando
And código: print(f"pir={digitalRead(14)}")
When usuário clica toggle "Movimento detectado"
Then terminal imprime "pir=1"
When clica de novo
Then terminal imprime "pir=0"
```

### CA-3 — Regressão HC-SR04 intacta (P-8)

```gherkin
Given HC-SR04 na bancada
When slider é movido para 50.0
Then payload "PIN_11_A_50.0" é enviado exatamente como antes desta SPEC
```

### CA-4 — project_id nunca hardcoded (P-8, correção de dívida)

```gherkin
Given usuário sem projeto ativo definido
When tenta enviar qualquer sinal (analógico ou digital)
Then o sistema não envia project_id=1 arbitrariamente
And ou bloqueia com aviso claro, ou usa o projeto realmente ativo
```

## Plano técnico

### Arquivos a criar

- `frontend/src/components/LDRPanel.jsx`
- `frontend/src/components/DHT11Panel.jsx`
- `frontend/src/components/PIRPanel.jsx`

### Arquivos a modificar

| Arquivo | Mudança |
|---|---|
| `brain/seed_lab.py` | Adiciona LDR, DHT11, PIR |
| `frontend/src/config/pinDefaults.js` | LDR=12, DHT11=13, PIR=14 |
| `frontend/src/store/useMakerStore.js` | `sendDigitalSignal` + remove fallback `\|\| 1` |
| `frontend/src/utils/validation.js` | `validateDigitalValue(v)` |
| `frontend/src/tests/store.test.js` | Testes de `sendDigitalSignal` e ausência de fallback |

## Tasks

1. `feat(backend): adiciona LDR, DHT11 e PIR ao seed_lab.py`
2. `fix(store): remove fallback project_id||1, exige activeProjectId real (P-8)`
3. `feat(store): adiciona sendDigitalSignal e validateDigitalValue`
4. `feat(config): atualiza PIN_DEFAULTS com novos sensores`
5. `feat(frontend): cria LDRPanel.jsx, DHT11Panel.jsx, PIRPanel.jsx`
6. `refactor(frontend): MakerNode resolve painel por nome do componente`
7. `test(store): sendDigitalSignal — payload correto, validação, warning quando desconectado`
8. `test(store): confirma que sinal não é enviado com project_id fictício`

## Validação

```bash
cd frontend && npm test && npm run lint && npm run build

# E2E manual
python3 brain/seed_lab.py
curl -s http://localhost:5000/components | python3 -m json.tool | grep -A2 '"name": "LDR"'
# Arrastar LDR, mover slider, checar analogRead(12) no terminal
# Arrastar PIR, clicar toggle, checar digitalRead(14) no terminal
```

## Definição de Pronto

- [ ] LDR, DHT11, PIR no catálogo via `/components`
- [ ] Cada painel funciona com payload correto
- [ ] `sendDigitalSignal` testado (payload, validação, caminho de erro)
- [ ] Fallback `project_id || 1` removido, sem regressão (P-8)
- [ ] HC-SR04 não regrediu
- [ ] `npm test`, `npm run lint` passam
- [ ] PR linkado a esta SPEC
