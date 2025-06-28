// SPDX-License-Identifier: MIT
pragma solidity 0.8.19;

import "@aave/contracts/interfaces/IPool.sol";
import "@aave/contracts/interfaces/IFlashLoanReceiver.sol";
import "@aave/contracts/interfaces/IPoolAddressesProvider.sol";
import "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import "@openzeppelin/contracts/security/ReentrancyGuard.sol";
import "./SandwichExecutor.sol";

/**
 * @title SandwichFlashLoanReceiver
 * @dev Flash loan receiver specifically designed for sandwich attacks
 * @notice This contract receives flash loans and delegates execution to SandwichExecutor
 */
contract SandwichFlashLoanReceiver is IFlashLoanReceiver, ReentrancyGuard {
    IPoolAddressesProvider public immutable ADDRESSES_PROVIDER;
    IPool public immutable POOL;
    SandwichExecutor public immutable SANDWICH_EXECUTOR;
    
    event SandwichFlashLoanExecuted(
        address indexed asset,
        uint256 amount,
        uint256 premium,
        bool success
    );
    
    constructor(address addressesProvider, address sandwichExecutor) {
        ADDRESSES_PROVIDER = IPoolAddressesProvider(addressesProvider);
        POOL = IPool(ADDRESSES_PROVIDER.getPool());
        SANDWICH_EXECUTOR = SandwichExecutor(sandwichExecutor);
    }
    
    /**
     * @dev Flash loan callback for sandwich attacks
     * @param assets The addresses of the flash-borrowed assets
     * @param amounts The amounts of the flash-borrowed assets
     * @param premiums The fee of each flash-borrowed asset
     * @param initiator The address of the flashloan initiator
     * @param params The byte-encoded params passed when initiating the flashloan
     */
    function executeOperation(
        address[] calldata assets,
        uint256[] calldata amounts,
        uint256[] calldata premiums,
        address initiator,
        bytes calldata params
    ) external override nonReentrant returns (bool) {
        require(msg.sender == address(POOL), "Caller must be the lending pool");
        require(initiator == address(SANDWICH_EXECUTOR), "Invalid initiator");
        
        // Decode sandwich parameters
        SandwichExecutor.SandwichParams memory sandwichParams = abi.decode(
            params, 
            (SandwichExecutor.SandwichParams)
        );
        
        // Transfer borrowed assets to sandwich executor
        for (uint256 i = 0; i < assets.length; i++) {
            IERC20(assets[i]).transfer(address(SANDWICH_EXECUTOR), amounts[i]);
        }
        
        // Execute sandwich attack
        bool success = SANDWICH_EXECUTOR.executeSandwichWithBorrowedFunds(
            sandwichParams,
            assets,
            amounts,
            premiums
        );
        
        // Calculate total amount to repay
        for (uint256 i = 0; i < assets.length; i++) {
            uint256 amountOwed = amounts[i] + premiums[i];
            
            // Get repayment from sandwich executor
            IERC20(assets[i]).transferFrom(
                address(SANDWICH_EXECUTOR),
                address(this),
                amountOwed
            );
            
            // Approve the pool to pull the funds
            IERC20(assets[i]).approve(address(POOL), amountOwed);
            
            emit SandwichFlashLoanExecuted(
                assets[i],
                amounts[i],
                premiums[i],
                success
            );
        }
        
        return true;
    }
    
    /**
     * @dev Get the addresses provider
     */
    function ADDRESSES_PROVIDER() external view returns (IPoolAddressesProvider) {
        return ADDRESSES_PROVIDER;
    }
    
    /**
     * @dev Get the pool address
     */
    function POOL() external view returns (IPool) {
        return POOL;
    }
}