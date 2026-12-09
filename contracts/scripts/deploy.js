import hre from "hardhat";

async function main() {
  const [deployer] = await hre.ethers.getSigners();
  console.log("Deploying UGF Wallet v2 with:", deployer.address);

  const StagingToken = await hre.ethers.getContractFactory("StagingToken");
  const usdc = await StagingToken.deploy("USD Coin (Staging)", "USDC", 6, hre.ethers.parseUnits("1000", 6), deployer.address);
  const weth = await StagingToken.deploy("Wrapped Ether (Staging)", "WETH", 18, hre.ethers.parseUnits("1", 18), deployer.address);
  const wbtc = await StagingToken.deploy("Wrapped Bitcoin (Staging)", "WBTC", 8, hre.ethers.parseUnits("0.05", 8), deployer.address);
  const sol = await StagingToken.deploy("Wrapped Solana (Staging)", "SOL", 18, hre.ethers.parseUnits("10", 18), deployer.address);
  await Promise.all([usdc.waitForDeployment(), weth.waitForDeployment(), wbtc.waitForDeployment(), sol.waitForDeployment()]);

  const BadgeNFTv2 = await hre.ethers.getContractFactory("BadgeNFTv2");
  const badgeNFT = await BadgeNFTv2.deploy(await usdc.getAddress(), deployer.address, deployer.address, 500);
  await badgeNFT.waitForDeployment();

  const TokenSwapRouter = await hre.ethers.getContractFactory("TokenSwapRouter");
  const swapRouter = await TokenSwapRouter.deploy(deployer.address);
  await swapRouter.waitForDeployment();

  const AuctionEscrow = await hre.ethers.getContractFactory("AuctionEscrow");
  const auctionEscrow = await AuctionEscrow.deploy(deployer.address, deployer.address, 250);
  await auctionEscrow.waitForDeployment();

  // Seed initial AMM liquidity (USDC <-> WETH, USDC <-> WBTC, USDC <-> SOL)
  const routerAddr = await swapRouter.getAddress();
  await (await usdc.mintLiquidity(deployer.address, hre.ethers.parseUnits("500000", 6))).wait();
  await (await weth.mintLiquidity(deployer.address, hre.ethers.parseUnits("50", 18))).wait();
  await (await wbtc.mintLiquidity(deployer.address, hre.ethers.parseUnits("2", 8))).wait();
  await (await sol.mintLiquidity(deployer.address, hre.ethers.parseUnits("1000", 18))).wait();

  await (await usdc.approve(routerAddr, hre.ethers.MaxUint256)).wait();
  await (await weth.approve(routerAddr, hre.ethers.MaxUint256)).wait();
  await (await wbtc.approve(routerAddr, hre.ethers.MaxUint256)).wait();
  await (await sol.approve(routerAddr, hre.ethers.MaxUint256)).wait();

  await (await swapRouter.addLiquidity(await usdc.getAddress(), await weth.getAddress(), hre.ethers.parseUnits("150000", 6), hre.ethers.parseUnits("50", 18))).wait();
  await (await swapRouter.addLiquidity(await usdc.getAddress(), await wbtc.getAddress(), hre.ethers.parseUnits("180000", 6), hre.ethers.parseUnits("2", 8))).wait();
  await (await swapRouter.addLiquidity(await usdc.getAddress(), await sol.getAddress(), hre.ethers.parseUnits("150000", 6), hre.ethers.parseUnits("1000", 18))).wait();

  console.log("Deployed addresses:");
  console.log("VITE_PAYMENT_TOKEN_ADDRESS=" + (await usdc.getAddress()));
  console.log("VITE_WETH_ADDRESS=" + (await weth.getAddress()));
  console.log("VITE_WBTC_ADDRESS=" + (await wbtc.getAddress()));
  console.log("VITE_SOL_ADDRESS=" + (await sol.getAddress()));
  console.log("VITE_BADGE_NFT_ADDRESS=" + (await badgeNFT.getAddress()));
  console.log("VITE_SWAP_ROUTER_ADDRESS=" + routerAddr);
  console.log("VITE_AUCTION_ESCROW_ADDRESS=" + (await auctionEscrow.getAddress()));
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
