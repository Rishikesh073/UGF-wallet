import { useState, useCallback } from "react";
import { useAccount, useWalletClient, usePublicClient, useSignTypedData } from "wagmi";
import { parseUnits, isAddress } from "viem";
import { Interface as EthersInterface } from "ethers";
import {
  AUCTION_ESCROW_ADDRESS,
  AUCTION_ESCROW_ABI,
  BADGE_NFT_ADDRESS,
  BADGE_NFT_V2_ABI,
  ERC20_ABI,
  PAYMENT_TOKEN_ADDRESS,
} from "../config/contracts.js";
import { ACTIVE_CHAIN_ID } from "../config/networks.js";
import { PAYMENT_TOKEN } from "../config/tokens.js";
import {
  saveLocalAuctionFallback,
  saveLocalBidFallback,
  markLocalAuctionSettled,
} from "../lib/supabase.js";

const ESCROW_BID_TYPES = {
  Bid: [
    { name: "auctionId", type: "uint256" },
    { name: "bidder", type: "address" },
    { name: "paymentToken", type: "address" },
    { name: "amount", type: "uint256" },
    { name: "nonce", type: "uint256" },
    { name: "deadline", type: "uint256" },
  ],
};

export function useAuctionEscrow({ onSuccess } = {}) {
  const { address } = useAccount();
  const { data: walletClient } = useWalletClient();
  const publicClient = usePublicClient();
  const { signTypedDataAsync } = useSignTypedData();

  const [isBusy, setIsBusy] = useState(false);

  const createEscrowAuction = useCallback(
    async ({ tokenId, nftName, reserveUSD, minIncrementUSD = 0.05, durationMinutes = 30 }) => {
      if (!walletClient || !publicClient || !address) throw new Error("Connect wallet first");
      if (!isAddress(AUCTION_ESCROW_ADDRESS) || !isAddress(BADGE_NFT_ADDRESS)) {
        throw new Error("Deploy contracts and set VITE_AUCTION_ESCROW_ADDRESS & VITE_BADGE_NFT_ADDRESS");
      }

      setIsBusy(true);
      try {
        const approved = await publicClient.readContract({
          address: BADGE_NFT_ADDRESS,
          abi: BADGE_NFT_V2_ABI,
          functionName: "getApproved",
          args: [BigInt(tokenId)],
        });

        if (approved.toLowerCase() !== AUCTION_ESCROW_ADDRESS.toLowerCase()) {
          const approveHash = await walletClient.writeContract({
            address: BADGE_NFT_ADDRESS,
            abi: BADGE_NFT_V2_ABI,
            functionName: "approve",
            args: [AUCTION_ESCROW_ADDRESS, BigInt(tokenId)],
            chainId: ACTIVE_CHAIN_ID,
          });
          await publicClient.waitForTransactionReceipt({ hash: approveHash });
        }

        const reserveRaw = parseUnits(String(reserveUSD), PAYMENT_TOKEN.decimals);
        const minIncRaw = parseUnits(String(minIncrementUSD), PAYMENT_TOKEN.decimals);
        const durationSec = BigInt(Math.max(60, Math.round(durationMinutes * 60)));

        const txHash = await walletClient.writeContract({
          address: AUCTION_ESCROW_ADDRESS,
          abi: AUCTION_ESCROW_ABI,
          functionName: "createAuction",
          args: [BADGE_NFT_ADDRESS, BigInt(tokenId), PAYMENT_TOKEN_ADDRESS, reserveRaw, minIncRaw, durationSec],
          chainId: ACTIVE_CHAIN_ID,
        });
        const receipt = await publicClient.waitForTransactionReceipt({ hash: txHash });

        let onchainAuctionId = "1";
        const iface = new EthersInterface(AUCTION_ESCROW_ABI);
        for (const l of receipt.logs || []) {
          try {
            const parsed = iface.parseLog({ topics: l.topics, data: l.data });
            if (parsed?.name === "AuctionCreated") {
              onchainAuctionId = parsed.args.auctionId.toString();
              break;
            }
          } catch {
            // ignore
          }
        }

        const endsAt = new Date(Date.now() + Number(durationSec) * 1000).toISOString();
        const payload = {
          onchainAuctionId,
          seller: address,
          nftContract: BADGE_NFT_ADDRESS,
          tokenId: String(tokenId),
          nftName,
          paymentToken: PAYMENT_TOKEN_ADDRESS,
          reservePriceRaw: reserveRaw.toString(),
          reservePriceDisplay: Number(reserveUSD),
          minIncrementDisplay: Number(minIncrementUSD),
          endsAt,
          txHash,
        };

        const res = await fetch("/api/auctions/create", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });
        if (!res.ok) {
          await saveLocalAuctionFallback({
            id: `escrow-${onchainAuctionId}-${Date.now()}`,
            onchain_auction_id: onchainAuctionId,
            seller: address.toLowerCase(),
            nft_contract: BADGE_NFT_ADDRESS.toLowerCase(),
            token_id: String(tokenId),
            nft_name: nftName,
            payment_token: PAYMENT_TOKEN_ADDRESS.toLowerCase(),
            start_price: Number(reserveUSD),
            min_increment: Number(minIncrementUSD),
            current_bid: Number(reserveUSD),
            current_bidder: null,
            ends_at: endsAt,
            tx_hash: txHash,
            settled: false,
          });
        }
        if (onSuccess) onSuccess();
        return { txHash, onchainAuctionId };
      } finally {
        setIsBusy(false);
      }
    },
    [walletClient, publicClient, address, onSuccess]
  );

  const placeGaslessBid = useCallback(
    async ({ auction, amountUSD }) => {
      if (!walletClient || !publicClient || !address) throw new Error("Connect wallet first");
      if (!isAddress(AUCTION_ESCROW_ADDRESS)) throw new Error("Escrow contract not configured");
      if (auction?.seller?.toLowerCase() === address.toLowerCase()) {
        throw new Error("You cannot bid on your own auction. Use a different wallet address.");
      }

      setIsBusy(true);
      try {
        const amountRaw = parseUnits(String(amountUSD), PAYMENT_TOKEN.decimals);
        const paymentToken = auction.payment_token || PAYMENT_TOKEN_ADDRESS;

        const [balance, allowance] = await Promise.all([
          publicClient.readContract({
            address: paymentToken,
            abi: ERC20_ABI,
            functionName: "balanceOf",
            args: [address],
          }),
          publicClient.readContract({
            address: paymentToken,
            abi: ERC20_ABI,
            functionName: "allowance",
            args: [address, AUCTION_ESCROW_ADDRESS],
          }),
        ]);

        if (balance < amountRaw) {
          throw new Error(`Insufficient ${PAYMENT_TOKEN.symbol} balance for $${amountUSD} bid.`);
        }
        if (allowance < amountRaw) {
          const approveHash = await walletClient.writeContract({
            address: paymentToken,
            abi: ERC20_ABI,
            functionName: "approve",
            args: [AUCTION_ESCROW_ADDRESS, amountRaw],
            chainId: ACTIVE_CHAIN_ID,
          });
          await publicClient.waitForTransactionReceipt({ hash: approveHash });
        }

        const nonce = BigInt(Date.now());
        const deadline = BigInt(Math.floor(Date.now() / 1000) + 7 * 24 * 3600);
        const bidMessage = {
          auctionId: BigInt(auction.onchain_auction_id || 1),
          bidder: address,
          paymentToken,
          amount: amountRaw,
          nonce,
          deadline,
        };

        const signature = await signTypedDataAsync({
          domain: {
            name: "UGF Auction Escrow",
            version: "2",
            chainId: ACTIVE_CHAIN_ID,
            verifyingContract: AUCTION_ESCROW_ADDRESS,
          },
          types: ESCROW_BID_TYPES,
          primaryType: "Bid",
          message: bidMessage,
        });

        const serializableBid = {
          auctionId: bidMessage.auctionId.toString(),
          bidder: address,
          paymentToken,
          amount: amountRaw.toString(),
          nonce: nonce.toString(),
          deadline: deadline.toString(),
        };

        const res = await fetch("/api/auctions/place-bid", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            auctionId: auction.id,
            bid: serializableBid,
            signature,
            amountDisplay: Number(amountUSD),
          }),
        });

        if (!res.ok) {
          if (res.status !== 503) {
            const errJson = await res.json().catch(() => ({}));
            throw new Error(errJson.error || "Bid rejected by server verification");
          }
          await saveLocalAuctionFallback({ ...auction, bids: [] });
          await saveLocalBidFallback(auction.id, {
            id: `bid-${nonce}`,
            bidder: address.toLowerCase(),
            amount: Number(amountUSD),
            nonce: nonce.toString(),
            signature,
            rawBid: serializableBid,
          });
        }

        if (onSuccess) onSuccess();
        return { signature, nonce: nonce.toString() };
      } finally {
        setIsBusy(false);
      }
    },
    [walletClient, publicClient, address, signTypedDataAsync, onSuccess]
  );

  const settleEscrowAuction = useCallback(
    async (auction) => {
      if (!walletClient || !publicClient) throw new Error("Connect wallet first");
      if (!address || auction?.seller?.toLowerCase() !== address.toLowerCase()) {
        throw new Error("Only the auction owner can settle this bid.");
      }
      if (auction?.ends_at && new Date(auction.ends_at).getTime() <= Date.now()) {
        throw new Error("This auction has expired and cannot be settled.");
      }
      const payload = auction?.winning_bid_payload;
      if (!payload?.bid || !payload?.signature) {
        throw new Error("No valid EIP-712 winning bid found to settle");
      }

      setIsBusy(true);
      try {
        const bidTuple = {
          auctionId: BigInt(payload.bid.auctionId),
          bidder: payload.bid.bidder,
          paymentToken: payload.bid.paymentToken,
          amount: BigInt(payload.bid.amount),
          nonce: BigInt(payload.bid.nonce),
          deadline: BigInt(payload.bid.deadline),
        };

        const txHash = await walletClient.writeContract({
          address: AUCTION_ESCROW_ADDRESS,
          abi: AUCTION_ESCROW_ABI,
          functionName: "settleAuction",
          args: [BigInt(auction.onchain_auction_id || payload.bid.auctionId), bidTuple, payload.signature],
          chainId: ACTIVE_CHAIN_ID,
        });
        await publicClient.waitForTransactionReceipt({ hash: txHash });

        const res = await fetch("/api/auctions/settle", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ auctionId: auction.id, txHash }),
        });
        if (!res.ok) {
          await markLocalAuctionSettled(auction.id, txHash);
        }
        if (onSuccess) onSuccess();
        return txHash;
      } finally {
        setIsBusy(false);
      }
    },
    [walletClient, publicClient, address, onSuccess]
  );

  const cancelBidNonce = useCallback(
    async (nonceStr) => {
      if (!walletClient || !publicClient) throw new Error("Connect wallet first");
      setIsBusy(true);
      try {
        const txHash = await walletClient.writeContract({
          address: AUCTION_ESCROW_ADDRESS,
          abi: AUCTION_ESCROW_ABI,
          functionName: "invalidateNonce",
          args: [BigInt(nonceStr)],
          chainId: ACTIVE_CHAIN_ID,
        });
        await publicClient.waitForTransactionReceipt({ hash: txHash });
        return txHash;
      } finally {
        setIsBusy(false);
      }
    },
    [walletClient, publicClient]
  );

  return { isBusy, createEscrowAuction, placeGaslessBid, settleEscrowAuction, cancelBidNonce };
}
