import { createApp } from '../../../server/app.js';

export const config = {
  api: { bodyParser: false, externalResolver: true },
};

let handle;

export default function handler(req, res) {
  if (!handle) {
    try {
      handle = createApp().callback();
    } catch (error) {
      res.status(503).json({ ResponseMetadata: { Error: { Message: error.message } } });
      return;
    }
  }
  req.url = req.url.replace(/^\/api(?=\/|\?|$)/, '') || '/';
  return handle(req, res);
}
