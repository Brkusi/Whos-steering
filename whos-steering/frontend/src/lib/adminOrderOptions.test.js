import { visibleOrderFields } from './adminOrderOptions';

test('uses the selected wheel family, shape and cover to limit editable fields', () => {
  const bmw = visibleOrderFields({
    brand: 'BMW', wheelStyleType: 'BMW 2010–2019', bmwShape: 'Yoke',
    paddleShifters: 'Standard', airbagCompat: 'yes', airbagMat: 'Smooth Leather', topBottomMat: 'Matte Carbon',
  }, {});
  expect(bmw).toEqual(expect.arrayContaining(['bmwShape', 'bmwLowerTrim', 'airbagCol']));
  for (const field of ['bmwRing', 'ledDisplay', 'stripeConceptId', 'stitchColor', 'audiBadge', 'laneAssist', 'airbagStitchColor', 'airbagUpgrade', 'topBottomCol', 'topBottomCarbonCol']) {
    expect(bmw).not.toContain(field);
  }

  const rs = visibleOrderFields({ brand: 'AUDI', wheelStyleType: 'RS 2020+', bmwShape: 'Round', airbagCompat: 'no' }, {});
  expect(rs).toContain('airbagUpgrade');
  expect(rs).not.toContain('audiBadge');
  expect(rs).not.toContain('innerTrimCol');
});

test('fixed products and standalone airbag covers omit wheel configurator options', () => {
  expect(visibleOrderFields({ brand: 'BMW' }, { isPreset: true, fixedPreset: true })).toEqual([]);
  expect(visibleOrderFields({ brand: 'BMW' }, { isPreset: true, fixedPreset: true, paddleShifterSpaceInserts: true })).toEqual(['paddleShifterSpaceInserts']);
  expect(visibleOrderFields({ brand: 'INFINITI' }, { productType: 'airbag-cover' }))
    .toEqual(['brand', 'vehicleYear', 'vehicleModel', 'airbagMat', 'airbagCol', 'airbagStitchColor', 'infinitiLogoFinish', 'infinitiLogoCol']);
});
