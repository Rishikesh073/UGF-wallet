import { parseAbi } from "viem";
import { IS_MAINNET } from "./networks.js";

export const PAYMENT_TOKEN_ADDRESS =
  import.meta.env.VITE_PAYMENT_TOKEN_ADDRESS ||
  (IS_MAINNET ? "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913" : "0x036CbD53842c5426634e7929541eC2318f3dCF7e");
export const BADGE_NFT_ADDRESS = import.meta.env.VITE_BADGE_NFT_ADDRESS || "";
export const SWAP_ROUTER_ADDRESS = import.meta.env.VITE_SWAP_ROUTER_ADDRESS || "";
export const AUCTION_ESCROW_ADDRESS = import.meta.env.VITE_AUCTION_ESCROW_ADDRESS || "";

export const ERC20_ABI = parseAbi([
  "function name() view returns (string)",
  "function symbol() view returns (string)",
  "function decimals() view returns (uint8)",
  "function balanceOf(address account) view returns (uint256)",
  "function allowance(address owner, address spender) view returns (uint256)",
  "function approve(address spender, uint256 amount) returns (bool)",
  "function transfer(address to, uint256 amount) returns (bool)",
  "function faucet()",
]);

export const BADGE_NFT_V2_ABI = [
  {
    name: "mintBadge",
    type: "function",
    stateMutability: "nonpayable",
    inputs: [{ name: "tierId", type: "uint8" }],
    outputs: [{ name: "tokenId", type: "uint256" }],
  },
  {
    name: "tiers",
    type: "function",
    stateMutability: "view",
    inputs: [{ name: "tierId", type: "uint8" }],
    outputs: [
      { name: "name", type: "string" },
      { name: "rarity", type: "string" },
      { name: "mintFee", type: "uint256" },
      { name: "maxSupply", type: "uint256" },
      { name: "mintedCount", type: "uint256" },
      { name: "active", type: "bool" },
    ],
  },
  {
    name: "balanceOf",
    type: "function",
    stateMutability: "view",
    inputs: [{ name: "owner", type: "address" }],
    outputs: [{ name: "", type: "uint256" }],
  },
  {
    name: "tokenOfOwnerByIndex",
    type: "function",
    stateMutability: "view",
    inputs: [
      { name: "owner", type: "address" },
      { name: "index", type: "uint256" },
    ],
    outputs: [{ name: "", type: "uint256" }],
  },
  {
    name: "tokenURI",
    type: "function",
    stateMutability: "view",
    inputs: [{ name: "tokenId", type: "uint256" }],
    outputs: [{ name: "", type: "string" }],
  },
  {
    name: "approve",
    type: "function",
    stateMutability: "nonpayable",
    inputs: [
      { name: "to", type: "address" },
      { name: "tokenId", type: "uint256" },
    ],
    outputs: [],
  },
  {
    name: "getApproved",
    type: "function",
    stateMutability: "view",
    inputs: [{ name: "tokenId", type: "uint256" }],
    outputs: [{ name: "", type: "address" }],
  },
  {
    name: "BadgeMinted",
    type: "event",
    inputs: [
      { indexed: true, name: "minter", type: "address" },
      { indexed: true, name: "tokenId", type: "uint256" },
      { indexed: true, name: "tierId", type: "uint8" },
      { indexed: false, name: "feePaid", type: "uint256" },
    ],
  },
];

export const SWAP_ROUTER_ABI = parseAbi([
  "function getAmountOut(address tokenIn, address tokenOut, uint256 amountIn) view returns (uint256)",
  "function getAmountsOut(uint256 amountIn, address[] path) view returns (uint256[])",
  "function getReserves(address tokenA, address tokenB) view returns (uint256 reserveA, uint256 reserveB)",
  "function swapExactTokensForTokens(address[] path, uint256 amountIn, uint256 amountOutMin, address to, uint256 deadline) returns (uint256)",
]);

export const AUCTION_ESCROW_ABI = [
  {
    name: "nextAuctionId",
    type: "function",
    stateMutability: "view",
    inputs: [],
    outputs: [{ name: "", type: "uint256" }],
  },
  {
    name: "auctions",
    type: "function",
    stateMutability: "view",
    inputs: [{ name: "", type: "uint256" }],
    outputs: [
      { name: "seller", type: "address" },
      { name: "nftContract", type: "address" },
      { name: "tokenId", type: "uint256" },
      { name: "paymentToken", type: "address" },
      { name: "reservePrice", type: "uint256" },
      { name: "minIncrement", type: "uint256" },
      { name: "endTime", type: "uint256" },
      { name: "settled", type: "bool" },
      { name: "cancelled", type: "bool" },
    ],
  },
  {
    name: "createAuction",
    type: "function",
    stateMutability: "nonpayable",
    inputs: [
      { name: "nftContract", type: "address" },
      { name: "tokenId", type: "uint256" },
      { name: "paymentToken", type: "address" },
      { name: "reservePrice", type: "uint256" },
      { name: "minIncrement", type: "uint256" },
      { name: "durationSeconds", type: "uint256" },
    ],
    outputs: [{ name: "auctionId", type: "uint256" }],
  },
  {
    name: "cancelAuction",
    type: "function",
    stateMutability: "nonpayable",
    inputs: [{ name: "auctionId", type: "uint256" }],
    outputs: [],
  },
  {
    name: "invalidateNonce",
    type: "function",
    stateMutability: "nonpayable",
    inputs: [{ name: "nonce", type: "uint256" }],
    outputs: [],
  },
  {
    name: "settleAuction",
    type: "function",
    stateMutability: "nonpayable",
    inputs: [
      { name: "auctionId", type: "uint256" },
      {
        name: "bid",
        type: "tuple",
        components: [
          { name: "auctionId", type: "uint256" },
          { name: "bidder", type: "address" },
          { name: "paymentToken", type: "address" },
          { name: "amount", type: "uint256" },
          { name: "nonce", type: "uint256" },
          { name: "deadline", type: "uint256" },
        ],
      },
      { name: "signature", type: "bytes" },
    ],
    outputs: [],
  },
  {
    name: "AuctionCreated",
    type: "event",
    inputs: [
      { indexed: true, name: "auctionId", type: "uint256" },
      { indexed: true, name: "seller", type: "address" },
      { indexed: true, name: "nftContract", type: "address" },
      { indexed: false, name: "tokenId", type: "uint256" },
      { indexed: false, name: "paymentToken", type: "address" },
      { indexed: false, name: "reservePrice", type: "uint256" },
      { indexed: false, name: "endTime", type: "uint256" },
    ],
  },
];
