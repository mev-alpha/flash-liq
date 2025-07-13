#!/usr/bin/env node

import { ethers } from 'ethers';
import { NebulaService } from '../services/NebulaService';
import * as dotenv from 'dotenv';

// Load environment variables
dotenv.config();

/**
 * Simple Nebula Test - Test just the Nebula service without dependencies
 */
async function testNebulaService() {
  console.log('🤖 Testing Nebula Service Integration');
  console.log('====================================');

  try {
    // Create a test wallet (not used for real transactions)
    const testWallet = new ethers.Wallet(
      '0x0000000000000000000000000000000000000000000000000000000000000001'
    );

    // Configure Nebula service
    const config = {
      thirdwebApiKey: process.env.THIRDWEB_CLIENT_ID || 'demo',
      enabledChains: ['ethereum'],
      scanInterval: 30000, // 30 seconds for testing
      minProfitThreshold: ethers.utils.parseEther('0.01'),
      maxGasPrice: ethers.utils.parseUnits('300', 'gwei'),
      autoExecute: false,
      strategies: {
        sandwich: true,
        arbitrage: true,
        liquidation: true,
        backrun: true,
        dex_analysis: true
      }
    };

    console.log('📋 Configuration:');
    console.log(`  Enabled Chains: ${config.enabledChains.join(', ')}`);
    console.log(`  Min Profit: ${ethers.utils.formatEther(config.minProfitThreshold)} ETH`);
    console.log(`  Auto Execute: ${config.autoExecute}`);
    console.log('');

    // Initialize Nebula service
    console.log('🔧 Initializing Nebula Service...');
    const nebulaService = new NebulaService(testWallet, config);
    
    // Set up event listeners
    nebulaService.on('initialized', () => {
      console.log('✅ Nebula Service initialized successfully!');
    });

    nebulaService.on('opportunityFound', (opportunity) => {
      console.log('💡 Opportunity Found:');
      console.log(`  Type: ${opportunity.type}`);
      console.log(`  Profit: ${ethers.utils.formatEther(opportunity.estimatedProfit)} ETH`);
      console.log(`  Risk: ${opportunity.riskLevel}`);
      console.log(`  Confidence: ${(opportunity.confidence * 100).toFixed(1)}%`);
      console.log('');
    });

    nebulaService.on('scanError', (error) => {
      console.log(`⚠️  Scan Error: ${error.message}`);
    });

    // Initialize the service
    await nebulaService.initialize();

    // Get initial stats
    const stats = nebulaService.getStats();
    console.log('📊 Initial Stats:');
    console.log(`  Total Scans: ${stats.totalScans}`);
    console.log(`  Opportunities Found: ${stats.opportunitiesFound}`);
    console.log(`  Success Rate: ${stats.successRate}`);
    console.log('');

    // Test a single scan
    console.log('🔍 Running test scan...');
    await nebulaService.startScanning();
    
    // Wait for a few seconds to see results
    console.log('⏳ Waiting for scan results (10 seconds)...');
    await new Promise(resolve => setTimeout(resolve, 10000));
    
    // Stop scanning
    nebulaService.stopScanning();
    
    // Get final stats
    const finalStats = nebulaService.getStats();
    console.log('📊 Final Stats:');
    console.log(`  Total Scans: ${finalStats.totalScans}`);
    console.log(`  Opportunities Found: ${finalStats.opportunitiesFound}`);
    console.log(`  Success Rate: ${finalStats.successRate}`);
    console.log('');

    // Cleanup
    await nebulaService.cleanup();
    
    console.log('✅ Nebula Service test completed successfully!');
    console.log('');
    console.log('🎯 Next Steps:');
    console.log('  1. Add your real API keys to .env');
    console.log('  2. Run: npm run nebula:scan');
    console.log('  3. Start monitoring: npm run nebula:start');

  } catch (error: any) {
    console.error('❌ Test failed:', error.message);
    console.error('');
    console.log('🔧 Troubleshooting:');
    console.log('  1. Check your .env file configuration');
    console.log('  2. Verify API keys are valid');
    console.log('  3. Ensure network connectivity');
  }
}

// Run the test
if (require.main === module) {
  testNebulaService().catch(console.error);
}

export { testNebulaService };
