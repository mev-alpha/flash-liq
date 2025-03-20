// SPDX-License-Identifier: MIT
pragma solidity 0.8.19;

import "@aave/contracts/interfaces/IPool.sol";
import "@aave/contracts/interfaces/IFlashLoanReceiver.sol";
import "@aave/contracts/interfaces/IPoolAddressesProvider.sol";
import "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import "@openzeppelin/contracts/security/ReentrancyGuard.sol";
import "./LiquidationExecutor.sol";

contract FlashLoanReceiver is IFlashLoanReceiver, ReentrancyGuard {
    IPoolAddressesProvider public immutable ADDRESSES_PROVIDER;
    IPool public immutable POOL;
    LiquidationExecutor public immutable LIQUIDATOR;

    constructor(address addressesProvider, address liquidator) {
        ADDRESSES_PROVIDER = IPoolAddressesProvider(addressesProvider);
        POOL = IPool(ADDRESSES_PROVIDER.getPool());
        LIQUIDATOR = LiquidationExecutor(liquidator);
    }

    function executeOperation(
        address[] calldata assets,
        uint256[] calldata amounts,
        uint256[] calldata premiums,
        address initiator,
        bytes calldata params
    ) external override returns (bool) {
        // Decode liquidation parameters
        (
            address collateralAsset,
            address debtAsset,
            address user,
            bool receiveAToken
        ) = abi.decode(params, (address, address, address, bool));

        // Execute liquidation
        LIQUIDATOR.executeLiquidation(
            collateralAsset,
            debtAsset,
            user,
            amounts[0],
            receiveAToken
        );

        // Approve repayment
        uint256 amountOwed = amounts[0] + premiums[0];
        IERC20(assets[0]).approve(address(POOL), amountOwed);

        return true;
    }
}

