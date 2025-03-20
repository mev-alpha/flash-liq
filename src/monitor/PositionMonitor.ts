import { ethers, BigNumber, providers } from 'ethers';
import { LiquidationOpportunity } from '../types/aave';

/**
 * PositionMonitor is responsible for scanning the Aave protocol for
 * positions that are eligible for liquidation
 */
export class PositionMonitor {
  private provider: providers.Provider;
  private poolAddressProvider: ethers.Contract;
  private pool: ethers.Contract;
  private priceOracle: ethers.Contract;
  private uiPoolDataProvider: ethers.Contract;
  private tokenAddressMap: Map<string, { decimals: number, symbol: string }> = new Map();
  
  // ABIs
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
  
  private static UI_POOL_DATA_PROVIDER_ABI = [
    'function getUserReservesData(address provider, address user) external view returns (tuple(address underlyingAsset, string symbol, uint256 scaledATokenBalance, uint256 usageAsCollateralEnabledOnUser, uint256 stableBorrowRate, uint256 scaledVariableDebt, uint256 principalStableDebt, uint256 stableBorrowLastUpdateTimestamp, uint40 reserveLastUpdateTimestamp, uint256 variableBorrowIndex, uint256 lastUpdatedStableRate, bool isReserveBorrowingEnabled)[], uint256)'
  ];
  
  private static ERC20_ABI = [
    'function decimals() external view returns (uint8)',
    'function symbol() external view returns (string)'
  ];

  /**
   * Constructor for PositionMonitor
   * 
   * @param provider Ethers provider for blockchain interaction
   * @param poolAddressProviderAddress Aave PoolAddressesProvider contract address
   * @param uiPoolDataProviderAddress Optional UI pool data provider contract address
   */
  constructor(
    provider: providers.Provider,
    poolAddressProviderAddress: string,
    uiPoolDataProviderAddress?: string
  ) {
    this.provider = provider;
    
    // Initialize provider contract
    this.poolAddressProvider = new ethers.Contract(
      poolAddressProviderAddress,
      PositionMonitor.POOL_ADDRESSES_PROVIDER_ABI,
      provider
    );
    
    // UI Pool Data Provider is optional but highly recommended
    if (uiPoolDataProviderAddress) {
      this.uiPoolDataProvider = new ethers.Contract(
        uiPoolDataProviderAddress,
        PositionMonitor.UI_POOL_DATA_PROVIDER_ABI,
        provider
      );
    }
  }

  /**
   * Initialize the PositionMonitor by setting up contract connections
   */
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

  /**
   * Cache token information (symbols, decimals) for all reserves
   */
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
          
          const [decimals, symbol] = await Promise.all([
            tokenContract.decimals(),
            tokenContract.symbol()
          ]);
          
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

  /**
   * Scan for liquidatable positions on Aave
   * 
   * @returns Array of liquidation opportunities
   */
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
      const addressesToCheck: string[] = [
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
            
            // If we have the UI data provider, use it for detailed reserve info
            if (this.uiPoolDataProvider) {
              const [userReserves] = await this.uiPoolDataProvider.getUserReservesData(
                this.poolAddressProvider.address,
                userAddress
              );
              
              // Find borrowing positions (debt) and collateral positions
              const collateralAssets = userReserves.filter(
                (reserve: any) => reserve.usageAsCollateralEnabledOnUser && reserve.scaledATokenBalance.gt(0)
              );
              
              const debtAssets = userReserves.filter(
                (reserve: any) => reserve.scaledVariableDebt.gt(0) || reserve.principalStableDebt.gt(0)
              );
              
              // For each debt position, create liquidation opportunities with each collateral
              for (const debtPosition of debtAssets) {
                const debtAsset = debtPosition.underlyingAsset;
                const debtAmount = debtPosition.scaledVariableDebt.add(debtPosition.principalStableDebt);
                
                // Skip if no significant debt
                if (debtAmount.eq(0)) continue;
                
                for (const collateralPosition of collateralAssets) {
                  const collateralAsset = collateralPosition.underlyingAsset;
                  const collateralAmount = collateralPosition.scaledATokenBalance;
                  
                  // Skip if no collateral
                  if (collateralAmount.eq(0)) continue;
                  
                  // Get token decimals
                  const collateralDecimals = this.getTokenDecimals(collateralAsset);
                  const debtDecimals = this.getTokenDecimals(debtAsset);
                  
                  // Create liquidation opportunity
                  opportunities.push({
                    userAddress,
                    collateralAsset,
                    debtAsset,
                    collateralAmount,
                    collateralDecimals,
                    debtAmount: debtAmount.div(2), // 50% of debt can be liquidated
                    debtDecimals,
                    healthFactor
                  });
                }
              }
            } else {
              // Simplified approach without UI provider
              // This is less efficient and lacks detail
              console.log('UI Data Provider not available - using simplified approach');
              
              // In a production system, implement this with contract calls
              // to get detailed user reserve data
            }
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
  
  /**
   * Get token decimals from cache or fetch if needed
   * 
   * @param tokenAddress Token address
   * @returns Number of decimals (defaults to 18 if not found)
   */
  private getTokenDecimals(tokenAddress: string): number {
    const tokenInfo = this.tokenAddressMap.get(tokenAddress.toLowerCase());
    if (tokenInfo) {
      return tokenInfo.decimals;
    }
    
    // Default to 18 decimals if not found
    console.warn(`Token decimals not found for ${tokenAddress}, using default (18)`);
    return 18;
  }
}