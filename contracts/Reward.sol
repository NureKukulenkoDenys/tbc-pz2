// SPDX-License-Identifier: MIT
pragma solidity 0.8.26;
import "@openzeppelin/contracts/token/ERC20/ERC20.sol";
import "@openzeppelin/contracts/access/Ownable.sol";

interface IReward {
    function mint(address to, uint256 value) external;
}

/// @notice One RWD for each ETH in a successful campaign.
contract Reward is ERC20, Ownable, IReward {
    /// @notice Transfer ownership to Fund immediately after deployment.
    constructor() ERC20("Support Reward","RWD") Ownable(msg.sender) {}

    /// @notice Issue rewards only on instruction from the owner.
    function mint(address to, uint256 value) external onlyOwner { _mint(to,value); }
}
