import { BigNumber } from 'ethers';

/**
 * Represents a liquidation opportunity on Aave
 */
export interface LiquidationOpportunity {
  userAddress: string;
  collateralAsset: string;
  debtAsset: string;
  collateralAmount: BigNumber;
  collateralDecimals: number;
  debtAmount: BigNumber;
  debtDecimals: number;
  healthFactor: BigNumber;
}

/**
 * Gas settings for transactions
 */
export interface GasSettings {
  gasLimit: BigNumber;
  maxFeePerGas?: BigNumber;
  maxPriorityFeePerGas?: BigNumber;
}

/**
 * Timing recommendation for transaction execution
 */
export interface TimingRecommendation {
  shouldProceedNow: boolean;
  reason: string;
  recommendedWaitTimeMs?: number;
}

/**
 * Transaction result
 */
export interface TransactionResult {
  txResponse: any;
  txReceipt: any;
  success: boolean;
  profit: BigNumber;
  error?: Error;
}

/**
 * Market conditions
 */
export interface MarketConditions {
  timestamp: string;
  gasPrice: string;
  blockNumber: number;
  networkCongestion: string; // "low", "medium", "high"
}

/**
 * Configuration for the liquidation bot
 */
export interface LiquidationBotConfig {
  rpcUrl: string;
  poolAddressProvider: string;
  privateKey: string;
  scanIntervalMs: number;
  minProfitThreshold: BigNumber;
  maxGasPrice: BigNumber;
  dataPersistencePath: string;
  persistenceIntervalMs: number;
  openAiApiKey?: string;
}