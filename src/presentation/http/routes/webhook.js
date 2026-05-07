const express = require('express');

function createWebhookRouter(saveMessageUseCase) {
  const router = express.Router();

  router.post('/', (req, res) => {
    res.sendStatus(200);
    const events = req.body.events || [];
    events.forEach(event => {
      if (event.type !== 'message' || event.source.type !== 'group') return;
      saveMessageUseCase.execute(event).catch(err => {
        console.error('SaveMessageUseCase error:', err);
      });
    });
  });

  return router;
}

module.exports = createWebhookRouter;
