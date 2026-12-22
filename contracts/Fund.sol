// SPDX-License-Identifier: MIT
pragma solidity 0.8.26;
import "./Registry.sol";
import "./Reward.sol";
import "@openzeppelin/contracts/utils/Pausable.sol";
import "@openzeppelin/contracts/utils/ReentrancyGuard.sol";
import "@openzeppelin/contracts/utils/cryptography/EIP712.sol";
import "@openzeppelin/contracts/utils/cryptography/ECDSA.sol";

/// @notice Pull-based crowdfunding. IDs begin at one and all amounts are wei.
contract Fund is Pausable, ReentrancyGuard, EIP712 {
    struct Campaign {
        address payable creator;
        uint64 deadline;
        bool paid;
        uint128 goal;
        uint128 raised;
    }
    enum Phase { Active, Successful, Failed, Paid }
    IRegistry public immutable registry;
    IReward public immutable reward;
    uint256 public count;
    mapping(uint256 => Campaign) public campaigns;
    mapping(uint256 => mapping(address => uint256)) public credit;
    mapping(address => uint256) public nonces;
    bytes32 private constant CLAIM = keccak256("Claim(uint256 id,address user,uint256 nonce,uint256 until)");

    error Forbidden();
    error BadGoal();
    error BadTime();
    error Unknown();
    error BadAmount();
    error Closed();
    error WrongPhase();
    error Empty();
    error TransferFailed();
    error BadPage();
    error BadSignature();
    event Created(uint256 indexed id,address indexed creator,uint256 goal,uint256 deadline);
    event Funded(uint256 indexed id,address indexed user,uint256 amount);
    event PaidOut(uint256 indexed id,address indexed creator,uint256 amount);
    event Refunded(uint256 indexed id,address indexed user,uint256 amount);
    event Claimed(uint256 indexed id,address indexed user,uint256 amount);
    event Relayed(address indexed user,address indexed relayer,uint256 nonce);

    /// @notice Bind trusted components and the EIP-712 domain.
    constructor(IRegistry r,IReward t) EIP712("Fund","1") {
        registry=r;
        reward=t;
    }

    /// @notice Pause or resume financial operations as administrator.
    function stop(bool enabled) external {
        if (!registry.admin(msg.sender)) revert Forbidden();
        if (enabled) _pause();
        else _unpause();
    }

    /// @notice Open a campaign ending at an absolute Unix timestamp.
    function create(uint128 goal,uint64 deadline) external whenNotPaused returns(uint256 id) {
        if (!registry.author(msg.sender)) revert Forbidden();
        if (goal==0) revert BadGoal();
        if (deadline<=block.timestamp) revert BadTime();
        id=++count;
        campaigns[id]=Campaign(payable(msg.sender),deadline,false,goal,0);
        emit Created(id,msg.sender,goal,deadline);
    }

    /// @notice Return up to 20 records, starting from a zero-based offset.
    function page(uint256 offset,uint256 limit) external view returns(Campaign[] memory result) {
        if (limit==0 || limit>20) revert BadPage();
        uint256 size=offset>=count?0:count-offset;
        if (size>limit) size=limit;
        result=new Campaign[](size);
        for(uint256 i=0;i<size;i++) result[i]=campaigns[offset+i+1];
    }

    /// @notice Determine the phase using the time of the current block.
    function phase(uint256 id) public view returns(Phase) {
        Campaign storage c=campaigns[id];
        if (c.creator==address(0)) revert Unknown();
        if (block.timestamp<c.deadline) return Phase.Active;
        if (c.paid) return Phase.Paid;
        return c.raised>=c.goal?Phase.Successful:Phase.Failed;
    }

    /// @notice Add a positive ETH contribution strictly before the deadline.
    function contribute(uint256 id) external payable whenNotPaused {
        if (phase(id)!=Phase.Active) revert Closed();
        if (msg.value==0 || msg.value>type(uint128).max) revert BadAmount();
        Campaign storage c=campaigns[id];
        c.raised+=uint128(msg.value);
        credit[id][msg.sender]+=msg.value;
        emit Funded(id,msg.sender,msg.value);
    }

    /// @notice The original creator can withdraw the successful total once.
    function withdraw(uint256 id) external whenNotPaused nonReentrant {
        Campaign storage c=campaigns[id];
        if (msg.sender!=c.creator) revert Forbidden();
        if (phase(id)!=Phase.Successful) revert WrongPhase();
        c.paid=true;
        emit PaidOut(id,msg.sender,c.raised);
        _send(c.raised);
    }

    /// @notice Recover one's own deposit if the goal was missed.
    function refund(uint256 id) external whenNotPaused nonReentrant {
        if (phase(id)!=Phase.Failed) revert WrongPhase();
        uint256 amount=_take(id,msg.sender);
        emit Refunded(id,msg.sender,amount);
        _send(amount);
    }

    function _send(uint256 amount) private {
        (bool ok,)=payable(msg.sender).call{value:amount}("");
        if (!ok) revert TransferFailed();
    }

    function _take(uint256 id,address user) private returns(uint256 amount) {
        amount=credit[id][user];
        if (amount==0) revert Empty();
        delete credit[id][user];
    }

    /// @notice Mint one's reward after a successful close.
    function claim(uint256 id) external whenNotPaused { _claim(id,msg.sender); }

    /// @notice A relayer pays gas but cannot redirect the signed reward.
    function claimFor(uint256 id,address user,uint256 until,bytes calldata sig) external whenNotPaused {
        if (block.timestamp>until) revert BadTime();
        uint256 nonce=nonces[user]++;
        bytes32 data=keccak256(abi.encode(CLAIM,id,user,nonce,until));
        if (ECDSA.recover(_hashTypedDataV4(data),sig)!=user) revert BadSignature();
        emit Relayed(user,msg.sender,nonce);
        _claim(id,user);
    }

    function _claim(uint256 id,address user) private {
        Phase p=phase(id);
        if (p!=Phase.Successful && p!=Phase.Paid) revert WrongPhase();
        uint256 amount=_take(id,user);
        emit Claimed(id,user,amount);
        reward.mint(user,amount);
    }
}
