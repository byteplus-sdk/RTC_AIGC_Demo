import { authorizePages } from '../../../server/pagesAccess.js';
import { createApp } from '../../../server/app.js';

export const config = {
  api: { bodyParser: false, externalResolver: true },
};

let handle;

export default function handler(req, res) {
  const pages = process.env.DEMO_PAGES_BUILD === '1';
  if (pages && !authorizePages(req, res)) return;
  if (!handle) {
    const env = pages ? { ...process.env, BYTEPLUS_RTC_CLI_PATH: '' } : process.env;
    try {
      handle = createApp({ env, pages }).callback();
    } catch (error) {
      res.status(503).json({ ResponseMetadata: { Error: { Message: error.message } } });
      return;
    }
  }
  req.url = req.url.replace(/^\/api(?=\/|\?|$)/, '') || '/';
  return handle(req, res);
}
