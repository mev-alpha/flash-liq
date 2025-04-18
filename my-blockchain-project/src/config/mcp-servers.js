export const MCP_SERVERS = {
  primary: {
    url: 'https://primary-mcp.example.com',
    apiKey: process.env.PRIMARY_MCP_API_KEY,
    chains: ['polygon', 'ethereum']
  }
};

export function addMCPServer(name, config) {
  if (MCP_SERVERS[name]) {
    throw new Error(`MCP server "${name}" already exists`);
  }
  
  MCP_SERVERS[name] = {
    ...config,
    status: 'pending'
  };
  
  return MCP_SERVERS[name];
}
