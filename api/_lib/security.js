import { createClient } from "@supabase/supabase-js";
import { createPublicClient, http, verifyTypedData, parseAbi } from "viem";
import { baseSepolia, base } from "viem/chains";

export function getServerSupabase() {
  const url = process.env.SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceKey) return null;
  return createClient(url, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

export function getActiveChain() {
  const isMainnet = process.env.VITE_NETWORK_ENV === "mainnet";
  return {
    chain: isMainnet ? base : baseSepolia,
    rpcUrl: isMainnet
      ? process.env.BASE_MAINNET_RPC_URL || "https://mainnet.base.org"
      : process.env.BASE_SEPOLIA_RPC_URL || "https://sepolia.base.org",
    chainId: isMainnet ? 8453 : 84532,
  };
}

export function getPublicRpcClient() {
  const { chain, rpcUrl } = getActiveChain();
  return createPublicClient({ chain, transport: http(rpcUrl) });
}

export const AUCTION_BID_TYPES = {
  Bid: [
    { name: "auctionId", type: "uint256" },
    { name: "bidder", type: "address" },
    { name: "paymentToken", type: "address" },
    { name: "amount", type: "uint256" },
    { name: "nonce", type: "uint256" },
    { name: "deadline", type: "uint256" },
  ],
};

export function getAuctionDomain(verifyingContract, chainId) {
  return {
    name: "UGF Auction Escrow",
    version: "2",
    chainId: Number(chainId),
    verifyingContract,
  };
}

export async function verifyAuctionBidSignature({ verifyingContract, chainId, bid, signature }) {
  const isValid = await verifyTypedData({
    address: bid.bidder,
    domain: getAuctionDomain(verifyingContract, chainId),
    types: AUCTION_BID_TYPES,
    primaryType: "Bid",
    message: {
      auctionId: BigInt(bid.auctionId),
      bidder: bid.bidder,
      paymentToken: bid.paymentToken,
      amount: BigInt(bid.amount),
      nonce: BigInt(bid.nonce),
      deadline: BigInt(bid.deadline),
    },
    signature,
  });
  return Boolean(isValid);
}

const ERC20_SOLVENCY_ABI = parseAbi([
  "function balanceOf(address account) view returns (uint256)",
  "function allowance(address owner, address spender) view returns (uint256)",
]);

export async function checkBidderSolvency({ bidder, paymentToken, escrowAddress, requiredAmount }) {
  const client = getPublicRpcClient();
  const [balance, allowance] = await Promise.all([
    client.readContract({ address: paymentToken, abi: ERC20_SOLVENCY_ABI, functionName: "balanceOf", args: [bidder] }),
    client.readContract({ address: paymentToken, abi: ERC20_SOLVENCY_ABI, functionName: "allowance", args: [bidder, escrowAddress] }),
  ]);
  return {
    balance,
    allowance,
    hasBalance: balance >= BigInt(requiredAmount),
    hasAllowance: allowance >= BigInt(requiredAmount),
  };
}
