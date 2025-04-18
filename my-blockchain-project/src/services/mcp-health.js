import { mcpManager } from './mcp-connection.js';

export function startHealthChecks(interval = 60000) {
  console.log(`Starting MCP health checks with interval: ${interval}ms`);
  
  const timer = setInterval(async () => {
    const servers = Object.keys(mcpManager.connections);
    console.log(`Running health checks for ${servers.length} MCP servers`);
    
    for (const server of servers) {
      try {
        // Check server health
        const connection = mcpManager.connections[server];
        const result = await connection.sendRequest('health', {});
        
        console.log(`Health check for ${server}: ${result.success ? 'OK' : 'FAIL'}`);
      } catch (error) {
        console.error(`Health check failed for ${server}: ${error.message}`);
        // Handle health check failure
      }
    }
  }, interval);
  
  return () => clearInterval(timer);
}
