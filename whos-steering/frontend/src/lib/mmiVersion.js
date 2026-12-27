// Shared by the browser and the API, so both apply the same MMI software rule.
const PREFIXES = ['HN+R_US_AU_', 'HN+R_EU_AU_'];
const OLDEST = 566;
// Older than that, but proven to work.
const PROVEN = ['P0358', 'P0487', 'P0532'];

function checkVersion(value) {
  const version = typeof value === 'string' ? value.replace(/\s/g, '').toUpperCase() : '';
  if (!version) return null;
  const prefix = PREFIXES.find(start => version.startsWith(start));
  if (!prefix) return { ok: false, text: `We only support versions that start with ${PREFIXES.join(' or ')}.` };
  const [release, number] = version.slice(prefix.length).match(/^[PK](\d{4})$/) || [];
  if (!release) return { ok: false, text: `Enter it exactly as your MMI shows it, such as ${prefix}P0609. If yours has more after the number, ask us before you buy.` };
  if (Number(number) < OLDEST && !PROVEN.includes(release)) return { ok: false, text: 'This version is older than P0566 or K0566. Older software can have trouble with the install, so we may need to run a test before you buy.' };
  return { ok: true, version };
}

module.exports = { PREFIXES, PROVEN, checkVersion };
