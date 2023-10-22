export function roundToDecimalPlaces(value: number, decimalPlaces: number) {
  let multiplier = Math.pow(10, decimalPlaces);
  return Math.round(value * multiplier) / multiplier;
}

export function formatPercentage(decimalPercentage: number) {
  return Math.round(decimalPercentage * 100);
}
