import { ethers, providers, Wallet, BigNumber } from 'ethers';
import { Network } from 'alchemy-sdk';
import { AlchemyService } from './services/AlchemyService';
import { SandwichBot } from './bots/SandwichBot';
import { PositionMonitor } from './monitor/PositionMonitor';
import { EventEmitter } from 'events';
import * as fs from 'fs';
import * as path from 'path';

/**
 * MEV Orchestrator - Central coordinator for all MEV extraction strategies
 * Integrates Alchemy SDK with smart APIs for enhanced blockchain monitoring
 */
export class MEVOrchestrator extends EventEmitter {
  private provider: providers.Provider;
  private wallet: Wallet;
  private alchemyService: AlchemyService;
  private sandwichBot: SandwichBot;
  private positionMonitor: PositionMonitor;
  
  // Configuration
  private config: {
    alchemyApiKey: string;
    network: Network;
    minProfitThreshold: BigNumber;
    maxGasPrice: BigNumber;
    riskManagement: {
      maxPositionSize: BigNumber;
      maxDailyLoss: BigNumber;
      emergencyStopLoss: BigNumber;
    };
    contracts: {
      sandwichExecutor: string;
      flashLoanReceiver: string;
      liquidationExecutor: string;
      aavePoolAddressProvider: string;
    };
  };
  
  // State management
  private isRunning: boolean = false;
  private strategies: Map<string, any> = new Map();
  private performanceMetrics = {
    totalProfit: BigNumber.from(0),
    totalGasSpent: BigNumber.from(0),
    successfulOperations: 0,
    failedOperations: 0,
    dailyPnL: BigNumber.from(0),
    lastResetTime: Date.now()
  };
  
  // Risk management
  private riskLimits = {
    dailyLossLimit: BigNumber.from(0),
    currentDailyLoss: BigNumber.from(0),
    emergencyStop: false
  };
  
  constructor(config: any) {
    super();
    
    this.config = {
      alchemyApiKey: config.alchemyApiKey || process.env.ALCHEMY_API_KEY || '',
      network: config.network || Network.ETH_MAINNET,
      minProfitThreshold: config.minProfitThreshold || ethers.utils.parseEther('0.01'),
      maxGasPrice: config.maxGasPrice || ethers.utils.parseUnits('300', 'gwei'),
      riskManagement: {
        maxPositionSize: config.riskManagement?.maxPositionSize || ethers.utils.parseEther('100'),
        maxDailyLoss: config.riskManagement?.maxDailyLoss || ethers.utils.parseEther('1'),
        emergencyStopLoss: config.riskManagement?.emergencyStopLoss || ethers.utils.parseEther('5')
      },
      contracts: {
        sandwichExecutor: config.contracts?.sandwichExecutor || '',
        flashLoanReceiver: config.contracts?.flashLoanReceiver || '',
        liquidationExecutor: config.contracts?.liquidationExecutor || '',
        aavePoolAddressProvider: config.contracts?.aavePoolAddressProvider || ''
      }
    };
    
    // Initialize provider and wallet
    this.provider = new ethers.providers.JsonRpcProvider(config.rpcUrl);
    this.wallet = new Wallet(config.privateKey, this.provider);
    
    // Initialize risk limits
    this.riskLimits.dailyLossLimit = this.config.riskManagement.maxDailyLoss;
  }
  
  /**
   * Initialize the MEV Orchestrator
   */
  public async initialize(): Promise<void> {
    try {
      console.log('Initializing MEV Orchestrator...');
      
      // Validate configuration
      await this.validateConfiguration();
      
      // Initialize Alchemy service
      this.alchemyService = new AlchemyService(
        this.config.alchemyApiKey,
        this.config.network
      );
      
      await this.alchemyService.initialize();
      
      // Initialize Position Monitor for liquidations
      this.positionMonitor = new PositionMonitor(
        this.provider,
        this.config.contracts.aavePoolAddressProvider
      );
      
      await this.positionMonitor.initialize();
      
      // Initialize Sandwich Bot
      this.sandwichBot = new SandwichBot(
        this.provider,
        this.wallet,
        this.alchemyService,
        this.config.contracts.sandwichExecutor,
        this.config.contracts.flashLoanReceiver
      );
      
      await this.sandwichBot.initialize();
      
      // Setup event listeners
      this.setupEventListeners();
      
      // Initialize strategies
      this.initializeStrategies();
      
      console.log('MEV Orchestrator initialized successfully');
      this.emit('initialized');
      
    } catch (error) {
      console.error('Failed to initialize MEV Orchestrator:', error);
      throw error;
    }
  }
  
  /**
   * Validate configuration
   */
  private async validateConfiguration(): Promise<void> {
    if (!this.config.alchemyApiKey) {
      throw new Error('Alchemy API key is required');
    }
    
    if (!this.wallet.privateKey) {
      throw new Error('Private key is required');
    }
    
    // Test provider connection
    try {
      await this.provider.getBlockNumber();
    } catch (error) {
      throw new Error('Failed to connect to blockchain provider');
    }
    
    console.log('Configuration validated successfully');
  }
  
  /**
   * Setup event listeners for all components
   */
  private setupEventListeners(): void {
    // Alchemy service events
    this.alchemyService.on('highValueTransaction', (tx) => {
      this.handleHighValueTransaction(tx);
    });
    
    this.alchemyService.on('dexTransaction', (analysis) => {
      this.handleDEXTransaction(analysis);
    });
    
    this.alchemyService.on('aaveTransaction', (tx) => {
      this.handleAaveTransaction(tx);
    });
    
    // Sandwich bot events
    this.sandwichBot.on('sandwichSuccess', (data) => {
      this.handleSandwichSuccess(data);
    });
    
    this.sandwichBot.on('sandwichFailed', (data) => {
      this.handleSandwichFailure(data);
    });
    
    // Position monitor events (if available)
    // this.positionMonitor.on('liquidationOpportunity', (opportunity) => {
    //   this.handleLiquidationOpportunity(opportunity);
    // });
    
    // Risk management
    this.on('profitRealized', (profit) => {
      this.updateProfitMetrics(profit);
    });
    
    this.on('lossRealized', (loss) => {
      this.updateLossMetrics(loss);
    });
  }
  
  /**
   * Initialize MEV strategies
   */
  private initializeStrategies(): void {
    // Sandwich strategy
    this.strategies.set('sandwich', {
      name: 'Sandwich Trading',
      enabled: true,
      bot: this.sandwichBot,
      profitTarget: this.config.minProfitThreshold,
      riskLevel: 'medium'
    });
    
    // Liquidation strategy
    this.strategies.set('liquidation', {
      name: 'Liquidation Bot',
      enabled: true,
      monitor: this.positionMonitor,
      profitTarget: this.config.minProfitThreshold.mul(2), // Higher threshold for liquidations
      riskLevel: 'low'
    });
    
    // Arbitrage strategy (placeholder)
    this.strategies.set('arbitrage', {
      name: 'Cross-DEX Arbitrage',
      enabled: false, // Disabled by default
      profitTarget: this.config.minProfitThreshold.mul(3),
      riskLevel: 'high'
    });
    
    console.log(`Initialized ${this.strategies.size} MEV strategies`);
  }
  
  /**
   * Handle high-value transactions
   */
  private async handleHighValueTransaction(tx: any): Promise<void> {
    try {
      console.log(`High-value transaction detected: ${tx.hash} (${ethers.utils.formatEther(tx.value)} ETH)`);
      
      // Check if we should act on this transaction
      if (this.shouldProcessTransaction(tx)) {
        // Route to appropriate strategy
        await this.routeToStrategy(tx, 'high-value');
      }
    } catch (error) {
      console.error('Error handling high-value transaction:', error);
    }
  }
  
  /**
   * Handle DEX transactions
   */
  private async handleDEXTransaction(analysis: any): Promise<void> {
    try {
      console.log(`DEX transaction on ${analysis.router}: ${analysis.hash}`);
      
      // Route to sandwich strategy if profitable
      if (this.strategies.get('sandwich')?.enabled) {
        await this.routeToStrategy(analysis, 'sandwich');
      }
    } catch (error) {
      console.error('Error handling DEX transaction:', error);
    }
  }
  
  /**
   * Handle Aave transactions
   */
  private async handleAaveTransaction(tx: any): Promise<void> {
    try {
      console.log(`Aave transaction detected: ${tx.hash}`);
      
      // Route to liquidation strategy
      if (this.strategies.get('liquidation')?.enabled) {
        await this.routeToStrategy(tx, 'liquidation');
      }
    } catch (error) {
      console.error('Error handling Aave transaction:', error);
    }
  }
  
  /**
   * Route transaction to appropriate strategy
   */
  private async routeToStrategy(data: any, strategyType: string): Promise<void> {
    try {
      // Check risk limits before proceeding
      if (!this.checkRiskLimits()) {
        console.warn('Risk limits exceeded, skipping opportunity');
        return;
      }
      
      switch (strategyType) {
        case 'sandwich':
          // Already handled by sandwich bot listeners
          break;
          
        case 'liquidation':
          await this.handleLiquidationStrategy(data);
          break;
          
        case 'arbitrage':
          await this.handleArbitrageStrategy(data);
          break;
          
        default:
          console.log(`Unknown strategy type: ${strategyType}`);
      }
    } catch (error) {
      console.error(`Error routing to ${strategyType} strategy:`, error);
    }
  }
  
  /**
   * Handle liquidation strategy
   */
  private async handleLiquidationStrategy(data: any): Promise<void> {
    try {
      // This would integrate with the existing liquidation bot logic
      console.log('Processing liquidation opportunity...');
      
      // Placeholder for liquidation logic
      // In practice, this would call the liquidation executor
    } catch (error) {
      console.error('Error in liquidation strategy:', error);
    }
  }
  
  /**
   * Handle arbitrage strategy
   */
  private async handleArbitrageStrategy(data: any): Promise<void> {
    try {
      console.log('Processing arbitrage opportunity...');
      
      // Placeholder for arbitrage logic
      // This would implement cross-DEX arbitrage
    } catch (error) {
      console.error('Error in arbitrage strategy:', error);
    }
  }
  
  /**
   * Check if we should process a transaction
   */
  private shouldProcessTransaction(tx: any): boolean {
    // Risk management checks
    if (this.riskLimits.emergencyStop) {
      return false;
    }
    
    // Gas price checks
    if (tx.gasPrice && BigNumber.from(tx.gasPrice).gt(this.config.maxGasPrice)) {
      return false;
    }
    
    // Value threshold checks
    if (tx.value && BigNumber.from(tx.value).lt(this.config.minProfitThreshold.mul(10))) {
      return false;
    }
    
    return true;
  }
  
  /**
   * Check risk limits
   */
  private checkRiskLimits(): boolean {
    // Check daily loss limit
    if (this.riskLimits.currentDailyLoss.gte(this.riskLimits.dailyLossLimit)) {
      console.warn('Daily loss limit reached');
      return false;
    }
    
    // Check emergency stop
    if (this.riskLimits.emergencyStop) {
      console.warn('Emergency stop activated');
      return false;
    }
    
    return true;
  }
  
  /**
   * Handle sandwich success
   */
  private handleSandwichSuccess(data: any): void {
    console.log(`Sandwich attack successful: ${data.txHash}`);
    this.performanceMetrics.successfulOperations++;
    
    // Estimate profit (would be calculated from transaction receipt)
    const estimatedProfit = data.opportunity?.netProfit || BigNumber.from(0);
    this.emit('profitRealized', estimatedProfit);
  }
  
  /**
   * Handle sandwich failure
   */
  private handleSandwichFailure(data: any): void {
    console.log(`Sandwich attack failed: ${data.txHash}`);
    this.performanceMetrics.failedOperations++;
    
    // Estimate loss (gas costs)
    const estimatedLoss = data.opportunity?.gasCosts || BigNumber.from(0);
    this.emit('lossRealized', estimatedLoss);
  }
  
  /**
   * Update profit metrics
   */
  private updateProfitMetrics(profit: BigNumber): void {
    this.performanceMetrics.totalProfit = this.performanceMetrics.totalProfit.add(profit);
    this.performanceMetrics.dailyPnL = this.performanceMetrics.dailyPnL.add(profit);
  }
  
  /**
   * Update loss metrics
   */
  private updateLossMetrics(loss: BigNumber): void {
    this.performanceMetrics.totalGasSpent = this.performanceMetrics.totalGasSpent.add(loss);
    this.performanceMetrics.dailyPnL = this.performanceMetrics.dailyPnL.sub(loss);
    this.riskLimits.currentDailyLoss = this.riskLimits.currentDailyLoss.add(loss);
    
    // Check for emergency stop
    if (this.riskLimits.currentDailyLoss.gte(this.config.riskManagement.emergencyStopLoss)) {
      this.triggerEmergencyStop();
    }
  }
  
  /**
   * Trigger emergency stop
   */
  private triggerEmergencyStop(): void {
    console.error('EMERGENCY STOP TRIGGERED - Excessive losses detected');
    this.riskLimits.emergencyStop = true;
    this.pause();
    this.emit('emergencyStop', {
      reason: 'Excessive losses',
      currentLoss: this.riskLimits.currentDailyLoss,
      threshold: this.config.riskManagement.emergencyStopLoss
    });
  }
  
  /**
   * Start the MEV orchestrator
   */
  public async start(): Promise<void> {
    try {
      console.log('Starting MEV Orchestrator...');
      
      if (!this.alchemyService || !this.sandwichBot) {
        throw new Error('Services not initialized. Call initialize() first.');
      }
      
      // Start all enabled strategies
      for (const [name, strategy] of this.strategies) {
        if (strategy.enabled && strategy.bot) {
          await strategy.bot.start();
          console.log(`Started ${name} strategy`);
        }
      }
      
      this.isRunning = true;
      this.emit('started');
      
      console.log('MEV Orchestrator is now running and monitoring for opportunities');
    } catch (error) {
      console.error('Error starting MEV Orchestrator:', error);
      throw error;
    }
  }
  
  /**
   * Pause the orchestrator
   */
  public pause(): void {
    console.log('Pausing MEV Orchestrator...');
    
    // Pause all strategies
    for (const [name, strategy] of this.strategies) {
      if (strategy.bot && strategy.bot.pause) {
        strategy.bot.pause();
      }
    }
    
    this.isRunning = false;
    this.emit('paused');
  }
  
  /**
   * Stop the orchestrator
   */
  public async stop(): Promise<void> {
    try {
      console.log('Stopping MEV Orchestrator...');
      
      // Stop all strategies
      for (const [name, strategy] of this.strategies) {
        if (strategy.bot && strategy.bot.stop) {
          await strategy.bot.stop();
        }
      }
      
      // Cleanup Alchemy service
      if (this.alchemyService) {
        await this.alchemyService.cleanup();
      }
      
      this.isRunning = false;
      this.emit('stopped');
      
      console.log('MEV Orchestrator stopped');
    } catch (error) {
      console.error('Error stopping MEV Orchestrator:', error);
    }
  }
  
  /**
   * Get comprehensive performance metrics
   */
  public getMetrics(): any {
    return {
      orchestrator: {
        isRunning: this.isRunning,
        strategiesEnabled: Array.from(this.strategies.values()).filter(s => s.enabled).length,
        totalStrategies: this.strategies.size
      },
      performance: this.performanceMetrics,
      riskManagement: this.riskLimits,
      strategies: Object.fromEntries(
        Array.from(this.strategies.entries()).map(([name, strategy]) => [
          name,
          {
            enabled: strategy.enabled,
            riskLevel: strategy.riskLevel,
            stats: strategy.bot?.getStats ? strategy.bot.getStats() : null
          }
        ])
      )
    };
  }
  
  /**
   * Update orchestrator configuration
   */
  public updateConfig(newConfig: any): void {
    Object.assign(this.config, newConfig);
    console.log('Orchestrator configuration updated');
    this.emit('configUpdated', newConfig);
  }
  
  /**
   * Enable/disable strategy
   */
  public toggleStrategy(strategyName: string, enabled: boolean): void {
    const strategy = this.strategies.get(strategyName);
    if (strategy) {
      strategy.enabled = enabled;
      console.log(`${strategyName} strategy ${enabled ? 'enabled' : 'disabled'}`);
      
      if (enabled && strategy.bot && this.isRunning) {
        strategy.bot.start();
      } else if (!enabled && strategy.bot) {
        strategy.bot.pause();
      }
    }
  }
  
  /**
   * Reset daily metrics
   */
  public resetDailyMetrics(): void {
    this.performanceMetrics.dailyPnL = BigNumber.from(0);
    this.performanceMetrics.lastResetTime = Date.now();
    this.riskLimits.currentDailyLoss = BigNumber.from(0);
    this.riskLimits.emergencyStop = false;
    
    console.log('Daily metrics reset');
    this.emit('metricsReset');
  }
}

export default MEVOrchestrator;