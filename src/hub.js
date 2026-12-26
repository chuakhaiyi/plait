// Plait's own MCP server. It is how one AI in a chat reaches the others and your saved work.
// Local only, and each turn gets its own token that dies with the turn.
const http = require('node:http'), crypto = require('node:crypto');

// Built for each request from what is connected right now: [{ id, about }].
const tools = ais => [
  ...(!ais.length ? [] : [
  { name: 'ask_ai', description: `Ask one of the user's other AIs and get its full answer. Good for a second opinion, a review, or a different approach. It sees only what you write, so include everything it needs. Connected now:\n${ais.map(a => `- ${a.id}: ${a.about}`).join('\n')}`,
    inputSchema: { type: 'object', properties: { ai: { type: 'string', enum: ais.map(a => a.id) }, question: { type: 'string' } }, required: ['ai', 'question'] } },
  { name: 'run_agents', description: `Give separate parts of a larger task to several AIs at the same time, and get every report back. Use it when a task has 2 to 8 parts that do not depend on each other. For a small task do the work yourself. An agent sees only its brief, can read files in the working folder and search the web, and cannot change files. Agents:\n${ais.map(a => `- ${a.id}: ${a.about}`).join('\n')}\n- self: another copy of you`,
    inputSchema: { type: 'object', properties: { tasks: { type: 'array', minItems: 2, maxItems: 8, items: { type: 'object', properties: { ai: { type: 'string', enum: ['self', ...ais.map(a => a.id)] }, title: { type: 'string', description: 'A few words' }, brief: { type: 'string', description: 'Everything the agent needs' } }, required: ['ai', 'title', 'brief'] } } }, required: ['tasks'] } }]),
  { name: 'search_work', description: 'Search the user\'s earlier conversations saved in Plait, across all their AIs. Returns ids and titles.',
    inputSchema: { type: 'object', properties: { query: { type: 'string' } }, required: ['query'] } },
  { name: 'read_work', description: 'Read one earlier conversation from Plait by the id that search_work returned.',
    inputSchema: { type: 'object', properties: { id: { type: 'string' } }, required: ['id'] } },
];

function createHub(callTool, others) {
  const turns = new Map();
  const server = http.createServer((req, res) => {
    const turn = turns.get((req.headers.authorization || '').replace(/^Bearer /, ''));
    if (!turn) return res.writeHead(401).end();
    if (req.method !== 'POST') return res.writeHead(405).end();
    let body = '';
    req.setEncoding('utf8').on('data', d => { body += d; if (body.length > 5e6) req.destroy(); }).on('end', async () => {
      let j; try { j = JSON.parse(body); } catch { return res.writeHead(400).end(); }
      if (j.id === undefined) return res.writeHead(202).end();
      const reply = o => JSON.stringify({ jsonrpc: '2.0', id: j.id, ...o });
      const now = o => res.writeHead(200, { 'content-type': 'application/json' }).end(reply(o));
      if (j.method === 'initialize') return now({ result: { protocolVersion: j.params?.protocolVersion || '2025-06-18', capabilities: { tools: {} }, serverInfo: { name: 'plait', version: '0.1.0' } } });
      if (j.method === 'ping') return now({ result: {} });
      if (j.method === 'tools/list') return now({ result: { tools: tools(others(turn)) } });
      if (j.method !== 'tools/call') return now({ error: { code: -32601, message: 'Unknown method' } });
      // Another AI can take minutes to answer, so keep the line open with a stream.
      res.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-cache' });
      res.write(': working\n\n');
      const beat = setInterval(() => res.write(': working\n\n'), 10000);
      let result;
      try { result = { content: [{ type: 'text', text: await callTool(turn, j.params.name, j.params.arguments || {}) }] }; }
      catch (e) { result = { isError: true, content: [{ type: 'text', text: e.message }] }; }
      clearInterval(beat);
      res.end(`event: message\ndata: ${reply({ result })}\n\n`);
    });
  });
  const ready = new Promise((ok, no) => server.once('error', no).listen(0, '127.0.0.1', () => ok(`http://127.0.0.1:${server.address().port}/mcp`)));
  return {
    async open(turn) { const token = crypto.randomBytes(24).toString('hex'); turns.set(token, turn); return { url: await ready, token, close: () => turns.delete(token) }; },
    close: () => { server.closeAllConnections(); server.close(); },
  };
}
module.exports = { createHub, tools };
