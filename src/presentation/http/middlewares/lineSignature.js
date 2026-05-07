const { validateSignature } = require('@line/bot-sdk');

function lineSignature(req, res, next) {
  const signature = req.headers['x-line-signature'];
  if (!signature) return res.sendStatus(401);
  const valid = validateSignature(req.rawBody, process.env.LINE_CHANNEL_SECRET, signature);
  if (!valid) return res.sendStatus(401);
  next();
}

module.exports = lineSignature;
