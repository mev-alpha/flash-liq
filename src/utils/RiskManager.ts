import { BigNumber } from 'ethers';

export interface RiskAssessment {
  approved: boolean;
  riskScore: number; // 0-1 scale
  reason?: string;
  recommendations?: string[];
}

export interface RiskParameters {
  frontrunAmount: BigNumber;
  backrunAmount: BigNumber;
  targetAmount: BigNumber;
  poolLiquidity: BigNumber;
  gasPrice: BigNumber;
  expectedProfit: BigNumber;
  priceImpact: number;
  slippage: number;
}

export class RiskManager {
  private maxRiskScore: number;
  private minProfitThreshold: BigNumber;
  private maxPriceImpact: number;
  private maxSlippage: number;
  private maxLiquidityRatio: number;

  constructor(config: {
    maxRiskScore?: number;
    minProfitThreshold?: BigNumber;
    maxPriceImpact?: number;
    maxSlippage?: number;
    maxLiquidityRatio?: number;
  } = {}) {
    this.maxRiskScore = config.maxRiskScore || 0.8; // 80%
    this.minProfitThreshold = config.minProfitThreshold || BigNumber.from('1000000000000000'); // 0.001 ETH
    this.maxPriceImpact = config.maxPriceImpact || 0.05; // 5%
    this.maxSlippage = config.maxSlippage || 0.03; // 3%
    this.maxLiquidityRatio = config.maxLiquidityRatio || 0.1; // 10%
  }

  async assessRisk(params: RiskParameters): Promise<RiskAssessment> {
    const risks: string[] = [];
    const recommendations: string[] = [];
    let totalRiskScore = 0;

    // Check profit threshold
    if (params.expectedProfit.lt(this.minProfitThreshold)) {
      risks.push('Expected profit below minimum threshold');
      totalRiskScore += 0.3;
    }

    // Check price impact
    if (params.priceImpact > this.maxPriceImpact) {
      risks.push(`High price impact: ${(params.priceImpact * 100).toFixed(2)}%`);
      recommendations.push('Consider reducing frontrun amount');
      totalRiskScore += 0.25;
    }

    // Check slippage
    if (params.slippage > this.maxSlippage) {
      risks.push(`High slippage: ${(params.slippage * 100).toFixed(2)}%`);
      recommendations.push('Increase slippage tolerance or reduce trade size');
      totalRiskScore += 0.2;
    }

    // Check liquidity ratio
    const liquidityRatio = params.frontrunAmount.mul(10000).div(params.poolLiquidity).toNumber() / 10000;
    if (liquidityRatio > this.maxLiquidityRatio) {
      risks.push(`High liquidity ratio: ${(liquidityRatio * 100).toFixed(2)}%`);
      recommendations.push('Trade size too large relative to pool liquidity');
      totalRiskScore += 0.15;
    }

    // Check gas cost ratio
    const gasCostEstimate = params.gasPrice.mul(500000); // Estimate 500k gas for sandwich
    const gasCostRatio = gasCostEstimate.mul(10000).div(params.expectedProfit).toNumber() / 10000;
    if (gasCostRatio > 0.5) { // Gas costs > 50% of profit
      risks.push(`High gas cost ratio: ${(gasCostRatio * 100).toFixed(2)}%`);
      recommendations.push('Wait for lower gas prices or higher profit opportunities');
      totalRiskScore += 0.1;
    }

    // Normalize risk score to 0-1 scale
    const normalizedRiskScore = Math.min(1, totalRiskScore);

    const approved = normalizedRiskScore <= this.maxRiskScore && risks.length === 0;

    return {
      approved,
      riskScore: normalizedRiskScore,
      reason: risks.length > 0 ? risks.join('; ') : undefined,
      recommendations: recommendations.length > 0 ? recommendations : undefined
    };
  }

  updateConfig(config: {
    maxRiskScore?: number;
    minProfitThreshold?: BigNumber;
    maxPriceImpact?: number;
    maxSlippage?: number;
    maxLiquidityRatio?: number;
  }) {
    if (config.maxRiskScore !== undefined) this.maxRiskScore = config.maxRiskScore;
    if (config.minProfitThreshold !== undefined) this.minProfitThreshold = config.minProfitThreshold;
    if (config.maxPriceImpact !== undefined) this.maxPriceImpact = config.maxPriceImpact;
    if (config.maxSlippage !== undefined) this.maxSlippage = config.maxSlippage;
    if (config.maxLiquidityRatio !== undefined) this.maxLiquidityRatio = config.maxLiquidityRatio;
  }

  getConfig() {
    return {
      maxRiskScore: this.maxRiskScore,
      minProfitThreshold: this.minProfitThreshold,
      maxPriceImpact: this.maxPriceImpact,
      maxSlippage: this.maxSlippage,
      maxLiquidityRatio: this.maxLiquidityRatio
    };
  }
}