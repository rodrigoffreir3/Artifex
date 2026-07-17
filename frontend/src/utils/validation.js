export const validateSensorValue = (value, min = 2.0, max = 400.0) => {
  if (value === null || value === undefined) return min;
  
  const numParams = Number(value);
  if (isNaN(numParams)) return min;

  if (numParams < min) return min;
  if (numParams > max) return max;
  
  return Number(numParams.toFixed(1));
};

export const validateDigitalValue = (value) => {
  return value === 1 ? 1 : 0;
};

