const express = require('express');
const path = require('path');
const lineSignature = require('./middlewares/lineSignature');
const createWebhookRouter = require('./routes/webhook');
const createApiRouter = require('./routes/api');

function createApp(saveMessageUseCase, getMessagesUseCase, chatSummarizer = null, summaryRepository = null) {
  const app = express();

  app.use(express.json({
    verify: (req, res, buf) => { req.rawBody = buf; },
  }));

  app.use('/webhook', lineSignature, createWebhookRouter(saveMessageUseCase));
  app.use('/api', createApiRouter(getMessagesUseCase, chatSummarizer, summaryRepository));
  app.use(express.static(path.join(__dirname, '../public')));

  return app;
}

module.exports = createApp;
