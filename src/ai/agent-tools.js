// Agent tools backed by Fang's core modules (memory, roles).
import { registerTool } from './tool-registry.js';
import { saveMemory, searchMemory } from '../core/memory.js';

// Memory tools are bound to the conversation they run in, so the model can
// never read or write another user's memories.
export function memoryToolsFor({ chatId, userId, isGroup }) {
  const userScope = !isGroup && userId ? { scope: 'user', scopeId: userId } : null;
  const chatScope = { scope: 'chat', scopeId: chatId };

  return [
    {
      name: 'save_memory',
      label: 'Save Memory',
      description:
        'Save a durable fact about the user or this chat (preference, goal, decision). Secrets are refused.',
      parameters: {
        type: 'object',
        properties: {
          text: { type: 'string', description: 'The fact, short and self-contained' },
          type: {
            type: 'string',
            enum: ['preference', 'fact', 'goal', 'decision', 'episode'],
          },
        },
        required: ['text'],
      },
      execute: async (_toolCallId, { text, type = 'fact' }) => {
        const target = userScope || chatScope;
        const saved = saveMemory({ ...target, type, text });
        return {
          content: [
            {
              type: 'text',
              text: saved ? `Saved to memory (#${saved.id}${saved.updated ? ', updated' : ''}).` : 'Nothing saved.',
            },
          ],
        };
      },
    },
    {
      name: 'search_memory',
      label: 'Search Memory',
      description: 'Search stored memories relevant to a query.',
      parameters: {
        type: 'object',
        properties: {
          query: { type: 'string', description: 'What to look for' },
        },
        required: ['query'],
      },
      execute: async (_toolCallId, { query }) => {
        const scopes = userScope ? [userScope, chatScope] : [chatScope];
        const found = [];
        for (const scope of scopes) {
          for (const row of searchMemory(query, { ...scope, limit: 5 })) {
            found.push(`- (${row.type}) ${row.text}`);
          }
        }
        return {
          content: [{ type: 'text', text: found.length ? found.join('\n') : 'No memories found.' }],
          details: { count: found.length },
        };
      },
    },
  ];
}

export function registerAgentTools() {
  // Global (conversation-independent) tools go here.
  for (const tool of subagentTools()) registerTool(tool);
}

// Delegates a focused task to a child agent (read-only tools).
function subagentTools() {
  return [
    {
      name: 'delegate',
      label: 'Delegate',
      description:
        'Spawn a focused sub-agent with read-only tools and return its answer. Roles: scout, researcher, reviewer, oracle.',
      parameters: {
        type: 'object',
        properties: {
          task: { type: 'string', description: 'The task for the sub-agent' },
          role: {
            type: 'string',
            enum: ['scout', 'researcher', 'reviewer', 'oracle'],
          },
        },
        required: ['task'],
      },
      execute: async (_toolCallId, { task, role = 'scout' }) => {
        const { runSubagent } = await import('./subagent.js');
        const answer = await runSubagent(task, role);
        return {
          content: [{ type: 'text', text: answer || 'The sub-agent returned nothing.' }],
          details: { role },
        };
      },
    },
  ];
}
