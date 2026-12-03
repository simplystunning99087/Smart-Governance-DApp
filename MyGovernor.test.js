const { expect } = require("chai");
const { ethers } = require("hardhat");

describe("MyGovernor", function () {
  let token, governor;
  let owner, user1, user2;
  const TIMELOCK = 20;

  beforeEach(async function () {
    [owner, user1, user2] = await ethers.getSigners();

    const Token = await ethers.getContractFactory("MyToken");
    token = await Token.deploy(1000000);
    await token.waitForDeployment();

    const Governor = await ethers.getContractFactory("MyGovernor");
    governor = await Governor.deploy(await token.getAddress(), TIMELOCK);
    await governor.waitForDeployment();

    // Fund governor with 10 ETH (treasury)
    await owner.sendTransaction({
      to: await governor.getAddress(),
      value: ethers.parseEther("10"),
    });

    // Give users tokens
    await token.transfer(user1.address, ethers.parseEther("1000"));
    await token.transfer(user2.address, ethers.parseEther("500"));
  });

  // Helper: create a simple proposal (send 1 ETH to user2)
  async function createSimpleProposal(desc = "Send 1 ETH to user2", duration = 100) {
    const target = user2.address;
    const value = ethers.parseEther("1");
    const callData = "0x";
    return governor.createProposal(desc, duration, target, value, callData);
  }

  describe("Proposal Creation", function () {
    it("Should start with 0 proposals", async function () {
      expect(await governor.getProposalCount()).to.equal(0);
    });

    it("Should create a proposal and increment count", async function () {
      await createSimpleProposal();
      expect(await governor.getProposalCount()).to.equal(1);
    });

    it("Should store the correct description and target", async function () {
      await createSimpleProposal("Fund the community", 100);
      const p = await governor.proposals(0);
      expect(p[0]).to.equal("Fund the community");
      expect(p[7]).to.equal(user2.address); // target
    });

    it("Should set the correct deadline", async function () {
      const duration = 100;
      const tx = await createSimpleProposal("Test", duration);
      const receipt = await tx.wait();
      const block = await ethers.provider.getBlock(receipt.blockNumber);

      const p = await governor.proposals(0);
      expect(p[3]).to.equal(block.number + duration);
    });

    it("Should emit ProposalCreated event", async function () {
      await expect(createSimpleProposal("Test event", 100))
        .to.emit(governor, "ProposalCreated");
    });
  });

  describe("Voting", function () {
    beforeEach(async function () {
      await createSimpleProposal();
    });

    it("Should allow a token holder to vote For", async function () {
      await governor.connect(user1).vote(0, true);
      const p = await governor.proposals(0);
      expect(p[1]).to.equal(ethers.parseEther("1000"));
    });

    it("Should allow a token holder to vote Against", async function () {
      await governor.connect(user1).vote(0, false);
      const p = await governor.proposals(0);
      expect(p[2]).to.equal(ethers.parseEther("1000"));
    });

    it("Should weight votes by token balance", async function () {
      await governor.connect(user1).vote(0, true);
      await governor.connect(user2).vote(0, true);
      const p = await governor.proposals(0);
      expect(p[1]).to.equal(ethers.parseEther("1500"));
    });

    it("Should prevent double voting", async function () {
      await governor.connect(user1).vote(0, true);
      await expect(governor.connect(user1).vote(0, false))
        .to.be.revertedWith("Already voted");
    });

    it("Should reject votes with no tokens", async function () {
      const [, , , noTokens] = await ethers.getSigners();
      await expect(governor.connect(noTokens).vote(0, true))
        .to.be.revertedWith("No voting power");
    });

    it("Should reject votes after deadline", async function () {
      await ethers.provider.send("hardhat_mine", ["0x65"]);
      await expect(governor.connect(user1).vote(0, true))
        .to.be.revertedWith("Voting period ended");
    });

    it("Should emit VoteCast event", async function () {
      await expect(governor.connect(user1).vote(0, true))
        .to.emit(governor, "VoteCast");
    });
  });

  describe("Queue & Execute (Timelock)", function () {
    beforeEach(async function () {
      await createSimpleProposal("Send 1 ETH to user2", 100);
      // user1 votes FOR with 1000 tokens
      await governor.connect(user1).vote(0, true);
      // move past deadline
      await ethers.provider.send("hardhat_mine", ["0x65"]); // 101 blocks
    });

    it("Should queue a passed proposal", async function () {
      await governor.queueProposal(0);
      const p = await governor.proposals(0);
      expect(p[5]).to.equal(true); // queued
    });

    it("Should set executionTime = current block + timelock", async function () {
      const tx = await governor.queueProposal(0);
      const receipt = await tx.wait();
      const block = await ethers.provider.getBlock(receipt.blockNumber);
      const p = await governor.proposals(0);
      expect(p[4]).to.equal(block.number + TIMELOCK);
    });

    it("Should reject queue before deadline", async function () {
      // Create a new proposal with long duration
      await createSimpleProposal("Long proposal", 500);
      await expect(governor.queueProposal(1))
        .to.be.revertedWith("Voting still active");
    });

    it("Should reject queue if proposal failed", async function () {
      // user1 votes AGAINST on proposal 0
      // (proposal 0 was created in beforeEach — but we already voted FOR,
      // so create a new one for this test)
      await createSimpleProposal("Failing proposal", 100);
      await governor.connect(user1).vote(1, false);
      await ethers.provider.send("hardhat_mine", ["0x65"]);
      await expect(governor.queueProposal(1))
        .to.be.revertedWith("Proposal did not pass");
    });

    it("Should reject execute before timelock expires", async function () {
      await governor.queueProposal(0);
      await expect(governor.executeProposal(0))
        .to.be.revertedWith("Timelock not expired");
    });

    it("Should execute after timelock and transfer ETH", async function () {
      await governor.queueProposal(0);

      const beforeBalance = await ethers.provider.getBalance(user2.address);

      // Fast-forward past timelock
      await ethers.provider.send("hardhat_mine", ["0x15"]); // 21 blocks

      await governor.executeProposal(0);

      const afterBalance = await ethers.provider.getBalance(user2.address);
      expect(afterBalance - beforeBalance).to.equal(ethers.parseEther("1"));

      const p = await governor.proposals(0);
      expect(p[6]).to.equal(true); // executed
    });

    it("Should prevent double execution", async function () {
      await governor.queueProposal(0);
      await ethers.provider.send("hardhat_mine", ["0x15"]);
      await governor.executeProposal(0);
      await expect(governor.executeProposal(0))
        .to.be.revertedWith("Already executed");
    });

    it("Should emit ProposalQueued and ProposalExecuted events", async function () {
      await expect(governor.queueProposal(0))
        .to.emit(governor, "ProposalQueued");

      await ethers.provider.send("hardhat_mine", ["0x15"]);

      await expect(governor.executeProposal(0))
        .to.emit(governor, "ProposalExecuted");
    });
  });
});