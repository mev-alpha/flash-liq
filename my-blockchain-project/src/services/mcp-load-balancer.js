import { mcpManager } from './mcp-connection.js';

export function selectOptimalServer(chain, operation) {
  // Get all active connections
  const connections = mcpManager.connections;
  const servers = Object.keys(connections);
  
  if (servers.length === 0) {
    throw new Error('No active MCP servers available');
  }
  
  // Filter servers that support the requested chain
  const compatibleServers = servers.filter(server => {
    const config = connections[server].config;
    return config.chains.includes(chain);
  });
  
  if (compatibleServers.length === 0) {
    throw new Error(`No MCP servers support chain: ${chain}`);
  }
  
  // For now, simple round-robin selection
  // In production, implement more sophisticated selection based on:
  // - Current load
  // - Latency
  // - Health status
  
  const selectedServer = compatibleServers[0];
  return selectedServer;
}