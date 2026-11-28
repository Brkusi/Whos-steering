const { sendEmail } = require('./mail');

const { SITE, escapeHtml, emailHeading, emailButton, emailOrderNumber } = require('./email-theme');

function buildUpdateEmail({ orderNumber, builds, changes = [], test = false }) {
  const sections = builds.map(build => `
    <tr><td style="padding:18px 0;border-top:1px solid #353535">
      <strong style="color:#fff">${escapeHtml(build.name)}</strong>
      ${build.detail ? `<div style="margin-top:8px;color:#e2e2e2">${escapeHtml(build.detail).replace(/\n/g, '<br>')}</div>` : ''}
      ${build.fields.map(([label, value]) => `<div style="margin-top:6px;color:#e2e2e2"><strong>${escapeHtml(label)}</strong> &nbsp; ${escapeHtml(value)}</div>`).join('')}
    </td></tr>`).join('');

  const changeList = changes.map(change => change.fields
    ? `<li><strong>${escapeHtml(change.build)}</strong><ul>${change.fields.map(({ label, value }) => `<li>${escapeHtml(label)}: ${escapeHtml(value)}</li>`).join('')}</ul></li>`
    : `<li>${escapeHtml(change.label)} updated</li>`).join('');
  return {
    subject: 'Your build has been updated',
    html: `${emailHeading('Your build has been updated')}
      <p>${emailOrderNumber(orderNumber)}</p>
      <p>${test ? 'This is a test using a sample build.' : 'We corrected the details for your order. Please review your build below.'}</p>
      ${changeList ? `<h2 style="color:#e8b800">What changed</h2><ul style="padding-left:22px">${changeList}</ul>` : ''}
      <table role="presentation" width="100%" cellspacing="0" cellpadding="0">${sections}</table>
      <p>Need another correction? Reply to this email and we’ll help.</p>
      ${emailButton('Visit Who’s Steering', `${SITE}/`)}`,
  };
}

function sendBuildUpdateTest(to) {
  return sendEmail({
    to,
    ...buildUpdateEmail({
      test: true,
      orderNumber: 'DEMO-001',
      changes: [{ build: 'Audi B9 Custom Steering Wheel', fields: [{ label: 'Stitch color', value: 'Red' }] }],
      builds: [{
        name: 'Audi B9 Custom Steering Wheel',
        detail: 'Flat-bottom wheel with black Alcantara side grips',
        fields: [['Vehicle model', 'Audi S4'], ['Vehicle year', '2021'], ['Stitch color', 'Red']],
      }],
    }),
  });
}

module.exports = { buildUpdateEmail, sendBuildUpdateTest };
