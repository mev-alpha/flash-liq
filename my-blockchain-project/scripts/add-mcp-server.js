import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { MCP_SERVERS, addMCPServer } from '../src/config/mcp-servers.js';

// Get command line arguments
const args = process.argv.slice(2);
if (args.length < 3) {
  console.error('Usage: node add-mcp-server.js <server-name> <server-url> <comma-separated-chains> [api-key]');
  process.exit(1);
}

const [name, url, chainsArg, apiKey] = args;
const chains = chainsArg.split(',').map(chain => chain.trim());

// Add new server
try {
  addMCPServer(name, {
    url,
    chains,
    apiKey: apiKey || process.env[`${name.toUpperCase()}_MCP_API_KEY`] || '',
  });
  
  console.log(`Added new MCP server "${name}" with chains: ${chains.join(', ')}`);
  
  // Save changes to file
  const __dirname = path.dirname(fileURLToPath(import.meta.url));
  const configPath = path.resolve(__dirname, '../src/config/mcp-servers.js');
  
  // Read current file
  let content = fs.readFileSync(configPath, 'utf8');
  
  // Update the MCP_SERVERS object
  const serversString = JSON.stringify(MCP_SERVERS, null, 2)
    .replace(/"/g, "'")
    .replace(/'/g, "'")
    .replace(/},/g, '},\n  ')
    .replace(/{\n/g, '{\n  ')
    .replace(/\n}/g, '\n}');
  
  // Replace the existing MCP_SERVERS declaration
  content = content.replace(
    /export const MCP_SERVERS = {[^}]*};/s,
    `export const MCP_SERVERS = ${serversString};`
  );
  
  // Write the updated file
  fs.writeFileSync(configPath, content, 'utf8');
  
  console.log(`Updated config file: ${configPath}`);
} catch (error) {
  console.error(`Failed to add MCP server: ${error.message}`);
  process.exit(1);
}