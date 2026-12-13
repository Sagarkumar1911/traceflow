// Quantities are plain JavaScript numbers. 0.1 * 3 gives 0.30000000000000004, so every
// computed quantity is rounded to 6 decimal places before it is stored or compared.
const PRECISION = 1e6;

function roundQty(value) {
  return Math.round(value * PRECISION) / PRECISION;
}

module.exports = { roundQty };
