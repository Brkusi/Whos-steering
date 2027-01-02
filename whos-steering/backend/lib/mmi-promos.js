const { createHash } = require('node:crypto');

const NAMED_MMI_PROMOS = new Map([
  ['5280619e1ca06e45db9c1b9f981e34a7a89eff23e5d7f8337b6b71a215ac33c6', 20],
  ['4a76b9d3b2262f93f2277571a5acd50afd3e80b84c089056ecd46b3687c21835', 50],
  ['8fb6d5f37e8055ce720bd0b1d56587f88c0071f285966ba17e72b2b12672aa73', 15],
  ['9d9a67a66df1a0220ff159e55c68492b5d41f7c821c58337f939f292dacf2c78', 15],
  ['1d28a3fbdff84f25dc91838dc967fbb57f5ccbaffc38c666b0d0b56503afad41', 30],
  ['b8a98203ec9d769d748b532cd77e452e31270cff2369717171175462fb1c0770', 30],
]);

const hashPromo = code => createHash('sha256').update(code).digest('hex');
const isMmiPromo = code => /^mmi(?:20|50)-[0-9a-f]{16}$/.test(code) ||
  NAMED_MMI_PROMOS.has(hashPromo(code));

async function registerMmiPromos(client) {
  // Keep prior redemptions when the server restarts or deploys.
  await client.query(
    `INSERT INTO mmi_promo_codes (code_hash, percent_off)
     SELECT code_hash, percent_off FROM unnest($1::text[], $2::smallint[]) AS promo(code_hash, percent_off)
     ON CONFLICT (code_hash) DO UPDATE SET percent_off = EXCLUDED.percent_off
     WHERE mmi_promo_codes.percent_off IS DISTINCT FROM EXCLUDED.percent_off`,
    [[...NAMED_MMI_PROMOS.keys()], [...NAMED_MMI_PROMOS.values()]]
  );
}

module.exports = { hashPromo, isMmiPromo, registerMmiPromos };
