// Pi community extensions for Fang.
//
// These packages are Pi extensions: they register tools through the Pi host.
// Fang has no Pi host, so each one is adopted only if it exports something
// AgentTool-shaped ({ name, execute }) we can register directly. Otherwise it
// is skipped with a note and stays available for the future Pi-host bridge.
//
// Curated set:
//   @earendil-works/pi-codemode   sandboxed JS that calls injected tools (integrated below)
//   pi-mcp-extension             MCP servers as tools
//   pi-observational-memory      tiered compaction / long-term observations
//   @getpipher/vision            vision delegation for text-only models
import vm from 'node:vm';
import { getRegisteredTools, registerTool } from './tool-registry.js';

// Curated set (grouped by purpose):
//   Observability:      pi-langfuse
//   Interaction:        @johnnywu/pi-ask, @alexshpunt/pi-ask
//   Models/providers:   pi-litellm, @commandcode/pi-commandcode-provider,
//                       pi-codex-dual, pi-openai-codex-fast
//   Context/memory:     @thgilciffart/pi-compaction, pi-context-firewall,
//                       pi-files-touched, @jackice/pi-memory-rust
//   Search/tools:       @guwidoe/pi-web-search, pi-image-gen-google,
//                       pi-excalidraw, pi-codebase-memory-mcp,
//                       pi-mcp-extension, pi-observational-memory
//   Messaging/sync:     @roshnicdave/telecode, @wuyaos/pi-sync
//   Safety/workflow:    pi-cloakpipe, @supierior/pi-rules, @gonrocca/zero-pi,
//                       pi-persona, @getpipher/vision
//   UI:                 pi-one-ui, pi-candy, pi-currency
const COMMUNITY_EXTENSIONS = [
  { pkg: 'pi-langfuse', purpose: 'Langfuse tracing' },
  { pkg: '@johnnywu/pi-ask', purpose: 'ask-the-user tool' },
  { pkg: '@alexshpunt/pi-ask', purpose: 'ask-the-user tool' },
  { pkg: 'pi-litellm', purpose: 'LiteLLM provider' },
  { pkg: '@commandcode/pi-commandcode-provider', purpose: 'CommandCode provider' },
  { pkg: 'pi-codex-dual', purpose: 'dual Codex accounts' },
  { pkg: 'pi-openai-codex-fast', purpose: 'fast Codex models' },
  { pkg: '@thgilciffart/pi-compaction', purpose: 'compaction settings' },
  { pkg: 'pi-context-firewall', purpose: 'noisy output filter' },
  { pkg: 'pi-files-touched', purpose: 'file activity tracking' },
  { pkg: '@jackice/pi-memory-rust', purpose: 'persistent memory' },
  { pkg: '@guwidoe/pi-web-search', purpose: 'web search' },
  { pkg: 'pi-image-gen-google', purpose: 'Google image generation' },
  { pkg: 'pi-excalidraw', purpose: 'Excalidraw diagrams' },
  { pkg: 'pi-codebase-memory-mcp', purpose: 'codebase memory (MCP)' },
  { pkg: '@roshnicdave/telecode', purpose: 'Telegram bridge' },
  { pkg: '@wuyaos/pi-sync', purpose: 'WebDAV config sync' },
  { pkg: 'pi-cloakpipe', purpose: 'sensitive prompt masking' },
  { pkg: '@supierior/pi-rules', purpose: 'path-scoped rules' },
  { pkg: '@gonrocca/zero-pi', purpose: 'spec-driven workflow' },
  { pkg: 'pi-persona', purpose: 'identity swapping' },
  { pkg: 'pi-subagents', purpose: 'sub-agent delegation' },
  { pkg: 'oh-my-pi', purpose: 'multi-agent orchestration' },
  { pkg: 'pi-one-ui', purpose: 'UI theme' },
  { pkg: 'pi-candy', purpose: 'UI theme' },
  { pkg: 'pi-currency', purpose: 'UI currency' },
  { pkg: 'pi-mcp-extension', purpose: 'MCP servers as tools' },
  { pkg: 'pi-observational-memory', purpose: 'tiered memory compaction' },
  { pkg: '@getpipher/vision', purpose: 'vision delegation' },
];

function findTools(module) {
  const found = [];
  const visit = (value, depth = 0) => {
    if (!value || depth > 2) return;
    if (typeof value === 'object') {
      if (typeof value.name === 'string' && typeof value.execute === 'function') {
        found.push(value);
        return;
      }
      for (const child of Object.values(value)) visit(child, depth + 1);
    }
  };
  visit(module);
  return found;
}

// --- codemode -----------------------------------------------------------
// Sandboxed JavaScript whose only capability is calling Fang's tools.
const codemodeTool = {
  name: 'codemode',
  label: 'Code Mode',
  description:
    'Run a JavaScript snippet that can call tools. The script gets `tools` (tool name -> async function(args)) and must return a value.',
  parameters: {
    type: 'object',
    properties: {
      script: {
        type: 'string',
        description: 'JavaScript to run. Use `return` to produce the result.',
      },
    },
    required: ['script'],
  },
  execute: async (toolCallId, { script }) => {
    const tools = {};
    for (const tool of getRegisteredTools()) {
      if (tool.name === 'codemode') continue;
      tools[tool.name] = (args) => tool.execute(`${toolCallId}:${tool.name}`, args);
    }

    const sandbox = {
      tools,
      JSON,
      Math,
      Date,
      Promise,
      console: { log: () => {}, error: () => {}, warn: () => {} },
    };
    const context = vm.createContext(sandbox);

    try {
      const result = await vm.runInContext(`(async () => { ${script} })()`, context, {
        timeout: 30000,
      });
      return {
        content: [{ type: 'text', text: JSON.stringify(result ?? null, null, 2) }],
        details: { tools: Object.keys(tools) },
      };
    } catch (error) {
      throw new Error(`codemode failed: ${error?.message || error}`);
    }
  },
};

// --- loader ---------------------------------------------------------------
export async function registerCommunityExtensions() {
  registerTool(codemodeTool);

  let loaded = 0;
  let registered = 0;
  let skipped = 0;

  for (const extension of COMMUNITY_EXTENSIONS) {
    try {
      const module = await import(extension.pkg);
      const tools = findTools(module);
      if (!tools.length) {
        skipped += 1;
        continue;
      }
      for (const tool of tools) registerTool(tool);
      loaded += 1;
      registered += tools.length;
    } catch (error) {
      skipped += 1;
      if (error?.code !== 'ERR_MODULE_NOT_FOUND' && process.env.FANG_DEBUG) {
        console.warn(`[ AI ] ${extension.pkg} failed to load:`, error?.message || error);
      }
    }
  }

  console.log(
    `[ AI ] Pi community extensions: ${loaded} adopted (${registered} tools), ${skipped} skipped.`,
  );
}
