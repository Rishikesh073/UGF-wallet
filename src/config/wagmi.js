import { http, createConfig } from "wagmi";
import { baseSepolia, base } from "viem/chains";
import { injected, coinbaseWallet, walletConnect } from "wagmi/connectors";
import { ACTIVE_RPC_URL, IS_MAINNET } from "./networks.js";

const projectId = import.meta.env.VITE_WALLETCONNECT_PROJECT_ID || "demo-walletconnect-project-id";

export const wagmiConfig = createConfig({
  chains: IS_MAINNET ? [base, baseSepolia] : [baseSepolia, base],
  reconnectOnMount: false,
  connectors: [
    injected(),
    coinbaseWallet({ appName: "UGF Wallet v2" }),
    walletConnect({
      projectId,
      showQrModal: true,
    }),
  ],
  transports: {
    [baseSepolia.id]: http(IS_MAINNET ? "https://sepolia.base.org" : ACTIVE_RPC_URL),
    [base.id]: http(IS_MAINNET ? ACTIVE_RPC_URL : "https://mainnet.base.org"),
  },
});
