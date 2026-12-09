import { expect } from "chai";
import hre from "hardhat";
const { ethers } = hre;

describe("UGF Wallet v2 Core Contracts", function () {
  async function deployFixture() {
    const [owner, treasury, seller, bidder1, bidder2] = await ethers.getSigners();

    const StagingToken = await ethers.getContractFactory("StagingToken");
    const usdc = await StagingToken.deploy("USD Coin", "USDC", 6, ethers.parseUnits("1000", 6), owner.address);
    const weth = await StagingToken.deploy("Wrapped ETH", "WETH", 18, ethers.parseUnits("1", 18), owner.address);
    const sol = await StagingToken.deploy("Wrapped SOL", "SOL", 18, ethers.parseUnits("10", 18), owner.address);

    const BadgeNFTv2 = await ethers.getContractFactory("BadgeNFTv2");
    const badgeNFT = await BadgeNFTv2.deploy(await usdc.getAddress(), treasury.address, owner.address, 500); // 5% royalty

    const TokenSwapRouter = await ethers.getContractFactory("TokenSwapRouter");
    const swapRouter = await TokenSwapRouter.deploy(owner.address);

    const AuctionEscrow = await ethers.getContractFactory("AuctionEscrow");
    const escrow = await AuctionEscrow.deploy(owner.address, treasury.address, 250); // 2.5% protocol fee

    // Seed liquidity
    await usdc.mintLiquidity(owner.address, ethers.parseUnits("200000", 6));
    await weth.mintLiquidity(owner.address, ethers.parseUnits("50", 18));
    await sol.mintLiquidity(owner.address, ethers.parseUnits("1000", 18));

    await usdc.approve(await swapRouter.getAddress(), ethers.MaxUint256);
    await weth.approve(await swapRouter.getAddress(), ethers.MaxUint256);
    await sol.approve(await swapRouter.getAddress(), ethers.MaxUint256);

    await swapRouter.addLiquidity(await usdc.getAddress(), await weth.getAddress(), ethers.parseUnits("100000", 6), ethers.parseUnits("50", 18));
    await swapRouter.addLiquidity(await usdc.getAddress(), await sol.getAddress(), ethers.parseUnits("100000", 6), ethers.parseUnits("1000", 18));

    // Fund seller and bidders
    await usdc.mintLiquidity(seller.address, ethers.parseUnits("500", 6));
    await usdc.mintLiquidity(bidder1.address, ethers.parseUnits("500", 6));
    await usdc.mintLiquidity(bidder2.address, ethers.parseUnits("500", 6));

    return { owner, treasury, seller, bidder1, bidder2, usdc, weth, sol, badgeNFT, swapRouter, escrow };
  }

  it("mints tiered BadgeNFTv2 with ERC-20 payment and royalty info", async function () {
    const { treasury, seller, usdc, badgeNFT } = await deployFixture();
    await usdc.connect(seller).approve(await badgeNFT.getAddress(), ethers.parseUnits("1", 6));
    await expect(badgeNFT.connect(seller).mintBadge(2)) // Pioneer Token ($1.00)
      .to.emit(badgeNFT, "BadgeMinted")
      .withArgs(seller.address, 1n, 2, 1_000_000n);

    expect(await badgeNFT.ownerOf(1)).to.equal(seller.address);
    expect(await usdc.balanceOf(treasury.address)).to.equal(1_000_000n);
    const [recipient, royalty] = await badgeNFT.royaltyInfo(1, 10_000_000n);
    expect(recipient).to.equal(treasury.address);
    expect(royalty).to.equal(500_000n); // 5%
  });

  it("executes real single-hop and multi-hop Token A -> Token B swaps with slippage protection", async function () {
    const { bidder1, usdc, weth, sol, swapRouter } = await deployFixture();
    const routerAddr = await swapRouter.getAddress();

    const amountIn = ethers.parseUnits("100", 6);
    await usdc.connect(bidder1).approve(routerAddr, amountIn);
    const deadline = BigInt(Math.floor(Date.now() / 1000) + 3600);

    // Multi-hop: USDC -> WETH (direct) then swap WETH -> USDC -> SOL
    const quoteOut = await swapRouter.getAmountOut(await usdc.getAddress(), await weth.getAddress(), amountIn);
    await swapRouter.connect(bidder1).swapExactTokensForTokens(
      [await usdc.getAddress(), await weth.getAddress()],
      amountIn,
      quoteOut,
      bidder1.address,
      deadline
    );

    const wethBal = await weth.balanceOf(bidder1.address);
    expect(wethBal).to.equal(quoteOut);

    // Multi-hop WETH -> USDC -> SOL
    await weth.connect(bidder1).approve(routerAddr, wethBal);
    const path = [await weth.getAddress(), await usdc.getAddress(), await sol.getAddress()];
    const amounts = await swapRouter.getAmountsOut(wethBal, path);

    await expect(
      swapRouter.connect(bidder1).swapExactTokensForTokens(path, wethBal, amounts[2] + 1n, bidder1.address, deadline)
    ).to.be.revertedWithCustomError(swapRouter, "SlippageExceeded");

    await swapRouter.connect(bidder1).swapExactTokensForTokens(path, wethBal, amounts[2], bidder1.address, deadline);
    expect(await sol.balanceOf(bidder1.address)).to.equal(amounts[2]);
  });

  it("settles escrowed auction atomically via EIP-712 bid signature and prevents replay", async function () {
    const { treasury, seller, bidder1, usdc, badgeNFT, escrow } = await deployFixture();
    const escrowAddr = await escrow.getAddress();

    // Seller mints NFT #1 and deposits into AuctionEscrow
    await usdc.connect(seller).approve(await badgeNFT.getAddress(), ethers.parseUnits("0.08", 6));
    await badgeNFT.connect(seller).mintBadge(0);
    await badgeNFT.connect(seller).approve(escrowAddr, 1n);

    const reserve = ethers.parseUnits("2", 6);
    await escrow.connect(seller).createAuction(await badgeNFT.getAddress(), 1n, await usdc.getAddress(), reserve, ethers.parseUnits("0.1", 6), 300);
    expect(await badgeNFT.ownerOf(1n)).to.equal(escrowAddr);

    // Bidder1 approves escrow & signs off-chain EIP-712 bid
    const bidAmount = ethers.parseUnits("10", 6);
    await usdc.connect(bidder1).approve(escrowAddr, bidAmount);

    const latestBlock = await ethers.provider.getBlock("latest");
    const bid = {
      auctionId: 1n,
      bidder: bidder1.address,
      paymentToken: await usdc.getAddress(),
      amount: bidAmount,
      nonce: 1n,
      deadline: BigInt(latestBlock.timestamp + 3600),
    };

    const chainId = (await ethers.provider.getNetwork()).chainId;
    const domain = {
      name: "UGF Auction Escrow",
      version: "2",
      chainId,
      verifyingContract: escrowAddr,
    };
    const types = {
      Bid: [
        { name: "auctionId", type: "uint256" },
        { name: "bidder", type: "address" },
        { name: "paymentToken", type: "address" },
        { name: "amount", type: "uint256" },
        { name: "nonce", type: "uint256" },
        { name: "deadline", type: "uint256" },
      ],
    };

    const sig = await bidder1.signTypedData(domain, types, bid);

    // Settle by seller (early accept) or after endTime
    const sellerBefore = await usdc.balanceOf(seller.address);
    const treasuryBefore = await usdc.balanceOf(treasury.address);

    await escrow.connect(seller).settleAuction(1n, bid, sig);

    // NFT transferred to winner
    expect(await badgeNFT.ownerOf(1n)).to.equal(bidder1.address);
    // 2.5% protocol fee (0.25) + 5% royalty (0.50) = 0.75 to treasury; 9.25 to seller
    expect((await usdc.balanceOf(treasury.address)) - treasuryBefore).to.equal(750_000n);
    expect((await usdc.balanceOf(seller.address)) - sellerBefore).to.equal(9_250_000n);

    // Replay / double-settle reverts
    await expect(escrow.connect(seller).settleAuction(1n, bid, sig)).to.be.revertedWithCustomError(escrow, "AuctionAlreadyFinalized");
  });

  it("allows bidder to invalidate off-chain bid nonce on-chain", async function () {
    const { seller, bidder1, usdc, badgeNFT, escrow } = await deployFixture();
    const escrowAddr = await escrow.getAddress();

    await usdc.connect(seller).approve(await badgeNFT.getAddress(), ethers.parseUnits("0.08", 6));
    await badgeNFT.connect(seller).mintBadge(0);
    await badgeNFT.connect(seller).approve(escrowAddr, 1n);
    await escrow.connect(seller).createAuction(await badgeNFT.getAddress(), 1n, await usdc.getAddress(), ethers.parseUnits("1", 6), 10000n, 300);

    const bidAmount = ethers.parseUnits("5", 6);
    await usdc.connect(bidder1).approve(escrowAddr, bidAmount);
    const latestBlock = await ethers.provider.getBlock("latest");
    const bid = {
      auctionId: 1n,
      bidder: bidder1.address,
      paymentToken: await usdc.getAddress(),
      amount: bidAmount,
      nonce: 42n,
      deadline: BigInt(latestBlock.timestamp + 3600),
    };
    const chainId = (await ethers.provider.getNetwork()).chainId;
    const sig = await bidder1.signTypedData(
      { name: "UGF Auction Escrow", version: "2", chainId, verifyingContract: escrowAddr },
      {
        Bid: [
          { name: "auctionId", type: "uint256" },
          { name: "bidder", type: "address" },
          { name: "paymentToken", type: "address" },
          { name: "amount", type: "uint256" },
          { name: "nonce", type: "uint256" },
          { name: "deadline", type: "uint256" },
        ],
      },
      bid
    );

    await escrow.connect(bidder1).invalidateNonce(42n);
    await expect(escrow.connect(seller).settleAuction(1n, bid, sig)).to.be.revertedWithCustomError(escrow, "NonceAlreadyUsed");
  });
});
