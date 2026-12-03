// SPDX-License-Identifier: MIT
pragma solidity ^0.8.9;

import "@openzeppelin/contracts/token/ERC20/IERC20.sol";

contract MyGovernor {
    IERC20 public token;
    uint256 public timelockDuration; // in blocks

    struct Proposal {
        string description;
        uint256 forVotes;
        uint256 againstVotes;
        uint256 deadline;        // voting ends at this block
        uint256 executionTime;   // when proposal can be executed (0 until queued)
        bool queued;
        bool executed;
        address target;          // contract/address to call
        uint256 value;           // ETH to send
        bytes callData;          // function calldata
        mapping(address => bool) hasVoted;
    }

    Proposal[] public proposals;

    event ProposalCreated(uint256 indexed id, string description, uint256 deadline);
    event VoteCast(uint256 indexed id, address indexed voter, bool support, uint256 weight);
    event ProposalQueued(uint256 indexed id, uint256 executionTime);
    event ProposalExecuted(uint256 indexed id);

    constructor(address _tokenAddress, uint256 _timelockDuration) {
        token = IERC20(_tokenAddress);
        timelockDuration = _timelockDuration;
    }

    // Create proposal with an action to execute
    function createProposal(
        string memory description,
        uint256 durationInBlocks,
        address target,
        uint256 value,
        bytes memory callData
    ) external {
        Proposal storage p = proposals.push();
        p.description = description;
        p.deadline = block.number + durationInBlocks;
        p.target = target;
        p.value = value;
        p.callData = callData;

        emit ProposalCreated(proposals.length - 1, description, p.deadline);
    }

    // Vote For or Against
    function vote(uint256 proposalId, bool support) external {
        Proposal storage p = proposals[proposalId];
        require(block.number < p.deadline, "Voting period ended");
        require(!p.hasVoted[msg.sender], "Already voted");

        uint256 weight = token.balanceOf(msg.sender);
        require(weight > 0, "No voting power");

        p.hasVoted[msg.sender] = true;
        if (support) {
            p.forVotes += weight;
        } else {
            p.againstVotes += weight;
        }

        emit VoteCast(proposalId, msg.sender, support, weight);
    }

    // Queue a passed proposal — starts timelock countdown
    function queueProposal(uint256 proposalId) external {
        Proposal storage p = proposals[proposalId];
        require(block.number >= p.deadline, "Voting still active");
        require(p.forVotes > p.againstVotes, "Proposal did not pass");
        require(!p.queued, "Already queued");

        p.queued = true;
        p.executionTime = block.number + timelockDuration;

        emit ProposalQueued(proposalId, p.executionTime);
    }

    // Execute after timelock expires
    function executeProposal(uint256 proposalId) external payable {
        Proposal storage p = proposals[proposalId];
        require(p.queued, "Not queued");
        require(!p.executed, "Already executed");
        require(block.number >= p.executionTime, "Timelock not expired");

        p.executed = true;

        (bool success, ) = p.target.call{value: p.value}(p.callData);
        require(success, "Execution failed");

        emit ProposalExecuted(proposalId);
    }

    function getProposalCount() external view returns (uint256) {
        return proposals.length;
    }

    // Allow the governor to receive ETH (treasury)
    receive() external payable {}
}