import { ethers } from 'ethers';
import { AlchemyService } from '../services/AlchemyService';

/**
 * Pool Data Provider for fetching real-time market data
 * Used by Newton-Raphson optimizer for accurate calculations
 */

export interface PoolData {
  liquidity: bigint;
  price: bigint;
  reserves: {
    token0: bigint;
    token1: bigint;
  };
  fee: number;
  tick: number;
  sqrtPriceX96: bigint;
}

export class PoolDataProvider {
  private provider: ethers.providers.JsonRpcProvider;
  private alchemyService: AlchemyService;
  
  // Uniswap V3 Factory and Pool interfaces
  private readonly UNISWAP_V3_FACTORY = '0x1F98431c8aD98523631AE4a59f267346ea31F984';
  private readonly UNISWAP_V2_FACTORY = '0x5C69bEe701ef814a2B6a3EDD4B1652CB9cc5aA6f';
  
  private readonly FACTORY_ABI = [
    'function getPool(address tokenA, address tokenB, uint24 fee) external view returns (address pool)'
  ];
  
  private readonly POOL_V3_ABI = [
    'function liquidity() external view returns (uint128)',
    'function slot0() external view returns (uint160 sqrtPriceX96, int24 tick, uint16 observationIndex, uint16 observationCardinality, uint16 observationCardinalityNext, uint8 feeProtocol, bool unlocked)',
    'function token0() external view returns (address)',
    'function token1() external view returns (address)',
    'function fee() external view returns (uint24)'
  ];
  
  private readonly POOL_V2_ABI = [
    'function getReserves() external view returns (uint112 reserve0, uint112 reserve1, uint32 blockTimestampLast)',
    'function token0() external view returns (address)',
    'function token1() external view returns (address)'
  ];
  
  private readonly ERC20_ABI = [
    'function decimals() external view returns (uint8)',
    'function symbol() external view returns (string)'
  ];

  constructor(provider: ethers.providers.JsonRpcProvider, alchemyService: AlchemyService) {
    this.provider = provider;
    this.alchemyService = alchemyService;
  }

  /**
   * Get pool data for a token pair
   */
  async getPoolData(tokenA: string, tokenB: string, fee: number = 3000): Promise<PoolData | null> {
    try {
      // Try Uniswap V3 first
      const v3PoolData = await this.getUniswapV3PoolData(tokenA, tokenB, fee);
      if (v3PoolData) {
        return v3PoolData;
      }
      
      // Fallback to Uniswap V2
      const v2PoolData = await this.getUniswapV2PoolData(tokenA, tokenB);
      if (v2PoolData) {
        return v2PoolData;
      }
      
      console.warn(`No pool found for ${tokenA}/${tokenB}`);
      return null;
    } catch (error) {
      console.error('Error fetching pool data:', error);
      return null;
    }
  }

  /**
   * Get Uniswap V3 pool data
   */
  private async getUniswapV3PoolData(tokenA: string, tokenB: string, fee: number): Promise<PoolData | null> {
    try {
      const factory = new ethers.Contract(this.UNISWAP_V3_FACTORY, this.FACTORY_ABI, this.provider);
      
      // Get pool address
      const poolAddress = await factory.getPool(tokenA, tokenB, fee);
      if (poolAddress === ethers.constants.AddressZero) {
        return null;
      }
      
      const pool = new ethers.Contract(poolAddress, this.POOL_V3_ABI, this.provider);
      
      // Get pool data in parallel
      const [liquidity, slot0, token0, token1] = await Promise.all([
        pool.liquidity(),
        pool.slot0(),
        pool.token0(),
        pool.token1()
      ]);
      
      // Calculate reserves from liquidity and price
      const sqrtPriceX96 = slot0.sqrtPriceX96;
      const tick = slot0.tick;
      
      // Get token decimals for proper calculation
      const [token0Decimals, token1Decimals] = await this.getTokenDecimals(token0, token1);
      
      // Calculate virtual reserves (approximation for V3)
      const price = this.sqrtPriceX96ToPrice(sqrtPriceX96, token0Decimals, token1Decimals);
      const reserves = this.calculateV3Reserves(liquidity, sqrtPriceX96, tick);
      
      return {
        liquidity: BigInt(liquidity.toString()),
        price: BigInt(Math.floor(price * 1e18)), // Convert to wei
        reserves,
        fee,
        tick,
        sqrtPriceX96: BigInt(sqrtPriceX96.toString())
      };
    } catch (error) {
      console.error('Error fetching Uniswap V3 pool data:', error);
      return null;
    }
  }

  /**
   * Get Uniswap V2 pool data
   */
  private async getUniswapV2PoolData(tokenA: string, tokenB: string): Promise<PoolData | null> {
    try {
      // Calculate V2 pair address
      const pairAddress = this.calculateV2PairAddress(tokenA, tokenB);
      
      const pair = new ethers.Contract(pairAddress, this.POOL_V2_ABI, this.provider);
      
      // Check if pair exists by trying to get reserves
      const reserves = await pair.getReserves();
      if (reserves.reserve0.eq(0) && reserves.reserve1.eq(0)) {
        return null;
      }
      
      const [token0, token1] = await Promise.all([
        pair.token0(),
        pair.token1()
      ]);
      
      // Get token decimals
      const [token0Decimals, token1Decimals] = await this.getTokenDecimals(token0, token1);
      
      // Calculate price
      const price = this.calculateV2Price(reserves.reserve0, reserves.reserve1, token0Decimals, token1Decimals);
      
      // V2 doesn't have liquidity in the same sense as V3, use reserve sum as approximation
      const totalLiquidity = reserves.reserve0.add(reserves.reserve1);
      
      return {
        liquidity: BigInt(totalLiquidity.toString()),
        price: BigInt(Math.floor(price * 1e18)),
        reserves: {
          token0: BigInt(reserves.reserve0.toString()),
          token1: BigInt(reserves.reserve1.toString())
        },
        fee: 300, // V2 has 0.3% fee
        tick: 0, // V2 doesn't use ticks
        sqrtPriceX96: BigInt(0) // V2 doesn't use sqrtPrice
      };
    } catch (error) {
      console.error('Error fetching Uniswap V2 pool data:', error);
      return null;
    }
  }

  /**
   * Get token decimals
   */
  private async getTokenDecimals(token0: string, token1: string): Promise<[number, number]> {
    try {
      const token0Contract = new ethers.Contract(token0, this.ERC20_ABI, this.provider);
      const token1Contract = new ethers.Contract(token1, this.ERC20_ABI, this.provider);
      
      const [decimals0, decimals1] = await Promise.all([
        token0Contract.decimals(),
        token1Contract.decimals()
      ]);
      
      return [decimals0, decimals1];
    } catch (error) {
      console.error('Error fetching token decimals:', error);
      return [18, 18]; // Default to 18 decimals
    }
  }

  /**
   * Convert sqrtPriceX96 to human-readable price
   */
  private sqrtPriceX96ToPrice(sqrtPriceX96: ethers.BigNumber, decimals0: number, decimals1: number): number {
    const Q96 = ethers.BigNumber.from(2).pow(96);
    const price = sqrtPriceX96.div(Q96).pow(2);
    
    // Adjust for token decimals
    const decimalAdjustment = Math.pow(10, decimals1 - decimals0);
    
    return parseFloat(price.toString()) * decimalAdjustment;
  }

  /**
   * Calculate V2 price from reserves
   */
  private calculateV2Price(reserve0: ethers.BigNumber, reserve1: ethers.BigNumber, decimals0: number, decimals1: number): number {
    if (reserve0.eq(0)) return 0;
    
    const price = parseFloat(reserve1.toString()) / parseFloat(reserve0.toString());
    const decimalAdjustment = Math.pow(10, decimals0 - decimals1);
    
    return price * decimalAdjustment;
  }

  /**
   * Calculate virtual reserves for V3 pool
   */
  private calculateV3Reserves(liquidity: ethers.BigNumber, sqrtPriceX96: ethers.BigNumber, tick: number): { token0: bigint; token1: bigint } {
    // This is a simplified calculation
    // In production, you'd want more accurate V3 math
    
    const Q96 = ethers.BigNumber.from(2).pow(96);
    const price = sqrtPriceX96.div(Q96).pow(2);
    
    // Approximate reserves based on liquidity and current price
    const reserve0 = liquidity.div(sqrtPriceX96.div(Q96));
    const reserve1 = liquidity.mul(sqrtPriceX96.div(Q96));
    
    return {
      token0: BigInt(reserve0.toString()),
      token1: BigInt(reserve1.toString())
    };
  }

  /**
   * Calculate Uniswap V2 pair address
   */
  private calculateV2PairAddress(tokenA: string, tokenB: string): string {
    // Sort tokens
    const [token0, token1] = tokenA.toLowerCase() < tokenB.toLowerCase() ? [tokenA, tokenB] : [tokenB, tokenA];
    
    // Calculate CREATE2 address
    const salt = ethers.utils.keccak256(
      ethers.utils.solidityPack(['address', 'address'], [token0, token1])
    );
    
    const initCodeHash = '0x96e8ac4277198ff8b6f785478aa9a39f403cb768dd02cbee326c3e7da348845f'; // Uniswap V2 init code hash
    
    return ethers.utils.getCreate2Address(this.UNISWAP_V2_FACTORY, salt, initCodeHash);
  }

  /**
   * Get multiple pool data in parallel
   */
  async getMultiplePoolData(pairs: Array<{ tokenA: string; tokenB: string; fee?: number }>): Promise<Array<PoolData | null>> {
    const promises = pairs.map(pair => this.getPoolData(pair.tokenA, pair.tokenB, pair.fee));
    return Promise.all(promises);
  }

  /**
   * Get pool data with caching
   */
  private poolDataCache = new Map<string, { data: PoolData; timestamp: number }>();
  private readonly CACHE_TTL = 30000; // 30 seconds

  async getCachedPoolData(tokenA: string, tokenB: string, fee: number = 3000): Promise<PoolData | null> {
    const cacheKey = `${tokenA}-${tokenB}-${fee}`;
    const cached = this.poolDataCache.get(cacheKey);
    
    if (cached && Date.now() - cached.timestamp < this.CACHE_TTL) {
      return cached.data;
    }
    
    const data = await this.getPoolData(tokenA, tokenB, fee);
    if (data) {
      this.poolDataCache.set(cacheKey, { data, timestamp: Date.now() });
    }
    
    return data;
  }

  /**
   * Clear cache
   */
  clearCache(): void {
    this.poolDataCache.clear();
  }
}

/**
 * Factory function to create pool data provider
 */
export function createPoolDataProvider(provider: ethers.providers.JsonRpcProvider, alchemyService: AlchemyService): PoolDataProvider {
  return new PoolDataProvider(provider, alchemyService);
}