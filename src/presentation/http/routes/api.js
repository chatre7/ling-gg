const express = require('express');
const path = require('path');

function createApiRouter(getMessagesUseCase) {
  const router = express.Router();

  router.get('/messages', async (req, res) => {
    try {
      const { groupId, date, type } = req.query;
      const limit = parseInt(req.query.limit) || 50;
      const offset = parseInt(req.query.offset) || 0;
      const messages = await getMessagesUseCase.execute({ groupId, date, type, limit, offset });
      res.json(messages);
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  router.get('/groups', async (req, res) => {
    try {
      res.json(await getMessagesUseCase.getGroups());
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  router.get('/files/:messageId', async (req, res) => {
    try {
      const message = await getMessagesUseCase.findById(req.params.messageId);
      if (!message || !message.filePath) return res.sendStatus(404);
      res.sendFile(path.resolve(message.filePath), err => {
        if (err && !res.headersSent) res.sendStatus(404);
      });
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  return router;
}

module.exports = createApiRouter;
