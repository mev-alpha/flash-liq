import { ethers, BigNumber, Signer } from 'ethers';
import { LiquidationOpportunity, GasSettings, TransactionResult } from '../types/aave';

/**
 * Interface for the Flash Loan Receiver contract
 */
interface FlashLoanReceiverInterface extends ethers.Contract {
  executeFlashLoan(
    assets: string[],
    amounts: BigNumber[],
    modes: number[],
    params: string,
    overrides?: ethers.Overrides
  ): Promise<ethers.ContractTransaction>;
}

/**
 * FlashLoanExecutor handles the execution of flash loan-based liquidations
 */
export class FlashLoanExecutor {
  private signer: Signer;
  private flashLoanReceiver: FlashLoanReceiverInterface;
  
  // Flash Loan Receiver ABI
  private static FLASH_LOAN_RECEIVER_ABI = [
    'function executeFlashLoan(address[] calldata assets, uint256[] calldata amounts, uint256[] calldata modes, bytes calldata params) external returns (bool)',
    'function executeOperation(address[] calldata assets, uint256[] calldata amounts, uint256[] calldata premiums, address initiator, bytes calldata params) external returns (bool)'
  ];

  /**
   * Constructor for FlashLoanExecutor
   * 
   * @param signer Ethers signer for transactions
   * @param flashLoanReceiverAddress Address of deployed FlashLoanReceiver contract
   */
  constructor(signer: Signer, flashLoanReceiverAddress: string) {
    this.signer = signer;
    this.flashLoanReceiver = new ethers.Contract(
      flashLoanReceiverAddress,
      FlashLoanExecutor.FLASH_LOAN_RECEIVER_ABI,
      signer
    ) as FlashLoanReceiverInterface;
  }

  /**
   * Execute a liquidation using a flash loan
   * 
   * @param opportunity Liquidation opportunity details
   * @param gasSettings Gas settings for the transaction
   * @returns Transaction response
   */
  public async executeLiquidation(
    opportunity: LiquidationOpportunity,
    gasSettings: GasSettings
  ): Promise<ethers.providers.TransactionResponse> {
    console.log(`Executing flash loan liquidation for user: ${opportunity.userAddress}`);
    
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

  /**
   * Deploy a new FlashLoanReceiver contract
   * 
   * @param signer Ethers signer for deployment
   * @param addressesProvider Aave PoolAddressesProvider address
   * @param liquidator LiquidationExecutor contract address
   * @returns Address of the deployed contract
   */
  public static async deploy(
    signer: Signer,
    addressesProvider: string,
    liquidator: string
  ): Promise<string> {
    const flashLoanReceiverFactory = new ethers.ContractFactory(
      [
        'constructor(address addressesProvider, address liquidator)',
        ...FlashLoanExecutor.FLASH_LOAN_RECEIVER_ABI
      ],
      '0x...', // Bytecode would go here - in practice, you would use a compiled contract bytecode
      signer
    );

    const flashLoanReceiver = await flashLoanReceiverFactory.deploy(
      addressesProvider,
      liquidator
    );

    await flashLoanReceiver.deployed();
    return flashLoanReceiver.address;
  }
}