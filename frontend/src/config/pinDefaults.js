export const PIN_DEFAULTS = Object.freeze({
    'HC-SR04': 11,
    'LDR': 12,
    'DHT11': 13,
    'PIR': 14,
    'MOTOR_LEFT': 9,
    'MOTOR_RIGHT': 10,
    'SERVO': 15,
    'LED': 13,
});

// Faixa de valor válido por pino, usada para validar sinais analógicos
// antes de enviar ao runtime (P-4: nunca confia no valor bruto do slider).
export const PIN_RANGES = Object.freeze({
    11: { min: 2.0, max: 400.0 },   // HC-SR04
    12: { min: 0.0, max: 1023.0 },  // LDR
    13: { min: -40.0, max: 80.0 },  // DHT11
});

export function getRangeForPin(pin) {
    return PIN_RANGES[Number(pin)] || { min: 0.0, max: 1023.0 };
}

export function getPinForComponent(label = '') {
    const upper = label.toUpperCase();
    for (const [key, pin] of Object.entries(PIN_DEFAULTS)) {
        if (upper.includes(key)) return pin;
    }
    return null;
}
