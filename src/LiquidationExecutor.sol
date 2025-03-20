// SPDX-License-Identifier: MIT
pragma solidity 0.8.19;

import "@aave/contracts/interfaces/IPool.sol";
import "@aave/contracts/interfaces/IPoolAddressesProvider.sol";
import "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import "@openzeppelin/contracts/access/Ownable.sol";
import "@openzeppelin/contracts/security/Pausable.sol";
import "@openzeppelin/contracts/security/ReentrancyGuard.sol";

contract LiquidationExecutor is Ownable, Pausable, ReentrancyGuard {
    IPoolAddressesProvider public immutable ADDRESSES_PROVIDER;
    IPool public immutable POOL;

    event LiquidationExecuted(
        address indexed collateralAsset,
        address indexed debtAsset,
        address indexed user,
        uint256 debtCovered,
        uint256 collateralReceived
    );

    event EmergencyWithdrawal(
        address indexed token,
        address indexed to,
        uint256 amount
    );

    error InsufficientBalance(uint256 required, uint256 available);
    error UnhealthyPosition(uint256 healthFactor);
    error LiquidationFailed();

    constructor(address addressesProvider) {
        ADDRESSES_PROVIDER = IPoolAddressesProvider(addressesProvider);
        POOL = IPool(ADDRESSES_PROVIDER.getPool());
    }

    function getHealthFactor(address user) external view returns (uint256) {
        (
            uint256 totalCollateralETH,
            uint256 totalDebtETH,
            uint256 availableBorrowsETH,
            uint256 currentLiquidationThreshold,
            uint256 ltv,
            uint256 healthFactor
        ) = POOL.getUserAccountData(user);
        
        return healthFactor;
    }

    function executeLiquidation(
        address collateralAsset,
        address debtAsset,
        address user,
        uint256 debtToCover,
        bool receiveAToken
    ) external nonReentrant whenNotPaused returns (uint256) {
        // Check user's health factor
        (,,,,, uint256 healthFactor) = POOL.getUserAccountData(user);
        if (healthFactor >= 1e18) {
            revert UnhealthyPosition(healthFactor);
        }

        // Check contract's balance
        uint256 balance = IERC20(debtAsset).balanceOf(address(this));
        if (balance < debtToCover) {
            revert InsufficientBalance(debtToCover, balance);
        }

        // Store initial collateral balance for profit calculation
        uint256 initialCollateralBalance = IERC20(collateralAsset).balanceOf(address(this));

        // Approve the Pool to use the debt asset
        IERC20(debtAsset).approve(address(POOL), debtToCover);

        // Execute the liquidation
        try POOL.liquidationCall(
            collateralAsset,
            debtAsset,
            user,
            debtToCover,
            receiveAToken
        ) {
            // Calculate received collateral
            uint256 collateralReceived = IERC20(collateralAsset).balanceOf(address(this)) - initialCollateralBalance;

            emit LiquidationExecuted(
                collateralAsset,
                debtAsset,
                user,
                debtToCover,
                collateralReceived
            );

            return collateralReceived;
        } catch {
            revert LiquidationFailed();
        }
    }

    function emergencyWithdraw(
        address token,
        address to,
        uint256 amount
    ) external onlyOwner {
        uint256 balance = IERC20(token).balanceOf(address(this));
        uint256 withdrawAmount = amount == 0 ? balance : amount;
        
        require(withdrawAmount <= balance, "Insufficient balance");
        
        IERC20(token).transfer(to, withdrawAmount);
        emit EmergencyWithdrawal(token, to, withdrawAmount);
    }

    function pause() external onlyOwner {
        _pause();
    }

    function unpause() external onlyOwner {
        _unpause();
    }
}
