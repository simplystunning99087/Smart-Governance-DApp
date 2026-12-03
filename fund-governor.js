const hre = require("hardhat");

async function main() {
  const [signer] = await hre.ethers.getSigners();
  console.log("Sender:", signer.address);

  const TOKEN_ADDRESS = "0x4dd2D968c62098BA506323254140f3BCf8B51Fa4";
  const GOVERNOR_ADDRESS = "0x5643F6b843A001e024844A27d6C4a7e23A698670";

  const token = await hre.ethers.getContractAt("MyToken", TOKEN_ADDRESS);

  // Check balances before
  const senderBal = await token.balanceOf(signer.address);
  const govBal = await token.balanceOf(GOVERNOR_ADDRESS);
  console.log("Sender GOV:", hre.ethers.formatEther(senderBal));
  console.log("Governor GOV before:", hre.ethers.formatEther(govBal));

  // Transfer 10000 GOV to Governor
  const amount = hre.ethers.parseEther("10000");
  const tx = await token.transfer(GOVERNOR_ADDRESS, amount);
  await tx.wait();

  // Verify
  const newGovBal = await token.balanceOf(GOVERNOR_ADDRESS);
  console.log("Governor GOV after:", hre.ethers.formatEther(newGovBal));
  console.log("✅ Done");
}

main().catch(console.error);