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

export function getPinForComponent(label = '') {
    const upper = label.toUpperCase();
    for (const [key, pin] of Object.entries(PIN_DEFAULTS)) {
        if (upper.includes(key)) return pin;
    }
    return null;
}
