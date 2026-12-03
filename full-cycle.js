const hre = require("hardhat");

async function main() {
  const [signer] = await hre.ethers.getSigners();
  console.log("Account:", signer.address);
  const bal = await hre.ethers.provider.getBalance(signer.address);
  console.log("Balance:", hre.ethers.formatEther(bal), "ETH\n");

  const TOKEN_ADDRESS = "0x4dd2D968c62098BA506323254140f3BCf8B51Fa4";
  const GOVERNOR_ADDRESS = "0x5643F6b843A001e024844A27d6C4a7e23A698670";

  const governor = await hre.ethers.getContractAt("MyGovernor", GOVERNOR_ADDRESS);

  // 1. Create proposal (value = 0.005 ETH — small enough for Governor)
  console.log("[1] Creating proposal...");
  const tx1 = await governor.createProposal(
    "Cycle test 0.005",
    5,                             // 5-block voting
    signer.address,                // target: self
    hre.ethers.parseEther("0.005"),
    "0x"
  );
  await tx1.wait();
  const id = (await governor.getProposalCount()) - 1n;
  console.log("    Proposal ID:", id.toString());

  // 2. Vote FOR
  console.log("[2] Voting FOR...");
  const tx2 = await governor.vote(id, true);
  await tx2.wait();

  // 3. Wait for voting deadline
  console.log("[3] Waiting voting period...");
  let p = await governor.proposals(id);
  while ((await hre.ethers.provider.getBlockNumber()) < Number(p[3])) {
    await new Promise(r => setTimeout(r, 6000));
    process.stdout.write(".");
  }
  console.log(" done");

  // 4. Queue
  console.log("[4] Queueing...");
  const tx3 = await governor.queueProposal(id);
  await tx3.wait();

  // 5. Wait for timelock
  console.log("[5] Waiting timelock...");
  p = await governor.proposals(id);
  while ((await hre.ethers.provider.getBlockNumber()) < Number(p[4])) {
    await new Promise(r => setTimeout(r, 6000));
    process.stdout.write(".");
  }
  console.log(" done");

  // 6. Execute
  console.log("[6] Executing...");
  const tx4 = await governor.executeProposal(id);
  await tx4.wait();

  const final = await governor.proposals(id);
  console.log("\nExecuted:", final[6]);
  const newBal = await hre.ethers.provider.getBalance(signer.address);
  console.log("New balance:", hre.ethers.formatEther(newBal), "ETH");
  console.log("\n✅ Full cycle complete!");
}

main().catch(console.error);