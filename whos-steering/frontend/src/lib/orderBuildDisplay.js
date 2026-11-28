const palettes = require('./orderColorNames.json');
const { configuration } = require('./orderEditFields.json');

const aliases = { plasticTrimCol: ['outerTrimCol'], stripeConceptId: ['stripe_mode'], photoUrl: ['photo_url'] };
const colorOverrides = {
  topBottomCol: 'topBottomCustomColor', topBottomCarbonCol: 'topBottomCustomColor',
  sideCol: 'sideCustomColor', sideCarbonCol: 'sideCustomColor', stitchColor: 'stitchCustomColor',
  stripeConceptId: 'stripeCustomColor', airbagCol: 'airbagCustomColor', airbagStitchColor: 'airbagStitchCustomColor',
  plasticTrimCol: 'plasticTrimCustomColor', innerTrimCol: 'innerTrimCustomColor',
  audiLogoCol: 'audiLogoCustomColor', dodgeAirbagTrimCol: 'dodgeAirbagTrimCustomColor', dodgeLogoCol: 'dodgeLogoCustomColor',
  b85PaddleCarbonCol: 'b85PaddleCarbonCustomColor', b85PaddleSymbolCol: 'b85PaddleSymbolCustomColor',
};
const hexColor = /^(?:#|0x)[0-9a-f]{3,8}$/i;
const rgbColor = /^rgba?\(/i;
const columnValue = (config, column) => column ? config?.[column] : undefined;

function savedBuildValue(config, key) {
  const column = configuration[key]?.[1];
  const snapshot = config?.config_json || {};
  const value = snapshot[key];
  if (value !== undefined && value !== null && value !== '') return value;
  if (value === null || value === '' && !column) return value;
  for (const alias of [...(aliases[key] || []), column].filter(Boolean)) {
    if (Object.hasOwn(snapshot, alias)) return snapshot[alias];
  }
  return columnValue(config, column) ?? value;
}

function orderColorOptions(key, build) {
  if (key === 'stripeConceptId') return { none: 'No Stripe', single: 'Single Color', tri: 'Tri Color', ...palettes.concepts };
  if (key === 'triKey') return { bmw: 'BMW', germany: 'Germany', italy: 'Italy' };
  if (key === 'stripeColor') return { ...palettes.regular, ...palettes.stripe };
  if (key === 'stitchColor' || key === 'airbagStitchColor') return { ...palettes.regular, ...palettes.stitch };
  if (key === 'infinitiLogoCol') {
    return ({
      Classic: palettes.chrome, LED: palettes.led, 'Classic Carbon': palettes.classic,
      'Forged Carbon': palettes.forged, 'Honeycomb Carbon': palettes.honeycomb,
    })[build.infinitiLogoFinish] || palettes.regular;
  }
  const material = key.startsWith('topBottom') ? build.topBottomMat : build.sideMat;
  if (key === 'b85PaddleCarbonCol') return palettes.b85Forged;
  if (['topBottomCarbonCol', 'sideCarbonCol'].includes(key) || ['topBottomCol', 'sideCol'].includes(key) && material?.includes('Carbon')) {
    if (material === 'Forged Carbon') return build.wheelStyleType === 'B8.5' ? palettes.b85Forged : palettes.forged;
    return material === 'Honeycomb Carbon' ? palettes.honeycomb : palettes.classic;
  }
  if (/(?:Col|Color)$/.test(key) && !key.includes('Custom') && key !== 'urusPaddleColor') {
    return build.wheelStyleType === 'BMW 2010–2019' ? { ...palettes.regular, ...palettes.bmw } : palettes.regular;
  }
  return null;
}

function orderBuildLabel(key, value, build = {}) {
  if (typeof value === 'boolean') return value ? 'Yes' : 'No';
  if (typeof value !== 'string') return value == null ? '' : String(value);
  const options = orderColorOptions(key, build);
  const match = Object.entries(options || {}).find(([code]) => code.toLowerCase() === value.toLowerCase());
  if (match) return match[1];
  if ((options || /(?:Col|Color)$/.test(key)) && (hexColor.test(value) || rgbColor.test(value))) {
    return [palettes.regular, palettes.bmw, palettes.stitch, palettes.stripe, palettes.classic, palettes.b85Forged, palettes.honeycomb]
      .map(palette => palette[value.toUpperCase()]).find(Boolean) || 'Custom saved color';
  }
  if (key === 'brand') return { BMW:'BMW', AUDI:'Audi', INFINITI:'Infiniti', MERCEDES:'Mercedes-Benz', TOYOTA:'Toyota', PORSCHE:'Porsche', DODGE_SRT:'Dodge SRT' }[value] || value;
  return value;
}

function buildValues(config) {
  return Object.fromEntries(Object.keys(configuration).map(key => [key, savedBuildValue(config, key)]));
}

module.exports = { savedBuildValue, orderColorOptions, orderBuildLabel, buildValues, colorOverrides };
