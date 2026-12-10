# UGF Wallet v2 — Real-Time Gasless Wallet, Token A → B Swap & Atomic Escrow Auctions

Built at `d:\UGF-wallet-v2\` as a production-hardened evolution of the Universal Gas Framework (`d:\hea`) super-app, keeping the core flow (**Wallet → Badge Minter → Swap A → B → My NFTs → Escrow Auctions**) while replacing prototype/hackathon shortcuts with real on-chain settlement, strict EIP-712 verification, and server-only secret isolation.

---

## Key Capabilities (5 Tabs in `src/App.jsx`)

1. **Real-Time Wallet** (`src/components/WalletDashboard.jsx`, `src/hooks/useRealWallet.js`, `src/components/OnRampModal.jsx`, `api/onramp/session.js`)
   - Multicall (`useReadContracts`) portfolio balances + CoinGecko USD pricing every 6s.
   - Staging faucets (`StagingToken.sol` with 1-hour cooldown) on Base Sepolia (`84532`) and server-built fiat on-ramp URLs (Coinbase Onramp / Transak) for Base Mainnet (`8453`).
   - **Active Token Allowance Manager**: inspects ERC-20 allowances across `BadgeNFTv2`, `TokenSwapRouter`, and `AuctionEscrow` and lets users revoke approvals in one click.
2. **Badge Minter** (`src/hooks/useUGFMint.js`, `src/components/RightPanel.jsx`, `contracts/contracts/BadgeNFTv2.sol`)
   - 4 configurable tiers (`0`: Hacker Pass `0.08`, `1`: Builder Badge `0.25`, `2`: Pioneer Token `1.00`, `3`: Legend Edition `5.00` in 6-decimal payment token) with supply caps, `Pausable`, `ERC2981` royalties, and exact-amount `safeTransferFrom` settlement.
   - Supports UGF gasless sponsorship (`@tychilabs/ugf-testnet-js`) on Base Sepolia and direct EOA execution on Base Mainnet.
3. **Swap A → B** (`src/hooks/useTokenSwap.js`, `src/components/SwapPanel.jsx`, `contracts/contracts/TokenSwapRouter.sol`, `api/swap/quote.js`)
   - **Base Sepolia (`84532`)**: On-chain constant-product AMM (`TokenSwapRouter.sol`, `0.30%` fee, multi-hop routing, `amountOutMin` slippage protection, and `deadline` enforcement).
   - **Base Mainnet (`8453`)**: Server-proxied 0x Swap API v2 (`/api/swap/quote`), keeping `ZEROX_API_KEY` strictly on the server.
4. **My NFTs** (`src/pages/MyNFTs.jsx`)
   - Displays owned `BadgeNFTv2` tokens (`ERC721Enumerable`) and lets owners approve `AuctionEscrow` and lock an NFT into an on-chain auction.
5. **Escrow Auctions** (`src/pages/AuctionMarket.jsx`, `src/hooks/useAuctionEscrow.js`, `contracts/contracts/AuctionEscrow.sol`, `api/auctions/*.js`)
   - Seller locks the NFT in `AuctionEscrow.sol` (`createAuction`).
   - Bidders sign **EIP-712** off-chain bids (`UGF Auction Escrow` v2) verified by `/api/auctions/place-bid` for signature validity, deadline, and **on-chain balance + `AuctionEscrow` allowance solvency** (`checkBidderSolvency`), with 2-minute anti-sniping extensions.
   - Atomic Delivery-vs-Payment settlement (`settleAuction`) verified on-chain by `/api/auctions/settle` via `getTransactionReceipt`.

---

## Folder Structure (`d:\UGF-wallet-v2\`)

```text
d:\UGF-wallet-v2\
├── api\
│   ├── _lib\security.js          # Server Supabase (service role), viem RPC, EIP-712 & solvency checks
│   ├── auctions\
│   │   ├── [id].js               # GET auction + bids
│   │   ├── create.js             # POST register/index on-chain auction
│   │   ├── place-bid.js          # POST verify EIP-712 bid + on-chain solvency + anti-sniping
│   │   └── settle.js             # POST verify settlement txHash receipt on-chain & mark settled
│   ├── onramp\session.js         # POST build Coinbase Onramp / Transak URL
│   └── swap\quote.js             # GET 0x Swap API v2 proxy (Base Mainnet)
├── contracts\
│   ├── contracts\
│   │   ├── AuctionEscrow.sol     # Trustless EIP-712 atomic NFT/ERC-20 escrow + ERC-2981 royalties
│   │   ├── BadgeNFTv2.sol        # Tiered ERC-721 + Enumerable + ERC-2981 + Pausable
│   │   ├── StagingToken.sol      # ERC-20 + ERC20Permit + 1h faucet cooldown
│   │   └── TokenSwapRouter.sol   # Constant-product AMM (0.30% fee, multi-hop, slippage/deadline)
│   ├── scripts\deploy.js         # Deployment script (local / baseSepolia / base)
│   ├── test\UGFWalletV2.test.js  # Hardhat contract test suite
│   ├── hardhat.config.js
│   └── package.json
├── src\
│   ├── components\               # WalletDashboard, OnRampModal, SwapPanel, AuctionPanel, RightPanel, LeftPanel, EngineLog, WalletConnect
│   ├── config\                   # contracts.js, networks.js, nftCatalog.js, tokens.js, wagmi.js
│   ├── hooks\                    # useRealWallet.js, useUGFMint.js, useTokenSwap.js, useAuctionEscrow.js
│   ├── lib\supabase.js           # Client Supabase + localStorage fallback
│   ├── pages\                    # AuctionMarket.jsx, MyNFTs.jsx
│   ├── utils\                    # logger.js, walletClientToSigner.js
│   ├── App.jsx                   # 5-tab shell + header + OnRampModal
│   └── main.jsx                  # WagmiProvider + QueryClientProvider root
├── .env.example                  # Client (VITE_*) and server-only secret template
├── package.json                  # React 19, Vite 8, Tailwind v4, Wagmi 3, Viem 2, Ethers 6
└── ARCHITECTURE_COMPLETE.txt     # Full system architecture guide for onboarding agents
```

---

## Quick Start

```bash
# 1. Install & test smart contracts
cd contracts && npm install && npm test

# 2. Deploy contracts to Base Sepolia (configure contracts/.env first)
npm run deploy:sepolia

# 3. Install & run frontend (configure root .env from .env.example)
cd .. && npm install && npm run build && npm run dev
```

See [ARCHITECTURE_COMPLETE.txt](file:///d:/UGF-wallet-v2/ARCHITECTURE_COMPLETE.txt) for the full technical architecture, contract interfaces, API validation rules, EIP-712 schemas, and security boundaries.
