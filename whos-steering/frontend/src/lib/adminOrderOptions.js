import { AUDI_PRESETS, BMW_PRESETS, INFINITI_PRESETS, AIRBAG_MATS, B85_MATERIAL_COLORS, SIDE_MATS, TOP_BOTTOM_MATS, materialChoices, materialLabel } from './data';
import { F_SERIES_PADDLES, isAudiRS2020, isBmw2010, sourceWheelHasPaddles, sourceWheelShapes, sourceWheelStyle, sourceWheelSupportsLed, usesBmw2D, usesSource2D } from './bmwFSeriesConfiguration';
import { INFINITI_LOGO_FINISHES } from './infinitiAirbagConfiguration';
import { paddleLabel, paddleOptions, URUS_PADDLE_COLORS } from './paddleOptions';
import { VEHICLE_MAKES } from './vehicleCompatibility';
import { stylesForBrand } from './wheelStyles';
import { orderColorOptions } from './orderBuildDisplay';

const choices = (values, label = value => value) => Object.fromEntries(values.map(value => [value, label(value)]));
const b85 = build => build.brand === 'AUDI' && build.wheelStyleType === 'B8.5';

const presets = [...AUDI_PRESETS, ...BMW_PRESETS, ...INFINITI_PRESETS].filter(Boolean);
const identity = ['brand', 'vehicleYear', 'vehicleModel'];
const gripColor = (material, regular, carbon) => typeof material === 'string' && material && material !== 'Matte Carbon'
  ? [material.includes('Carbon') ? carbon : regular] : [];

export function visibleOrderFields(build, snapshot) {
  if (!build) return [];
  if (snapshot.productType === 'airbag-cover') {
    return [...identity, 'airbagMat', 'airbagCol', 'airbagStitchColor', 'infinitiLogoFinish', 'infinitiLogoCol'];
  }

  const preset = presets.find(option => option.id === snapshot.presetId);
  if (snapshot.fixedPreset || snapshot.readyToShip || preset?.customizable === false) {
    return preset?.readyShipOption || snapshot.paddleShifterSpaceInserts === true ? ['paddleShifterSpaceInserts'] : [];
  }
  if (snapshot.isPreset || preset) {
    const audi = build.brand === 'AUDI';
    const m1m2 = build.brand === 'BMW' && (preset?.features.some(feature => feature.includes('M1')) || snapshot.m1m2Buttons === true);
    return [
      ...identity, 'compatibility', ...(audi ? ['audiBadge', 'airbagCompat'] : []),
      'airbagUpgrade', 'heated', 'laneAssist', ...(m1m2 ? ['m1m2Buttons'] : []), 'customNotes',
    ];
  }
  if (snapshot.productId || snapshot.productType) return [];
  if (!stylesForBrand(build.brand).some(style => style.style === build.wheelStyleType)) {
    // Older orders may not identify a wheel family. Keep documented common
    // specifications and let the admin choose the family to see its options.
    const recorded = [
      'paddleShifters', 'topBottomMat', 'sideMat', 'airbagCompat', 'heated',
      ...gripColor(build.topBottomMat, 'topBottomCol', 'topBottomCarbonCol'),
      ...gripColor(build.sideMat, 'sideCol', 'sideCarbonCol'),
    ].filter(key => build[key] != null && build[key] !== '');
    return [...identity, 'wheelStyleType', ...recorded, 'customNotes'];
  }

  const audi = build.brand === 'AUDI';
  const rs = isAudiRS2020(build);
  const bmw2010 = isBmw2010(build);
  const source = usesSource2D(build);
  const wheel = sourceWheelStyle(build);
  const yoke = source && build.bmwShape === 'Yoke';
  const airbag = build.airbagCompat === 'yes';
  const racing = b85(build) && build.paddleShifters?.startsWith('Racing Style');
  const stripe = !bmw2010 && !yoke;
  return [
    ...identity, 'wheelStyleType',
    ...(audi && build.wheelStyleType === 'R8' ? ['startStopButtons', ...(build.startStopButtons === 'yes' ? ['buttonConfiguration'] : [])] : []),
    ...(!source ? ['wheelStyle'] : []),
    ...(source && !b85(build) ? ['bmwShape'] : []),
    ...(usesBmw2D(build) ? ['bmwLowerTrim'] : []),
    ...(!source || sourceWheelSupportsLed(build) ? ['ledDisplay'] : []),
    ...(bmw2010 && !yoke ? ['bmwRing'] : []),
    ...(stripe ? ['stripeConceptId'] : []),
    ...(stripe && build.stripeConceptId === 'single' ? ['stripeColor'] : []),
    ...(stripe && build.stripeConceptId === 'tri' ? ['triKey'] : []),
    ...(wheel?.stitch !== false ? ['stitchColor'] : []),
    'paddleShifters',
    ...(build.paddleShifters === 'Magnetic' ? ['paddleLength'] : []),
    ...(audi && ['Urus Style','Sport Style'].includes(build.paddleShifters) ? ['urusPaddleColor'] : []),
    ...(audi && ['B9','R8'].includes(build.wheelStyleType) && build.paddleShifters === 'Standard' ? ['paddleFinish'] : []),
    ...(racing ? ['b85PaddleMaterial', 'b85PaddleSymbolCol'] : []),
    ...(racing && build.b85PaddleMaterial === 'Forged Carbon' ? ['b85PaddleCarbonCol'] : []),
    'topBottomMat', ...gripColor(build.topBottomMat, 'topBottomCol', 'topBottomCarbonCol'),
    'sideMat', ...gripColor(build.sideMat, 'sideCol', 'sideCarbonCol'),
    ...(audi && !rs ? ['audiBadge'] : []),
    ...(audi && !rs && !b85(build) ? build.wheelStyleType === 'R8' ? ['completeTrim'] : ['plasticTrimCol','innerTrimCol'] : []),
    'airbagCompat',
    ...(!bmw2010 && (airbag || rs) ? ['airbagUpgrade'] : []),
    'heated', ...(!bmw2010 ? ['laneAssist'] : []),
    ...(airbag ? ['airbagMat'] : []),
    ...(airbag && build.airbagMat ? ['airbagCol'] : []),
    ...(airbag && wheel?.airbagStitch !== false ? ['airbagStitchColor'] : []),
    ...(airbag && audi && !b85(build) ? ['audiLogoCol'] : []),
    ...(airbag && build.brand === 'DODGE_SRT' ? ['dodgeAirbagTrimCol', 'dodgeLogoCol'] : []),
    'customNotes',
  ];
}

export function adminOrderOptions(key, build) {
  switch (key) {
    case 'brand': return { ...Object.fromEntries(VEHICLE_MAKES.map(make => [make.value, make.label])), INFINITI: 'Infiniti' };
    case 'wheelStyleType': return Object.fromEntries(stylesForBrand(build.brand).map(wheel => [wheel.style, wheel.label]));
    case 'wheelStyle': return build.brand === 'AUDI' && build.wheelStyleType === 'R8' ? { Standard:'Original', Sport:'Sports Style' } : choices(['Standard', 'Sport']);
    case 'bmwShape': return usesSource2D(build) ? choices(sourceWheelShapes(build)) : b85(build) ? choices(['Flat bottom']) : null;
    case 'bmwLowerTrim': return usesBmw2D(build) ? choices(['Original', 'Glossy Carbon', 'Matte Carbon', 'Forged Carbon']) : null;
    case 'paddleShifters': {
      const originals = !sourceWheelHasPaddles(build) ? ['Standard'] : b85(build) ? ['None','Standard','Racing Style 1','Racing Style 2','Magnetic','Urus Style'] : usesSource2D(build) ? F_SERIES_PADDLES : ['Standard'];
      return choices(paddleOptions(originals, build.brand, build.wheelStyleType), paddleLabel);
    }
    case 'paddleLength': return choices(['Short', 'Long']);
    case 'paddleFinish': return { Normal: 'Classic (silver & black)', Stealth: 'Black (all black)' };
    case 'buttonConfiguration': return choices(['Standard configuration','R8 configuration']);
    case 'completeTrim': return choices(['Classic Carbon Fiber','Chrome']);
    case 'urusPaddleColor': return choices(URUS_PADDLE_COLORS);
    case 'b85PaddleMaterial': return b85(build) ? choices(['Classic Carbon', 'Forged Carbon']) : null;
    case 'audiBadge': return build.brand === 'AUDI' ? choices(build.wheelStyleType === 'R8' ? ['RS', 'S', 'R8'] : ['RS', 'S']) : null;
    case 'bmwBadge': return build.brand === 'BMW' ? choices(['M', 'BMW']) : null;
    case 'airbagMat': return choices(AIRBAG_MATS.map(m => m.n), materialLabel);
    case 'infinitiLogoFinish': return build.brand === 'INFINITI' ? choices(INFINITI_LOGO_FINISHES) : null;
    case 'topBottomMat': {
      let materials = TOP_BOTTOM_MATS;
      if (usesSource2D(build) || b85(build)) materials = TOP_BOTTOM_MATS.filter(m => m.n !== 'Honeycomb Carbon');
      if (usesSource2D(build) && !b85(build)) materials = [...materials, SIDE_MATS.find(m => m.n === 'Perforated Leather')];
      if (build.brand === 'DODGE_SRT' && ['Round', 'Yoke'].includes(build.bmwShape)) materials = materials.filter(m => !m.carbon || m.n === 'Matte Carbon');
      return choices(materials.map(m => m.n), materialLabel);
    }
    case 'sideMat': {
      const top = TOP_BOTTOM_MATS.find(m => m.n === build.topBottomMat);
      return choices(materialChoices(SIDE_MATS, usesSource2D(build) ? undefined : top?.cType, 'side').map(m => m.n), materialLabel);
    }
    default: {
      const options = orderColorOptions(key, build);
      if (!options || !b85(build)) return options;
      if (key === 'stripeConceptId') {
        return Object.fromEntries(Object.entries(options).filter(([key]) => !['C-12', 'C-13', 'tri'].includes(key)));
      }
      if (['topBottomCol', 'sideCol', 'airbagCol', 'b85PaddleSymbolCol'].includes(key) &&
          !build[key.startsWith('topBottom') ? 'topBottomMat' : 'sideMat']?.includes('Carbon')) {
        return Object.fromEntries(B85_MATERIAL_COLORS.map(color => [color.h, color.n]));
      }
      return options;
    }
  }
}
