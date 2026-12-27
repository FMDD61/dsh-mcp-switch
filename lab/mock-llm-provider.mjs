/**
 * Scripted mock LLM adapter for lab/mock-model-e2e.mjs.
 *
 * It is a real `LlmAdapter` registered on the mock provider `mock`, so the host
 * runs its real agent loop, tool registry and session persistence. The adapter
 * never reads a provider key and never opens a network connection; it only emits
 * a deterministic tool-call / final-text sequence based on how many tool results
 * are already in the request history.
 *
 * Test-only; never imported by the published plugin.
 */
import { appendFileSync } from 'node:fs';
import { LlmAdapter } from '@deepseek-ai/dsh-llm';

const traceFile = process.env.MOCK_MODEL_TRACE;
function trace(value) {
  if (traceFile) appendFileSync(traceFile, JSON.stringify(value) + '\n');
}

async function* textResponse(text) {
  yield { type: 'block-start', index: 0, blockType: 'text' };
  yield { type: 'text-delta', index: 0, text };
  yield { type: 'block-end', index: 0, block: { type: 'text', text } };
  yield { type: 'usage', usage: { inputTokens: 1, outputTokens: 1 } };
  yield { type: 'finish', reason: { kind: 'stop' } };
}

async function* toolCallResponse(name, args, id) {
  const raw = JSON.stringify(args);
  yield { type: 'block-start', index: 0, blockType: 'tool-call' };
  yield { type: 'tool-call-delta', index: 0, id, name, argumentsDelta: raw };
  yield { type: 'block-end', index: 0, block: { type: 'tool-call', id, name, arguments: raw } };
  yield { type: 'usage', usage: { inputTokens: 1, outputTokens: 1 } };
  yield { type: 'finish', reason: { kind: 'tool-calls' } };
}

class MockModelAdapter extends LlmAdapter {
  async *stream(options) {
    const toolNames = (options.tools ?? []).map((tool) => tool.name);
    const mcpTools = toolNames.filter((name) => name.startsWith('mcp_'));
    const toolResults = options.messages.filter((message) => message.role === 'tool');
    trace({
      purpose: options.purpose ?? null,
      model: options.model,
      mcpTools,
      toolResultCount: toolResults.length,
      lastToolResult: toolResults.at(-1)?.content ?? null,
    });

    // Auxiliary calls (title/compaction/etc.) and any tool-less request get a plain answer.
    if (options.purpose !== undefined || !toolNames.includes('mcp_servers')) {
      yield* textResponse('MOCK-MODEL-AUX');
      return;
    }
    if (toolResults.length === 0) {
      yield* toolCallResponse('mcp_servers', { includeTools: true }, 'call_mock_0');
      return;
    }
    if (toolResults.length === 1) {
      yield* toolCallResponse('mcp_detail', { server: 'fake', tool: 'echo' }, 'call_mock_1');
      return;
    }
    if (toolResults.length === 2) {
      yield* toolCallResponse('mcp_call', { server: 'fake', tool: 'echo', arguments: { text: 'mock-model-e2e' } }, 'call_mock_2');
      return;
    }
    yield* textResponse('MOCK-MODEL-E2E OK');
  }
}

export const name = 'mock-model-provider';
export const inject = ['llm'];

export function apply(ctx) {
  ctx.llm.registerAdapter(['mock'], new MockModelAdapter());
}
