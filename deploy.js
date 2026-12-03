const hre = require("hardhat");

async function main() {
  const [deployer] = await hre.ethers.getSigners();
  console.log("Deploying with:", deployer.address);

  const balance = await hre.ethers.provider.getBalance(deployer.address);
  console.log("Balance:", hre.ethers.formatEther(balance), "ETH");

  // Timelock: 100 blocks (~20 min on Sepolia)
  const timelockDuration = 5;

  // 1. Deploy Token
  const Token = await hre.ethers.getContractFactory("MyToken");
  const token = await Token.deploy(1000000);
  await token.waitForDeployment();
  const tokenAddress = await token.getAddress();
  console.log("MyToken:", tokenAddress);

  // 2. Deploy Governor
  const Governor = await hre.ethers.getContractFactory("MyGovernor");
  const governor = await Governor.deploy(tokenAddress, timelockDuration);
  await governor.waitForDeployment();
  const governorAddress = await governor.getAddress();
  console.log("MyGovernor:", governorAddress);
  console.log("Timelock:", timelockDuration, "blocks");

  // 3. Fund governor with 0.02 ETH (treasury)
  const fundTx = await deployer.sendTransaction({
    to: governorAddress,
    value: hre.ethers.parseEther("0.02"),
  });
  await fundTx.wait();
  console.log("Governor funded with 0.02 ETH");

  // 4. Send 1000 GOV to your MetaMask
  const userAddress = "0x59C2AbfC169aeB25D14613f44eDcDd7635584846";
  const transferTx = await token.transfer(userAddress, hre.ethers.parseEther("1000"));
  await transferTx.wait();
  console.log("Sent 1000 GOV to", userAddress);

  console.log("\n=== SAVE THESE ADDRESSES ===");
  console.log("TOKEN_ADDRESS =", tokenAddress);
  console.log("GOVERNOR_ADDRESS =", governorAddress);
}

main().catch(console.error);