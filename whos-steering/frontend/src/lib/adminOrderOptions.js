import { AIRBAG_MATS, B85_MATERIAL_COLORS, SIDE_MATS, TOP_BOTTOM_MATS, materialChoices, materialLabel } from './data';
import { F_SERIES_PADDLES, sourceWheelHasPaddles, sourceWheelShapes, usesBmw2D, usesSource2D } from './bmwFSeriesConfiguration';
import { INFINITI_LOGO_FINISHES } from './infinitiAirbagConfiguration';
import { paddleLabel, paddleOptions, URUS_PADDLE_COLORS } from './paddleOptions';
import { VEHICLE_MAKES } from './vehicleCompatibility';
import { stylesForBrand } from './wheelStyles';
import { orderColorOptions } from './orderBuildDisplay';

const choices = (values, label = value => value) => Object.fromEntries(values.map(value => [value, label(value)]));
const b85 = build => build.brand === 'AUDI' && build.wheelStyleType === 'B8.5';

export function adminOrderOptions(key, build) {
  switch (key) {
    case 'brand': return { ...Object.fromEntries(VEHICLE_MAKES.map(make => [make.value, make.label])), INFINITI: 'Infiniti' };
    case 'wheelStyleType': return Object.fromEntries(stylesForBrand(build.brand).map(wheel => [wheel.style, wheel.label]));
    case 'wheelStyle': return choices(['Standard', 'Sport']);
    case 'bmwShape': return usesSource2D(build) ? choices(sourceWheelShapes(build)) : b85(build) ? choices(['Flat bottom']) : null;
    case 'bmwLowerTrim': return usesBmw2D(build) ? choices(['Original', 'Glossy Carbon', 'Matte Carbon', 'Forged Carbon']) : null;
    case 'paddleShifters': {
      const originals = !sourceWheelHasPaddles(build) ? ['Standard'] : b85(build) ? ['None','Standard','Racing Style 1','Racing Style 2','Magnetic','Urus Style'] : usesSource2D(build) ? F_SERIES_PADDLES : ['Standard'];
      return choices(paddleOptions(originals, build.brand), paddleLabel);
    }
    case 'paddleLength': return choices(['Short', 'Long']);
    case 'paddleFinish': return { Normal: 'Classic (silver & black)', Stealth: 'Black (all black)' };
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
