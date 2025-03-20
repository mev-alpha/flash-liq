# ATLAS - Aave Trading Liquidation AI System

ATLAS is an advanced liquidation bot for Aave V3 on Polygon with AI-enhanced decision making capabilities. Powered by a sophisticated AI agent that analyzes opportunities, optimizes gas settings, and maximizes profitability.

![ATLAS Architecture](https://i.imgur.com/hM1aVDR.png)

## 🌟 Key Features

- **AI-Enhanced Decision Making**: Uses historical data to optimize gas settings and timing
- **Flash Loan Integration**: Execute liquidations without upfront capital requirements
- **Profit Analysis**: Advanced liquidation opportunity evaluation and risk assessment
- **Real-Time Dashboard**: Web interface for monitoring bot performance and transactions
- **Smart Contract Security**: Thoroughly tested contracts with safety mechanisms
- **Continuous Learning**: Improves decision making based on transaction history

## 🏗️ Architecture

The system consists of several integrated components:

1. **Core Liquidation Bot** - Monitors Aave protocol for liquidatable positions
2. **Smart Contracts** - Handles flash loan-based liquidation execution
3. **AI Decision Engine** - Optimizes parameters and evaluates opportunities
4. **Position Monitor** - Scans Aave protocol for liquidatable positions
5. **Dashboard** - Real-time monitoring interface
6. **Knowledge Persistence** - Historical transaction database for AI learning

## 🛠️ Installation

### Prerequisites

- Node.js v16+
- Wallet with MATIC for gas and contract deployment
- Access to Polygon RPC endpoint (ideally premium)

### Quick Start

1. Clone the repository:
   ```bash
   git clone https://github.com/ml-liquidations/aave-liquidation-bot-atlas.git
   cd aave-liquidation-bot-atlas
   ```

2. Install dependencies:
   ```bash
   npm install
   ```

3. Configure environment variables:
   ```bash
   cp .env.example .env
   # Edit .env with your configuration (RPC URL, private key, etc.)
   ```

4. Deploy the contracts:
   ```bash
   node deploy-contracts.js
   ```

5. Build the TypeScript project:
   ```bash
   ./build.sh
   ```

6. Start the complete system:
   ```bash
   ./start-full-system.sh
   ```

The dashboard will be available at: `http://localhost:3000`

## 📊 Dashboard

The real-time dashboard provides:

- Bot status and uptime statistics
- Recent liquidation transactions
- Profitability metrics
- Position monitoring
- System logs and alerts

## 📝 Configuration Options

Key environment variables:

| Variable | Description |
|----------|-------------|
| `POLYGON_RPC_URL` | Polygon RPC endpoint |
| `PRIVATE_KEY` | Wallet private key |
| `AAVE_POOL_ADDRESS_PROVIDER` | Aave V3 Pool Address Provider |
| `SCAN_INTERVAL_MS` | How often to scan for opportunities |
| `MIN_PROFIT_THRESHOLD` | Minimum profit threshold in MATIC |
| `MAX_GAS_PRICE` | Maximum gas price (in Gwei) |
| `OPENAI_API_KEY` | Optional API key for AI capabilities |

For all available configuration options, see [.env.example](.env.example).

## 🧠 AI Capabilities

- **Gas Price Optimization**: Dynamically adjusts gas prices based on network conditions and opportunity value
- **Transaction Timing**: Determines the optimal timing for liquidation execution
- **Opportunity Evaluation**: Analyzes profitability considering gas costs, market slippage, and network conditions
- **Continuous Learning**: Improves decision making based on historical transaction outcomes

## 📂 Project Structure

For a detailed overview of the project structure and file organization, see [DIRECTORY_STRUCTURE.md](DIRECTORY_STRUCTURE.md).

## 🚀 Advanced Usage

### Running in Production

For production deployment, we recommend:

1. Using a dedicated server with high uptime
2. Premium RPC endpoints for reliable network connection
3. Sufficient wallet funding for gas costs
4. Regular monitoring of the dashboard

### Monitoring

The system logs all activities and provides real-time monitoring via:

- Web dashboard (default port: 3000)
- Log files in the `logs/` directory
- Console output when running in foreground

## ⚠️ Disclaimer

This software is for educational and research purposes only. Use at your own risk. The authors are not responsible for any financial losses incurred through the use of this software. Liquidations carry substantial risk and should only be performed by knowledgeable users with capital they can afford to lose.

## 📄 License

MIT License - See [LICENSE](LICENSE) for details.

## 🙏 Acknowledgements

- [Aave Protocol](https://aave.com/) for the lending platform
- [OpenZeppelin](https://openzeppelin.com/) for secure smart contract components
- [ethers.js](https://docs.ethers.io/) for Ethereum interactions
- The DeFi and MEV research community for insights and inspiration

---

Built with ❤️ by ML Liquidations