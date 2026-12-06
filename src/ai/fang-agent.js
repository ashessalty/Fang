// Fang's AI brain: pi-ai for the LLM API, pi-agent-core for the agent loop.
//
// Configuration (env):
//   FANG_AI_PROVIDER  provider id, e.g. openai, anthropic, openrouter
//   FANG_AI_MODEL     model id, e.g. gpt-4o-mini, claude-sonnet-4-5
//   FANG_AI_SYSTEM_PROMPT, FANG_AI_MAX_HISTORY
// Provider API keys are the standard pi-ai env vars (OPENAI_API_KEY, ...).
import { Agent } from '@earendil-works/pi-agent-core';
import { builtinModels } from '@earendil-works/pi-ai/providers/all';
import { getCredentialStore } from './credential-store.js';
import { checkPermission } from '../security/permissions.js';

const DEFAULT_PROMPT = `You are Fang, an AI agent living inside WhatsApp.
You are helpful, direct and concise. Keep replies short enough to read in a chat.
You can use tools when they are available. Never invent tool results.`;

let models = null;
let model = null;
const agents = new Map();
const registeredTools = [];
let toolsReady = false;

// Register an AgentTool (from pi-agent-core) for every Fang agent.
export function registerTool(tool) {
  if (tool?.name && !registeredTools.some((t) => t.name === tool.name)) {
    registeredTools.push(tool);
  }
  for (const agent of agents.values()) {
    if (!agent.state.tools.some((t) => t.name === tool.name)) {
      agent.state.tools = [...agent.state.tools, tool];
    }
  }
}

export function getRegisteredTools() {
  return registeredTools;
}

// Loads the built-in tool set once (web search, then pi-web-access if present).
async function ensureTools() {
  if (toolsReady) return;
  toolsReady = true;
  const { registerWebTools, registerPiWebAccess } = await import('./tools.js');
  registerWebTools();
  await registerPiWebAccess();
  const { registerCommunityExtensions } = await import('./community-extensions.js');
  await registerCommunityExtensions();
}

async function initAI() {
  if (models) return;
  models = builtinModels({ credentials: getCredentialStore() });

  const provider = process.env.FANG_AI_PROVIDER || 'openrouter';
  let modelId = process.env.FANG_AI_MODEL || '';

  if (modelId) model = models.getModel(provider, modelId);

  if (!model) {
    // Dynamic providers (OpenRouter...) list models at runtime.
    await models.refresh({ providers: [provider] }).catch(() => {});
    if (modelId) model = models.getModel(provider, modelId);
    if (!model) {
      const available = models.getModels(provider);
      const preferred = [
        'anthropic/claude-sonnet-4.5',
        'openai/gpt-4o-mini',
        'google/gemini-2.5-flash',
      ];
      model = available.find((m) => preferred.includes(m.id)) || available[0];
      modelId = model?.id;
    }
  }

  if (!model) {
    throw new Error(
      `AI model not found: ${provider}/${modelId || '(none)'}. Check FANG_AI_PROVIDER/FANG_AI_MODEL and the provider API key.`,
    );
  }
  aiLog(`[ AI ] Using ${provider}/${model.id}`);
}

// Console output is suppressed while the terminal interface owns the screen.
function aiLog(message) {
  if (!global.tuiActive) console.log(message);
}

// The shared provider/model collection (used by /login and /logout).
export async function getModels() {
  await initAI();
  return models;
}

function maxHistory() {
  const value = parseInt(process.env.FANG_AI_MAX_HISTORY || '40', 10);
  return Number.isFinite(value) && value > 0 ? value : 40;
}

function savedMessages(chat) {
  return global.db?.data?.ai?.chats?.[chat] || [];
}

function persistMessages(chat, messages) {
  if (!global.db?.data) return;
  global.db.data.ai = global.db.data.ai || { chats: {} };
  global.db.data.ai.chats[chat] = JSON.parse(
    JSON.stringify(messages.slice(-maxHistory())),
  );
}

export async function getAgentForChat(chat) {
  await initAI();
  await ensureTools();
  if (agents.has(chat)) return agents.get(chat);

  const agent = new Agent({
    initialState: {
      systemPrompt: process.env.FANG_AI_SYSTEM_PROMPT || DEFAULT_PROMPT,
      model,
      tools: [...registeredTools],
    },
    streamFn: models.streamSimple.bind(models),
  });

  // Every tool call goes through the permission policy.
  agent.beforeToolCall = async ({ toolCall, args }) => {
    const result = await checkPermission(toolCall.name, args, { chat });
    if (!result.allowed) {
      return { block: true, reason: result.reason || 'not permitted' };
    }
  };

  const history = savedMessages(chat);
  if (history.length) agent.state.messages = history;

  agents.set(chat, agent);
  return agent;
}

function extractText(messages) {
  const last = [...messages].reverse().find((message) => message.role === 'assistant');
  if (!last) return '';
  if (typeof last.content === 'string') return last.content.trim();
  if (!Array.isArray(last.content)) return '';
  return last.content
    .filter((block) => block?.type === 'text')
    .map((block) => block.text)
    .join('\n')
    .trim();
}

export async function askFang(chat, text) {
  const agent = await getAgentForChat(chat);
  await agent.prompt(text);
  const messages = agent.state.messages;
  persistMessages(chat, messages);
  return extractText(messages);
}

export function resetAgent(chat) {
  agents.delete(chat);
  if (global.db?.data?.ai?.chats) delete global.db.data.ai.chats[chat];
}
