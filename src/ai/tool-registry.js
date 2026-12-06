// Shared registry for AgentTools available to every Fang agent.
const registeredTools = [];

export function registerTool(tool) {
  if (tool?.name && !registeredTools.some((t) => t.name === tool.name)) {
    registeredTools.push(tool);
  }
}

export function getRegisteredTools() {
  return registeredTools;
}
