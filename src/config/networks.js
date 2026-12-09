import { baseSepolia, base } from "viem/chains";

export const NETWORK_ENV = import.meta.env.VITE_NETWORK_ENV === "mainnet" ? "mainnet" : "testnet";
export const IS_MAINNET = NETWORK_ENV === "mainnet";

export const ACTIVE_CHAIN = IS_MAINNET ? base : baseSepolia;
export const ACTIVE_CHAIN_ID = ACTIVE_CHAIN.id;

export const ACTIVE_RPC_URL = IS_MAINNET
  ? import.meta.env.VITE_BASE_MAINNET_RPC || "https://mainnet.base.org"
  : import.meta.env.VITE_BASE_SEPOLIA_RPC || "https://sepolia.base.org";

export const EXPLORER_URL = IS_MAINNET ? "https://basescan.org" : "https://sepolia.basescan.org";
