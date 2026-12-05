const http = require('node:http');

function sendJson(res, status, body) {
  const text = JSON.stringify(body);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(text)
  });
  res.end(text);
}

function createApp(query) {
  return http.createServer(async (req, res) => {
    if (req.url === '/') {
      sendJson(res, 200, { service: 'api', hint: 'GET /health' });
      return;
    }

    if (req.url === '/health') {
      try {
        const result = await query('SELECT 1 AS ok');
        sendJson(res, 200, { db: 'up', ok: result.rows[0].ok });
      } catch (error) {
        sendJson(res, 503, { db: 'down', error: error.message });
      }
      return;
    }

    sendJson(res, 404, { error: 'not found' });
  });
}

module.exports = { createApp };
