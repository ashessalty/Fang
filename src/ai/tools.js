// Web tools for Fang's agent.
//
// Always available: web_search through the keyless DuckDuckGo HTML endpoint.
// When pi-web-access is installed, its provider-backed tools can be plugged
// in on top (see registerPiWebAccess below).
import { registerTool } from './tool-registry.js';

const DDG_URL = 'https://html.duckduckgo.com/html/';

function decodeEntities(text) {
  return text
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#x27;|&#39;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&nbsp;/g, ' ');
}

function stripTags(html) {
  return decodeEntities(html.replace(/<[^>]+>/g, '')).replace(/\s+/g, ' ').trim();
}

// Resolves DuckDuckGo redirect links (/l/?uddg=...) to the real URL.
function realUrl(href) {
  try {
    const url = new URL(href, 'https://duckduckgo.com');
    return url.searchParams.get('uddg') || url.href;
  } catch {
    return href;
  }
}

export async function duckDuckGoSearch(query, limit = 5) {
  const response = await fetch(DDG_URL, {
    method: 'POST',
    headers: {
      'content-type': 'application/x-www-form-urlencoded',
      'user-agent':
        'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36',
    },
    body: new URLSearchParams({ q: query }).toString(),
  });

  if (!response.ok) throw new Error(`Search failed: HTTP ${response.status}`);
  const html = await response.text();
  const results = [];

  const linkRe = /<a[^>]+class="result__a"[^>]+href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/g;
  const snippetRe = /<a[^>]+class="result__snippet"[^>]*>([\s\S]*?)<\/a>/g;
  const snippets = [...html.matchAll(snippetRe)].map((match) => stripTags(match[1]));

  let match;
  while ((match = linkRe.exec(html)) && results.length < limit) {
    results.push({
      title: stripTags(match[2]),
      url: realUrl(decodeEntities(match[1])),
      snippet: snippets[results.length] || '',
    });
  }

  return results;
}

export const webSearchTool = {
  name: 'web_search',
  label: 'Web Search',
  description: 'Search the web for current information. Returns titles, URLs and snippets.',
  parameters: {
    type: 'object',
    properties: {
      query: { type: 'string', description: 'The search query' },
    },
    required: ['query'],
  },
  execute: async (_toolCallId, { query }) => {
    const results = await duckDuckGoSearch(query);
    const text = results.length
      ? results.map((r) => `- ${r.title}\n  ${r.url}\n  ${r.snippet}`).join('\n')
      : 'No results.';
    return { content: [{ type: 'text', text }], details: { results } };
  },
};

// Optional: when pi-web-access is installed, expose its web_search tool.
// The package ships as a Pi extension, so we only adopt it if it exports a
// tool we can call; otherwise the built-in search above is used.
export async function registerPiWebAccess() {
  try {
    const mod = await import('pi-web-access');
    const tool = mod.webSearchTool || mod.web_search || mod.default?.webSearchTool;
    if (tool?.name && typeof tool.execute === 'function') {
      registerTool(tool);
      return true;
    }
    console.warn('[ AI ] pi-web-access installed but no usable web_search tool export was found.');
  } catch (error) {
    if (error?.code !== 'ERR_MODULE_NOT_FOUND') console.warn('[ AI ] pi-web-access:', error?.message);
  }
  return false;
}

export function registerWebTools() {
  registerTool(webSearchTool);
}
