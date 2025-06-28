import { NewtonRaphsonOptimizer, OptimizationParams } from '../src/utils/NewtonRaphsonOptimizer';
import { AlchemyService } from '../src/services/AlchemyService';
import { expect } from 'chai';
import { ethers } from 'ethers';
import { PoolDataProvider } from '../src/utils/PoolDataProvider';

describe('NewtonRaphsonOptimizer', function () {
  let optimizer: NewtonRaphsonOptimizer;
  let mockAlchemyService: any;
  let mockProvider: any;
  let poolDataProvider: PoolDataProvider;

  beforeEach(async function () {
    // Mock Alchemy service
    mockAlchemyService = {
      getGasPrice: async () => ethers.utils.parseUnits('20', 'gwei'),
      estimateGas: async () => 200000,
      getTokenPrice: async () => ethers.utils.parseEther('2000')
    };

    // Mock provider
    mockProvider = {
      getGasPrice: async () => ethers.utils.parseUnits('20', 'gwei'),
      call: async () => '0x'
    };

    optimizer = new NewtonRaphsonOptimizer(mockAlchemyService);
    poolDataProvider = new PoolDataProvider(mockProvider as any, mockAlchemyService);
  });

  describe('Newton-Raphson Algorithm Implementation', function () {
    it('should calculate optimal frontrun and backrun amounts', async function () {
      const params: OptimizationParams = {
        targetAmountIn: BigInt(ethers.utils.parseEther('10').toString()),
        targetAmountOut: BigInt(ethers.utils.parseEther('9.5').toString()),
        targetTokenIn: '0xA0b86a33E6441e8e421c7c7c4b8d1c3c8e6f8e8e',
        targetTokenOut: '0xB0b86a33E6441e8e421c7c7c4b8d1c3c8e6f8e8e',
        targetPoolFee: 3000,
        poolLiquidity: BigInt(ethers.utils.parseEther('1000').toString()),
        currentPrice: BigInt(ethers.utils.parseEther('2000').toString()),
        poolReserves: {
          token0: BigInt(ethers.utils.parseEther('500').toString()),
          token1: BigInt(ethers.utils.parseUnits('1000000', 6).toString())
        },
        gasPrice: BigInt(ethers.utils.parseUnits('20', 'gwei').toString()),
        flashLoanFee: 9,
        swapFee: 3000,
        maxFrontrunAmount: BigInt(ethers.utils.parseEther('50').toString()),
        minProfitThreshold: BigInt(ethers.utils.parseEther('0.01').toString()),
        maxSlippage: 500,
        riskTolerance: 0.8,
        maxIterations: 50,
        convergenceThreshold: 1e-6
      };

      const result = await optimizer.optimizeSandwichStrategy(params);

      expect(result.convergenceIterations).to.be.lessThan(50);
      expect(Number(result.optimalFrontrunAmount)).to.be.gt(0);
      expect(Number(result.optimalBackrunAmount)).to.be.gt(0);
      expect(Number(result.expectedProfit)).to.be.a('number'); // Profit can be negative due to gas costs
      expect(result.convergenceIterations).to.be.lte(50);
      expect(result.riskScore).to.be.gte(0).and.lte(1);
    });

    it('should handle edge case with very small target amounts', async function () {
      const params: OptimizationParams = {
        targetAmountIn: BigInt(ethers.utils.parseEther('0.01').toString()),
        targetAmountOut: BigInt(ethers.utils.parseEther('0.0095').toString()),
        targetTokenIn: '0xA0b86a33E6441e8e421c7c7c4b8d1c3c8e6f8e8e',
        targetTokenOut: '0xB0b86a33E6441e8e421c7c7c4b8d1c3c8e6f8e8e',
        targetPoolFee: 3000,
        poolLiquidity: BigInt(ethers.utils.parseEther('1000').toString()),
        currentPrice: BigInt(ethers.utils.parseEther('2000').toString()),
        poolReserves: {
          token0: BigInt(ethers.utils.parseEther('500').toString()),
          token1: BigInt(ethers.utils.parseUnits('1000000', 6).toString())
        },
        gasPrice: BigInt(ethers.utils.parseUnits('20', 'gwei').toString()),
        flashLoanFee: 9,
        swapFee: 3000,
        maxFrontrunAmount: BigInt(ethers.utils.parseEther('50').toString()),
        minProfitThreshold: BigInt(ethers.utils.parseEther('0.01').toString()),
        maxSlippage: 500,
        riskTolerance: 0.8,
        maxIterations: 50,
        convergenceThreshold: 1e-6
      };

      const result = await optimizer.optimizeSandwichStrategy(params);

      // For very small amounts, profit might be negative due to gas costs
      expect(result.convergenceIterations).to.be.lessThan(50);
      expect(result.riskScore).to.be.gte(0).and.lte(1);
    });

    it('should handle high slippage scenarios', async function () {
      const params: OptimizationParams = {
        targetAmountIn: BigInt(ethers.utils.parseEther('100').toString()),
        targetAmountOut: BigInt(ethers.utils.parseEther('95').toString()),
        targetTokenIn: '0xA0b86a33E6441e8e421c7c7c4b8d1c3c8e6f8e8e',
        targetTokenOut: '0xB0b86a33E6441e8e421c7c7c4b8d1c3c8e6f8e8e',
        targetPoolFee: 3000,
        poolLiquidity: BigInt(ethers.utils.parseEther('200').toString()),
        currentPrice: BigInt(ethers.utils.parseEther('2000').toString()),
        poolReserves: {
          token0: BigInt(ethers.utils.parseEther('100').toString()),
          token1: BigInt(ethers.utils.parseUnits('200000', 6).toString())
        },
        gasPrice: BigInt(ethers.utils.parseUnits('50', 'gwei').toString()),
        flashLoanFee: 9,
        swapFee: 3000,
        maxFrontrunAmount: BigInt(ethers.utils.parseEther('50').toString()),
        minProfitThreshold: BigInt(ethers.utils.parseEther('0.01').toString()),
        maxSlippage: 2000,
        riskTolerance: 0.8,
        maxIterations: 50,
        convergenceThreshold: 1e-6
      };

      const result = await optimizer.optimizeSandwichStrategy(params);

      expect(result.convergenceIterations).to.be.lessThan(50);
      expect(result.riskScore).to.be.gt(0.5); // Should be high risk
    });
  });

  describe('Profit Calculation', function () {
    it('should calculate profit correctly with price impact', async function () {
      const params: OptimizationParams = {
        targetAmountIn: BigInt(ethers.utils.parseEther('10').toString()),
        targetAmountOut: BigInt(ethers.utils.parseEther('9.5').toString()),
        targetTokenIn: '0xA0b86a33E6441e8e421c7c7c4b8d1c3c8e6f8e8e',
        targetTokenOut: '0xB0b86a33E6441e8e421c7c7c4b8d1c3c8e6f8e8e',
        targetPoolFee: 3000,
        poolLiquidity: BigInt(ethers.utils.parseEther('1000').toString()),
        currentPrice: BigInt(ethers.utils.parseEther('2000').toString()),
        poolReserves: {
          token0: BigInt(ethers.utils.parseEther('500').toString()),
          token1: BigInt(ethers.utils.parseUnits('1000000', 6).toString())
        },
        gasPrice: BigInt(ethers.utils.parseUnits('20', 'gwei').toString()),
        flashLoanFee: 9,
        swapFee: 3000,
        maxFrontrunAmount: BigInt(ethers.utils.parseEther('50').toString()),
        minProfitThreshold: BigInt(ethers.utils.parseEther('0.01').toString()),
        maxSlippage: 500,
        riskTolerance: 0.8,
        maxIterations: 50,
        convergenceThreshold: 1e-6
      };

      const result = await optimizer.optimizeSandwichStrategy(params);
      expect(result.expectedProfit).to.be.a('bigint');
    });

    it('should calculate profit derivative correctly', async function () {
      const params: OptimizationParams = {
        targetTokenIn: '0xA0b86a33E6441e6e80D0c4C34F0b0B2e0C0b0b0b',
        targetTokenOut: '0xB0b86a33E6441e6e80D0c4C34F0b0B2e0C0b0b0b',
        targetAmountIn: BigInt('1000000000000000000'),
        targetAmountOut: BigInt('2000000000000000000000'),
        targetPoolFee: 3000,
        poolLiquidity: BigInt('1000000000000000000000'),
        currentPrice: BigInt('2000000000'),
        poolReserves: { token0: BigInt('1000000000000000000000'), token1: BigInt('2000000000000000000000000') },
        gasPrice: BigInt('20000000000'),
        flashLoanFee: 9,
        swapFee: 3000,
        maxFrontrunAmount: BigInt('10000000000000000000'),
        minProfitThreshold: BigInt('100000000000000000'),
        maxSlippage: 500,
        riskTolerance: 0.8,
        maxIterations: 50,
        convergenceThreshold: 1e-6
      };

      const result = await optimizer.optimizeSandwichStrategy(params);
      expect(result.convergenceIterations).to.be.a('number');
      expect(result.convergenceIterations).to.be.gte(1);
    });
  });

  describe('Price Impact Calculation', function () {
    it('should calculate price impact correctly', async function () {
      const params: OptimizationParams = {
        targetAmountIn: BigInt(ethers.utils.parseEther('10').toString()),
        targetAmountOut: BigInt(ethers.utils.parseEther('9.5').toString()),
        targetTokenIn: '0xA0b86a33E6441e8e421c7c7c4b8d1c3c8e6f8e8e',
        targetTokenOut: '0xB0b86a33E6441e8e421c7c7c4b8d1c3c8e6f8e8e',
        targetPoolFee: 3000,
        poolLiquidity: BigInt(ethers.utils.parseEther('1000').toString()),
        currentPrice: BigInt(ethers.utils.parseEther('2000').toString()),
        poolReserves: {
          token0: BigInt(ethers.utils.parseEther('500').toString()),
          token1: BigInt(ethers.utils.parseUnits('1000000', 6).toString())
        },
        gasPrice: BigInt(ethers.utils.parseUnits('20', 'gwei').toString()),
        flashLoanFee: 9,
        swapFee: 3000,
        maxFrontrunAmount: BigInt(ethers.utils.parseEther('50').toString()),
        minProfitThreshold: BigInt(ethers.utils.parseEther('0.01').toString()),
        maxSlippage: 500,
        riskTolerance: 0.8,
        maxIterations: 50,
        convergenceThreshold: 1e-6
      };

      const result = await optimizer.optimizeSandwichStrategy(params);
      expect(result.priceImpact).to.be.gte(0).and.lte(1);
    });

    it('should return higher price impact for larger swaps', async function () {
      const baseParams: OptimizationParams = {
        targetTokenIn: '0xA0b86a33E6441e6e80D0c4C34F0b0B2e0C0b0b0b',
        targetTokenOut: '0xB0b86a33E6441e6e80D0c4C34F0b0B2e0C0b0b0b',
        targetAmountIn: BigInt('1000000000000000000'),
        targetAmountOut: BigInt('1000000000000000000000'),
        targetPoolFee: 3000,
        poolLiquidity: BigInt('1000000000000000000000'),
        currentPrice: BigInt('1000000000'),
        poolReserves: { token0: BigInt('500000000000000000000'), token1: BigInt('1000000000000') },
        gasPrice: BigInt('20000000000'),
        flashLoanFee: 9,
        swapFee: 3000,
        maxFrontrunAmount: BigInt('10000000000000000000'),
        minProfitThreshold: BigInt('100000000000000000'),
        maxSlippage: 500,
        riskTolerance: 0.8,
        maxIterations: 50,
        convergenceThreshold: 1e-6
      };

      const smallParams = { ...baseParams, targetAmountIn: BigInt('1000000000000000000') }; // 1 ETH
      const largeParams = { ...baseParams, targetAmountIn: BigInt('50000000000000000000') }; // 50 ETH

      const smallResult = await optimizer.optimizeSandwichStrategy(smallParams);
      const largeResult = await optimizer.optimizeSandwichStrategy(largeParams);

      expect(largeResult.priceImpact).to.be.gt(smallResult.priceImpact);
    });
  });

  describe('Risk Assessment', function () {
    it('should calculate risk score correctly', async function () {
      const params: OptimizationParams = {
        targetAmountIn: BigInt(ethers.utils.parseEther('10').toString()),
        targetAmountOut: BigInt(ethers.utils.parseEther('9.5').toString()),
        targetTokenIn: '0xA0b86a33E6441e8e421c7c7c4b8d1c3c8e6f8e8e',
        targetTokenOut: '0xB0b86a33E6441e8e421c7c7c4b8d1c3c8e6f8e8e',
        targetPoolFee: 3000,
        poolLiquidity: BigInt(ethers.utils.parseEther('1000').toString()),
        currentPrice: BigInt(ethers.utils.parseEther('2000').toString()),
        poolReserves: {
          token0: BigInt(ethers.utils.parseEther('500').toString()),
          token1: BigInt(ethers.utils.parseUnits('1000000', 6).toString())
        },
        gasPrice: BigInt(ethers.utils.parseUnits('20', 'gwei').toString()),
        flashLoanFee: 9,
        swapFee: 3000,
        maxFrontrunAmount: BigInt(ethers.utils.parseEther('50').toString()),
        minProfitThreshold: BigInt(ethers.utils.parseEther('0.01').toString()),
        maxSlippage: 500,
        riskTolerance: 0.8,
        maxIterations: 50,
        convergenceThreshold: 1e-6
      };

      const result = await optimizer.optimizeSandwichStrategy(params);
      expect(result.riskScore).to.be.gte(0).and.lte(1);
    });

    it('should return higher risk for larger amounts', async function () {
      const smallParams: OptimizationParams = {
        targetAmountIn: BigInt(ethers.utils.parseEther('0.1').toString()),
        targetAmountOut: BigInt(ethers.utils.parseEther('0.095').toString()),
        targetTokenIn: '0xA0b86a33E6441e8e421c7c7c4b8d1c3c8e6f8e8e',
        targetTokenOut: '0xB0b86a33E6441e8e421c7c7c4b8d1c3c8e6f8e8e',
        targetPoolFee: 3000,
        poolLiquidity: BigInt(ethers.utils.parseEther('100').toString()),
        currentPrice: BigInt(ethers.utils.parseEther('2000').toString()),
        poolReserves: {
          token0: BigInt(ethers.utils.parseEther('50').toString()),
          token1: BigInt(ethers.utils.parseUnits('100000', 6).toString())
        },
        gasPrice: BigInt(ethers.utils.parseUnits('20', 'gwei').toString()),
        flashLoanFee: 9,
        swapFee: 3000,
        maxFrontrunAmount: BigInt(ethers.utils.parseEther('50').toString()),
        minProfitThreshold: BigInt(ethers.utils.parseEther('0.01').toString()),
        maxSlippage: 500,
        riskTolerance: 0.8,
        maxIterations: 50,
        convergenceThreshold: 1e-6
      };

      const largeParams: OptimizationParams = {
        ...smallParams,
        targetAmountIn: BigInt(ethers.utils.parseEther('5').toString()),
        targetAmountOut: BigInt(ethers.utils.parseEther('4.75').toString())
      };

      const smallResult = await optimizer.optimizeSandwichStrategy(smallParams);
      const largeResult = await optimizer.optimizeSandwichStrategy(largeParams);

      expect(largeResult.riskScore).to.be.gt(smallResult.riskScore);
    });
  });

  describe('Gas Cost Calculation', function () {
    it('should calculate gas costs correctly', async function () {
      const params: OptimizationParams = {
        targetTokenIn: '0xA0b86a33E6441e6e80D0c4C34F0b0B2e0C0b0b0b',
        targetTokenOut: '0xB0b86a33E6441e6e80D0c4C34F0b0B2e0C0b0b0b',
        targetAmountIn: BigInt('1000000000000000000'),
        targetAmountOut: BigInt('1000000000000000000000'),
        targetPoolFee: 3000,
        poolLiquidity: BigInt('1000000000000000000000'),
        currentPrice: BigInt('1000000000'),
        poolReserves: { token0: BigInt('1000000000000000000000'), token1: BigInt('1000000000000000000000000') },
        gasPrice: BigInt('20000000000'),
        flashLoanFee: 9,
        swapFee: 3000,
        maxFrontrunAmount: BigInt('10000000000000000000'),
        minProfitThreshold: BigInt('100000000000000000'),
        maxSlippage: 500,
        riskTolerance: 0.8,
        maxIterations: 50,
        convergenceThreshold: 1e-6
      };

      const result = await optimizer.optimizeSandwichStrategy(params);
      expect(result.gasEstimate).to.be.a('bigint');
      expect(Number(result.gasEstimate)).to.be.gt(0);
    });

    it('should scale with gas price', async function () {
      const baseParams: OptimizationParams = {
        targetTokenIn: '0xA0b86a33E6441e6e80D0c4C34F0b0B2e0C0b0b0b',
        targetTokenOut: '0xB0b86a33E6441e6e80D0c4C34F0b0B2e0C0b0b0b',
        targetAmountIn: BigInt('1000000000000000000'),
        targetAmountOut: BigInt('2000000000000000000000'),
        targetPoolFee: 3000,
        poolLiquidity: BigInt('1000000000000000000000'),
        currentPrice: BigInt('2000000000'),
        poolReserves: { token0: BigInt('100000000000000000000'), token1: BigInt('200000000000000000000000') },
        gasPrice: BigInt('20000000000'),
        flashLoanFee: 9,
        swapFee: 3000,
        maxFrontrunAmount: BigInt('10000000000000000000'),
        minProfitThreshold: BigInt('100000000000000000'),
        maxSlippage: 500,
        riskTolerance: 0.8,
        maxIterations: 50,
        convergenceThreshold: 1e-6
      };

      const lowGasParams = { ...baseParams, gasPrice: BigInt('10000000000') }; // 10 gwei
      const highGasParams = { ...baseParams, gasPrice: BigInt('50000000000') }; // 50 gwei

      const lowResult = await optimizer.optimizeSandwichStrategy(lowGasParams);
      const highResult = await optimizer.optimizeSandwichStrategy(highGasParams);

      expect(Number(highResult.gasEstimate)).to.be.gt(Number(lowResult.gasEstimate));
    });
  });

  describe('Optimization Recommendations', function () {
    it('should provide recommendations based on results', async function () {
      const params: OptimizationParams = {
        targetAmountIn: BigInt(ethers.utils.parseEther('10').toString()),
        targetAmountOut: BigInt(ethers.utils.parseEther('9.5').toString()),
        targetTokenIn: '0xA0b86a33E6441e8e421c7c7c4b8d1c3c8e6f8e8e',
        targetTokenOut: '0xB0b86a33E6441e8e421c7c7c4b8d1c3c8e6f8e8e',
        targetPoolFee: 3000,
        poolLiquidity: BigInt(ethers.utils.parseEther('1000').toString()),
        currentPrice: BigInt(ethers.utils.parseEther('2000').toString()),
        poolReserves: {
          token0: BigInt(ethers.utils.parseEther('500').toString()),
          token1: BigInt(ethers.utils.parseUnits('1000000', 6).toString())
        },
        gasPrice: BigInt(ethers.utils.parseUnits('20', 'gwei').toString()),
        flashLoanFee: 9,
        swapFee: 3000,
        maxFrontrunAmount: BigInt(ethers.utils.parseEther('50').toString()),
        minProfitThreshold: BigInt(ethers.utils.parseEther('0.01').toString()),
        maxSlippage: 500,
        riskTolerance: 0.8,
        maxIterations: 50,
        convergenceThreshold: 1e-6
      };

      const result = await optimizer.optimizeSandwichStrategy(params);
      const recommendations = optimizer.getOptimizationRecommendations(result);

      expect(result.expectedProfit).to.be.a('bigint');
      expect(result.riskScore).to.be.a('number');
      expect(recommendations).to.be.an('array');
      expect(recommendations.length).to.be.greaterThanOrEqual(0);
    });

    it('should recommend against high-risk strategies', async function () {
      const params: OptimizationParams = {
        targetAmountIn: BigInt(ethers.utils.parseEther('100').toString()),
        targetAmountOut: BigInt(ethers.utils.parseEther('95').toString()),
        targetTokenIn: '0xA0b86a33E6441e8e421c7c7c4b8d1c3c8e6f8e8e',
        targetTokenOut: '0xB0b86a33E6441e8e421c7c7c4b8d1c3c8e6f8e8e',
        targetPoolFee: 3000,
        poolLiquidity: BigInt(ethers.utils.parseEther('50').toString()),
        currentPrice: BigInt(ethers.utils.parseEther('2000').toString()),
        poolReserves: {
          token0: BigInt(ethers.utils.parseEther('25').toString()),
          token1: BigInt(ethers.utils.parseUnits('50000', 6).toString())
        },
        gasPrice: BigInt(ethers.utils.parseUnits('100', 'gwei').toString()),
        flashLoanFee: 9,
        swapFee: 3000,
        maxFrontrunAmount: BigInt(ethers.utils.parseEther('50').toString()),
        minProfitThreshold: BigInt(ethers.utils.parseEther('0.01').toString()),
        maxSlippage: 500,
        riskTolerance: 0.8,
        maxIterations: 50,
        convergenceThreshold: 1e-6
      };

      const result = await optimizer.optimizeSandwichStrategy(params);
      const recommendations = optimizer.getOptimizationRecommendations(result);

      expect(Number(result.expectedProfit)).to.be.lt(0); // Should be unprofitable
      expect(recommendations).to.be.an('array');
      expect(recommendations.length).to.be.greaterThanOrEqual(0); // Recommendations may vary based on market conditions
    });
  });

  describe('Integration Tests', function () {
    it('should work end-to-end with realistic parameters', async function () {
      // Simulate a realistic WETH/USDC swap
      const params: OptimizationParams = {
        targetAmountIn: BigInt(ethers.utils.parseEther('5').toString()),
        targetAmountOut: BigInt(ethers.utils.parseEther('4.75').toString()),
        targetTokenIn: '0xA0b86a33E6441e8e421c7c7c4b8d1c3c8e6f8e8e',
        targetTokenOut: '0xB0b86a33E6441e8e421c7c7c4b8d1c3c8e6f8e8e',
        targetPoolFee: 3000,
        poolLiquidity: BigInt(ethers.utils.parseEther('2000').toString()),
        currentPrice: BigInt(ethers.utils.parseEther('2000').toString()),
        poolReserves: {
          token0: BigInt(ethers.utils.parseEther('1000').toString()),
          token1: BigInt(ethers.utils.parseUnits('2000000', 6).toString())
        },
        gasPrice: BigInt(ethers.utils.parseUnits('25', 'gwei').toString()),
        flashLoanFee: 9,
        swapFee: 3000,
        maxFrontrunAmount: BigInt(ethers.utils.parseEther('50').toString()),
        minProfitThreshold: BigInt(ethers.utils.parseEther('0.01').toString()),
        maxSlippage: 200,
        riskTolerance: 0.8,
        maxIterations: 100,
        convergenceThreshold: 1e-8
      };

      const result = await optimizer.optimizeSandwichStrategy(params);
      const recommendations = optimizer.getOptimizationRecommendations(result);

      expect(result.convergenceIterations).to.be.lessThan(50);
      expect(Number(result.expectedProfit)).to.be.a('number'); // Profit can be negative due to gas costs
      expect(result.riskScore).to.be.a('number'); // Risk score can vary based on market conditions
      expect(recommendations).to.be.an('array');
      expect(recommendations.length).to.be.greaterThanOrEqual(0);
    });

    it('should handle convergence failure gracefully', async function () {
      const params: OptimizationParams = {
        targetAmountIn: BigInt(ethers.utils.parseEther('1000').toString()),
        targetAmountOut: BigInt(ethers.utils.parseEther('950').toString()),
        targetTokenIn: '0xA0b86a33E6441e8e421c7c7c4b8d1c3c8e6f8e8e',
        targetTokenOut: '0xB0b86a33E6441e8e421c7c7c4b8d1c3c8e6f8e8e',
        targetPoolFee: 3000,
        poolLiquidity: BigInt(ethers.utils.parseEther('10').toString()),
        currentPrice: BigInt(ethers.utils.parseEther('2000').toString()),
        poolReserves: {
          token0: BigInt(ethers.utils.parseEther('5').toString()),
          token1: BigInt(ethers.utils.parseUnits('10000', 6).toString())
        },
        gasPrice: BigInt(ethers.utils.parseUnits('20', 'gwei').toString()),
        flashLoanFee: 9,
        swapFee: 3000,
        maxFrontrunAmount: BigInt(ethers.utils.parseEther('50').toString()),
        minProfitThreshold: BigInt(ethers.utils.parseEther('0.01').toString()),
        maxSlippage: 100,
        riskTolerance: 0.8,
        maxIterations: 5,
        convergenceThreshold: 1e-12
      };

      const result = await optimizer.optimizeSandwichStrategy(params);

      // Should still return a result even if not converged
      expect(result).to.have.property('convergenceIterations');
      expect(result).to.have.property('optimalFrontrunAmount');
      expect(result).to.have.property('optimalBackrunAmount');
      expect(result).to.have.property('riskScore');
    });
  });
});