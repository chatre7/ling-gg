const express = require('express');
const path = require('path');

function createApiRouter(getMessagesUseCase, chatSummarizer = null, summaryRepository = null) {
  const router = express.Router();

  function parseMessageFilters(req, defaultLimit = 50) {
    const { groupId, date, startDate, endDate, type } = req.query;
    const limit = parseInt(req.query.limit) || defaultLimit;
    const offset = parseInt(req.query.offset) || 0;
    return { groupId, date, startDate, endDate, type, limit, offset };
  }

  router.get('/messages', async (req, res) => {
    try {
      const messages = await getMessagesUseCase.execute(parseMessageFilters(req));
      res.json(messages);
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  router.get('/export', async (req, res) => {
    try {
      const filters = parseMessageFilters(req, 10000);
      filters.limit = parseInt(req.query.limit) || 10000;
      filters.offset = parseInt(req.query.offset) || 0;
      const messages = await getMessagesUseCase.execute(filters);
      const suffix = filters.date || new Date().toISOString().slice(0, 10);
      res.setHeader('Content-Disposition', `attachment; filename="line-export-${suffix}.json"`);
      res.json(messages);
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  router.post('/summary', async (req, res) => {
    try {
      if (!chatSummarizer) {
        return res.status(503).json({ error: 'Summary service is not configured' });
      }
      const filters = parseMessageFilters(req, 10000);
      filters.limit = parseInt(req.query.limit) || 10000;
      filters.offset = parseInt(req.query.offset) || 0;
      const messages = await getMessagesUseCase.execute(filters);
      const summaryOptions = {
        prompt: req.body && req.body.prompt,
        preset: req.body && req.body.preset,
      };
      const summary = await chatSummarizer.summarize(messages, summaryOptions);
      let savedSummary = null;
      if (summaryRepository) {
        savedSummary = await summaryRepository.save({
          groupId: filters.groupId,
          summary,
          preset: summaryOptions.preset,
          prompt: summaryOptions.prompt,
          source: 'manual',
          messageCount: messages.length,
          startDate: filters.startDate ? new Date(filters.startDate) : (filters.date ? new Date(filters.date) : undefined),
          endDate: filters.endDate ? new Date(filters.endDate) : undefined,
          filters,
        });
      }
      res.json({ summary, messageCount: messages.length, preset: summaryOptions.preset, ...(savedSummary && { summaryId: savedSummary.id }) });
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  router.get('/summaries', async (req, res) => {
    try {
      if (!summaryRepository) {
        return res.status(503).json({ error: 'Summary history is not configured' });
      }
      const { groupId, source, preset } = req.query;
      const limit = parseInt(req.query.limit) || 50;
      const offset = parseInt(req.query.offset) || 0;
      res.json(await summaryRepository.find({ groupId, source, preset, limit, offset }));
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  router.delete('/messages', async (req, res) => {
    try {
      const { groupId, date, type } = req.query;
      const result = await getMessagesUseCase.deleteMessages({ groupId, date, type });
      res.json(result);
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
