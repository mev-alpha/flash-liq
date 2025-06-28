import { Alchemy, Network, AlchemySubscription, WebSocketNamespace } from 'alchemy-sdk';
import { ethers, BigNumber } from 'ethers';
import { EventEmitter } from 'events';

/**
 * Enhanced Alchemy service for MEV bot operations
 * Provides real-time mempool monitoring, transaction analysis, and smart APIs
 */
export class AlchemyService extends EventEmitter {
  private alchemy: Alchemy;
  private wsNamespace: WebSocketNamespace;
  private subscriptions: Map<string, AlchemySubscription> = new Map();
  private isConnected: boolean = false;
  
  // MEV-specific configuration
  private readonly MEV_TARGETS = {
    UNISWAP_V3_ROUTER: '0xE592427A0AEce92De3Edee1F18E0157C05861564',
    UNISWAP_V2_ROUTER: '0x7a250d5630B4cF539739dF2C5dAcb4c659F2488D',
    SUSHISWAP_ROUTER: '0xd9e1cE17f2641f24aE83637ab66a2cca9C378B9F',
    AAVE_POOL: '0x87870Bca3F3fD6335C3F4ce8392D69350B4fA4E2'
  };
  
  private readonly HIGH_VALUE_THRESHOLD = ethers.utils.parseEther('10'); // 10 ETH
  
  constructor(apiKey: string, network: Network = Network.ETH_MAINNET) {
    super();
    
    this.alchemy = new Alchemy({
      apiKey,
      network,
      maxRetries: 3,
      requestTimeout: 30000
    });
    
    this.wsNamespace = this.alchemy.ws;
  }
  
  /**
   * Initialize Alchemy service and establish WebSocket connections
   */
  public async initialize(): Promise<void> {
    try {
      console.log('Initializing Alchemy service...');
      
      // Test connection
      const blockNumber = await this.alchemy.core.getBlockNumber();
      console.log(`Connected to Alchemy. Latest block: ${blockNumber}`);
      
      // Setup WebSocket listeners
      this.setupWebSocketListeners();
      
      // Start mempool monitoring
      await this.startMempoolMonitoring();
      
      this.isConnected = true;
      this.emit('connected');
      
      console.log('Alchemy service initialized successfully');
    } catch (error) {
      console.error('Failed to initialize Alchemy service:', error);
      throw error;
    }
  }
  
  /**
   * Setup WebSocket event listeners
   */
  private setupWebSocketListeners(): void {
    this.wsNamespace.on('error', (error: Error) => {
      console.error('Alchemy WebSocket error:', error);
      this.emit('error', error);
    });
    
    this.wsNamespace.on('close', () => {
      console.warn('Alchemy WebSocket connection closed');
      this.isConnected = false;
      this.emit('disconnected');
    });
  }
  
  /**
   * Start monitoring mempool for MEV opportunities
   */
  public async startMempoolMonitoring(): Promise<void> {
    try {
      // Monitor pending transactions to DEX routers
      const mempoolSub = await this.wsNamespace.on(
        {
          method: 'alchemy_pendingTransactions',
          toAddress: Object.values(this.MEV_TARGETS),
          hashesOnly: false
        },
        (tx) => this.handlePendingTransaction(tx)
      );
      
      this.subscriptions.set('mempool', mempoolSub);
      
      // Monitor new blocks for timing
      const blockSub = await this.wsNamespace.on('block', (blockNumber) => {
        this.emit('newBlock', blockNumber);
      });
      
      this.subscriptions.set('blocks', blockSub);
      
      console.log('Mempool monitoring started');
    } catch (error) {
      console.error('Failed to start mempool monitoring:', error);
      throw error;
    }
  }
  
  /**
   * Handle pending transactions for MEV analysis
   */
  private async handlePendingTransaction(tx: ethers.providers.TransactionResponse): Promise<void> {
    try {
      // Filter high-value transactions
      if (tx.value && BigNumber.from(tx.value).gte(this.HIGH_VALUE_THRESHOLD)) {
        this.emit('highValueTransaction', {
          hash: tx.hash,
          from: tx.from,
          to: tx.to,
          value: tx.value,
          gasPrice: tx.gasPrice,
          gasLimit: tx.gas,
          data: tx.input,
          timestamp: Date.now()
        });
      }
      
      // Analyze for DEX interactions
      if (this.isDEXTransaction(tx)) {
        const analysis = await this.analyzeDEXTransaction(tx);
        this.emit('dexTransaction', analysis);
      }
      
      // Check for liquidation opportunities
      if (this.isAaveTransaction(tx)) {
        this.emit('aaveTransaction', {
          hash: tx.hash,
          from: tx.from,
          to: tx.to,
          data: tx.input,
          gasPrice: tx.gasPrice,
          timestamp: Date.now()
        });
      }
    } catch (error) {
      console.error('Error handling pending transaction:', error);
    }
  }
  
  /**
   * Check if transaction is a DEX interaction
   */
  private isDEXTransaction(tx: any): boolean {
    return Object.values(this.MEV_TARGETS).includes(tx.to?.toLowerCase());
  }
  
  /**
   * Check if transaction is an Aave interaction
   */
  private isAaveTransaction(tx: any): boolean {
    return tx.to?.toLowerCase() === this.MEV_TARGETS.AAVE_POOL.toLowerCase();
  }
  
  /**
   * Analyze DEX transaction for sandwich opportunities
   */
  private async analyzeDEXTransaction(tx: any): Promise<any> {
    try {
      // Decode transaction data
      const decoded = await this.decodeTransactionData(tx);
      
      return {
        hash: tx.hash,
        from: tx.from,
        to: tx.to,
        value: tx.value,
        gasPrice: tx.gasPrice,
        gasLimit: tx.gas,
        decoded,
        timestamp: Date.now(),
        router: this.identifyRouter(tx.to),
        estimatedSlippage: await this.estimateSlippage(tx)
      };
    } catch (error) {
      console.error('Error analyzing DEX transaction:', error);
      return null;
    }
  }
  
  /**
   * Decode transaction data using Alchemy's enhanced APIs
   */
  private async decodeTransactionData(tx: any): Promise<any> {
    try {
      // Use Alchemy's transaction decoding if available
      const response = await this.alchemy.core.call({
        to: tx.to,
        data: tx.input
      }, 'latest');
      
      return {
        methodId: tx.input.slice(0, 10),
        decodedInput: response,
        rawInput: tx.input
      };
    } catch (error) {
      return {
        methodId: tx.input.slice(0, 10),
        rawInput: tx.input
      };
    }
  }
  
  /**
   * Identify which DEX router is being used
   */
  private identifyRouter(address: string): string {
    const addr = address.toLowerCase();
    
    if (addr === this.MEV_TARGETS.UNISWAP_V3_ROUTER.toLowerCase()) {
      return 'Uniswap V3';
    } else if (addr === this.MEV_TARGETS.UNISWAP_V2_ROUTER.toLowerCase()) {
      return 'Uniswap V2';
    } else if (addr === this.MEV_TARGETS.SUSHISWAP_ROUTER.toLowerCase()) {
      return 'SushiSwap';
    }
    
    return 'Unknown';
  }
  
  /**
   * Estimate transaction slippage
   */
  private async estimateSlippage(tx: any): Promise<number> {
    try {
      // This would involve complex DEX-specific logic
      // For now, return a placeholder
      return 0.5; // 0.5% estimated slippage
    } catch (error) {
      return 0;
    }
  }
  
  /**
   * Get current gas prices with priority fee recommendations
   */
  public async getGasPrices(): Promise<{
    slow: BigNumber;
    standard: BigNumber;
    fast: BigNumber;
    instant: BigNumber;
    baseFee: BigNumber;
  }> {
    try {
      const feeData = await this.alchemy.core.getFeeData();
      const gasPrice = await this.alchemy.core.getGasPrice();
      
      return {
        slow: gasPrice.mul(90).div(100), // 90% of current
        standard: gasPrice,
        fast: gasPrice.mul(110).div(100), // 110% of current
        instant: gasPrice.mul(150).div(100), // 150% of current
        baseFee: feeData.lastBaseFeePerGas || BigNumber.from(0)
      };
    } catch (error) {
      console.error('Error getting gas prices:', error);
      throw error;
    }
  }
  
  /**
   * Simulate transaction execution
   */
  public async simulateTransaction(tx: {
    from: string;
    to: string;
    data: string;
    value?: string;
    gasLimit?: string;
    gasPrice?: string;
  }): Promise<any> {
    try {
      const result = await this.alchemy.transact.simulateExecution({
        from: tx.from,
        to: tx.to,
        data: tx.data,
        value: tx.value || '0x0',
        gas: tx.gasLimit || '0x5208',
        gasPrice: tx.gasPrice || '0x0'
      });
      
      return result;
    } catch (error) {
      console.error('Transaction simulation failed:', error);
      throw error;
    }
  }
  
  /**
   * Get token balances for an address
   */
  public async getTokenBalances(address: string): Promise<any> {
    try {
      const balances = await this.alchemy.core.getTokenBalances(address);
      return balances;
    } catch (error) {
      console.error('Error getting token balances:', error);
      throw error;
    }
  }
  
  /**
   * Get token metadata
   */
  public async getTokenMetadata(tokenAddress: string): Promise<any> {
    try {
      const metadata = await this.alchemy.core.getTokenMetadata(tokenAddress);
      return metadata;
    } catch (error) {
      console.error('Error getting token metadata:', error);
      throw error;
    }
  }
  
  /**
   * Monitor specific addresses for activity
   */
  public async monitorAddresses(addresses: string[]): Promise<void> {
    try {
      for (const address of addresses) {
        const sub = await this.wsNamespace.on(
          {
            method: 'alchemy_pendingTransactions',
            fromAddress: [address]
          },
          (tx) => {
            this.emit('monitoredAddressActivity', {
              address,
              transaction: tx
            });
          }
        );
        
        this.subscriptions.set(`monitor_${address}`, sub);
      }
      
      console.log(`Monitoring ${addresses.length} addresses`);
    } catch (error) {
      console.error('Error setting up address monitoring:', error);
      throw error;
    }
  }
  
  /**
   * Get transaction receipt with enhanced data
   */
  public async getTransactionReceipt(txHash: string): Promise<any> {
    try {
      const receipt = await this.alchemy.core.getTransactionReceipt(txHash);
      return receipt;
    } catch (error) {
      console.error('Error getting transaction receipt:', error);
      throw error;
    }
  }
  
  /**
   * Cleanup and close connections
   */
  public async cleanup(): Promise<void> {
    try {
      // Unsubscribe from all subscriptions
      for (const [name, subscription] of this.subscriptions) {
        await subscription.unsubscribe();
        console.log(`Unsubscribed from ${name}`);
      }
      
      this.subscriptions.clear();
      this.isConnected = false;
      
      console.log('Alchemy service cleanup completed');
    } catch (error) {
      console.error('Error during cleanup:', error);
    }
  }
  
  /**
   * Check if service is connected
   */
  public isServiceConnected(): boolean {
    return this.isConnected;
  }
}

export default AlchemyService;