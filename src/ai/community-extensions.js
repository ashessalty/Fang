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
import { getRegisteredTools, registerTool } from './fang-agent.js';

const COMMUNITY_EXTENSIONS = [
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

  for (const extension of COMMUNITY_EXTENSIONS) {
    try {
      const module = await import(extension.pkg);
      const tools = findTools(module);
      if (!tools.length) {
        console.log(
          `[ AI ] ${extension.pkg} loaded but exposes no direct tools (${extension.purpose}); skipped.`,
        );
        continue;
      }
      for (const tool of tools) registerTool(tool);
      console.log(`[ AI ] ${extension.pkg}: registered ${tools.length} tool(s).`);
    } catch (error) {
      if (error?.code === 'ERR_MODULE_NOT_FOUND') {
        console.log(`[ AI ] ${extension.pkg} not installed; skipped (${extension.purpose}).`);
      } else {
        console.warn(`[ AI ] ${extension.pkg} failed to load:`, error?.message || error);
      }
    }
  }
}
