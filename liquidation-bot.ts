import { ethers } from 'ethers';
import dotenv from 'dotenv';
import { Pool } from '@aave/contract-helpers';
import { EthereumTransactionTypeExtended } from '@aave/contract-helpers/dist/esm/commons/types';
import { BigNumber } from '@ethersproject/bignumber';
import { formatEther, formatUnits, parseEther } from '@ethersproject/units';
import * as fs from 'fs';
import * as path from 'path';

// Load environment variables
dotenv.config();

// Configuration constants from environment
const POLYGON_RPC_URL = process.env.POLYGON_RPC_URL || 'https://polygon-rpc.com';
const PRIVATE_KEY = process.env.PRIVATE_KEY || '';
const AAVE_POOL_ADDRESS_PROVIDER = process.env.AAVE_POOL_ADDRESS_PROVIDER || '0xa97684ead0e402dC232d5A977953DF7ECBaB3CDb'; // Polygon mainnet
const SCAN_INTERVAL_MS = parseInt(process.env.SCAN_INTERVAL_MS || '5000');
const MIN_PROFIT_THRESHOLD = parseEther(process.env.MIN_PROFIT_THRESHOLD || '0.01'); // 0.01 MATIC by default
const MAX_GAS_PRICE = parseEther(process.env.MAX_GAS_PRICE || '300'); // 300 Gwei by default
const DATA_PERSISTENCE_PATH = process.env.DATA_PERSISTENCE_PATH || './data/bot-knowledge.json';
const PERSISTENCE_INTERVAL_MS = parseInt(process.env.PERSISTENCE_INTERVAL_MS || '300000'); // 5 minutes
const FLASH_LOAN_RECEIVER_ADDRESS = process.env.FLASH_LOAN_RECEIVER_ADDRESS || '';
const LIQUIDATION_EXECUTOR_ADDRESS = process.env.LIQUIDATION_EXECUTOR_ADDRESS || '';

// Constants for network retries
const MAX_RETRIES = 5;
const RETRY_DELAY_MS = 2000;

// Core interfaces and types
interface LiquidationOpportunity {
  userAddress: string;
  collateralAsset: string;
  debtAsset: string;
  collateralAmount: BigNumber;
  collateralDecimals: number;
  debtAmount: BigNumber;
  debtDecimals: number;
  healthFactor: BigNumber;
}

interface GasSettings {
  gasLimit: BigNumber;
  maxFeePerGas?: BigNumber;
  maxPriorityFeePerGas?: BigNumber;
}

interface TimingRecommendation {
  shouldProceedNow: boolean;
  reason: string;
  recommendedWaitTimeMs?: number;
}

// BotIntegration provides AI-enhanced decision making for the liquidation bot
class BotIntegration {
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
      }
    } else {
      console.log('No existing knowledge data found, starting with clean slate');
    }

    // Set up persistence timer
    this.persistenceTimer = setInterval(() => {
      this.persistKnowledge();
    }, this.persistenceInterval);
  }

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

  public async getOptimalTimingRecommendation(): Promise<TimingRecommendation> {
    // Check recent market conditions and transactions to determine optimal timing
    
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

// PositionMonitor for scanning liquidatable positions
class PositionMonitor {
  private provider: ethers.providers.Provider;
  private poolAddressProvider: ethers.Contract;
  private pool: ethers.Contract;
  private priceOracle: ethers.Contract;
  private tokenAddressMap: Map<string, { decimals: number, symbol: string }> = new Map();
  
  // Basic ABIs for contracts
  private static POOL_ADDRESSES_PROVIDER_ABI = [
    'function getPool() external view returns (address)',
    'function getPriceOracle() external view returns (address)'
  ];
  
  private static POOL_ABI = [
    'function getUserAccountData(address user) external view returns (uint256 totalCollateralBase, uint256 totalDebtBase, uint256 availableBorrowsBase, uint256 currentLiquidationThreshold, uint256 ltv, uint256 healthFactor)',
    'function getReservesList() external view returns (address[])',
    'function getReserveData(address asset) external view returns (uint256 unbacked, uint256 accruedToTreasuryScaled, uint256 totalAToken, uint256 totalStableDebt, uint256 totalVariableDebt, uint256 liquidityRate, uint256 variableBorrowRate, uint256 stableBorrowRate, uint256 averageStableBorrowRate, uint256 liquidityIndex, uint256 variableBorrowIndex, uint40 lastUpdateTimestamp)'
  ];
  
  private static PRICE_ORACLE_ABI = [
    'function getAssetPrice(address asset) external view returns (uint256)'
  ];
  
  private static ERC20_ABI = [
    'function decimals() external view returns (uint8)',
    'function symbol() external view returns (string)'
  ];

  constructor(
    provider: ethers.providers.Provider,
    poolAddressProviderAddress: string
  ) {
    this.provider = provider;
    
    // Initialize provider contract
    this.poolAddressProvider = new ethers.Contract(
      poolAddressProviderAddress,
      PositionMonitor.POOL_ADDRESSES_PROVIDER_ABI,
      provider
    );
  }

  public async initialize(): Promise<void> {
    console.log('Initializing PositionMonitor...');
    
    // Get Pool and PriceOracle addresses
    const poolAddress = await this.poolAddressProvider.getPool();
    const priceOracleAddress = await this.poolAddressProvider.getPriceOracle();
    
    console.log(`Aave Pool: ${poolAddress}`);
    console.log(`Price Oracle: ${priceOracleAddress}`);
    
    // Initialize contracts
    this.pool = new ethers.Contract(
      poolAddress,
      PositionMonitor.POOL_ABI,
      this.provider
    );
    
    this.priceOracle = new ethers.Contract(
      priceOracleAddress,
      PositionMonitor.PRICE_ORACLE_ABI,
      this.provider
    );
    
    // Initialize token info cache
    await this.cacheReserveTokenInfo();
  }

  private async cacheReserveTokenInfo(): Promise<void> {
    try {
      const reserves = await this.pool.getReservesList();
      console.log(`Found ${reserves.length} reserves in Aave pool`);
      
      for (const tokenAddress of reserves) {
        try {
          const tokenContract = new ethers.Contract(
            tokenAddress,
            PositionMonitor.ERC20_ABI,
            this.provider
          );
          
          const decimals = await tokenContract.decimals();
          const symbol = await tokenContract.symbol();
          
          this.tokenAddressMap.set(tokenAddress.toLowerCase(), {
            decimals,
            symbol
          });
          
          console.log(`Cached token info: ${symbol} (${tokenAddress})`);
        } catch (error) {
          console.error(`Error caching token info for ${tokenAddress}:`, error);
        }
      }
    } catch (error) {
      console.error('Error caching reserve token info:', error);
    }
  }

  public async scanLiquidatablePositions(): Promise<LiquidationOpportunity[]> {
    console.log('Scanning for liquidatable positions...');
    
    const opportunities: LiquidationOpportunity[] = [];
    const liquidationThreshold = BigNumber.from('1000000000000000000'); // 1.0
    
    try {
      // In a real implementation, we would use events or indexer data
      // to efficiently find positions close to liquidation threshold
      
      // This is a simplified approach that would need to be optimized
      // with subgraphs or other indexing services in production
      
      // For demo purposes, let's assume we have a list of addresses to check
      const addressesToCheck = [
        // Add addresses to check here - in practice, these would come from 
        // an indexer, events, or other source
      ];
      
      for (const userAddress of addressesToCheck) {
        try {
          // Get user account data
          const {
            totalCollateralBase,
            totalDebtBase,
            healthFactor
          } = await this.pool.getUserAccountData(userAddress);
          
          // Check if health factor is below threshold (1.0)
          if (healthFactor.lt(liquidationThreshold)) {
            console.log(`User ${userAddress} has health factor ${ethers.utils.formatUnits(healthFactor, 18)}`);
            
            // For a demo implementation, create a simple opportunity
            // In production, you'd determine exact collateral and debt assets
            opportunities.push({
              userAddress,
              collateralAsset: "0x0d500B1d8E8eF31E21C99d1Db9A6444d3ADf1270", // WMATIC on Polygon
              debtAsset: "0x2791Bca1f2de4661ED88A30C99A7a9449Aa84174", // USDC on Polygon
              collateralAmount: totalCollateralBase.div(2), // Half of total collateral
              collateralDecimals: 18,
              debtAmount: totalDebtBase.div(2), // Half of total debt
              debtDecimals: 6,
              healthFactor
            });
          }
        } catch (error) {
          console.error(`Error checking user ${userAddress}:`, error);
        }
      }
      
      console.log(`Found ${opportunities.length} liquidation opportunities`);
      return opportunities;
    } catch (error) {
      console.error('Error scanning for liquidatable positions:', error);
      return [];
    }
  }
}

// FlashLoanExecutor for executing flash loan-based liquidations
class FlashLoanExecutor {
  private signer: ethers.Signer;
  private flashLoanReceiverAbi = [
    'function executeFlashLoan(address[] calldata assets, uint256[] calldata amounts, uint256[] calldata modes, bytes calldata params) external returns (bool)'
  ];
  private flashLoanReceiver: ethers.Contract;

  constructor(signer: ethers.Signer) {
    this.signer = signer;
    
    if (FLASH_LOAN_RECEIVER_ADDRESS) {
      this.flashLoanReceiver = new ethers.Contract(
        FLASH_LOAN_RECEIVER_ADDRESS,
        this.flashLoanReceiverAbi,
        signer
      );
    } else {
      console.warn('Flash Loan Receiver address not provided. Flash loan liquidations will not be available.');
    }
  }

  public async executeLiquidation(
    opportunity: LiquidationOpportunity,
    gasSettings: GasSettings
  ): Promise<ethers.providers.TransactionResponse> {
    console.log(`Executing flash loan liquidation for user: ${opportunity.userAddress}`);
    
    if (!this.flashLoanReceiver) {
      throw new Error('Flash Loan Receiver contract not initialized');
    }
    
    // Prepare flash loan parameters
    const assets = [opportunity.debtAsset];
    const amounts = [opportunity.debtAmount];
    const modes = [0]; // 0 = no debt (repay in same transaction)
    
    // Encode liquidation parameters for the callback
    const params = ethers.utils.defaultAbiCoder.encode(
      ['address', 'address', 'address', 'bool'],
      [
        opportunity.collateralAsset,
        opportunity.debtAsset,
        opportunity.userAddress,
        false // receiveAToken
      ]
    );
    
    // Execute flash loan with gas settings
    const txResponse = await this.flashLoanReceiver.executeFlashLoan(
      assets,
      amounts,
      modes,
      params,
      {
        gasLimit: gasSettings.gasLimit,
        maxFeePerGas: gasSettings.maxFeePerGas,
        maxPriorityFeePerGas: gasSettings.maxPriorityFeePerGas
      }
    );
    
    return txResponse;
  }
}

/**
 * Main liquidation bot class that integrates AI-enhanced BotIntegration
 * for optimizing liquidation opportunities on Aave V3 Polygon
 */
export class LiquidationBot {
  private provider: ethers.providers.JsonRpcProvider;
  private wallet: ethers.Wallet;
  private signer: ethers.Signer;
  private pool: Pool;
  private positionMonitor: PositionMonitor;
  private flashLoanExecutor: FlashLoanExecutor;
  private botIntegration: BotIntegration;
  private isRunning: boolean = false;
  private scanInterval: NodeJS.Timeout | null = null;
  private pendingTransactions: Map<string, number> = new Map(); // txHash -> timestamp

  /**
   * Constructor for initializing the Liquidation Bot
   */
  constructor() {
    // Initialize provider and wallet
    this.provider = new ethers.providers.JsonRpcProvider(POLYGON_RPC_URL);
    this.wallet = new ethers.Wallet(PRIVATE_KEY, this.provider);
    this.signer = this.wallet;

    // Initialize Aave Pool
    this.pool = new Pool(this.provider, {
      POOL: AAVE_POOL_ADDRESS_PROVIDER,
      WETH_GATEWAY: ''
    });

    // Initialize PositionMonitor for scanning liquidation opportunities
    this.positionMonitor = new PositionMonitor(this.provider, AAVE_POOL_ADDRESS_PROVIDER);

    // Initialize FlashLoanExecutor for executing liquidations
    this.flashLoanExecutor = new FlashLoanExecutor(this.signer);

    // Initialize BotIntegration with configured parameters
    this.botIntegration = new BotIntegration(
      DATA_PERSISTENCE_PATH,
      PERSISTENCE_INTERVAL_MS,
      process.env.OPENAI_API_KEY
    );
  }

  /**
   * Initialize the bot and establish connections
   */
  public async initialize(): Promise<void> {
    console.log('Initializing Aave V3 Liquidation Bot...');

    try {
      // Get chain ID and network info
      const network = await this.provider.getNetwork();
      console.log(`Connected to network: ${network.name} (chainId: ${network.chainId})`);

      // Make sure we're on Polygon mainnet (chainId 137)
      if (network.chainId !== 137) {
        console.warn(`Warning: Expected Polygon mainnet (chainId 137), but connected to chainId ${network.chainId}`);
      }

      // Initialize wallet and check balance
      const address = await this.wallet.getAddress();
      const balance = await this.provider.getBalance(address);
      console.log(`Bot address: ${address}`);
      console.log(`Bot balance: ${formatEther(balance)} MATIC`);

      if (balance.eq(0)) {
        throw new Error('Wallet has 0 MATIC balance. Please fund the wallet to continue.');
      }

      // Initialize BotIntegration
      await this.botIntegration.initialize();
      console.log('BotIntegration initialized successfully');

      // Initialize PositionMonitor
      await this.positionMonitor.initialize();
      console.log('PositionMonitor initialized successfully');

      console.log('Aave V3 Liquidation Bot initialized successfully!');
      console.log('----------------------------------------------------');
      console.log('Starting parameters:');
      console.log(`- Min profit threshold: ${formatEther(MIN_PROFIT_THRESHOLD)} MATIC`);
      console.log(`- Max gas price: ${formatUnits(MAX_GAS_PRICE, 'gwei')} Gwei`);
      console.log(`- Scan interval: ${SCAN_INTERVAL_MS}ms`);
      console.log('----------------------------------------------------');
    } catch (error) {
      console.error('Failed to initialize the bot:', error);
      throw error;
    }
  }

  /**
   * Start the liquidation bot's main scanning loop
   */
  public async start(): Promise<void> {
    if (this.isRunning) {
      console.log('Bot is already running.');
      return;
    }

    console.log('Starting Aave V3 Liquidation Bot...');
    this.isRunning = true;

    // Start the scanning interval
    this.scanInterval = setInterval(() => this.scanForOpportunities(), SCAN_INTERVAL_MS);

    // Run an initial scan immediately
    this.scanForOpportunities();
  }

  /**
   * Stop the liquidation bot
   */
  public async stop(): Promise<void> {
    console.log('Stopping Aave V3 Liquidation Bot...');
    this.isRunning = false;

    // Clear the scanning interval
    if (this.scanInterval) {
      clearInterval(this.scanInterval);
      this.scanInterval = null;
    }

    // Cleanup BotIntegration resources
    await this.botIntegration.cleanup();
    console.log('Bot stopped successfully.');
  }

  /**
   * Scan for liquidation opportunities on Aave V3
   */
  private async scanForOpportunities(): Promise<void> {
    if (!this.isRunning) return;

    try {
      // Check for timing recommendation before scanning
      const timingRecommendation = await this.botIntegration.getOptimalTimingRecommendation();
      
      if (!timingRecommendation.shouldProceedNow) {
        console.log(`Skipping scan due to timing recommendation: ${timingRecommendation.reason}`);
        return;
      }

      console.log('Scanning for liquidation opportunities...');
      const currentGasPrice = await this.getGasPrice();
      console.log(`Current gas price: ${formatUnits(currentGasPrice, 'gwei')} Gwei`);

      // Check if the current gas price is too high
      if (currentGasPrice.gt(MAX_GAS_PRICE)) {
        console.log(`Current gas price (${formatUnits(currentGasPrice, 'gwei')} Gwei) exceeds max allowed (${formatUnits(MAX_GAS_PRICE, 'gwei')} Gwei). Skipping scan.`);
        return;
      }

      // Scan for liquidatable positions
      const liquidationOpportunities = await this.positionMonitor.scanLiquidatablePositions();
      console.log(`Found ${liquidationOpportunities.length} liquidation opportunities.`);

      // Process each opportunity
      for (const opportunity of liquidationOpportunities) {
        await this.processLiquidationOpportunity(opportunity, currentGasPrice);
      }
    } catch (error) {
      console.error('Error scanning for liquidation opportunities:', error);
    }
  }

  /**
   * Process a liquidation opportunity with AI-enhanced analysis
   */
  private async processLiquidationOpportunity(
    opportunity: LiquidationOpportunity, 
    currentGasPrice: BigNumber
  ): Promise<void> {
    try {
      console.log(`Processing liquidation opportunity for user: ${opportunity.userAddress}`);
      console.log(`- Collateral: ${opportunity.collateralAsset} (${formatUnits(opportunity.collateralAmount, opportunity.collateralDecimals)})`);
      console.log(`- Debt: ${opportunity.debtAsset} (${formatUnits(opportunity.debtAmount, opportunity.debtDecimals)})`);

      // Use BotIntegration to analyze the opportunity
      const analysis = await this.botIntegration.analyzeLiquidationOpportunity(
        opportunity,
        currentGasPrice,
        MAX_GAS_PRICE
      );

      if (!analysis.shouldProceed) {
        console.log(`Skipping liquidation: ${analysis.reason}`);
        return;
      }

      console.log('Opportunity analysis:');
      console.log(`- Should proceed: ${analysis.shouldProceed}`);
      console.log(`- Estimated profit: ${formatEther(analysis.estimatedProfit)} MATIC`);
      console.log(`- Recommended gas price: ${formatUnits(analysis.recommendedGasPrice, 'gwei')} Gwei`);
      
      // Check minimum profit threshold
      if (analysis.estimatedProfit.lt(MIN_PROFIT_THRESHOLD)) {
        console.log(`Estimated profit (${formatEther(analysis.estimatedProfit)} MATIC) is below minimum threshold (${formatEther(MIN_PROFIT_THRESHOLD)} MATIC). Skipping liquidation.`);
        return;
      }

      // Execute the liquidation
      await this.executeLiquidation(opportunity, analysis.recommendedGasPrice);
    } catch (error) {
      console.error(`Error processing liquidation opportunity:`, error);
    }
  }

  /**
   * Execute a liquidation with optimized parameters
   */
  private async executeLiquidation(
    opportunity: LiquidationOpportunity,
    recommendedGasPrice: BigNumber
  ): Promise<void> {
    console.log(`Executing liquidation for user: ${opportunity.userAddress}`);

    try {
      // Prepare liquidation parameters
      const liquidationParams = {
        collateralAsset: opportunity.collateralAsset,
        debtAsset: opportunity.debtAsset,
        user: opportunity.userAddress,
        debtToCover: opportunity.debtAmount,
        receiveAToken: false
      };

      // Get liquidation calldata from Aave Pool
      const liquidationTxs: EthereumTransactionTypeExtended[] = await this.pool.liquidationCall(liquidationParams);
      
      if (!liquidationTxs || liquidationTxs.length === 0) {
        console.error('No liquidation transactions generated by Aave pool.');
        return;
      }

      // Extract transaction data for the first tx
      const tx = liquidationTxs[0];
      const estimatedGas = BigNumber.from(tx.gas || '500000'); // Default if not provided

      // Get optimized gas settings from BotIntegration
      const gasSettings = await this.botIntegration.optimizeGasSettings(
        estimatedGas,
        recommendedGasPrice
      );

      console.log(`Executing with gas settings:`, {
        maxFeePerGas: formatUnits(gasSettings.maxFeePerGas, 'gwei'),
        maxPriorityFeePerGas: formatUnits(gasSettings.maxPriorityFeePerGas, 'gwei'),
        gasLimit: gasSettings.gasLimit.toString()
      });

      // Create and execute transaction through FlashLoanExecutor
      const txResponse = await this.flashLoanExecutor.executeLiquidation(
        opportunity, 
        {
          maxFeePerGas: gasSettings.maxFeePerGas,
          maxPriorityFeePerGas: gasSettings.maxPriorityFeePerGas,
          gasLimit: gasSettings.gasLimit
        }
      );

      console.log(`Liquidation transaction sent: ${txResponse.hash}`);
      this.pendingTransactions.set(txResponse.hash, Date.now());

      // Wait for transaction confirmation with retries
      const txReceipt = await this.waitForTransaction(txResponse.hash);
      
      // Process transaction result
      await this.processTransactionResult(
        txResponse,
        txReceipt,
        opportunity,
        txReceipt.status === 1
      );
    } catch (error) {
      console.error('Error executing liquidation:', error);
      
      // Record the failed attempt with BotIntegration
      await this.botIntegration.recordTransactionResult(
        null, // txResponse
        null, // txReceipt
        opportunity,
        false, // isSuccess
        BigNumber.from(0), // profit
        `Error: ${error.message}`
      );
    }
  }

  /**
   * Process a transaction result and update BotIntegration
   */
  private async processTransactionResult(
    txResponse: ethers.providers.TransactionResponse,
    txReceipt: ethers.providers.TransactionReceipt,
    opportunity: LiquidationOpportunity,
    isSuccess: boolean
  ): Promise<void> {
    // Remove from pending transactions
    this.pendingTransactions.delete(txResponse.hash);

    // Calculate gas cost
    const gasCost = txReceipt.gasUsed.mul(txReceipt.effectiveGasPrice);
    
    // Calculate profit (this would typically come from analyzing the tx receipt events)
    // This is a simplified placeholder - in a real scenario, you'd analyze events to determine actual profit
    const profit = isSuccess ? this.calculateProfit(opportunity, gasCost) : BigNumber.from(0);

    console.log(`Transaction ${txResponse.hash} ${isSuccess ? 'succeeded' : 'failed'}`);
    console.log(`- Gas used: ${txReceipt.gasUsed.toString()} (${formatEther(gasCost)} MATIC)`);
    
    if (isSuccess) {
      console.log(`- Profit: ${formatEther(profit)} MATIC`);
    }

    // Record the transaction result with BotIntegration
    await this.botIntegration.recordTransactionResult(
      txResponse,
      txReceipt,
      opportunity,
      isSuccess,
      profit,
      isSuccess ? undefined : 'Transaction failed'
    );
  }

  /**
   * Wait for a transaction to be confirmed with automatic retries
   */
  private async waitForTransaction(txHash: string): Promise<ethers.providers.TransactionReceipt> {
    for (let attempt = 1; attempt <= MAX_RETRIES; attempt++) {
      try {
        console.log(`Waiting for transaction ${txHash} to be confirmed (attempt ${attempt}/${MAX_RETRIES})...`);
        const receipt = await this.provider.waitForTransaction(txHash, 1); // Wait for 1 confirmation
        console.log(`Transaction ${txHash} confirmed in block ${receipt.blockNumber}`);
        return receipt;
      } catch (error) {
        console.warn(`Error waiting for transaction ${txHash}: ${error.message}`);
        
        if (attempt < MAX_RETRIES) {
          // Exponential backoff
          const delay = RETRY_DELAY_MS * Math.pow(2, attempt - 1);
          console.log(`Retrying in ${delay / 1000} seconds...`);
          await new Promise(resolve => setTimeout(resolve, delay));
        } else {
          throw new Error(`Failed to confirm transaction after ${MAX_RETRIES} attempts: ${error.message}`);
        }
      }
    }

    // This should never happen due to the throw in the loop above
    throw new Error(`Failed to confirm transaction ${txHash} after ${MAX_RETRIES} attempts`);
  }

  /**
   * Get current gas price from the network with built-in retries
   */
  private async getGasPrice(): Promise<BigNumber> {
    for (let attempt = 1; attempt <= MAX_RETRIES; attempt++) {
      try {
        return await this.provider.getGasPrice();
      } catch (error) {
        console.warn(`Error getting gas price: ${error.message}`);
        
        if (attempt < MAX_RETRIES) {
          const delay = RETRY_DELAY_MS * Math.pow(2, attempt - 1);
          await new Promise(resolve => setTimeout(resolve, delay));
        } else {
          throw error;
        }
      }
    }

    // This should never happen due to the throw in the loop above
    throw new Error(`Failed to get gas price after ${MAX_RETRIES} attempts`);
  }

  /**
   * Calculate potential profit from a liquidation opportunity
   */
  private calculateProfit(
    opportunity: LiquidationOpportunity,
    gasCost: BigNumber
  ): BigNumber {
    // Note: In a real implementation, this would analyze transaction events
    // to determine the exact amount of collateral received and debt paid
    
    // For simplicity, we're using a basic approximation:
    // profit = (collateral received * bonus) - debt repaid - gas cost

    // Liquidation bonus (e.g., 5-10% depending on asset)
    const liquidationBonus = ethers.utils.parseUnits('1.05', 18); // 5% bonus
    
    // Calculate value of collateral received (collateral amount * liquidation bonus)
    const collateralReceived = opportunity.collateralAmount
      .mul(liquidationBonus)
      .div(ethers.utils.parseUnits('1', 18));
    
    // Calculate profit: collateral received - debt repaid - gas cost
    const profit = collateralReceived
      .sub(opportunity.debtAmount)
      .sub(gasCost);
    
    return profit;
  }
}

// Initialize and start the bot when this script is run directly
if (require.main === module) {
  (async () => {
    try {
      const bot = new LiquidationBot();
      await bot.initialize();
      await bot.start();
      
      // Handle graceful shutdown
      process.on('SIGINT', async () => {
        console.log('Received SIGINT signal, shutting down gracefully...');
        await bot.stop();
        process.exit(0);
      });
      
      process.on('SIGTERM', async () => {
        console.log('Received SIGTERM signal, shutting down gracefully...');
        await bot.stop();
        process.exit(0);
      });
    } catch (error) {
      console.error('Fatal error initializing the bot:', error);
      process.exit(1);
    }
  })();
}

// Export the LiquidationBot class for importing in other modules
export { LiquidationBot };