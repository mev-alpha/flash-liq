import { BigNumber } from 'ethers';
import * as fs from 'fs';
import * as path from 'path';
import { GasSettings, LiquidationOpportunity, TimingRecommendation } from '../types/aave';

/**
 * BotIntegration provides AI-enhanced decision making for the liquidation bot
 * by leveraging historical data and market conditions.
 */
export class BotIntegration {
  private knowledgeData: {
    opportunities: any[];
    transactions: any[];
    marketConditions: any[];
    lastUpdated: string;
  };
  private persistencePath: string;
  private persistenceInterval: number;
  private persistenceTimer: NodeJS.Timeout | null = null;
  private openAiApiKey: string | undefined;

  /**
   * Constructor for BotIntegration class
   * 
   * @param persistencePath Path to store bot knowledge data
   * @param persistenceIntervalMs Interval for persisting data to disk
   * @param openAiApiKey Optional OpenAI API key for enhanced analysis
   */
  constructor(
    persistencePath: string,
    persistenceIntervalMs: number = 300000,
    openAiApiKey?: string
  ) {
    this.persistencePath = persistencePath;
    this.persistenceInterval = persistenceIntervalMs;
    this.openAiApiKey = openAiApiKey;

    // Initialize knowledge data structure
    this.knowledgeData = {
      opportunities: [],
      transactions: [],
      marketConditions: [],
      lastUpdated: new Date().toISOString()
    };
  }

  /**
   * Initialize the BotIntegration module
   */
  public async initialize(): Promise<void> {
    console.log('Initializing BotIntegration module...');
    
    // Create directories if needed
    const dir = path.dirname(this.persistencePath);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }

    // Load existing knowledge data if available
    if (fs.existsSync(this.persistencePath)) {
      try {
        const data = fs.readFileSync(this.persistencePath, 'utf8');
        this.knowledgeData = JSON.parse(data);
        console.log(`Loaded existing knowledge data from ${this.persistencePath}`);
      } catch (error) {
        console.error('Error loading knowledge data:', error);
        // Fallback to default knowledge structure
      }
    } else {
      console.log('No existing knowledge data found, starting with clean slate');
    }

    // Set up persistence timer
    this.persistenceTimer = setInterval(() => {
      this.persistKnowledge();
    }, this.persistenceInterval);
  }

  /**
   * Analyze a liquidation opportunity with AI-enhanced reasoning
   * 
   * @param opportunity The liquidation opportunity to analyze
   * @param currentGasPrice Current gas price in wei
   * @param maxGasPrice Maximum allowed gas price in wei
   * @returns Analysis with decision and recommendations
   */
  public async analyzeLiquidationOpportunity(
    opportunity: LiquidationOpportunity,
    currentGasPrice: BigNumber,
    maxGasPrice: BigNumber
  ): Promise<{
    shouldProceed: boolean;
    reason: string;
    estimatedProfit: BigNumber;
    recommendedGasPrice: BigNumber;
  }> {
    console.log('Analyzing liquidation opportunity...');

    // Record the opportunity in knowledge base for future learning
    this.knowledgeData.opportunities.push({
      timestamp: new Date().toISOString(),
      opportunity: {
        userAddress: opportunity.userAddress,
        healthFactor: opportunity.healthFactor.toString(),
        collateralAsset: opportunity.collateralAsset,
        collateralAmount: opportunity.collateralAmount.toString(),
        debtAsset: opportunity.debtAsset,
        debtAmount: opportunity.debtAmount.toString()
      },
      gasPrice: currentGasPrice.toString()
    });

    // Implement decision logic (can be improved with ML models)
    // For now, use simple heuristics based on health factor and gas price
    
    // 1. Health factor-based decision
    if (opportunity.healthFactor.gt(BigNumber.from('950000000000000000'))) {
      // Health factor > 0.95, too close to the liquidation threshold
      return {
        shouldProceed: false,
        reason: 'Health factor too close to liquidation threshold',
        estimatedProfit: BigNumber.from(0),
        recommendedGasPrice: currentGasPrice
      };
    }

    // 2. Gas price optimization
    // If current gas price is near max, recommend a slightly lower price
    const recommendedGasPrice = currentGasPrice.gt(maxGasPrice.mul(80).div(100))
      ? maxGasPrice.mul(80).div(100)
      : currentGasPrice;

    // 3. Calculate estimated profit (simplified)
    // Liquidation bonus typically ranges from 5-10%
    const liquidationBonus = BigNumber.from('1050000000000000000'); // 5% bonus
    const collateralValue = opportunity.collateralAmount.mul(liquidationBonus).div(BigNumber.from('1000000000000000000'));
    const debtValue = opportunity.debtAmount;
    
    // Estimate gas cost (using typical liquidation gas usage)
    const estimatedGasUsage = BigNumber.from('700000'); // Average gas used in liquidations
    const estimatedGasCost = estimatedGasUsage.mul(recommendedGasPrice);
    
    // Calculate estimated profit
    const estimatedProfit = collateralValue.sub(debtValue).sub(estimatedGasCost);

    // 4. Make final decision
    const shouldProceed = estimatedProfit.gt(BigNumber.from(0));
    const reason = shouldProceed
      ? 'Liquidation appears profitable'
      : 'Estimated profit is negative or zero';

    return {
      shouldProceed,
      reason,
      estimatedProfit,
      recommendedGasPrice
    };
  }

  /**
   * Get timing recommendation for optimal liquidation execution
   * 
   * @returns Timing recommendation with decision and explanation
   */
  public async getOptimalTimingRecommendation(): Promise<TimingRecommendation> {
    // Check recent market conditions and transactions to determine optimal timing
    // This is a simplified implementation that could be enhanced with ML models
    
    // Get recent failed transactions
    const recentFailures = this.knowledgeData.transactions
      .filter(tx => !tx.success && new Date(tx.timestamp) > new Date(Date.now() - 3600000))
      .length;
    
    // If there have been multiple recent failures, recommend waiting
    if (recentFailures > 3) {
      return {
        shouldProceedNow: false,
        reason: 'Multiple failed transactions in the last hour, recommend waiting',
        recommendedWaitTimeMs: 300000 // Suggest waiting 5 minutes
      };
    }

    // Default to proceed
    return {
      shouldProceedNow: true,
      reason: 'No timing constraints identified',
      recommendedWaitTimeMs: 0
    };
  }

  /**
   * Optimize gas settings for liquidation transaction
   * 
   * @param estimatedGas Estimated gas required for transaction
   * @param recommendedGasPrice Recommended gas price from opportunity analysis
   * @returns Optimized gas settings
   */
  public async optimizeGasSettings(
    estimatedGas: BigNumber,
    recommendedGasPrice: BigNumber
  ): Promise<GasSettings> {
    // Add 20% buffer to estimated gas for safety
    const gasLimit = estimatedGas.mul(120).div(100);
    
    // For EIP-1559 networks, set maxFeePerGas and maxPriorityFeePerGas
    // Base fee multiplier (typically 2x for important transactions)
    const maxFeePerGas = recommendedGasPrice.mul(2);
    
    // Priority fee (tip) - 10% of the base fee is reasonable
    const maxPriorityFeePerGas = recommendedGasPrice.div(10);
    
    return {
      gasLimit,
      maxFeePerGas,
      maxPriorityFeePerGas
    };
  }

  /**
   * Record transaction result for future analysis
   * 
   * @param txResponse Transaction response
   * @param txReceipt Transaction receipt
   * @param opportunity The liquidation opportunity
   * @param isSuccess Whether the transaction was successful
   * @param profit Profit obtained (0 if unsuccessful)
   * @param errorMessage Optional error message if transaction failed
   */
  public async recordTransactionResult(
    txResponse: any,
    txReceipt: any,
    opportunity: LiquidationOpportunity,
    isSuccess: boolean,
    profit: BigNumber,
    errorMessage?: string
  ): Promise<void> {
    // Record transaction result in knowledge base
    this.knowledgeData.transactions.push({
      timestamp: new Date().toISOString(),
      hash: txResponse?.hash || 'unknown',
      opportunity: {
        userAddress: opportunity.userAddress,
        healthFactor: opportunity.healthFactor.toString(),
        collateralAsset: opportunity.collateralAsset,
        debtAsset: opportunity.debtAsset
      },
      gasUsed: txReceipt?.gasUsed?.toString() || '0',
      gasPrice: txReceipt?.effectiveGasPrice?.toString() || '0',
      success: isSuccess,
      profit: profit.toString(),
      error: errorMessage
    });

    // Persist knowledge immediately after recording significant events
    this.persistKnowledge();
  }

  /**
   * Record current market conditions
   * 
   * @param conditions Market conditions to record
   */
  public async recordMarketConditions(conditions: any): Promise<void> {
    this.knowledgeData.marketConditions.push({
      timestamp: new Date().toISOString(),
      ...conditions
    });
  }

  /**
   * Persist knowledge data to disk
   */
  private persistKnowledge(): void {
    try {
      this.knowledgeData.lastUpdated = new Date().toISOString();
      
      // Limit array sizes to prevent excessive growth
      const MAX_ITEMS = 1000;
      if (this.knowledgeData.opportunities.length > MAX_ITEMS) {
        this.knowledgeData.opportunities = this.knowledgeData.opportunities.slice(-MAX_ITEMS);
      }
      if (this.knowledgeData.transactions.length > MAX_ITEMS) {
        this.knowledgeData.transactions = this.knowledgeData.transactions.slice(-MAX_ITEMS);
      }
      if (this.knowledgeData.marketConditions.length > MAX_ITEMS) {
        this.knowledgeData.marketConditions = this.knowledgeData.marketConditions.slice(-MAX_ITEMS);
      }
      
      // Write to file
      fs.writeFileSync(
        this.persistencePath,
        JSON.stringify(this.knowledgeData, null, 2),
        'utf8'
      );
      
      console.log(`Knowledge data persisted to ${this.persistencePath}`);
    } catch (error) {
      console.error('Error persisting knowledge data:', error);
    }
  }

  /**
   * Clean up resources before shutdown
   */
  public async cleanup(): Promise<void> {
    console.log('Cleaning up BotIntegration resources...');
    
    // Clear persistence timer
    if (this.persistenceTimer) {
      clearInterval(this.persistenceTimer);
      this.persistenceTimer = null;
    }

    // Persist knowledge one last time
    this.persistKnowledge();
  }
}