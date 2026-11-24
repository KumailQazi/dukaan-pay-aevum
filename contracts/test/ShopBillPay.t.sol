// SPDX-License-Identifier: MIT
pragma solidity 0.8.24;

import {Test, console2} from "forge-std/Test.sol";
import {ShopBillPay} from "../src/ShopBillPay.sol";
import {MerchantRegistry} from "../src/MerchantRegistry.sol";
import {ERC20} from "@openzeppelin/contracts/token/ERC20/ERC20.sol";

contract MockUSD8 is ERC20 {
    constructor() ERC20("Test USD8", "tUSD8") {
        _mint(msg.sender, 1_000_000 * 10**6); // 1,000,000 tUSD8 with 6 decimals
    }

    function decimals() public pure override returns (uint8) {
        return 6;
    }

    function mint(address to, uint256 amount) external {
        _mint(to, amount);
    }
}

contract ShopBillPayTest is Test {
    ShopBillPay public payment;
    MerchantRegistry public registry;
    MockUSD8 public token;

    uint256 internal merchantPk = 0xA11CE;
    address internal merchant;

    uint256 internal customerPk = 0xB0B;
    address internal customer;

    uint256 internal attackerPk = 0xBAD;
    address internal attacker;

    function setUp() public {
        merchant = vm.addr(merchantPk);
        customer = vm.addr(customerPk);
        attacker = vm.addr(attackerPk);

        token = new MockUSD8();
        registry = new MerchantRegistry();
        payment = new ShopBillPay(address(token), address(registry));

        // Register merchant in registry
        vm.prank(merchant);
        registry.registerMerchant("Mary Chai Shop", "Lahore, PK", "Food & Beverage");

        // Mint tUSD8 to customer (100 tUSD8 = 100 * 10^6 units)
        token.mint(customer, 100 * 10**6);

        // Customer approves payment contract
        vm.prank(customer);
        token.approve(address(payment), type(uint256).max);
    }

    function _signBill(
        ShopBillPay.Bill memory bill,
        uint256 signerPk
    ) internal view returns (bytes memory) {
        bytes32 digest = payment.hashBill(bill);
        (uint8 v, bytes32 r, bytes32 s) = vm.sign(signerPk, digest);
        return abi.encodePacked(r, s, v);
    }

    function _createSampleBill(uint256 amount, uint256 nonce) internal view returns (ShopBillPay.Bill memory) {
        return ShopBillPay.Bill({
            merchant: merchant,
            amount: amount,
            billId: keccak256(abi.encodePacked("BILL-", nonce)),
            issuedAt: uint64(block.timestamp),
            deadline: uint64(block.timestamp + 1 hours),
            nonce: nonce,
            memo: "2 kg rice, 1 L oil"
        });
    }

    // ==========================================
    // INVARIANT 1: Happy Path Settlement
    // ==========================================
    function test_HappyPathPayment() public {
        uint256 amount = 12_500_000; // 12.50 tUSD8 (6 decimals)
        ShopBillPay.Bill memory bill = _createSampleBill(amount, 1);
        bytes memory sig = _signBill(bill, merchantPk);

        uint256 customerBalBefore = token.balanceOf(customer);
        uint256 merchantBalBefore = token.balanceOf(merchant);

        vm.prank(customer);
        payment.pay(bill, sig);

        // Assert exact 6-decimal token deltas
        assertEq(token.balanceOf(customer), customerBalBefore - amount, "Customer delta mismatch");
        assertEq(token.balanceOf(merchant), merchantBalBefore + amount, "Merchant delta mismatch");

        // Assert state recorded
        bytes32 intentHash = payment.hashBill(bill);
        assertTrue(payment.isIntentSettled(intentHash), "Intent must be settled");
        assertTrue(payment.isNonceUsed(merchant, 1), "Nonce must be recorded");
        assertEq(payment.billPayer(bill.billId), customer, "Payer must match");
    }

    // ==========================================
    // INVARIANT 2: Tamper Resistance (Amount altered)
    // ==========================================
    function test_RevertWhen_AmountTampered() public {
        uint256 realAmount = 12_500_000;
        ShopBillPay.Bill memory bill = _createSampleBill(realAmount, 2);
        bytes memory sig = _signBill(bill, merchantPk);

        // Attacker alters amount in payload to 1 tUSD8
        bill.amount = 1_000_000;

        vm.prank(customer);
        vm.expectRevert(ShopBillPay.BadSignature.selector);
        payment.pay(bill, sig);
    }

    // ==========================================
    // INVARIANT 3: Idempotency / Double Payment
    // ==========================================
    function test_RevertWhen_DoublePaymentAttempted() public {
        uint256 amount = 10_000_000; // 10 tUSD8
        ShopBillPay.Bill memory bill = _createSampleBill(amount, 3);
        bytes memory sig = _signBill(bill, merchantPk);

        // First payment succeeds
        vm.prank(customer);
        payment.pay(bill, sig);

        // Second payment attempt must revert with NonceUsed or BillAlreadyPaid
        vm.prank(customer);
        vm.expectRevert(abi.encodeWithSelector(ShopBillPay.NonceUsed.selector, merchant, 3));
        payment.pay(bill, sig);
    }

    // ==========================================
    // INVARIANT 4: Expiration Window
    // ==========================================
    function test_RevertWhen_BillExpired() public {
        uint256 amount = 5_000_000;
        ShopBillPay.Bill memory bill = _createSampleBill(amount, 4);
        bytes memory sig = _signBill(bill, merchantPk);

        // Fast-forward time past deadline
        vm.warp(block.timestamp + 2 hours);

        vm.prank(customer);
        vm.expectRevert(abi.encodeWithSelector(ShopBillPay.BillExpired.selector, bill.deadline, block.timestamp));
        payment.pay(bill, sig);
    }

    // ==========================================
    // INVARIANT 5: Unknown / Unregistered Merchant
    // ==========================================
    function test_RevertWhen_MerchantUnregistered() public {
        // Attacker creates a bill for unregistered address
        ShopBillPay.Bill memory bill = ShopBillPay.Bill({
            merchant: attacker,
            amount: 5_000_000,
            billId: keccak256("ATTACK"),
            issuedAt: uint64(block.timestamp),
            deadline: uint64(block.timestamp + 1 hours),
            nonce: 1,
            memo: "Fake shop"
        });
        bytes memory sig = _signBill(bill, attackerPk);

        vm.prank(customer);
        vm.expectRevert(abi.encodeWithSelector(ShopBillPay.UnknownMerchant.selector, attacker));
        payment.pay(bill, sig);
    }

    // ==========================================
    // INVARIANT 6: Zero Amount Rejection
    // ==========================================
    function test_RevertWhen_ZeroAmount() public {
        ShopBillPay.Bill memory bill = _createSampleBill(0, 5);
        bytes memory sig = _signBill(bill, merchantPk);

        vm.prank(customer);
        vm.expectRevert(ShopBillPay.ZeroAmount.selector);
        payment.pay(bill, sig);
    }
}
