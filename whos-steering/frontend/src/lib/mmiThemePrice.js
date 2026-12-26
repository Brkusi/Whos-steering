// Shared by the browser and the API, so the cart and the payment always agree.
const options = require('./mmiThemeOptions.json');

const isThemeType = type => [options.productType, options.upgrade.productType, options.update.productType].includes(type);

function themeProduct(config) {
  const product = { [options.productType]: options.tiers[config.tier], [options.upgrade.productType]: options.upgrade, [options.update.productType]: options.update }[config.productType];
  if (!product) return null;
  const cards = ['sdCard', 'restoreCard'].filter(card => config[card] === true).map(card => options[card]);
  return {
    name: [product.name, cards.map(card => card.name).join(' and ')].filter(Boolean).join(' with '),
    priceCents: cards.reduce((sum, card) => sum + card.priceCents, product.priceCents),
  };
}

const shipsCard = config => config.sdCard === true || config.restoreCard === true;

module.exports = { isThemeType, themeProduct, shipsCard };
