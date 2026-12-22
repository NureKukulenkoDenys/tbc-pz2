// SPDX-License-Identifier: MIT
pragma solidity 0.8.26;
import "@openzeppelin/contracts/access/AccessControl.sol";

interface IRegistry {
    function author(address who) external view returns (bool);
    function admin(address who) external view returns (bool);
}

/// @notice Author permissions are independent of existing payment rights.
contract Registry is AccessControl, IRegistry {
    bytes32 public constant AUTHOR = keccak256("AUTHOR");

    /// @notice The deployer manages author permissions.
    constructor() { _grantRole(DEFAULT_ADMIN_ROLE, msg.sender); }

    /// @notice Check whether an address may open a campaign.
    function author(address who) external view returns (bool) { return hasRole(AUTHOR,who); }

    /// @notice Check emergency permissions.
    function admin(address who) external view returns (bool) { return hasRole(DEFAULT_ADMIN_ROLE,who); }
}
