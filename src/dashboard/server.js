/**
 * Simple server-side dashboard for Aave Liquidation Bot
 * 
 * Provides a basic web UI and API for monitoring the bot's activities.
 */

const http = require('http');
const fs = require('fs');
const path = require('path');

// Dashboard settings
const PORT = process.env.DASHBOARD_PORT || 3000;
const DATA_DIR = path.join(__dirname, '../../data');
const LOG_FILE = path.join(__dirname, '../../logs/liquidation.log');

// Current state
let botState = {
  status: 'idle',
  lastScan: null,
  scanCount: 0,
  opportunities: [],
  recentTransactions: [],
  uptime: 0,
  startTime: Date.now()
};

// Simple HTTP server
const server = http.createServer((req, res) => {
  try {
    // Set CORS headers
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
    
    // Handle OPTIONS request for CORS
    if (req.method === 'OPTIONS') {
      res.statusCode = 204;
      res.end();
      return;
    }
    
    // API endpoints
    if (req.url === '/api/status') {
      // Update uptime
      botState.uptime = Math.floor((Date.now() - botState.startTime) / 1000);
      respondJSON(res, botState);
      return;
    }
    
    if (req.url === '/api/logs') {
      const logs = readRecentLogs();
      respondJSON(res, { logs });
      return;
    }
    
    // Serve dashboard UI
    if (req.url === '/' || req.url === '/index.html') {
      serveHTML(res);
      return;
    }
    
    // 404 for all other requests
    res.statusCode = 404;
    res.end('Not Found');
  } catch (error) {
    console.error('Server error:', error);
    res.statusCode = 500;
    res.end('Internal Server Error');
  }
});

/**
 * Send JSON response
 */
function respondJSON(res, data) {
  res.setHeader('Content-Type', 'application/json');
  res.end(JSON.stringify(data));
}

/**
 * Read recent logs from file
 */
function readRecentLogs(limit = 100) {
  try {
    if (fs.existsSync(LOG_FILE)) {
      return fs.readFileSync(LOG_FILE, 'utf8')
        .split('\n')
        .filter(line => line.trim())
        .slice(-limit)
        .map(line => {
          try {
            return JSON.parse(line);
          } catch (e) {
            return { timestamp: new Date().toISOString(), level: 'unknown', message: line };
          }
        });
    }
  } catch (error) {
    console.error('Error reading logs:', error);
  }
  
  return [];
}

/**
 * Serve HTML dashboard
 */
function serveHTML(res) {
  res.setHeader('Content-Type', 'text/html');
  res.end(`
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Aave Liquidation Bot Dashboard</title>
  <style>
    body {
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Oxygen, Ubuntu, Cantarell, "Open Sans", "Helvetica Neue", sans-serif;
      margin: 0;
      padding: 20px;
      background-color: #f7f9fc;
      color: #333;
    }
    h1, h2 {
      color: #1a1a2e;
    }
    .dashboard {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(400px, 1fr));
      gap: 20px;
    }
    .panel {
      background-color: #fff;
      border-radius: 8px;
      box-shadow: 0 2px 5px rgba(0,0,0,0.1);
      padding: 20px;
    }
    .panel h2 {
      margin-top: 0;
      font-size: 18px;
      border-bottom: 1px solid #eee;
      padding-bottom: 10px;
    }
    .status {
      display: flex;
      align-items: center;
    }
    .indicator {
      width: 12px;
      height: 12px;
      border-radius: 50%;
      margin-right: 10px;
    }
    .active {
      background-color: #4cd137;
    }
    .idle {
      background-color: #fbc531;
    }
    .error {
      background-color: #e84118;
    }
    table {
      width: 100%;
      border-collapse: collapse;
    }
    th, td {
      text-align: left;
      padding: 8px;
      border-bottom: 1px solid #eee;
    }
    th {
      font-weight: 500;
      color: #777;
    }
    pre {
      background-color: #f5f5f5;
      padding: 10px;
      border-radius: 4px;
      max-height: 300px;
      overflow: auto;
    }
    .profit {
      color: #4cd137;
      font-weight: bold;
    }
    .loss {
      color: #e84118;
      font-weight: bold;
    }
  </style>
</head>
<body>
  <h1>Aave Liquidation Bot Dashboard</h1>
  
  <div class="dashboard">
    <div class="panel">
      <h2>Bot Status</h2>
      <div class="status">
        <div id="status-indicator" class="indicator idle"></div>
        <span id="status-text">Loading...</span>
      </div>
      <div id="bot-info">
        <p>Uptime: <span id="uptime">-</span></p>
        <p>Last Scan: <span id="last-scan">-</span></p>
        <p>Scan Count: <span id="scan-count">-</span></p>
      </div>
    </div>
    
    <div class="panel">
      <h2>Recent Transactions</h2>
      <div id="transactions">
        <table>
          <thead>
            <tr>
              <th>Time</th>
              <th>User</th>
              <th>Status</th>
              <th>Profit</th>
            </tr>
          </thead>
          <tbody id="transactions-body">
            <tr>
              <td colspan="4">Loading...</td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>
    
    <div class="panel">
      <h2>Recent Opportunities</h2>
      <div id="opportunities">
        <table>
          <thead>
            <tr>
              <th>User</th>
              <th>Health Factor</th>
              <th>Est. Profit</th>
              <th>Action</th>
            </tr>
          </thead>
          <tbody id="opportunities-body">
            <tr>
              <td colspan="4">Loading...</td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>
    
    <div class="panel">
      <h2>Recent Logs</h2>
      <pre id="logs">Loading...</pre>
    </div>
  </div>

  <script>
    // Auto-refresh interval (ms)
    const REFRESH_INTERVAL = 5000;
    
    // Format timestamps
    function formatTime(timestamp) {
      return new Date(timestamp).toLocaleTimeString();
    }
    
    // Format numbers
    function formatNumber(num) {
      return parseFloat(num).toFixed(6);
    }
    
    // Update dashboard
    async function updateDashboard() {
      try {
        // Fetch status
        const statusResponse = await fetch('/api/status');
        const statusData = await statusResponse.json();
        
        // Update status indicator
        const indicator = document.getElementById('status-indicator');
        indicator.className = 'indicator ' + statusData.status;
        document.getElementById('status-text').textContent = statusData.status.toUpperCase();
        
        // Update bot info
        document.getElementById('uptime').textContent = formatUptime(statusData.uptime);
        document.getElementById('last-scan').textContent = statusData.lastScan ? formatTime(statusData.lastScan) : 'Never';
        document.getElementById('scan-count').textContent = statusData.scanCount;
        
        // Update transactions
        const txBody = document.getElementById('transactions-body');
        if (statusData.recentTransactions && statusData.recentTransactions.length > 0) {
          txBody.innerHTML = statusData.recentTransactions.map(tx => \`
            <tr>
              <td>\${formatTime(tx.timestamp)}</td>
              <td>\${tx.userAddress.slice(0, 8)}...</td>
              <td>\${tx.success ? 'Success' : 'Failed'}</td>
              <td class="\${tx.profit > 0 ? 'profit' : 'loss'}">\${formatNumber(tx.profit)} MATIC</td>
            </tr>
          \`).join('');
        } else {
          txBody.innerHTML = '<tr><td colspan="4">No transactions yet</td></tr>';
        }
        
        // Update opportunities
        const opBody = document.getElementById('opportunities-body');
        if (statusData.opportunities && statusData.opportunities.length > 0) {
          opBody.innerHTML = statusData.opportunities.map(op => \`
            <tr>
              <td>\${op.userAddress.slice(0, 8)}...</td>
              <td>\${formatNumber(op.healthFactor)}</td>
              <td>\${formatNumber(op.estimatedProfit)} MATIC</td>
              <td>\${op.action || 'Pending'}</td>
            </tr>
          \`).join('');
        } else {
          opBody.innerHTML = '<tr><td colspan="4">No opportunities found</td></tr>';
        }
        
        // Fetch logs
        const logsResponse = await fetch('/api/logs');
        const logsData = await logsResponse.json();
        
        // Update logs
        const logsElement = document.getElementById('logs');
        if (logsData.logs && logsData.logs.length > 0) {
          logsElement.textContent = logsData.logs
            .map(log => \`[\${formatTime(log.timestamp)}] [\${log.level}] \${log.message}\`)
            .join('\\n');
        } else {
          logsElement.textContent = 'No logs available';
        }
      } catch (error) {
        console.error('Error updating dashboard:', error);
      }
    }
    
    // Format uptime
    function formatUptime(seconds) {
      const days = Math.floor(seconds / 86400);
      const hours = Math.floor((seconds % 86400) / 3600);
      const minutes = Math.floor((seconds % 3600) / 60);
      const secs = seconds % 60;
      
      if (days > 0) return \`\${days}d \${hours}h \${minutes}m\`;
      if (hours > 0) return \`\${hours}h \${minutes}m \${secs}s\`;
      if (minutes > 0) return \`\${minutes}m \${secs}s\`;
      return \`\${secs}s\`;
    }
    
    // Initial update
    updateDashboard();
    
    // Set up auto-refresh
    setInterval(updateDashboard, REFRESH_INTERVAL);
  </script>
</body>
</html>
  `);
}

/**
 * Update bot state with new data
 */
function updateBotState(newState) {
  botState = {
    ...botState,
    ...newState,
    lastUpdate: Date.now()
  };
}

/**
 * Add a transaction result to the state
 */
function addTransaction(tx) {
  botState.recentTransactions.unshift(tx);
  
  // Limit to 100 most recent
  if (botState.recentTransactions.length > 100) {
    botState.recentTransactions.pop();
  }
}

/**
 * Add an opportunity to the state
 */
function addOpportunity(opportunity) {
  botState.opportunities.unshift(opportunity);
  
  // Limit to 100 most recent
  if (botState.opportunities.length > 100) {
    botState.opportunities.pop();
  }
}

// Start the server
server.listen(PORT, () => {
  console.log(`Dashboard server running at http://localhost:${PORT}`);
});

// Export functions for integration with bot
module.exports = {
  updateBotState,
  addTransaction,
  addOpportunity
};