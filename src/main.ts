import { MEVOrchestrator } from './MEVOrchestrator';
import { Network } from 'alchemy-sdk';
import { ethers } from 'ethers';
import * as dotenv from 'dotenv';
import * as fs from 'fs';
import * as path from 'path';

// Load environment variables
dotenv.config();

/**
 * Main entry point for the MEV Bot with Alchemy SDK integration
 * Demonstrates production-ready MEV extraction with smart APIs
 */
class MEVBotMain {
  private orchestrator: MEVOrchestrator | null = null;
  private config: any;
  
  constructor() {
    this.config = this.loadConfiguration();
  }
  
  /**
   * Load configuration from environment and config files
   */
  private loadConfiguration(): any {
    const config = {
      // Blockchain connection
      rpcUrl: process.env.RPC_URL || 'https://eth-mainnet.alchemyapi.io/v2/your-api-key',
      privateKey: process.env.PRIVATE_KEY || '',
      
      // Alchemy SDK configuration
      alchemyApiKey: process.env.ALCHEMY_API_KEY || '',
      network: this.getNetworkFromEnv(),
      
      // MEV configuration
      minProfitThreshold: ethers.utils.parseEther(process.env.MIN_PROFIT_THRESHOLD || '0.01'),
      maxGasPrice: ethers.utils.parseUnits(process.env.MAX_GAS_PRICE || '300', 'gwei'),
      
      // Risk management
      riskManagement: {
        maxPositionSize: ethers.utils.parseEther(process.env.MAX_POSITION_SIZE || '100'),
        maxDailyLoss: ethers.utils.parseEther(process.env.MAX_DAILY_LOSS || '1'),
        emergencyStopLoss: ethers.utils.parseEther(process.env.EMERGENCY_STOP_LOSS || '5')
      },
      
      // Contract addresses
      contracts: {
        sandwichExecutor: process.env.SANDWICH_EXECUTOR_ADDRESS || '',
        flashLoanReceiver: process.env.FLASH_LOAN_RECEIVER_ADDRESS || '',
        liquidationExecutor: process.env.LIQUIDATION_EXECUTOR_ADDRESS || '',
        aavePoolAddressProvider: process.env.AAVE_POOL_ADDRESS_PROVIDER || '0x2f39d218133AFaB8F2B819B1066c7E434Ad94E9e' // Mainnet
      },
      
      // Monitoring configuration
      monitoring: {
        enableDashboard: process.env.ENABLE_DASHBOARD === 'true',
        dashboardPort: parseInt(process.env.DASHBOARD_PORT || '3000'),
        logLevel: process.env.LOG_LEVEL || 'info',
        metricsInterval: parseInt(process.env.METRICS_INTERVAL || '60000') // 1 minute
      }
    };
    
    this.validateConfiguration(config);
    return config;
  }
  
  /**
   * Get network from environment
   */
  private getNetworkFromEnv(): Network {
    const networkName = process.env.NETWORK || 'eth-mainnet';
    
    switch (networkName.toLowerCase()) {
      case 'eth-mainnet':
      case 'mainnet':
        return Network.ETH_MAINNET;
      case 'eth-goerli':
      case 'goerli':
        return Network.ETH_GOERLI;
      case 'eth-sepolia':
      case 'sepolia':
        return Network.ETH_SEPOLIA;
      case 'polygon-mainnet':
      case 'polygon':
        return Network.MATIC_MAINNET;
      case 'arbitrum-mainnet':
      case 'arbitrum':
        return Network.ARB_MAINNET;
      case 'optimism-mainnet':
      case 'optimism':
        return Network.OPT_MAINNET;
      default:
        console.warn(`Unknown network: ${networkName}, defaulting to ETH_MAINNET`);
        return Network.ETH_MAINNET;
    }
  }
  
  /**
   * Validate configuration
   */
  private validateConfiguration(config: any): void {
    const required = [
      'rpcUrl',
      'privateKey',
      'alchemyApiKey'
    ];
    
    const missing = required.filter(key => !config[key]);
    
    if (missing.length > 0) {
      throw new Error(`Missing required configuration: ${missing.join(', ')}`);
    }
    
    // Validate private key format
    if (!config.privateKey.startsWith('0x') || config.privateKey.length !== 66) {
      throw new Error('Invalid private key format');
    }
    
    console.log('Configuration validated successfully');
  }
  
  /**
   * Initialize and start the MEV bot
   */
  public async start(): Promise<void> {
    try {
      console.log('🚀 Starting MEV Bot with Alchemy SDK integration...');
      console.log(`Network: ${this.config.network}`);
      console.log(`Min Profit Threshold: ${ethers.utils.formatEther(this.config.minProfitThreshold)} ETH`);
      
      // Create orchestrator
      this.orchestrator = new MEVOrchestrator(this.config);
      
      // Setup event listeners
      this.setupEventListeners();
      
      // Initialize orchestrator
      await this.orchestrator.initialize();
      
      // Start monitoring and execution
      await this.orchestrator.start();
      
      // Start metrics reporting
      this.startMetricsReporting();
      
      // Start dashboard if enabled
      if (this.config.monitoring.enableDashboard) {
        await this.startDashboard();
      }
      
      console.log('✅ MEV Bot is now running and monitoring for opportunities');
      console.log('Press Ctrl+C to stop the bot');
      
    } catch (error) {
      console.error('❌ Failed to start MEV Bot:', error);
      process.exit(1);
    }
  }
  
  /**
   * Setup event listeners for the orchestrator
   */
  private setupEventListeners(): void {
    if (!this.orchestrator) return;
    
    this.orchestrator.on('initialized', () => {
      console.log('📡 MEV Orchestrator initialized');
    });
    
    this.orchestrator.on('started', () => {
      console.log('🎯 MEV strategies activated');
    });
    
    this.orchestrator.on('profitRealized', (profit) => {
      console.log(`💰 Profit realized: ${ethers.utils.formatEther(profit)} ETH`);
    });
    
    this.orchestrator.on('lossRealized', (loss) => {
      console.log(`📉 Loss incurred: ${ethers.utils.formatEther(loss)} ETH`);
    });
    
    this.orchestrator.on('emergencyStop', (data) => {
      console.error('🚨 EMERGENCY STOP TRIGGERED:', data.reason);
      console.error(`Current Loss: ${ethers.utils.formatEther(data.currentLoss)} ETH`);
      console.error(`Threshold: ${ethers.utils.formatEther(data.threshold)} ETH`);
    });
    
    this.orchestrator.on('paused', () => {
      console.log('⏸️  MEV Bot paused');
    });
    
    this.orchestrator.on('stopped', () => {
      console.log('⏹️  MEV Bot stopped');
    });
  }
  
  /**
   * Start metrics reporting
   */
  private startMetricsReporting(): void {
    setInterval(() => {
      if (this.orchestrator) {
        const metrics = this.orchestrator.getMetrics();
        this.logMetrics(metrics);
      }
    }, this.config.monitoring.metricsInterval);
  }
  
  /**
   * Log performance metrics
   */
  private logMetrics(metrics: any): void {
    console.log('\n📊 Performance Metrics:');
    console.log(`Status: ${metrics.orchestrator.isRunning ? '🟢 Running' : '🔴 Stopped'}`);
    console.log(`Active Strategies: ${metrics.orchestrator.strategiesEnabled}/${metrics.orchestrator.totalStrategies}`);
    console.log(`Total Profit: ${ethers.utils.formatEther(metrics.performance.totalProfit)} ETH`);
    console.log(`Total Gas Spent: ${ethers.utils.formatEther(metrics.performance.totalGasSpent)} ETH`);
    console.log(`Daily P&L: ${ethers.utils.formatEther(metrics.performance.dailyPnL)} ETH`);
    console.log(`Success Rate: ${metrics.performance.successfulOperations}/${metrics.performance.successfulOperations + metrics.performance.failedOperations}`);
    console.log(`Daily Loss: ${ethers.utils.formatEther(metrics.riskManagement.currentDailyLoss)} ETH`);
    console.log('---');
  }
  
  /**
   * Start web dashboard (placeholder)
   */
  private async startDashboard(): Promise<void> {
    try {
      console.log(`🌐 Starting dashboard on port ${this.config.monitoring.dashboardPort}`);
      
      // This would integrate with the existing dashboard in src/dashboard/
      // For now, just log that it would be started
      console.log('📊 Dashboard would be available at http://localhost:' + this.config.monitoring.dashboardPort);
      
    } catch (error) {
      console.error('Failed to start dashboard:', error);
    }
  }
  
  /**
   * Graceful shutdown
   */
  public async shutdown(): Promise<void> {
    try {
      console.log('\n🛑 Shutting down MEV Bot...');
      
      if (this.orchestrator) {
        await this.orchestrator.stop();
      }
      
      console.log('✅ MEV Bot shutdown complete');
      process.exit(0);
      
    } catch (error) {
      console.error('Error during shutdown:', error);
      process.exit(1);
    }
  }
  
  /**
   * Handle process signals
   */
  private setupProcessHandlers(): void {
    process.on('SIGINT', () => {
      console.log('\nReceived SIGINT, shutting down gracefully...');
      this.shutdown();
    });
    
    process.on('SIGTERM', () => {
      console.log('\nReceived SIGTERM, shutting down gracefully...');
      this.shutdown();
    });
    
    process.on('uncaughtException', (error) => {
      console.error('Uncaught Exception:', error);
      this.shutdown();
    });
    
    process.on('unhandledRejection', (reason, promise) => {
      console.error('Unhandled Rejection at:', promise, 'reason:', reason);
      this.shutdown();
    });
  }
}

/**
 * CLI interface for the MEV bot
 */
class MEVCLI {
  private bot: MEVBotMain;
  
  constructor() {
    this.bot = new MEVBotMain();
  }
  
  /**
   * Parse command line arguments and execute
   */
  public async run(): Promise<void> {
    const args = process.argv.slice(2);
    const command = args[0] || 'start';
    
    switch (command) {
      case 'start':
        await this.bot.start();
        break;
        
      case 'config':
        this.showConfig();
        break;
        
      case 'help':
        this.showHelp();
        break;
        
      default:
        console.error(`Unknown command: ${command}`);
        this.showHelp();
        process.exit(1);
    }
  }
  
  /**
   * Show configuration template
   */
  private showConfig(): void {
    console.log('📋 MEV Bot Configuration Template:');
    console.log('');
    console.log('Create a .env file with the following variables:');
    console.log('');
    console.log('# Blockchain Connection');
    console.log('RPC_URL=https://eth-mainnet.alchemyapi.io/v2/your-api-key');
    console.log('PRIVATE_KEY=0x...');
    console.log('NETWORK=eth-mainnet');
    console.log('');
    console.log('# Alchemy SDK');
    console.log('ALCHEMY_API_KEY=your-alchemy-api-key');
    console.log('');
    console.log('# MEV Configuration');
    console.log('MIN_PROFIT_THRESHOLD=0.01');
    console.log('MAX_GAS_PRICE=300');
    console.log('');
    console.log('# Risk Management');
    console.log('MAX_POSITION_SIZE=100');
    console.log('MAX_DAILY_LOSS=1');
    console.log('EMERGENCY_STOP_LOSS=5');
    console.log('');
    console.log('# Contract Addresses');
    console.log('SANDWICH_EXECUTOR_ADDRESS=0x...');
    console.log('FLASH_LOAN_RECEIVER_ADDRESS=0x...');
    console.log('LIQUIDATION_EXECUTOR_ADDRESS=0x...');
    console.log('');
    console.log('# Monitoring');
    console.log('ENABLE_DASHBOARD=true');
    console.log('DASHBOARD_PORT=3000');
    console.log('LOG_LEVEL=info');
    console.log('METRICS_INTERVAL=60000');
  }
  
  /**
   * Show help information
   */
  private showHelp(): void {
    console.log('🤖 MEV Bot with Alchemy SDK Integration');
    console.log('');
    console.log('Usage: npm start [command]');
    console.log('');
    console.log('Commands:');
    console.log('  start    Start the MEV bot (default)');
    console.log('  config   Show configuration template');
    console.log('  help     Show this help message');
    console.log('');
    console.log('Features:');
    console.log('  🎯 Sandwich Trading with Uniswap V3');
    console.log('  💧 Flash Loan Arbitrage via Aave');
    console.log('  🔍 Real-time Mempool Monitoring');
    console.log('  📊 Advanced Analytics with Alchemy APIs');
    console.log('  🛡️  Risk Management & Circuit Breakers');
    console.log('  📈 Performance Metrics & Reporting');
    console.log('');
    console.log('For more information, visit: https://github.com/your-repo/mev-bot');
  }
}

// Main execution
if (require.main === module) {
  const cli = new MEVCLI();
  cli.run().catch((error) => {
    console.error('Fatal error:', error);
    process.exit(1);
  });
}

export { MEVBotMain, MEVCLI };
export default MEVBotMain;