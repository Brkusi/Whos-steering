const SITE = 'https://whossteering.com';
const escapeHtml = value => String(value).replace(/[&<>"']/g, char => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
})[char]);

const emailHeading = title => `<h1 style="margin:0 0 16px;color:#e8b800;font:italic 900 36px/1.05 'Barlow Condensed','Arial Narrow',Arial,sans-serif;text-transform:uppercase">${escapeHtml(title)}</h1>`;

const emailButton = (label, url) => `<a href="${escapeHtml(url)}" style="display:inline-block;margin-top:8px;padding:12px 20px;background:#e8b800;color:#101010;border:1px solid #e8b800;font:700 17px/1.1 Rajdhani,Arial,sans-serif;text-decoration:none;text-transform:uppercase">${escapeHtml(label)}</a>`;

function themedEmail(subject, content) {
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${escapeHtml(subject)}</title>
  <style>
    @import url('https://fonts.googleapis.com/css2?family=Barlow+Condensed:ital,wght@1,900&family=Orbitron:wght@700&family=Rajdhani:wght@500;600;700&display=swap');
    .ws-content h1, .ws-content h2 {color:#e8b800;font-family:'Barlow Condensed','Arial Narrow',Arial,sans-serif;font-weight:900;font-style:italic;text-transform:uppercase;line-height:1.05}
    .ws-content p {margin:0 0 15px}
    .ws-content a {color:#e8b800}
    .ws-content pre {white-space:pre-wrap;overflow-wrap:anywhere;color:#f4f4f4}
  </style>
</head>
<body style="margin:0;padding:0;background:#0d0d0d;color:#f4f4f4">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" bgcolor="#0d0d0d"><tr><td align="center" style="padding:24px 12px">
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" bgcolor="#181818" style="max-width:600px;border:1px solid #393939;border-top:4px solid #e8b800;text-align:left">
      <tr><td bgcolor="#101010" style="padding:19px 26px;border-bottom:1px solid #393939">
        <a href="${SITE}/" style="color:#e8b800;text-decoration:none"><img src="${SITE}/ws-logo.png" alt="Who's Steering" width="138" style="display:block;width:138px;height:auto;border:0;color:#e8b800;font:italic bold 20px Arial,sans-serif"></a>
      </td></tr>
      <tr><td class="ws-content" style="padding:26px;color:#f4f4f4;font:600 17px/1.5 Rajdhani,Arial,sans-serif;overflow-wrap:anywhere">${content}</td></tr>
      <tr><td bgcolor="#101010" style="padding:13px 26px;border-top:1px solid #393939;color:#e8b800;font:700 13px/1.4 Rajdhani,Arial,sans-serif;letter-spacing:1px;text-transform:uppercase">Who's Steering</td></tr>
    </table>
  </td></tr></table>
</body>
</html>`;
}

const emailOrderNumber = orderNumber => `<span style="color:#e8b800;font:700 14px/1.4 Orbitron,Arial,sans-serif;letter-spacing:1px">ORDER #${escapeHtml(orderNumber)}</span>`;

module.exports = { SITE, escapeHtml, emailHeading, emailButton, emailOrderNumber, themedEmail };
