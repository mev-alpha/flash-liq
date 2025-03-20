# Aave V3 Liquidation Bot with AI-Enhanced Decision Making

An advanced liquidation bot for Aave V3 on Polygon that uses AI to optimize liquidation strategies, gas settings, and profit calculations.

## Architecture

The system consists of several integrated components:

1. **Core Liquidation Bot** - Monitors the Aave protocol for underwater positions and executes liquidations
2. **Smart Contracts** - Flash loan integration for liquidations without upfront capital
3. **AI-Enhanced Decision Making** - Uses historical data to optimize gas and timing decisions
4. **Real-Time Dashboard** - Web interface for monitoring bot performance and liquidations
5. **Persistence Layer** - Stores historical data for continuous learning

## Components

### Smart Contracts

- `LiquidationExecutor.sol` - Executes liquidations on Aave
- `FlashLoanReceiver.sol` - Handles flash loan callbacks

### TypeScript Modules

- `LiquidationBot` - Core bot implementation
- `BotIntegration` - AI-enhanced decision making
- `PositionMonitor` - Scans for liquidation opportunities
- `FlashLoanExecutor` - Handles flash loan execution
- `LiquidationAgent` - Agent for AI opportunity analysis

### Dashboard & Utilities

- `dashboard/server.js` - Web server for monitoring
- `utils/` - Utility functions and helpers

## Setup & Installation

### Prerequisites

- Node.js v16+
- Wallet with MATIC for gas
- Aave V3 Pool on Polygon

### Installation

1. Clone the repository
   ```
   git clone https://github.com/yourusername/aave-liquidation-bot.git
   cd aave-liquidation-bot
   ```

2. Install dependencies
   ```
   npm install
   ```

3. Configure environment variables
   ```
   cp .env.example .env
   # Edit .env with your configuration
   ```

4. Deploy smart contracts
   ```
   node deploy-contracts.js
   ```

5. Build the project
   ```
   ./build.sh
   ```

### Running the Bot

Start the entire system including bot and dashboard:

```
./start-full-system.sh
```

The dashboard will be available at: http://localhost:3000

## Configuration

Key environment variables:

| Variable | Description |
|----------|-------------|
| `POLYGON_RPC_URL` | Polygon RPC endpoint |
| `PRIVATE_KEY` | Wallet private key |
| `AAVE_POOL_ADDRESS_PROVIDER` | Aave V3 Pool Address Provider |
| `SCAN_INTERVAL_MS` | How often to scan for opportunities |
| `MIN_PROFIT_THRESHOLD` | Minimum profit threshold in MATIC |
| `MAX_GAS_PRICE` | Maximum gas price (in Gwei) |
| `USE_AI_OPPORTUNITY_EVALUATION` | Whether to use AI for analyzing opportunities |

## AI-Enhanced Features

- **Gas Optimization**: Uses historical transaction data to optimize gas prices based on network conditions
- **Opportunity Analysis**: Analyzes liquidation opportunities to predict profitability
- **Transaction Timing**: Determines optimal timing for transaction submissions
- **Continuous Learning**: Learns from successful and failed transactions

## Dashboard

The real-time dashboard provides:

- Bot status and uptime
- Recent liquidation transactions
- Profitability metrics
- Pending opportunities
- Recent logs

## Contributing

Contributions are welcome! See [CONTRIBUTING.md](CONTRIBUTING.md) for details.

## License

MIT License - See [LICENSE](LICENSE) for details.

## Disclaimer

This software is for educational purposes only. Use at your own risk. The authors are not responsible for any financial losses incurred through the use of this software.