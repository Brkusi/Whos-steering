const SITE = 'https://whossteering.com';
const escapeHtml = value => String(value).replace(/[&<>"']/g, char => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
})[char]);

const emailHeading = title => `<h1 class="ws-heading" style="margin:0 0 14px;color:#f3c321;font:italic 900 29px/1.13 'Barlow Condensed','Arial Narrow',Arial,sans-serif">${escapeHtml(title)}</h1>`;

const emailButton = (label, url) => `<a class="ws-action" href="${escapeHtml(url)}" style="display:inline-block;margin:3px 0 16px;padding:13px 18px;background-color:#e8b800;color:#101010;border:1px solid #e8b800;border-radius:4px;font:700 16px/1.15 Rajdhani,Arial,sans-serif;text-decoration:none">${escapeHtml(label)}</a>`;

function themedEmail(subject, content) {
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="color-scheme" content="dark light">
  <meta name="supported-color-schemes" content="dark light">
  <title>${escapeHtml(subject)}</title>
  <style>
    @import url('https://fonts.googleapis.com/css2?family=Barlow+Condensed:ital,wght@1,900&family=Orbitron:wght@700&family=Rajdhani:wght@500;600;700&display=swap');
    :root {color-scheme:dark light;supported-color-schemes:dark light}
    .ws-content h2 {color:#f3c321;font-family:'Barlow Condensed','Arial Narrow',Arial,sans-serif;font-weight:900;font-style:italic;line-height:1.15}
    .ws-content p {margin:0 0 12px}
    .ws-content a {color:#f3c321}
    .ws-content pre {white-space:pre-wrap;overflow-wrap:anywhere;color:#f4f4f4}
    @media only screen and (max-width:480px) {
      .ws-email-gutter {padding:8px 6px!important}
      .ws-content {padding:17px 15px!important}
      .ws-heading {font-size:25px!important}
      .ws-action {display:block!important;text-align:center!important}
    }
  </style>
</head>
<body style="margin:0;padding:0;background:#0d0d0d;color:#f4f4f4">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" bgcolor="#0d0d0d"><tr><td class="ws-email-gutter" align="center" style="padding:16px 10px">
    <!--[if mso]><table role="presentation" width="520" cellspacing="0" cellpadding="0"><tr><td><![endif]-->
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" bgcolor="#181818" style="width:100%;max-width:520px;border:1px solid #393939;border-top:3px solid #e8b800;text-align:left">
      <tr><td bgcolor="#101010" style="padding:0 18px;border-bottom:1px solid #393939;background-color:#101010;background-image:linear-gradient(#101010,#101010)">
        <a href="${SITE}/" style="display:inline-block;color:#e8b800;text-decoration:none"><img src="${SITE}/ws-logo.png" alt="Who's Steering" width="100" height="75" style="display:block;width:100px;height:75px;border:0;color:#e8b800;font:italic bold 15px Arial,sans-serif"></a>
      </td></tr>
      <tr><td class="ws-content" bgcolor="#181818" style="padding:19px 20px;color:#f4f4f4;font:500 16px/1.45 Rajdhani,Arial,sans-serif;overflow-wrap:anywhere">${content}</td></tr>
      <tr><td bgcolor="#101010" style="padding:10px 18px;border-top:1px solid #393939;color:#f3c321;font:700 12px/1.4 Rajdhani,Arial,sans-serif;letter-spacing:.06em">WHO’S STEERING</td></tr>
    </table>
    <!--[if mso]></td></tr></table><![endif]-->
  </td></tr></table>
</body>
</html>`;
}

const emailOrderNumber = orderNumber => `<span style="color:#f3c321;font:700 12px/1.4 Orbitron,Arial,sans-serif;letter-spacing:.06em">ORDER #${escapeHtml(orderNumber)}</span>`;

module.exports = { SITE, escapeHtml, emailHeading, emailButton, emailOrderNumber, themedEmail };
