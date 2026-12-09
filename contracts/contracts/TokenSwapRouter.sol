// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import "@openzeppelin/contracts/access/Ownable.sol";
import "@openzeppelin/contracts/utils/Pausable.sol";
import "@openzeppelin/contracts/utils/ReentrancyGuard.sol";

contract TokenSwapRouter is Ownable, Pausable, ReentrancyGuard {
    using SafeERC20 for IERC20;

    struct Pool {
        address token0;
        address token1;
        uint256 reserve0;
        uint256 reserve1;
        bool exists;
    }

    uint256 public constant FEE_DENOMINATOR = 10000;
    uint256 public constant SWAP_FEE_BPS = 30; // 0.30%

    mapping(bytes32 => Pool) public pools;

    event PairCreated(bytes32 indexed pairId, address indexed token0, address indexed token1);
    event LiquidityAdded(bytes32 indexed pairId, address indexed provider, uint256 amount0, uint256 amount1);
    event Swapped(address indexed sender, address indexed recipient, address indexed tokenIn, address tokenOut, uint256 amountIn, uint256 amountOut);

    error IdenticalTokens();
    error ZeroAddress();
    error InvalidAmount();
    error PairDoesNotExist();
    error InsufficientLiquidity();
    error SlippageExceeded(uint256 amountOut, uint256 amountOutMin);
    error DeadlineExpired(uint256 deadline, uint256 currentTimestamp);
    error InvalidPath();

    constructor(address initialOwner) Ownable(initialOwner) {}

    function pause() external onlyOwner { _pause(); }
    function unpause() external onlyOwner { _unpause(); }

    function sortTokens(address tokenA, address tokenB) public pure returns (address token0, address token1) {
        if (tokenA == tokenB) revert IdenticalTokens();
        (token0, token1) = tokenA < tokenB ? (tokenA, tokenB) : (tokenB, tokenA);
        if (token0 == address(0)) revert ZeroAddress();
    }

    function getPairId(address tokenA, address tokenB) public pure returns (bytes32) {
        (address token0, address token1) = sortTokens(tokenA, tokenB);
        return keccak256(abi.encodePacked(token0, token1));
    }

    function getReserves(address tokenA, address tokenB) external view returns (uint256 reserveA, uint256 reserveB) {
        bytes32 pairId = getPairId(tokenA, tokenB);
        Pool storage pool = pools[pairId];
        if (!pool.exists) return (0, 0);
        (address token0, ) = sortTokens(tokenA, tokenB);
        (reserveA, reserveB) = tokenA == token0 ? (pool.reserve0, pool.reserve1) : (pool.reserve1, pool.reserve0);
    }

    function addLiquidity(address tokenA, address tokenB, uint256 amountA, uint256 amountB) external nonReentrant whenNotPaused {
        if (amountA == 0 || amountB == 0) revert InvalidAmount();
        (address token0, address token1) = sortTokens(tokenA, tokenB);
        bytes32 pairId = keccak256(abi.encodePacked(token0, token1));
        (uint256 amount0, uint256 amount1) = tokenA == token0 ? (amountA, amountB) : (amountB, amountA);

        Pool storage pool = pools[pairId];
        if (!pool.exists) {
            pool.token0 = token0;
            pool.token1 = token1;
            pool.exists = true;
            emit PairCreated(pairId, token0, token1);
        }

        IERC20(token0).safeTransferFrom(msg.sender, address(this), amount0);
        IERC20(token1).safeTransferFrom(msg.sender, address(this), amount1);
        pool.reserve0 += amount0;
        pool.reserve1 += amount1;

        emit LiquidityAdded(pairId, msg.sender, amount0, amount1);
    }

    function getAmountOut(address tokenIn, address tokenOut, uint256 amountIn) public view returns (uint256 amountOut) {
        if (amountIn == 0) revert InvalidAmount();
        bytes32 pairId = getPairId(tokenIn, tokenOut);
        Pool storage pool = pools[pairId];
        if (!pool.exists) revert PairDoesNotExist();

        (address token0, ) = sortTokens(tokenIn, tokenOut);
        (uint256 reserveIn, uint256 reserveOut) = tokenIn == token0 ? (pool.reserve0, pool.reserve1) : (pool.reserve1, pool.reserve0);
        if (reserveIn == 0 || reserveOut == 0) revert InsufficientLiquidity();

        uint256 amountInWithFee = amountIn * (FEE_DENOMINATOR - SWAP_FEE_BPS);
        amountOut = (amountInWithFee * reserveOut) / ((reserveIn * FEE_DENOMINATOR) + amountInWithFee);
    }

    function getAmountsOut(uint256 amountIn, address[] calldata path) external view returns (uint256[] memory amounts) {
        if (path.length < 2) revert InvalidPath();
        amounts = new uint256[](path.length);
        amounts[0] = amountIn;
        for (uint256 i = 0; i < path.length - 1; i++) {
            amounts[i + 1] = getAmountOut(path[i], path[i + 1], amounts[i]);
        }
    }

    function _swapHop(address tokenIn, address tokenOut, uint256 amountIn, address recipient) internal returns (uint256 amountOut) {
        amountOut = getAmountOut(tokenIn, tokenOut, amountIn);
        if (amountOut == 0) revert InsufficientLiquidity();

        bytes32 pairId = getPairId(tokenIn, tokenOut);
        Pool storage pool = pools[pairId];
        (address token0, ) = sortTokens(tokenIn, tokenOut);

        if (tokenIn == token0) {
            pool.reserve0 += amountIn;
            pool.reserve1 -= amountOut;
        } else {
            pool.reserve1 += amountIn;
            pool.reserve0 -= amountOut;
        }

        if (recipient != address(this)) {
            IERC20(tokenOut).safeTransfer(recipient, amountOut);
        }
        emit Swapped(msg.sender, recipient, tokenIn, tokenOut, amountIn, amountOut);
    }

    function swapExactTokensForTokens(
        address[] calldata path,
        uint256 amountIn,
        uint256 amountOutMin,
        address to,
        uint256 deadline
    ) external nonReentrant whenNotPaused returns (uint256 finalAmountOut) {
        if (block.timestamp > deadline) revert DeadlineExpired(deadline, block.timestamp);
        if (path.length < 2) revert InvalidPath();
        if (to == address(0)) revert ZeroAddress();
        if (amountIn == 0) revert InvalidAmount();

        IERC20(path[0]).safeTransferFrom(msg.sender, address(this), amountIn);

        uint256 currentAmount = amountIn;
        for (uint256 i = 0; i < path.length - 1; i++) {
            address hopRecipient = i == path.length - 2 ? to : address(this);
            currentAmount = _swapHop(path[i], path[i + 1], currentAmount, hopRecipient);
        }

        finalAmountOut = currentAmount;
        if (finalAmountOut < amountOutMin) revert SlippageExceeded(finalAmountOut, amountOutMin);
    }
}
