// --- TRANSPILADOR DE EVENTOS PARA PYTHON (SPEC-003) ---
export const transpileEventsToPython = (events) => {
  let header = `# Código autogerado pela Folha de Eventos (Estilo Construct 3)
import RPi.GPIO as GPIO
import time
`;

  let timerInitializations = [];
  let eventCodeLines = [];

  events.forEach((evt, idx) => {
    // Check if the event has timer conditions
    const hasTimer = evt.conditions.some(c => c.type === 'timer');
    if (hasTimer) {
      timerInitializations.push(`_t${idx} = time.time()`);
    }

    let conds = [];
    evt.conditions.forEach(c => {
      if (c.type === 'always') {
        // "always" does not add standard if condition
      } else if (c.type === 'timer') {
        const ms = c.value || 500;
        conds.push(`(time.time() - _t${idx}) * 1000 >= ${ms}`);
      } else if (c.type === 'analog') {
        const pin = c.pin || 12;
        let op = c.op || '<';
        const val = c.value !== undefined ? c.value : 500;
        conds.push(`analogRead(${pin}) ${op} ${val}`);
      } else if (c.type === 'digital') {
        const pin = c.pin || 14;
        const val = c.value === 1 ? 1 : 0;
        conds.push(`digitalRead(${pin}) == ${val}`);
      }
    });

    let condStr = conds.length > 0 ? conds.join(' and ') : 'True';
    
    let eventBody = [];
    if (evt.actions.length === 0) {
      eventBody.push('            pass');
    } else {
      evt.actions.forEach(a => {
        if (a.type === 'digital-write') {
          const pin = a.pin || 13;
          const val = a.value === 1 ? 1 : 0;
          eventBody.push(`            digitalWrite(${pin}, ${val})`);
        } else if (a.type === 'analog-write') {
          const pin = a.pin || 9;
          const val = a.value !== undefined ? a.value : 0;
          eventBody.push(`            analogWrite(${pin}, ${val})`);
        } else if (a.type === 'pwm-write') {
          const pin = a.pin || 15;
          const val = a.value !== undefined ? a.value : 0;
          const duty = a.duty !== undefined ? a.duty : 50;
          eventBody.push(`            pwmWrite(${pin}, ${val}, ${duty})`);
        } else if (a.type === 'wait-ms') {
          const ms = a.value || 100;
          eventBody.push(`            time.sleep(${ms} / 1000.0)`);
        } else if (a.type === 'print') {
          const msg = a.value !== undefined ? a.value : '"Hello"';
          let cleanMsg = String(msg);
          if (!cleanMsg.startsWith('"') && !cleanMsg.startsWith("'")) {
            cleanMsg = `"${cleanMsg.replace(/"/g, '\\"')}"`;
          }
          eventBody.push(`            print(${cleanMsg})`);
        }
      });
    }

    if (hasTimer) {
      eventBody.push(`            _t${idx} = time.time()`);
    }

    eventCodeLines.push(`        # Evento ${idx + 1}`);
    eventCodeLines.push(`        if ${condStr}:`);
    eventCodeLines.push(eventBody.join('\n'));
    eventCodeLines.push('');
  });

  let py = header + '\n';
  if (timerInitializations.length > 0) {
    py += timerInitializations.join('\n') + '\n\n';
  }
  py += `print("Iniciando controle por Folha de Eventos...")\n\n`;
  py += `while True:\n`;
  py += `    try:\n`;
  if (eventCodeLines.length > 0) {
    py += eventCodeLines.join('\n');
  } else {
    py += `        pass\n`;
  }
  py += `        time.sleep(0.01)\n`;
  py += `    except KeyboardInterrupt:\n`;
  py += `        break\n`;

  return py;
};
