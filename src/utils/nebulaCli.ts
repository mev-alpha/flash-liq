#!/usr/bin/env node

import { ethers } from 'ethers';
import { Network } from 'alchemy-sdk';
import { MEVOrchestrator } from '../MEVOrchestrator';
import * as dotenv from 'dotenv';

// Load environment variables
dotenv.config();

/**
 * Nebula CLI - Command line interface for managing Nebula AI integration
 */
class NebulaCLI {
  private orchestrator?: MEVOrchestrator;

  constructor() {
    console.log('🤖 Nebula AI MEV Bot CLI');
    console.log('========================');
  }

  /**
   * Initialize the orchestrator with Nebula configuration
   */
  private async initializeOrchestrator(): Promise<void> {
    const config = {
      rpcUrl: process.env.RPC_URL,
      privateKey: process.env.PRIVATE_KEY,
      alchemyApiKey: process.env.ALCHEMY_API_KEY,
      thirdwebApiKey: process.env.THIRDWEB_API_KEY,
      network: process.env.NETWORK === 'polygon' ? Network.MATIC_MAINNET : Network.ETH_MAINNET,
      minProfitThreshold: ethers.utils.parseEther(process.env.MIN_PROFIT_THRESHOLD || '0.01'),
      maxGasPrice: ethers.utils.parseUnits(process.env.MAX_GAS_PRICE || '300', 'gwei'),
      nebula: {
        enabled: process.env.NEBULA_ENABLED === 'true',
        autoExecute: process.env.NEBULA_AUTO_EXECUTE === 'true',
        scanInterval: parseInt(process.env.NEBULA_SCAN_INTERVAL || '12000'),
        enabledChains: (process.env.NEBULA_ENABLED_CHAINS || 'ethereum').split(','),
        strategies: {
          sandwich: process.env.NEBULA_STRATEGY_SANDWICH !== 'false',
          arbitrage: process.env.NEBULA_STRATEGY_ARBITRAGE !== 'false',
          liquidation: process.env.NEBULA_STRATEGY_LIQUIDATION !== 'false',
          backrun: process.env.NEBULA_STRATEGY_BACKRUN !== 'false',
          frontrun: process.env.NEBULA_STRATEGY_FRONTRUN === 'true'
        }
      },
      riskManagement: {
        maxPositionSize: ethers.utils.parseEther(process.env.MAX_POSITION_SIZE || '100'),
        maxDailyLoss: ethers.utils.parseEther(process.env.MAX_DAILY_LOSS || '1'),
        emergencyStopLoss: ethers.utils.parseEther(process.env.EMERGENCY_STOP_LOSS || '5')
      },
      contracts: {
        sandwichExecutor: process.env.SANDWICH_EXECUTOR_ADDRESS || '',
        flashLoanReceiver: process.env.FLASH_LOAN_RECEIVER_ADDRESS || '',
        liquidationExecutor: process.env.LIQUIDATION_EXECUTOR_ADDRESS || '',
        aavePoolAddressProvider: process.env.AAVE_POOL_ADDRESS_PROVIDER || ''
      }
    };

    this.orchestrator = new MEVOrchestrator(config);
    await this.orchestrator.initialize();
  }

  /**
   * Show current configuration
   */
  public showConfig(): void {
    console.log('\n📋 Current Nebula Configuration:');
    console.log('================================');
    console.log(`Nebula Enabled: ${process.env.NEBULA_ENABLED || 'false'}`);
    console.log(`Auto Execute: ${process.env.NEBULA_AUTO_EXECUTE || 'false'}`);
    console.log(`Scan Interval: ${process.env.NEBULA_SCAN_INTERVAL || '12000'}ms`);
    console.log(`Enabled Chains: ${process.env.NEBULA_ENABLED_CHAINS || 'ethereum'}`);
    console.log(`Min Profit: ${process.env.MIN_PROFIT_THRESHOLD || '0.01'} ETH`);
    console.log(`Max Gas Price: ${process.env.MAX_GAS_PRICE || '300'} gwei`);
    
    console.log('\n🎯 Enabled Strategies:');
    console.log(`  Sandwich: ${process.env.NEBULA_STRATEGY_SANDWICH !== 'false'}`);
    console.log(`  Arbitrage: ${process.env.NEBULA_STRATEGY_ARBITRAGE !== 'false'}`);
    console.log(`  Liquidation: ${process.env.NEBULA_STRATEGY_LIQUIDATION !== 'false'}`);
    console.log(`  Backrun: ${process.env.NEBULA_STRATEGY_BACKRUN !== 'false'}`);
    console.log(`  Frontrun: ${process.env.NEBULA_STRATEGY_FRONTRUN === 'true'}`);
  }

  /**
   * Test Nebula connection
   */
  public async testNebula(): Promise<void> {
    try {
      console.log('\n🔍 Testing Nebula AI connection...');
      
      await this.initializeOrchestrator();
      
      if (this.orchestrator) {
        const metrics = this.orchestrator.getMetrics();
        
        if (metrics.nebula) {
          console.log('✅ Nebula AI connection successful!');
          console.log(`📊 Nebula Stats:`, metrics.nebula);
        } else {
          console.log('❌ Nebula AI not enabled or failed to initialize');
        }
      }
      
    } catch (error: any) {
      console.error('❌ Nebula connection failed:', error.message);
    }
  }

  /**
   * Run a single Nebula scan
   */
  public async runScan(): Promise<void> {
    try {
      console.log('\n🔍 Running single Nebula scan...');
      
      await this.initializeOrchestrator();
      
      if (!this.orchestrator) {
        throw new Error('Failed to initialize orchestrator');
      }

      // Set up event listeners for this scan
      this.orchestrator.on('nebulaOpportunityPending', (opportunity) => {
        console.log(`\n💡 Opportunity Found:`);
        console.log(`  Type: ${opportunity.type}`);
        console.log(`  Profit: ${ethers.utils.formatEther(opportunity.estimatedProfit)} ETH`);
        console.log(`  Risk: ${opportunity.riskLevel}`);
        console.log(`  Confidence: ${(opportunity.confidence * 100).toFixed(1)}%`);
        console.log(`  Gas Estimate: ${ethers.utils.formatUnits(opportunity.gasEstimate, 'gwei')} gwei`);
      });

      // Start the orchestrator briefly to trigger a scan
      await this.orchestrator.start();
      
      // Wait for scan results
      console.log('Waiting for scan results...');
      await new Promise(resolve => setTimeout(resolve, 15000));
      
      await this.orchestrator.stop();
      
      const metrics = this.orchestrator.getMetrics();
      console.log('\n📊 Scan Results:');
      console.log(`Total Scans: ${metrics.nebula?.totalScans || 0}`);
      console.log(`Opportunities Found: ${metrics.nebula?.opportunitiesFound || 0}`);
      
    } catch (error: any) {
      console.error('❌ Scan failed:', error.message);
    }
  }

  /**
   * Start continuous monitoring
   */
  public async startMonitoring(): Promise<void> {
    try {
      console.log('\n🚀 Starting Nebula AI monitoring...');
      console.log('Press Ctrl+C to stop');
      
      await this.initializeOrchestrator();
      
      if (!this.orchestrator) {
        throw new Error('Failed to initialize orchestrator');
      }

      // Set up event listeners
      this.orchestrator.on('nebulaOpportunityPending', (opportunity) => {
        console.log(`\n💡 [${new Date().toISOString()}] Opportunity: ${opportunity.type}`);
        console.log(`   Profit: ${ethers.utils.formatEther(opportunity.estimatedProfit)} ETH`);
        console.log(`   Risk: ${opportunity.riskLevel} | Confidence: ${(opportunity.confidence * 100).toFixed(1)}%`);
      });

      this.orchestrator.on('profitRealized', (profit) => {
        console.log(`\n💰 [${new Date().toISOString()}] Profit: ${ethers.utils.formatEther(profit)} ETH`);
      });

      this.orchestrator.on('emergencyStop', (data) => {
        console.log(`\n🚨 [${new Date().toISOString()}] EMERGENCY STOP: ${data.reason}`);
      });

      await this.orchestrator.start();

      // Keep running until interrupted
      process.on('SIGINT', async () => {
        console.log('\n\n🛑 Stopping Nebula monitoring...');
        if (this.orchestrator) {
          await this.orchestrator.stop();
        }
        process.exit(0);
      });

      // Show periodic stats
      setInterval(() => {
        if (this.orchestrator) {
          const metrics = this.orchestrator.getMetrics();
          console.log(`\n📊 [${new Date().toISOString()}] Stats:`);
          console.log(`   Scans: ${metrics.nebula?.totalScans || 0} | Opportunities: ${metrics.nebula?.opportunitiesFound || 0}`);
          console.log(`   Success Rate: ${metrics.nebula?.successRate || '0%'}`);
        }
      }, 60000); // Every minute

    } catch (error: any) {
      console.error('❌ Monitoring failed:', error.message);
    }
  }

  /**
   * Show help information
   */
  public showHelp(): void {
    console.log('\n📖 Nebula CLI Commands:');
    console.log('=======================');
    console.log('npm run nebula:config     - Show current configuration');
    console.log('npm run nebula:test       - Test Nebula AI connection');
    console.log('npm run nebula:scan       - Run single scan');
    console.log('npm run nebula:start      - Start continuous monitoring');
    console.log('npm run nebula:help       - Show this help');
    
    console.log('\n🔧 Configuration:');
    console.log('Copy .env.nebula.example to .env and configure your settings');
    
    console.log('\n⚠️  Safety Notes:');
    console.log('- Start with NEBULA_AUTO_EXECUTE=false');
    console.log('- Test on testnet first');
    console.log('- Use conservative profit thresholds');
    console.log('- Monitor gas prices carefully');
  }
}

// CLI execution
async function main() {
  const cli = new NebulaCLI();
  const command = process.argv[2];

  switch (command) {
    case 'config':
      cli.showConfig();
      break;
    case 'test':
      await cli.testNebula();
      break;
    case 'scan':
      await cli.runScan();
      break;
    case 'start':
      await cli.startMonitoring();
      break;
    case 'help':
    default:
      cli.showHelp();
      break;
  }
}

// Run CLI if called directly
if (require.main === module) {
  main().catch(console.error);
}

export { NebulaCLI };
