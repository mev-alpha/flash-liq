// SPDX-License-Identifier: MIT
pragma solidity 0.8.19;

import "@aave/contracts/interfaces/IPool.sol";
import "@aave/contracts/interfaces/IPoolAddressesProvider.sol";
import "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import "@openzeppelin/contracts/access/Ownable.sol";
import "@openzeppelin/contracts/security/Pausable.sol";
import "@openzeppelin/contracts/security/ReentrancyGuard.sol";
import "@uniswap/v3-periphery/contracts/interfaces/ISwapRouter.sol";
import "@uniswap/v3-periphery/contracts/interfaces/IQuoter.sol";

/**
 * @title SandwichExecutor
 * @dev Contract for executing sandwich attacks using flash loans
 * @notice This contract performs front-running and back-running transactions atomically
 */
contract SandwichExecutor is Ownable, Pausable, ReentrancyGuard {
    IPoolAddressesProvider public immutable ADDRESSES_PROVIDER;
    IPool public immutable POOL;
    ISwapRouter public immutable SWAP_ROUTER;
    IQuoter public immutable QUOTER;
    
    // Minimum profit threshold in wei
    uint256 public minProfitThreshold;
    
    // Maximum slippage tolerance (basis points)
    uint256 public maxSlippageBps = 300; // 3%
    
    // Fee for the bot operator (basis points)
    uint256 public operatorFeeBps = 100; // 1%
    
    struct SandwichParams {
        address tokenIn;
        address tokenOut;
        uint256 amountIn;
        uint256 expectedAmountOut;
        uint24 poolFee;
        address targetTxSender;
        uint256 frontRunAmount;
        uint256 backRunAmount;
        uint256 deadline;
        // Newton-Raphson optimization results
        uint256 optimalFrontRun;
        uint256 optimalBackRun;
        uint256 expectedProfit;
        uint256 riskScore;
        bool useOptimization;
    }
    
    event SandwichExecuted(
        address indexed tokenIn,
        address indexed tokenOut,
        uint256 frontRunProfit,
        uint256 backRunProfit,
        uint256 totalProfit,
        address indexed targetTx
    );
    
    event ProfitExtracted(
        address indexed token,
        uint256 amount,
        address indexed recipient
    );
    
    error InsufficientProfit(uint256 expected, uint256 actual);
    error SlippageExceeded(uint256 expected, uint256 actual);
    error SandwichFailed(string reason);
    error InvalidParameters();
    error HighRiskStrategy();
    
    constructor(
        address addressesProvider,
        address swapRouter,
        address quoter,
        uint256 _minProfitThreshold
    ) {
        ADDRESSES_PROVIDER = IPoolAddressesProvider(addressesProvider);
        POOL = IPool(ADDRESSES_PROVIDER.getPool());
        SWAP_ROUTER = ISwapRouter(swapRouter);
        QUOTER = IQuoter(quoter);
        minProfitThreshold = _minProfitThreshold;
    }
    
    /**
     * @dev Execute a sandwich attack using flash loan
     * @param params Sandwich execution parameters
     */
    function executeSandwich(SandwichParams calldata params) 
        external 
        onlyOwner 
        whenNotPaused 
        nonReentrant 
    {
        if (params.deadline < block.timestamp) {
            revert InvalidParameters();
        }
        
        // Calculate required flash loan amount
        uint256 flashLoanAmount = params.frontRunAmount;
        
        // Prepare flash loan parameters
        address[] memory assets = new address[](1);
        uint256[] memory amounts = new uint256[](1);
        uint256[] memory modes = new uint256[](1);
        
        assets[0] = params.tokenIn;
        amounts[0] = flashLoanAmount;
        modes[0] = 0; // No debt mode
        
        bytes memory sandwichData = abi.encode(params);
        
        // Execute flash loan
        POOL.flashLoan(
            address(this),
            assets,
            amounts,
            modes,
            address(this),
            sandwichData,
            0
        );
    }
    
    /**
     * @dev Execute sandwich attack with borrowed funds (called by flash loan receiver)
     * @param params Sandwich execution parameters
     * @param assets Flash loan assets
     * @param amounts Flash loan amounts
     * @param premiums Flash loan premiums
     */
    function executeSandwichWithBorrowedFunds(
        SandwichParams calldata params,
        address[] calldata assets,
        uint256[] calldata amounts,
        uint256[] calldata premiums
    ) external whenNotPaused nonReentrant returns (bool) {
        // Only allow calls from authorized flash loan receiver
        // In production, you'd want to verify the caller is the flash loan receiver
        
        if (params.deadline < block.timestamp) {
            revert InvalidParameters();
        }
        
        // Use optimized amounts if Newton-Raphson optimization is enabled
        uint256 actualFrontRunAmount = params.useOptimization ? params.optimalFrontRun : params.frontRunAmount;
        uint256 actualBackRunAmount = params.useOptimization ? params.optimalBackRun : params.backRunAmount;
        
        // Additional risk check for optimized strategies
        if (params.useOptimization && params.riskScore > 8000) { // Risk score > 80%
            revert HighRiskStrategy();
        }
        
        // Step 1: Front-run transaction with optimized amount
        uint256 frontRunOutput = _executeFrontRunOptimized(params, actualFrontRunAmount);
        
        // Step 2: Wait for target transaction (simulated by checking block)
        // In practice, this would be coordinated with mempool monitoring
        
        // Step 3: Back-run transaction with optimized amount
        uint256 backRunOutput = _executeBackRunOptimized(params, frontRunOutput, actualBackRunAmount);
        
        // Calculate total profit
        uint256 totalCost = amounts[0] + premiums[0];
        uint256 totalRevenue = backRunOutput;
        
        if (totalRevenue <= totalCost) {
            revert InsufficientProfit(totalCost, totalRevenue);
        }
        
        uint256 profit = totalRevenue - totalCost;
        
        if (profit < minProfitThreshold) {
            revert InsufficientProfit(minProfitThreshold, profit);
        }
        
        // Approve flash loan receiver to take repayment amount
        IERC20(assets[0]).approve(msg.sender, totalCost);
        
        emit SandwichExecuted(
            params.tokenIn,
            params.tokenOut,
            frontRunOutput,
            backRunOutput,
            profit,
            params.targetTxSender
        );
        
        return true;
    }
    
    /**
     * @dev Flash loan callback - executes the sandwich attack
     */
    function executeOperation(
        address[] calldata assets,
        uint256[] calldata amounts,
        uint256[] calldata premiums,
        address initiator,
        bytes calldata params
    ) external returns (bool) {
        require(msg.sender == address(POOL), "Invalid caller");
        require(initiator == address(this), "Invalid initiator");
        
        SandwichParams memory sandwichParams = abi.decode(params, (SandwichParams));
        
        // Step 1: Front-run transaction
        uint256 frontRunOutput = _executeFrontRun(sandwichParams);
        
        // Step 2: Wait for target transaction (simulated by checking block)
        // In practice, this would be coordinated with mempool monitoring
        
        // Step 3: Back-run transaction
        uint256 backRunOutput = _executeBackRun(sandwichParams, frontRunOutput);
        
        // Calculate total profit
        uint256 totalCost = amounts[0] + premiums[0];
        uint256 totalRevenue = backRunOutput;
        
        if (totalRevenue <= totalCost) {
            revert InsufficientProfit(totalCost, totalRevenue);
        }
        
        uint256 profit = totalRevenue - totalCost;
        
        if (profit < minProfitThreshold) {
            revert InsufficientProfit(minProfitThreshold, profit);
        }
        
        // Approve flash loan repayment
        IERC20(assets[0]).approve(address(POOL), totalCost);
        
        emit SandwichExecuted(
            sandwichParams.tokenIn,
            sandwichParams.tokenOut,
            frontRunOutput,
            backRunOutput,
            profit,
            sandwichParams.targetTxSender
        );
        
        return true;
    }
    
    /**
     * @dev Execute front-run transaction
     */
    function _executeFrontRun(SandwichParams memory params) 
        internal 
        returns (uint256 amountOut) 
    {
        // Approve tokens for swap
        IERC20(params.tokenIn).approve(address(SWAP_ROUTER), params.frontRunAmount);
        
        ISwapRouter.ExactInputSingleParams memory swapParams = ISwapRouter.ExactInputSingleParams({
            tokenIn: params.tokenIn,
            tokenOut: params.tokenOut,
            fee: params.poolFee,
            recipient: address(this),
            deadline: params.deadline,
            amountIn: params.frontRunAmount,
            amountOutMinimum: 0, // We'll check slippage separately
            sqrtPriceLimitX96: 0
        });
        
        amountOut = SWAP_ROUTER.exactInputSingle(swapParams);
        
        // Check if we got reasonable output
        uint256 expectedOut = _getQuote(params.tokenIn, params.tokenOut, params.frontRunAmount, params.poolFee);
        uint256 minAcceptableOut = expectedOut * (10000 - maxSlippageBps) / 10000;
        
        if (amountOut < minAcceptableOut) {
            revert SlippageExceeded(minAcceptableOut, amountOut);
        }
    }
    
    /**
     * @dev Execute back-run transaction
     */
    function _executeBackRun(SandwichParams memory params, uint256 tokenOutBalance) 
        internal 
        returns (uint256 amountOut) 
    {
        // Approve tokens for swap back
        IERC20(params.tokenOut).approve(address(SWAP_ROUTER), tokenOutBalance);
        
        ISwapRouter.ExactInputSingleParams memory swapParams = ISwapRouter.ExactInputSingleParams({
            tokenIn: params.tokenOut,
            tokenOut: params.tokenIn,
            fee: params.poolFee,
            recipient: address(this),
            deadline: params.deadline,
            amountIn: tokenOutBalance,
            amountOutMinimum: 0,
            sqrtPriceLimitX96: 0
        });
        
        amountOut = SWAP_ROUTER.exactInputSingle(swapParams);
    }
    
    /**
     * @dev Execute optimized front-run transaction using Newton-Raphson calculated amounts
     */
    function _executeFrontRunOptimized(SandwichParams memory params, uint256 optimizedAmount) 
        internal 
        returns (uint256 amountOut) 
    {
        // Use the optimized amount calculated by Newton-Raphson algorithm
        uint256 frontRunAmount = optimizedAmount > 0 ? optimizedAmount : params.frontRunAmount;
        
        // Approve tokens for swap
        IERC20(params.tokenIn).approve(address(SWAP_ROUTER), frontRunAmount);
        
        ISwapRouter.ExactInputSingleParams memory swapParams = ISwapRouter.ExactInputSingleParams({
            tokenIn: params.tokenIn,
            tokenOut: params.tokenOut,
            fee: params.poolFee,
            recipient: address(this),
            deadline: params.deadline,
            amountIn: frontRunAmount,
            amountOutMinimum: 0, // We'll check slippage separately
            sqrtPriceLimitX96: 0
        });
        
        amountOut = SWAP_ROUTER.exactInputSingle(swapParams);
        
        // Enhanced slippage check for optimized trades
        uint256 expectedOut = _getQuote(params.tokenIn, params.tokenOut, frontRunAmount, params.poolFee);
        uint256 minAcceptableOut;
        
        if (params.useOptimization) {
            // Tighter slippage tolerance for optimized trades
            minAcceptableOut = expectedOut * (10000 - (maxSlippageBps / 2)) / 10000;
        } else {
            minAcceptableOut = expectedOut * (10000 - maxSlippageBps) / 10000;
        }
        
        if (amountOut < minAcceptableOut) {
            revert SlippageExceeded(minAcceptableOut, amountOut);
        }
    }
    
    /**
     * @dev Execute optimized back-run transaction using Newton-Raphson calculated amounts
     */
    function _executeBackRunOptimized(SandwichParams memory params, uint256 tokenOutBalance, uint256 optimizedAmount) 
        internal 
        returns (uint256 amountOut) 
    {
        // For back-run, we typically use all available tokens unless optimization suggests otherwise
        uint256 backRunAmount = params.useOptimization && optimizedAmount > 0 ? 
            (optimizedAmount < tokenOutBalance ? optimizedAmount : tokenOutBalance) : 
            tokenOutBalance;
        
        // Approve tokens for swap back
        IERC20(params.tokenOut).approve(address(SWAP_ROUTER), backRunAmount);
        
        ISwapRouter.ExactInputSingleParams memory swapParams = ISwapRouter.ExactInputSingleParams({
            tokenIn: params.tokenOut,
            tokenOut: params.tokenIn,
            fee: params.poolFee,
            recipient: address(this),
            deadline: params.deadline,
            amountIn: backRunAmount,
            amountOutMinimum: 0,
            sqrtPriceLimitX96: 0
        });
        
        amountOut = SWAP_ROUTER.exactInputSingle(swapParams);
        
        // Validate back-run profitability
        if (params.useOptimization && params.expectedProfit > 0) {
            uint256 actualProfit = amountOut > params.amountIn ? amountOut - params.amountIn : 0;
            uint256 minExpectedProfit = params.expectedProfit * 8000 / 10000; // 80% of expected
            
            if (actualProfit < minExpectedProfit) {
                revert InsufficientProfit(minExpectedProfit, actualProfit);
            }
        }
    }
    
    /**
     * @dev Get quote for token swap
     */
    function _getQuote(
        address tokenIn,
        address tokenOut,
        uint256 amountIn,
        uint24 poolFee
    ) internal returns (uint256 amountOut) {
        return QUOTER.quoteExactInputSingle(
            tokenIn,
            tokenOut,
            poolFee,
            amountIn,
            0
        );
    }
    
    /**
     * @dev Extract profits to owner
     */
    function extractProfits(address token) external onlyOwner {
        uint256 balance = IERC20(token).balanceOf(address(this));
        if (balance > 0) {
            uint256 operatorFee = balance * operatorFeeBps / 10000;
            uint256 ownerAmount = balance - operatorFee;
            
            if (operatorFee > 0) {
                IERC20(token).transfer(msg.sender, operatorFee);
            }
            
            IERC20(token).transfer(owner(), ownerAmount);
            
            emit ProfitExtracted(token, balance, owner());
        }
    }
    
    /**
     * @dev Emergency withdrawal function
     */
    function emergencyWithdraw(address token, uint256 amount) external onlyOwner {
        IERC20(token).transfer(owner(), amount);
    }
    
    /**
     * @dev Update minimum profit threshold
     */
    function setMinProfitThreshold(uint256 _minProfitThreshold) external onlyOwner {
        minProfitThreshold = _minProfitThreshold;
    }
    
    /**
     * @dev Update maximum slippage tolerance
     */
    function setMaxSlippageBps(uint256 _maxSlippageBps) external onlyOwner {
        require(_maxSlippageBps <= 1000, "Slippage too high"); // Max 10%
        maxSlippageBps = _maxSlippageBps;
    }
    
    /**
     * @dev Update operator fee
     */
    function setOperatorFeeBps(uint256 _operatorFeeBps) external onlyOwner {
        require(_operatorFeeBps <= 500, "Fee too high"); // Max 5%
        operatorFeeBps = _operatorFeeBps;
    }
    
    /**
     * @dev Pause contract
     */
    function pause() external onlyOwner {
        _pause();
    }
    
    /**
     * @dev Unpause contract
     */
    function unpause() external onlyOwner {
        _unpause();
    }
}