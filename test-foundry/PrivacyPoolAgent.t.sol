// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {PrivacyPoolAgent, MockWithdrawalVerifier} from "../contracts/PrivacyPoolAgent.sol";

interface Vm {
    function prank(address) external;
    function deal(address, uint256) external;
    function expectRevert() external;
}

/// @notice Dependency-free Foundry tests (no forge-std needed).
contract PrivacyPoolAgentTest {
    Vm constant vm = Vm(0x7109709ECfa91a80626fF3989D68f67F5b1DD12D);
    address constant ASP = address(0xA11CE);
    address constant DEP = address(0xD311);
    address constant REC = address(0xB0B);

    MockWithdrawalVerifier verifier;
    PrivacyPoolAgent pool;

    function setUp() public {
        verifier = new MockWithdrawalVerifier();
        pool = new PrivacyPoolAgent(verifier, ASP);
        vm.deal(DEP, 10 ether);
        vm.deal(REC, 0);
    }

    function _assert(bool cond, string memory msg_) internal pure {
        require(cond, msg_);
    }

    function testDepositAndRagequit() public {
        vm.prank(DEP);
        pool.deposit{value: 1 ether}(12345, 678);
        _assert(pool.solvent(), "solvent after deposit");
        vm.prank(REC);
        vm.expectRevert();
        pool.ragequit(12345, 999); // not depositor
        vm.prank(DEP);
        pool.ragequit(12345, 999);
        _assert(DEP.balance == 10 ether, "depositor made whole");
        _assert(pool.totalPaidOut() == 1 ether, "paid out tracked");
        _assert(pool.solvent(), "solvent after ragequit");
    }

    function testWithdrawWithMockProofAndDoubleSpendBlocked() public {
        vm.prank(DEP);
        pool.deposit{value: 2 ether}(111, 222);
        vm.prank(ASP);
        pool.updateAspRoot(424242);
        bytes memory proof = hex"deadbeef";
        // Wrong proof first: rejected.
        vm.expectRevert();
        pool.withdraw(proof, 777, REC, 0.5 ether, 333, 1.5 ether);
        verifier.setAccepted(proof, 777, REC, 0.5 ether);
        pool.withdraw(proof, 777, REC, 0.5 ether, 333, 1.5 ether);
        _assert(REC.balance == 0.5 ether, "recipient paid");
        _assert(pool.solvent(), "solvent after withdraw");
        // Same nullifier again: blocked even with the accepted proof.
        vm.expectRevert();
        pool.withdraw(proof, 777, REC, 0.5 ether, 444, 1 ether);
    }

    function testAspRootOperatorOnlyAndDuplicateCommitment() public {
        vm.prank(DEP);
        vm.expectRevert();
        pool.updateAspRoot(1);
        vm.prank(DEP);
        pool.deposit{value: 1 ether}(555, 666);
        vm.prank(DEP);
        vm.expectRevert();
        pool.deposit{value: 1 ether}(555, 666);
    }
}
