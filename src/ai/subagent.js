// Sub-agent delegation: a focused child agent with read-only tools.
import { Agent } from '@earendil-works/pi-agent-core';

const ROLES = {
  scout:
    'You are a scouting sub-agent. Quickly gather the relevant facts, files and risks, then report a concise brief. Do not make changes.',
  researcher:
    'You are a research sub-agent. Search and read sources, then report a short brief with the key findings and source URLs.',
  reviewer:
    'You are a review sub-agent. Check the work for correctness, edge cases and simplicity. Report issues ordered by severity. Do not make changes.',
  oracle:
    'You are an oracle sub-agent. Give a second opinion: challenge assumptions, list what could go wrong, and recommend one path.',
};

export async function runSubagent(task, role = 'scout') {
  const { getCurrentModel, getModels } = await import('./fang-agent.js');
  const { getRegisteredTools } = await import('./tool-registry.js');

  const models = await getModels();
  const model = await getCurrentModel();

  const agent = new Agent({
    initialState: {
      systemPrompt: ROLES[role] || ROLES.scout,
      model,
      // Read-only tools only: sub-agents cannot mutate state.
      tools: getRegisteredTools().filter((tool) => tool.name === 'web_search'),
    },
    streamFn: models.streamSimple.bind(models),
  });

  await agent.prompt(task);

  const last = [...agent.state.messages].reverse().find((message) => message.role === 'assistant');
  if (typeof last?.content === 'string') return last.content.trim();
  if (!Array.isArray(last?.content)) return '';
  return last.content
    .filter((block) => block?.type === 'text')
    .map((block) => block.text)
    .join('\n')
    .trim();
}
