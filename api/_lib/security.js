import crypto from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { createPublicClient, http, verifyTypedData, parseAbi } from "viem";
import { baseSepolia, base } from "viem/chains";

const SESSION_COOKIE = "ugf_session";

function getAuthSecret() {
  return process.env.AUTH_SECRET || process.env.SUPABASE_SERVICE_ROLE_KEY || "ugf-dev-auth-secret-change-in-prod";
}

export function signAuthPayload(payload, ttlSeconds = 7 * 24 * 3600) {
  const data = { ...payload, exp: Math.floor(Date.now() / 1000) + ttlSeconds };
  const body = Buffer.from(JSON.stringify(data)).toString("base64url");
  const sig = crypto.createHmac("sha256", getAuthSecret()).update(body).digest("base64url");
  return `${body}.${sig}`;
}

export function verifyAuthToken(token) {
  if (!token || typeof token !== "string" || !token.includes(".")) return null;
  const [body, sig] = token.split(".");
  const expected = crypto.createHmac("sha256", getAuthSecret()).update(body).digest("base64url");
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  try {
    const parsed = JSON.parse(Buffer.from(body, "base64url").toString("utf8"));
    if (!parsed.exp || parsed.exp < Math.floor(Date.now() / 1000)) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function parseCookies(req) {
  const header = req.headers?.cookie || "";
  const out = {};
  for (const part of header.split(";")) {
    const idx = part.indexOf("=");
    if (idx > 0) {
      out[part.slice(0, idx).trim()] = decodeURIComponent(part.slice(idx + 1).trim());
    }
  }
  return out;
}

export function getSessionWallet(req) {
  const cookies = parseCookies(req);
  const token = cookies[SESSION_COOKIE];
  const parsed = verifyAuthToken(token);
  return parsed?.wallet ? parsed.wallet.toLowerCase() : null;
}

export function setSessionCookie(res, wallet) {
  const token = signAuthPayload({ wallet: wallet.toLowerCase() }, 7 * 24 * 3600);
  const secure = process.env.NODE_ENV === "production" ? "; Secure" : "";
  res.setHeader(
    "Set-Cookie",
    `${SESSION_COOKIE}=${encodeURIComponent(token)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${7 * 24 * 3600}${secure}`
  );
}

export function clearSessionCookie(res) {
  res.setHeader("Set-Cookie", `${SESSION_COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0`);
}

export async function ensureUserProfile(supabase, walletAddress, displayName = null, preferences = null) {
  if (!supabase || !walletAddress) return null;
  const normalized = walletAddress.toLowerCase();
  const payload = {
    wallet_address: normalized,
    avatar_seed: normalized.slice(2, 10),
  };
  if (displayName && displayName.trim()) {
    payload.display_name = displayName.trim().slice(0, 32);
  }
  if (preferences && typeof preferences === "object") payload.notification_preferences = preferences;
  let { data, error } = await supabase
    .from("users")
    .upsert(payload, { onConflict: "wallet_address" })
    .select()
    .single();
  if (error && String(error.message || "").toLowerCase().includes("notification_preferences")) {
    delete payload.notification_preferences;
    ({ data } = await supabase.from("users").upsert(payload, { onConflict: "wallet_address" }).select().single());
  }
  return data || null;
}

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
