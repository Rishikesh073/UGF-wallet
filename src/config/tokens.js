import { IS_MAINNET } from "./networks.js";

export const TOKENS = IS_MAINNET
  ? [
      {
        id: "usd-coin",
        symbol: "USDC",
        name: "USD Coin",
        decimals: 6,
        address: import.meta.env.VITE_PAYMENT_TOKEN_ADDRESS || "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913",
        isStable: true,
        color: "from-blue-500 to-cyan-400",
      },
      {
        id: "ethereum",
        symbol: "WETH",
        name: "Wrapped Ether",
        decimals: 18,
        address: import.meta.env.VITE_WETH_ADDRESS || "0x4200000000000000000000000000000000000006",
        color: "from-indigo-500 to-purple-500",
      },
      {
        id: "coinbase-wrapped-btc",
        symbol: "cbBTC",
        name: "Coinbase Wrapped BTC",
        decimals: 8,
        address: import.meta.env.VITE_WBTC_ADDRESS || "0xcbB7C0000aB88B473b1f5aFd9ef808440eed33Bf",
        color: "from-orange-500 to-amber-400",
      },
    ]
  : [
      {
        id: "usd-coin",
        symbol: "USDC",
        name: "USD Coin (Base Sepolia)",
        decimals: 6,
        address: import.meta.env.VITE_PAYMENT_TOKEN_ADDRESS || "0x036CbD53842c5426634e7929541eC2318f3dCF7e",
        isStable: true,
        hasFaucet: false,
        color: "from-blue-500 to-cyan-400",
      },
      {
        id: "ethereum",
        symbol: "WETH",
        name: "Wrapped Ether (Staging)",
        decimals: 18,
        address: import.meta.env.VITE_WETH_ADDRESS || "0x4200000000000000000000000000000000000006",
        hasFaucet: true,
        color: "from-indigo-500 to-purple-500",
      },
      {
        id: "bitcoin",
        symbol: "WBTC",
        name: "Wrapped Bitcoin (Staging)",
        decimals: 8,
        address: import.meta.env.VITE_WBTC_ADDRESS || "0x0000000000000000000000000000000000000000",
        hasFaucet: true,
        color: "from-orange-500 to-amber-400",
      },
      {
        id: "solana",
        symbol: "SOL",
        name: "Wrapped Solana (Staging)",
        decimals: 18,
        address: import.meta.env.VITE_SOL_ADDRESS || "0x0000000000000000000000000000000000000000",
        hasFaucet: true,
        color: "from-emerald-400 to-teal-500",
      },
    ];

export const PAYMENT_TOKEN = TOKENS[0];
