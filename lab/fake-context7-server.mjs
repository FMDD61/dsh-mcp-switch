/**
 * 最小 context7 形状的 MCP 服务器（stdio，行分隔 JSON-RPC 2.0）—— 只给 mock live 用。
 *
 * 与 lab/fake-mcp-server.mjs 分开，避免改变默认套件看到的工具数量/名字。
 * 暴露 connection-smoke 与 state-smoke 需要的两个工具：resolve-library-id、query-docs；
 * 二者都校验必填参数，缺参数时回 MCP isError，让缺参数路径也有真实协议形状。
 */

const TOOLS = [
  {
    name: 'resolve-library-id',
    description: 'Resolve a library name to a Context7 library ID (mock).',
    inputSchema: {
      type: 'object',
      properties: {
        libraryName: { type: 'string' },
        query: { type: 'string' },
      },
      required: ['query', 'libraryName'],
    },
  },
  {
    name: 'query-docs',
    description: 'Query documentation for a resolved library ID (mock).',
    inputSchema: {
      type: 'object',
      properties: {
        libraryId: { type: 'string' },
        query: { type: 'string' },
      },
      required: ['libraryId', 'query'],
    },
  },
];

const send = (message) => process.stdout.write(JSON.stringify(message) + '\n');

function invalid(message) {
  return {
    isError: true,
    content: [{ type: 'text', text: 'Input validation error: ' + message }],
  };
}

function handle(message) {
  const { id, method, params } = message;
  if (id === undefined) return; // notification

  if (method === 'initialize') {
    send({
      jsonrpc: '2.0',
      id,
      result: {
        protocolVersion: params?.protocolVersion ?? '2025-06-18',
        capabilities: { tools: {} },
        serverInfo: { name: 'fake-context7', version: '1.0.0' },
        instructions: 'Mock context7 server for hermetic live tests.',
      },
    });
    return;
  }
  if (method === 'ping') {
    send({ jsonrpc: '2.0', id, result: {} });
    return;
  }
  if (method === 'tools/list') {
    send({ jsonrpc: '2.0', id, result: { tools: TOOLS } });
    return;
  }
  if (method === 'tools/call') {
    const name = params?.name;
    const args = params?.arguments ?? {};
    if (name === 'resolve-library-id') {
      if (typeof args.libraryName !== 'string' || typeof args.query !== 'string') {
        send({ jsonrpc: '2.0', id, result: invalid('libraryName and query are required strings') });
        return;
      }
      send({
        jsonrpc: '2.0',
        id,
        result: {
          content: [{ type: 'text', text: 'Library ID: /facebook/react\nTitle: React\nSnippets: 42' }],
        },
      });
      return;
    }
    if (name === 'query-docs') {
      if (typeof args.libraryId !== 'string' || typeof args.query !== 'string') {
        send({ jsonrpc: '2.0', id, result: invalid('libraryId and query are required strings') });
        return;
      }
      send({
        jsonrpc: '2.0',
        id,
        result: {
          content: [{ type: 'text', text: 'Mock documentation for ' + args.libraryId + ': ' + args.query }],
        },
      });
      return;
    }
    send({ jsonrpc: '2.0', id, error: { code: -32602, message: 'Unknown tool: ' + String(name) } });
    return;
  }
  // 未实现的方法必须明确报 -32601，让客户端回退而不是挂死。
  send({ jsonrpc: '2.0', id, error: { code: -32601, message: 'Method not found: ' + String(method) } });
}

let buffer = '';
process.stdin.setEncoding('utf8');
process.stdin.on('data', (chunk) => {
  buffer += chunk;
  let index;
  while ((index = buffer.indexOf('\n')) >= 0) {
    const line = buffer.slice(0, index).trim();
    buffer = buffer.slice(index + 1);
    if (line === '') continue;
    try {
      handle(JSON.parse(line));
    } catch (error) {
      process.stderr.write('fake-context7: bad message: ' + String(error) + '\n');
    }
  }
});
