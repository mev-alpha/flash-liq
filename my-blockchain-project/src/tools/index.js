const toolRegistry = {};

export function registerTool(name, toolInstance, config = {}) {
  toolRegistry[name] = {
    instance: toolInstance,
    config,
    status: 'registered'
  };
  return toolRegistry[name];
}

export function getTool(name) {
  return toolRegistry[name]?.instance || null;
}

export function getAllTools() {
  return Object.keys(toolRegistry).map(name => ({
    name,
    ...toolRegistry[name]
  }));
}