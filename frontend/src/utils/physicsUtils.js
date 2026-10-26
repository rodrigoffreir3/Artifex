/**
 * Maps a PWM value (0-255) to a physical force vector scalar for matter.js.
 * Implements Zero Trust security bounds to prevent extreme physics explosions.
 * 
 * @param {number} pwmValue The raw PWM value from backend (0 to 255).
 * @param {number} maxForce The maximum force to apply when PWM is 255.
 * @returns {number} The normalized force value.
 */
export const mapPwmToForce = (pwmValue, maxForce = 0.005) => {
  if (pwmValue === null || pwmValue === undefined || isNaN(Number(pwmValue))) {
    return 0;
  }

  let value = Number(pwmValue);

  // Zero-trust clamping
  if (value < 0) value = 0;
  if (value > 255) value = 255;

  // Deadzone to prevent micro-movements when engine is technically off
  if (value < 10) return 0;

  // Linear map from 0-255 to 0-maxForce
  const force = (value / 255.0) * maxForce;
  
  return Number(force.toFixed(5));
};

/**
 * Converte o estado dos motores guardado no store (PWM esquerdo/direito) nas forças da física.
 * A arena usa isto ao montar: sem isso ela ignora o PWM que já estava ligado antes de a aba abrir.
 *
 * @param {{left: number, right: number}} motors Estado atual dos motores (PWM 0-255).
 * @returns {{left: number, right: number}} Forças prontas para o matter.js.
 */
export const motorsToForces = (motors) => ({
  left: mapPwmToForce(motors?.left),
  right: mapPwmToForce(motors?.right),
});
