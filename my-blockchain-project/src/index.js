import { mcpManager } from './services/mcp-connection.js';
import { startHealthChecks } from './services/mcp-health.js';
import { MCP_SERVERS } from './config/mcp-servers.js';
import { registerTool } from './tools/index.js';
import { PriceOracleAdapter } from './tools/adapters/priceOracle.js';
import { TOOL_CONFIGS } from './config/tools.js';

// Bootstrap the application
async function bootstrap() {
  console.log('Bootstrapping application...');
  
  // Initialize tools
  const priceOracle = new PriceOracleAdapter('chainlink');
  await priceOracle.initialize(TOOL_CONFIGS.priceOracle);
  registerTool('priceOracle', priceOracle, TOOL_CONFIGS.priceOracle);
  
  // Connect to configured MCP servers
  const servers = Object.keys(MCP_SERVERS);
  for (const server of servers) {
    await mcpManager.connect(server);
    console.log(`Connected to MCP server: ${server}`);
  }
  
  // Start health checks
  const stopHealthChecks = startHealthChecks();
  
  console.log('Application bootstrapped successfully');
  
  // Handle shutdown
  process.on('SIGINT', async () => {
    console.log('Shutting down...');
    stopHealthChecks();
    await mcpManager.disconnectAll();
    process.exit(0);
  });
}

bootstrap().catch(console.error);