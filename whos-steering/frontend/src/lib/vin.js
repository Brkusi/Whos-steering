// Shared by the browser and the API, so both apply the same VIN rule.
const AUDI_VIN = /^(WAU|WUA|WA1|TRU|93U)[A-HJ-NPR-Z0-9]{10}[0-9]{4}$/;
const WEIGHTS = [8, 7, 6, 5, 4, 3, 2, 10, 0, 9, 8, 7, 6, 5, 4, 3, 2];
const LETTERS = { A: 1, B: 2, C: 3, D: 4, E: 5, F: 6, G: 7, H: 8, J: 1, K: 2, L: 3, M: 4, N: 5, P: 7, R: 9, S: 2, T: 3, U: 4, V: 5, W: 6, X: 7, Y: 8, Z: 9 };

function normalizeVin(value) {
  return typeof value === 'string' ? value.replace(/[\s-]/g, '').toUpperCase() : '';
}

const isAudiVin = vin => AUDI_VIN.test(vin);

// Cars from outside North America often do not use the check digit, so a
// mismatch is only a hint to look again. It never blocks an order.
function vinNeedsSecondLook(vin) {
  if (!isAudiVin(vin) || !/[0-9X]/.test(vin[8])) return false;
  const sum = [...vin].reduce((total, char, index) => total + (LETTERS[char] ?? Number(char)) * WEIGHTS[index], 0);
  const expected = sum % 11 === 10 ? 'X' : String(sum % 11);
  return vin[8] !== expected;
}

module.exports = { normalizeVin, isAudiVin, vinNeedsSecondLook };
