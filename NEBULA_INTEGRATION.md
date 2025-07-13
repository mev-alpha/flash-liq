# 🤖 Nebula AI Integration Guide

Complete integration of Thirdweb's Nebula AI into your Silverback MEV bot for enhanced opportunity detection and automated execution.

## 🚀 What's New

Your MEV bot now includes:
- **AI-Powered Detection**: Nebula AI scans blocks for MEV opportunities
- **Multi-Strategy Support**: Sandwich, arbitrage, liquidation, backrun, and frontrun
- **Dual Detection System**: Combines Alchemy monitoring with Nebula AI insights
- **Smart Risk Management**: AI opportunities validated through your existing risk systems
- **Automated Execution**: Optional auto-execution for low-risk opportunities

## 📦 Installation Complete

✅ **Thirdweb SDK** installed
✅ **NebulaService** integrated into MEVOrchestrator
✅ **CLI tools** for easy management
✅ **Configuration templates** ready

## ⚙️ Quick Setup

### 1. Configure Environment

Copy the Nebula configuration template:
```bash
cp .env.nebula.example .env
```

Edit your `.env` file with these essential settings:
```bash
# Required API Keys
ALCHEMY_API_KEY=your-alchemy-api-key
THIRDWEB_API_KEY=your-thirdweb-api-key

# Nebula Configuration
NEBULA_ENABLED=true
NEBULA_AUTO_EXECUTE=false  # Start with manual approval
NEBULA_ENABLED_CHAINS=ethereum,polygon

# Safety Settings
MIN_PROFIT_THRESHOLD=0.01
MAX_GAS_PRICE=300
```

### 2. Test Nebula Connection

```bash
npm run nebula:test
```

Expected output:
```
🔍 Testing Nebula AI connection...
✅ Nebula AI connection successful!
📊 Nebula Stats: { isScanning: false, totalScans: 0, ... }
```

### 3. Run Your First Scan

```bash
npm run nebula:scan
```

This performs a single scan and shows any opportunities found.

### 4. Start Full Integration

```bash
npm run nebula:start
```

This starts continuous monitoring with both Alchemy and Nebula working together.

## 🎯 How It Works

### Dual Detection System

Your bot now uses **two complementary detection methods**:

1. **Alchemy Service** (Real-time mempool monitoring)
   - Monitors pending transactions
   - Fast detection of immediate opportunities
   - Direct blockchain data access

2. **Nebula AI Service** (AI-powered block analysis)
   - Analyzes completed blocks for missed opportunities
   - Pattern recognition for complex MEV strategies
   - Higher-level opportunity identification

### Integration Flow

```
Block/Mempool → Alchemy Detection → Opportunity Found
                     ↓
              Nebula AI Analysis → Enhanced Opportunity
                     ↓
              Risk Validation → Execute or Skip
                     ↓
              Performance Tracking
```

### Opportunity Processing

When Nebula finds an opportunity:

1. **AI Analysis**: Nebula identifies potential MEV in recent blocks
2. **Risk Assessment**: Your existing risk management validates the opportunity
3. **Profit Estimation**: Combined analysis estimates profit and gas costs
4. **Execution Decision**: Based on risk level and confidence score
5. **Monitoring**: Track performance and adjust strategies

## 🛠️ CLI Commands

### Configuration Management
```bash
npm run nebula:config    # Show current settings
npm run nebula:help      # Show all commands
```

### Testing & Monitoring
```bash
npm run nebula:test      # Test connection
npm run nebula:scan      # Single scan
npm run nebula:start     # Continuous monitoring
```

### Original Commands (Still Available)
```bash
npm start               # Start full MEV bot
npm run dev            # Development mode
npm run config         # Show bot configuration
```

## 📊 Enhanced Metrics

Your bot now provides comprehensive metrics including Nebula performance:

```typescript
const metrics = orchestrator.getMetrics();
console.log(metrics.nebula);
// {
//   totalScans: 150,
//   opportunitiesFound: 12,
//   successfulExecutions: 8,
//   successRate: "66.67%",
//   isScanning: true
// }
```

## 🎛️ Strategy Configuration

Enable/disable specific Nebula strategies:

```bash
# In your .env file
NEBULA_STRATEGY_SANDWICH=true     # Front/back-run large swaps
NEBULA_STRATEGY_ARBITRAGE=true    # Cross-DEX price differences
NEBULA_STRATEGY_LIQUIDATION=true  # Lending protocol liquidations
NEBULA_STRATEGY_BACKRUN=true      # Follow profitable transactions
NEBULA_STRATEGY_FRONTRUN=false    # Higher risk, disabled by default
```

## 🛡️ Safety Features

### Multi-Layer Validation

Every Nebula opportunity goes through:
1. **AI Confidence Score** (minimum 70%)
2. **Profit Threshold** (your configured minimum)
3. **Gas Price Limits** (your maximum gas settings)
4. **Risk Assessment** (low/medium/high classification)
5. **Your Existing Risk Management** (circuit breakers, position limits)

### Conservative Defaults

- **Auto-execute**: Disabled by default
- **Frontrunning**: Disabled (higher risk)
- **Manual approval**: Required for medium/high risk opportunities
- **Simulation**: All transactions simulated before execution

## 🔄 Migration from Original Bot

Your existing bot functionality is **fully preserved**:

- All original strategies still work
- Alchemy monitoring continues unchanged
- Risk management systems intact
- Contract addresses and configurations preserved

**New additions are additive** - Nebula enhances rather than replaces your existing system.

## 📈 Performance Optimization

### Scan Frequency
```bash
NEBULA_SCAN_INTERVAL=12000  # 12 seconds (1 block)
NEBULA_SCAN_INTERVAL=6000   # 6 seconds (more aggressive)
```

### Chain Selection
```bash
NEBULA_ENABLED_CHAINS=ethereum          # Ethereum only
NEBULA_ENABLED_CHAINS=polygon           # Polygon only
NEBULA_ENABLED_CHAINS=ethereum,polygon  # Both chains
```

### Resource Management
- Nebula runs in parallel with Alchemy monitoring
- Configurable scan intervals to manage API usage
- Automatic error handling and retry logic

## 🚨 Troubleshooting

### Common Issues

**"Nebula connection failed"**
```bash
# Check your Thirdweb API key
echo $THIRDWEB_API_KEY

# Test with minimal configuration
NEBULA_ENABLED=true npm run nebula:test
```

**"No opportunities found"**
```bash
# Lower profit threshold for testing
MIN_PROFIT_THRESHOLD=0.001 npm run nebula:scan

# Enable more strategies
NEBULA_STRATEGY_BACKRUN=true npm run nebula:scan
```

**"Auto-execute not working"**
```bash
# Check auto-execute is enabled
NEBULA_AUTO_EXECUTE=true

# Verify risk levels (only 'low' risk auto-executes by default)
```

### Debug Mode

Enable detailed logging:
```bash
DEBUG_MODE=true
LOG_LEVEL=debug
VERBOSE_LOGGING=true
npm run nebula:start
```

## 🎯 Recommended Configurations

### Beginner (Conservative)
```bash
NEBULA_ENABLED=true
NEBULA_AUTO_EXECUTE=false
MIN_PROFIT_THRESHOLD=0.02
MAX_GAS_PRICE=200
NEBULA_STRATEGY_FRONTRUN=false
```

### Intermediate
```bash
NEBULA_ENABLED=true
NEBULA_AUTO_EXECUTE=true  # Only for low-risk
MIN_PROFIT_THRESHOLD=0.01
MAX_GAS_PRICE=300
NEBULA_SCAN_INTERVAL=8000
```

### Advanced (Aggressive)
```bash
NEBULA_ENABLED=true
NEBULA_AUTO_EXECUTE=true
MIN_PROFIT_THRESHOLD=0.005
MAX_GAS_PRICE=500
NEBULA_SCAN_INTERVAL=6000
NEBULA_STRATEGY_FRONTRUN=true
```

## 📚 Next Steps

1. **Test on Testnet**: Use `USE_TESTNET=true` for safe testing
2. **Monitor Performance**: Watch metrics and adjust thresholds
3. **Gradual Scaling**: Start conservative, increase aggressiveness gradually
4. **Strategy Optimization**: Enable/disable strategies based on performance

## 🤝 Support

- **Documentation**: This guide and inline code comments
- **CLI Help**: `npm run nebula:help`
- **Configuration**: `.env.nebula.example` template
- **Metrics**: Real-time performance tracking

## ⚠️ Important Notes

- **Start Conservative**: Use manual approval initially
- **Monitor Closely**: Watch first few hours of operation
- **Gas Management**: Ethereum gas can be expensive
- **Risk Management**: Your existing safety systems are still active
- **API Limits**: Monitor Thirdweb API usage

---

**Your Silverback MEV bot is now enhanced with Nebula AI! 🚀**

The integration is complete and ready for testing. Start with `npm run nebula:test` to verify everything is working correctly.
