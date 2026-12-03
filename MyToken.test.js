const { expect } = require("chai");
const { ethers } = require("hardhat");

describe("MyToken", function () {
  let token;
  let owner, user1, user2;

  beforeEach(async function () {
    [owner, user1, user2] = await ethers.getSigners();

    const Token = await ethers.getContractFactory("MyToken");
    token = await Token.deploy(1000000); // 1 million supply
    await token.waitForDeployment();
  });

  it("Should set the correct name and symbol", async function () {
    expect(await token.name()).to.equal("Governance Token");
    expect(await token.symbol()).to.equal("GOV");
  });

  it("Should assign the total supply to the deployer", async function () {
    const ownerBalance = await token.balanceOf(owner.address);
    expect(await token.totalSupply()).to.equal(ownerBalance);
  });

  it("Should have 1,000,000 tokens in total supply", async function () {
    const supply = await token.totalSupply();
    expect(ethers.formatEther(supply)).to.equal("1000000.0");
  });

  it("Should transfer tokens between accounts", async function () {
    const amount = ethers.parseEther("1000");

    await token.transfer(user1.address, amount);
    expect(await token.balanceOf(user1.address)).to.equal(amount);

    await token.connect(user1).transfer(user2.address, amount);
    expect(await token.balanceOf(user2.address)).to.equal(amount);
    expect(await token.balanceOf(user1.address)).to.equal(0);
  });

  it("Should fail if sender has insufficient balance", async function () {
    const amount = ethers.parseEther("1000");
    await expect(
      token.connect(user1).transfer(user2.address, amount)
    ).to.be.reverted;
  });

  it("Should emit a Transfer event", async function () {
    const amount = ethers.parseEther("500");
    await expect(token.transfer(user1.address, amount))
      .to.emit(token, "Transfer")
      .withArgs(owner.address, user1.address, amount);
  });
});