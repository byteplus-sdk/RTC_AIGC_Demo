const { timingSafeEqual } = require('node:crypto');

function authorizePages(req, res) {
  res.setHeader('Cache-Control', 'private, no-store');
  const password = process.env.DEMO_ACCESS_PASSWORD;
  if (!password?.trim()) {
    res.statusCode = 503;
    res.end('Set DEMO_ACCESS_PASSWORD in IGA Pages.');
    return false;
  }
  const expected = Buffer.from('Basic ' + Buffer.from('demo:' + password).toString('base64'));
  const actual = Buffer.from(req.headers.authorization || '');
  if (actual.length !== expected.length || !timingSafeEqual(actual, expected)) {
    res.statusCode = 401;
    res.setHeader('WWW-Authenticate', 'Basic realm="RTC Demo", charset="UTF-8"');
    res.end('Sign in to the RTC Demo.');
    return false;
  }
  const origin = req.headers.origin;
  const allowed = process.env.DEMO_WEB_ORIGIN || `https://${req.headers.host}`;
  if (origin !== undefined && origin !== allowed) {
    res.statusCode = 403;
    res.end('Unrecognized browser origin');
    return false;
  }
  return true;
}

module.exports = { authorizePages };
