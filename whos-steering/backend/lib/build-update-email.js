const { sendEmail } = require('./mail');

const escapeHtml = value => String(value).replace(/[&<>"']/g, char => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
})[char]);

function buildUpdateEmail({ orderNumber, builds, test = false }) {
  const sections = builds.map(build => `
    <tr><td style="padding:18px 0;border-top:1px solid #353535">
      <strong style="color:#fff">${escapeHtml(build.name)}</strong>
      ${build.detail ? `<div style="margin-top:8px;color:#e2e2e2">${escapeHtml(build.detail).replace(/\n/g, '<br>')}</div>` : ''}
      ${build.fields.map(([label, value]) => `<div style="margin-top:6px;color:#e2e2e2"><strong>${escapeHtml(label)}</strong> &nbsp; ${escapeHtml(value)}</div>`).join('')}
    </td></tr>`).join('');

  return {
    subject: 'Your build has been updated',
    html: `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"></head>
      <body style="margin:0;background:#090909;color:#f4f4f4;font:16px/1.55 Arial,sans-serif">
      <table role="presentation" width="100%" cellspacing="0" cellpadding="0" bgcolor="#090909"><tr><td align="center" style="padding:24px 12px">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" bgcolor="#151515" style="max-width:600px;border:1px solid #353535;border-top:4px solid #e8b800;text-align:left">
          <tr><td style="padding:30px 24px">
            <div style="color:#e8b800;font-size:15px;font-weight:bold;letter-spacing:3px">WHO'S STEERING</div>
            <h1 style="margin:14px 0 10px;font:bold italic 32px/1.1 'Arial Narrow',Arial,sans-serif;text-transform:uppercase;color:#fff">Your build has been updated</h1>
            <p style="color:#e8b800;letter-spacing:1px">ORDER #${escapeHtml(orderNumber)}</p>
            <p style="color:#e2e2e2">${test ? 'This is a test using a sample build.' : 'We corrected the details for your order. Please review your build below.'}</p>
            <table role="presentation" width="100%" cellspacing="0" cellpadding="0">${sections}</table>
            <p style="color:#e2e2e2">Need another correction? Reply to this email and we’ll help.</p>
            <a href="https://whossteering.com/" style="display:inline-block;background:#e8b800;color:#111;padding:11px 18px;font-weight:bold;text-decoration:none">Visit Who’s Steering</a>
          </td></tr>
        </table>
      </td></tr></table></body></html>`,
  };
}

function sendBuildUpdateTest(to) {
  return sendEmail({
    to,
    ...buildUpdateEmail({
      test: true,
      orderNumber: 'DEMO-001',
      builds: [{
        name: 'Audi B9 Custom Steering Wheel',
        detail: 'Flat-bottom wheel with black Alcantara side grips',
        fields: [['Vehicle model', 'Audi S4'], ['Vehicle year', '2021'], ['Stitch color', 'Red']],
      }],
    }),
  });
}

module.exports = { buildUpdateEmail, sendBuildUpdateTest };
