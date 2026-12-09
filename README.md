# UGF Wallet v2 — Real-Time Gasless Wallet, Token A → B Swap & Atomic Escrow Auctions

Built as a clean, security-hardened evolution of the Universal Gas Framework super-app, keeping the core 4-module flow (`Wallet` → `Mint` → `Swap A → B` → `Auction`) while fixing testnet/prototype vulnerabilities for real-asset readiness.

## Key Upgrades
- **Real-Time Wallet & Fiat On-Ramp:** Multicall portfolio balances, live USD pricing, Coinbase Onramp / Transak session builder ([api/onramp/session.js](file:///D:/UGF-wallet-v2/api/onramp/session.js)), staging faucets, and an **Active Token Allowance Revoker** ([WalletDashboard.jsx](file:///D:/UGF-wallet-v2/src/components/WalletDashboard.jsx)).
- **True Bidirectional `Token A → Token B` Swaps:** On-chain constant-product AMM ([TokenSwapRouter.sol](file:///D:/UGF-wallet-v2/contracts/contracts/TokenSwapRouter.sol)) with multi-hop routing, slippage & deadline enforcement on Base Sepolia, and server-proxied 0x aggregation ([api/swap/quote.js](file:///D:/UGF-wallet-v2/api/swap/quote.js)) on Base Mainnet.
- **Tiered Royalty NFTs:** [BadgeNFTv2.sol](file:///D:/UGF-wallet-v2/contracts/contracts/BadgeNFTv2.sol) with supply caps, pause switch, ERC-2981 royalties, and exact-amount ERC-20 mint settlement.
- **Trustless Atomic Escrow Auctions:** [AuctionEscrow.sol](file:///D:/UGF-wallet-v2/contracts/contracts/AuctionEscrow.sol) locks the NFT in escrow, verifies EIP-712 off-chain bids + deadlines + nonces on-chain, supports bidder nonce cancellation, and executes atomic Delivery-vs-Payment settlement.
- **Zero Client-Side Secret Exposure:** Removed `VITE_*` relayer private keys; server APIs enforce strict EIP-712 verification, on-chain balance/allowance solvency checks, and on-chain receipt verification.

## Quick Start
```bash
# 1. Install & test smart contracts
cd contracts && npm install && npm test

# 2. Deploy to Base Sepolia (configure contracts/.env first)
npm run deploy:sepolia

# 3. Install & run frontend
cd .. && npm install && npm run build && npm run dev
```
