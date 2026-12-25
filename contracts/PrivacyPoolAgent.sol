// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

/// @notice Verifier interface a real Groth16 verifier (0xbow withdrawal
/// circuit) would implement. This repo ships only a mock for local tests;
/// the mock provides NO zero-knowledge soundness.
interface IWithdrawalVerifier {
    function verify(
        bytes calldata proof,
        uint256 nullifierHash,
        uint256 stateRoot,
        uint256 aspRoot,
        address recipient,
        uint256 amount,
        uint256 changeCommitment
    ) external view returns (bool);
}

/// @title PrivacyPoolAgent — local model of a Privacy Pools-style agent pool
/// @notice Deposit commitments + ASP association-set root + nullifier
/// spending + depositor ragequit. NOT the 0xbow production contracts;
/// production integration targets the live Privacy Pools v2 BNB Chain
/// deployment (Entrypoint 0xca1e072236D231130059eeA6Bfceb7F4e9a1F0C3).
contract PrivacyPoolAgent {
    IWithdrawalVerifier public immutable verifier;
    address public immutable aspOperator;
    uint256 public aspRoot;
    uint256 public stateRoot; // maintained by the agent indexer in this model
    uint256 public totalDeposited;
    uint256 public totalPaidOut;

    struct Deposit { address depositor; uint256 value; uint256 label; bool exists; }
    mapping(uint256 => Deposit) public deposits;       // commitment => deposit
    mapping(uint256 => bool) public spentNullifiers;   // nullifierHash => spent

    event Deposited(uint256 indexed commitment, uint256 indexed label, address depositor, uint256 value);
    event AspRootUpdated(uint256 aspRoot);
    event Withdrawn(uint256 indexed nullifierHash, address recipient, uint256 amount, uint256 changeCommitment);
    event Ragequit(uint256 indexed commitment, address depositor, uint256 value);

    error ZeroValue();
    error DuplicateCommitment();
    error UnknownCommitment();
    error NotAspOperator();
    error NotDepositor();
    error NullifierSpent();
    error BadProof();
    error AmountTooLarge();
    error TransferFailed();

    constructor(IWithdrawalVerifier _verifier, address _aspOperator) {
        verifier = _verifier;
        aspOperator = _aspOperator;
    }

    function deposit(uint256 commitment, uint256 label) external payable {
        if (msg.value == 0) revert ZeroValue();
        if (deposits[commitment].exists) revert DuplicateCommitment();
        deposits[commitment] = Deposit(msg.sender, msg.value, label, true);
        totalDeposited += msg.value;
        emit Deposited(commitment, label, msg.sender, msg.value);
    }

    /// @notice In production the ASP root is published by 0xbow's ASP via
    /// ASPRegistry; here a single operator models that publication step.
    function updateAspRoot(uint256 newRoot) external {
        if (msg.sender != aspOperator) revert NotAspOperator();
        aspRoot = newRoot;
        emit AspRootUpdated(newRoot);
    }

    function updateStateRoot(uint256 newRoot) external {
        if (msg.sender != aspOperator) revert NotAspOperator();
        stateRoot = newRoot;
    }

    function withdraw(
        bytes calldata proof,
        uint256 nullifierHash,
        address recipient,
        uint256 amount,
        uint256 changeCommitment,
        uint256 changeValue
    ) external {
        if (spentNullifiers[nullifierHash]) revert NullifierSpent();
        if (amount == 0 || amount + changeValue > totalDeposited - totalPaidOut) revert AmountTooLarge();
        bool ok = verifier.verify(proof, nullifierHash, stateRoot, aspRoot, recipient, amount, changeCommitment);
        if (!ok) revert BadProof();
        spentNullifiers[nullifierHash] = true;
        totalPaidOut += amount;
        if (changeCommitment != 0 && changeValue > 0) {
            if (deposits[changeCommitment].exists) revert DuplicateCommitment();
            // Change note inherits the spent note's label lineage off-chain;
            // on-chain it is a fresh commitment backed by the retained value.
            deposits[changeCommitment] = Deposit(recipient, changeValue, 0, true);
        }
        (bool sent, ) = recipient.call{value: amount}("");
        if (!sent) revert TransferFailed();
        emit Withdrawn(nullifierHash, recipient, amount, changeCommitment);
    }

    /// @notice Public depositor-only exit; needs no ASP approval, gives no privacy.
    function ragequit(uint256 commitment, uint256 nullifierHash) external {
        Deposit memory d = deposits[commitment];
        if (!d.exists) revert UnknownCommitment();
        if (msg.sender != d.depositor) revert NotDepositor();
        if (spentNullifiers[nullifierHash]) revert NullifierSpent();
        spentNullifiers[nullifierHash] = true;
        delete deposits[commitment];
        totalPaidOut += d.value;
        (bool sent, ) = msg.sender.call{value: d.value}("");
        if (!sent) revert TransferFailed();
        emit Ragequit(commitment, msg.sender, d.value);
    }

    /// @notice Live solvency: balance must cover un-paid liabilities.
    function solvent() external view returns (bool) {
        return address(this).balance >= totalDeposited - totalPaidOut;
    }
}

/// @notice LOCAL TEST MOCK ONLY. Accepts exactly one owner-set proof digest.
/// Provides no ZK soundness whatsoever — never deploy as a real verifier.
contract MockWithdrawalVerifier is IWithdrawalVerifier {
    bytes32 public acceptedDigest;
    address public immutable owner;
    constructor() { owner = msg.sender; }
    function setAccepted(bytes calldata proof, uint256 nullifierHash, address recipient, uint256 amount) external {
        require(msg.sender == owner, "not owner");
        acceptedDigest = keccak256(abi.encode(proof, nullifierHash, recipient, amount));
    }
    function verify(bytes calldata proof, uint256 nullifierHash, uint256, uint256, address recipient, uint256 amount, uint256)
        external view override returns (bool)
    {
        return acceptedDigest != bytes32(0) &&
            keccak256(abi.encode(proof, nullifierHash, recipient, amount)) == acceptedDigest;
    }
}
