const test = require('node:test');
const assert = require('node:assert/strict');
const { createApp } = require('./app');

test('GET /health returns database status', async () => {
  const server = createApp(async () => ({ rows: [{ ok: 1 }] }));
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();

  const res = await fetch(`http://127.0.0.1:${port}/health`);
  const body = await res.json();

  assert.equal(res.status, 200);
  assert.equal(body.db, 'up');
  assert.equal(body.ok, 1);

  await new Promise((resolve) => server.close(resolve));
});
