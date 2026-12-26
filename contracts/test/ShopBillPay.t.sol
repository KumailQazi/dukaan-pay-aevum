// SPDX-License-Identifier: MIT
pragma solidity 0.8.24;

import {Test, console2} from "forge-std/Test.sol";
import {StdInvariant} from "forge-std/StdInvariant.sol";
import {ShopBillPay} from "../src/ShopBillPay.sol";
import {MerchantRegistry} from "../src/MerchantRegistry.sol";
import {ERC20} from "@openzeppelin/contracts/token/ERC20/ERC20.sol";
import {ERC20Permit} from "@openzeppelin/contracts/token/ERC20/extensions/ERC20Permit.sol";
import {Ownable} from "@openzeppelin/contracts/access/Ownable.sol";

contract MockUSD8 is ERC20, ERC20Permit {
    constructor() ERC20("Test USD8", "tUSD8") ERC20Permit("tUSD8") {
        _mint(msg.sender, 1_000_000 * 10**6); // 1,000,000 tUSD8 with 6 decimals
    }

    function decimals() public pure override returns (uint8) {
        return 6;
    }

    function mint(address to, uint256 amount) external {
        _mint(to, amount);
    }
}

/// @dev Token that burns a 1% fee on every transfer, used to prove FeeOnTransferToken rejection.
contract MockFeeOnTransferUSD8 is MockUSD8 {
    function _update(address from, address to, uint256 value) internal override {
        if (from != address(0) && to != address(0) && value > 100) {
            uint256 fee = value / 100;
            super._update(from, to, value - fee);
            super._update(from, address(0), fee);
        } else {
            super._update(from, to, value);
        }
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

    uint256 internal customer2Pk = 0xC0C;
    address internal customer2;

    uint256 internal attackerPk = 0xBAD;
    address internal attacker;

    bytes32 internal constant PERMIT_TYPEHASH =
        keccak256("Permit(address owner,address spender,uint256 value,uint256 nonce,uint256 deadline)");

    function setUp() public {
        merchant = vm.addr(merchantPk);
        customer = vm.addr(customerPk);
        customer2 = vm.addr(customer2Pk);
        attacker = vm.addr(attackerPk);

        token = new MockUSD8();
        registry = new MerchantRegistry();
        payment = new ShopBillPay(address(token), address(registry));

        // Register merchant in registry
        vm.prank(merchant);
        registry.registerMerchant("Mary Chai Shop", "Lahore, PK", "Food & Beverage");

        // Mint tUSD8 to customers (100 tUSD8 = 100 * 10^6 units)
        token.mint(customer, 100 * 10**6);
        token.mint(customer2, 100 * 10**6);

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

    function _signPermit(
        uint256 ownerPk,
        address owner,
        address spender,
        uint256 value,
        uint256 deadline
    ) internal view returns (uint8 v, bytes32 r, bytes32 s) {
        bytes32 structHash = keccak256(
            abi.encode(PERMIT_TYPEHASH, owner, spender, value, token.nonces(owner), deadline)
        );
        bytes32 digest = keccak256(
            abi.encodePacked("\x19\x01", token.DOMAIN_SEPARATOR(), structHash)
        );
        return vm.sign(ownerPk, digest);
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

        // Contract never custodies funds
        assertEq(token.balanceOf(address(payment)), 0, "Payment contract must hold zero");

        // Assert state recorded
        bytes32 intentHash = payment.hashBill(bill);
        assertTrue(payment.isIntentSettled(intentHash), "Intent must be settled");
        assertTrue(payment.isNonceUsed(merchant, 1), "Nonce must be recorded");
        assertEq(payment.billPayer(bill.billId), customer, "Payer must match");
        assertEq(payment.billPaidAt(bill.billId), block.timestamp, "PaidAt must match");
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

    // ==========================================
    // P0.2: billId uniqueness across nonces
    // ==========================================
    function test_RevertWhen_BillIdReusedWithNewNonce() public {
        uint256 amount = 7_000_000;
        ShopBillPay.Bill memory bill = _createSampleBill(amount, 10);
        bytes memory sig = _signBill(bill, merchantPk);

        vm.prank(customer);
        payment.pay(bill, sig);

        address firstPayer = payment.billPayer(bill.billId);
        uint256 firstPaidAt = payment.billPaidAt(bill.billId);

        // Same billId, brand-new nonce and signed payload from the merchant.
        ShopBillPay.Bill memory colliding = bill;
        colliding.nonce = 11;
        bytes memory sig2 = _signBill(colliding, merchantPk);

        vm.prank(customer2);
        vm.expectRevert(abi.encodeWithSelector(ShopBillPay.BillIdAlreadyUsed.selector, bill.billId));
        payment.pay(colliding, sig2);

        // Historical records remain immutable.
        assertEq(payment.billPayer(bill.billId), firstPayer, "billPayer must stay immutable");
        assertEq(payment.billPaidAt(bill.billId), firstPaidAt, "billPaidAt must stay immutable");
        assertEq(token.balanceOf(merchant), amount, "Only first payment may settle");
    }

    // ==========================================
    // P2.6: Fee-on-transfer token rejection
    // ==========================================
    function test_RevertWhen_FeeOnTransferToken() public {
        MockFeeOnTransferUSD8 feeToken = new MockFeeOnTransferUSD8();
        ShopBillPay feePayment = new ShopBillPay(address(feeToken), address(registry));

        feeToken.mint(customer, 100 * 10**6);
        vm.prank(customer);
        feeToken.approve(address(feePayment), type(uint256).max);

        ShopBillPay.Bill memory bill = ShopBillPay.Bill({
            merchant: merchant,
            amount: 5_000_000,
            billId: keccak256("FEE-BILL"),
            issuedAt: uint64(block.timestamp),
            deadline: uint64(block.timestamp + 1 hours),
            nonce: 77,
            memo: "Fee token test"
        });
        bytes32 digest = feePayment.hashBill(bill);
        (uint8 v, bytes32 r, bytes32 s) = vm.sign(merchantPk, digest);
        bytes memory sig = abi.encodePacked(r, s, v);

        vm.prank(customer);
        vm.expectRevert(ShopBillPay.FeeOnTransferToken.selector);
        feePayment.pay(bill, sig);
    }

    // ==========================================
    // P1.5: 1-signature EIP-2612 permit checkout
    // ==========================================
    function test_PayWithPermit_HappyPath() public {
        uint256 amount = 2_000_000; // $2.00
        ShopBillPay.Bill memory bill = ShopBillPay.Bill({
            merchant: merchant,
            amount: amount,
            billId: keccak256("PERMIT-BILL-1"),
            issuedAt: uint64(block.timestamp),
            deadline: uint64(block.timestamp + 1 hours),
            nonce: 201,
            memo: "2 kg rice"
        });
        bytes memory sig = _signBill(bill, merchantPk);

        // Customer2 has never approved the payment contract.
        assertEq(token.allowance(customer2, address(payment)), 0, "No prior allowance expected");

        uint256 permitDeadline = block.timestamp + 30 minutes;
        (uint8 v, bytes32 r, bytes32 s) = _signPermit(
            customer2Pk, customer2, address(payment), amount, permitDeadline
        );

        uint256 merchantBefore = token.balanceOf(merchant);

        vm.prank(customer2);
        payment.payWithPermit(bill, sig, permitDeadline, v, r, s);

        assertEq(token.balanceOf(customer2), 98 * 10**6, "Customer2 debited exactly once");
        assertEq(token.balanceOf(merchant), merchantBefore + amount, "Merchant credited exactly");
        assertEq(token.balanceOf(address(payment)), 0, "No custody");
        assertEq(payment.billPayer(bill.billId), customer2, "Payer recorded");
        assertEq(token.allowance(customer2, address(payment)), 0, "Permit allowance fully spent");
    }

    function test_PayWithPermit_SucceedsAfterPermitFrontRun() public {
        uint256 amount = 3_000_000;
        ShopBillPay.Bill memory bill = ShopBillPay.Bill({
            merchant: merchant,
            amount: amount,
            billId: keccak256("PERMIT-BILL-FRONT"),
            issuedAt: uint64(block.timestamp),
            deadline: uint64(block.timestamp + 1 hours),
            nonce: 202,
            memo: "Front-run test"
        });
        bytes memory sig = _signBill(bill, merchantPk);

        uint256 permitDeadline = block.timestamp + 30 minutes;
        (uint8 v, bytes32 r, bytes32 s) = _signPermit(
            customer2Pk, customer2, address(payment), amount, permitDeadline
        );

        // Attacker relays the permit signature directly to the token first.
        vm.prank(attacker);
        token.permit(customer2, address(payment), amount, permitDeadline, v, r, s);

        uint256 merchantBefore = token.balanceOf(merchant);

        // Customer's payWithPermit still settles: allowance is already in place.
        vm.prank(customer2);
        payment.payWithPermit(bill, sig, permitDeadline, v, r, s);

        assertEq(token.balanceOf(merchant), merchantBefore + amount, "Merchant credited");
        assertEq(token.balanceOf(customer2), 97 * 10**6, "Customer charged exactly once");
        assertEq(payment.billPayer(bill.billId), customer2, "Payer recorded");
    }

    function test_RevertWhen_PermitInvalidOrExpired() public {
        uint256 amount = 4_000_000;
        ShopBillPay.Bill memory bill = ShopBillPay.Bill({
            merchant: merchant,
            amount: amount,
            billId: keccak256("PERMIT-BILL-BAD"),
            issuedAt: uint64(block.timestamp),
            deadline: uint64(block.timestamp + 1 hours),
            nonce: 203,
            memo: "Bad permit"
        });
        bytes memory sig = _signBill(bill, merchantPk);

        // Expired permit deadline
        uint256 expiredDeadline = block.timestamp - 1;
        (uint8 v, bytes32 r, bytes32 s) = _signPermit(
            customer2Pk, customer2, address(payment), amount, expiredDeadline
        );

        vm.prank(customer2);
        vm.expectRevert(ShopBillPay.PermitFailed.selector);
        payment.payWithPermit(bill, sig, expiredDeadline, v, r, s);

        // Valid deadline but permit signed by the wrong key
        uint256 goodDeadline = block.timestamp + 30 minutes;
        (uint8 v2, bytes32 r2, bytes32 s2) = _signPermit(
            attackerPk, customer2, address(payment), amount, goodDeadline
        );

        vm.prank(customer2);
        vm.expectRevert(ShopBillPay.PermitFailed.selector);
        payment.payWithPermit(bill, sig, goodDeadline, v2, r2, s2);

        // Nothing settled
        assertFalse(payment.isIntentSettled(payment.hashBill(bill)));
        assertEq(payment.billPayer(bill.billId), address(0));
    }

    // ==========================================
    // P0.3: Registered vs Verified merchants
    // ==========================================
    function test_MerchantRegistry_VerifiedVsRegisteredAndResetOnRename() public {
        // Self-registered: registered but not verified.
        assertTrue(registry.isRegistered(merchant));
        assertFalse(registry.isVerified(merchant));

        // Admin registration marks the shop verified.
        address adminShop = makeAddr("AdminShop");
        registry.registerMerchantByAdmin(adminShop, "Mary's Chai & Groceries", "Anarkali, Lahore", "Retail & Cafe");
        assertTrue(registry.isRegistered(adminShop));
        assertTrue(registry.isVerified(adminShop));

        // Owner can toggle verification for an existing self-registered merchant.
        registry.verifyMerchant(merchant, true);
        assertTrue(registry.isVerified(merchant));

        // Self-edit resets verification to prevent bait-and-switch of a vetted name.
        vm.prank(merchant);
        vm.expectEmit(true, false, false, true, address(registry));
        emit MerchantRegistry.MerchantUpdated(merchant, "Mary Chai Shop", "Lahore, PK", "Food & Beverage");
        vm.expectEmit(true, false, false, true, address(registry));
        emit MerchantRegistry.MerchantVerified(merchant, false);
        registry.registerMerchant("Mary Chai Shop", "Lahore, PK", "Food & Beverage");
        assertTrue(registry.isRegistered(merchant));
        assertFalse(registry.isVerified(merchant));

        // Non-owner cannot verify.
        vm.prank(attacker);
        vm.expectRevert(abi.encodeWithSelector(Ownable.OwnableUnauthorizedAccount.selector, attacker));
        registry.verifyMerchant(attacker, true);

        // Unregistered merchant cannot be verified (registerMerchantByAdmin handles new ones).
        vm.expectRevert(MerchantRegistry.MerchantNotRegistered.selector);
        registry.verifyMerchant(attacker, true);
    }

    // ==========================================
    // P2.6: Fuzz test
    // ==========================================
    function testFuzz_PayValidAmounts(uint96 rawAmount, uint64 rawNonce) public {
        uint256 amount = bound(uint256(rawAmount), 1, 100 * 10**6);
        uint256 nonce = uint256(rawNonce);
        bytes32 billId = keccak256(abi.encode(amount, rawNonce));

        ShopBillPay.Bill memory bill = ShopBillPay.Bill({
            merchant: merchant,
            amount: amount,
            billId: billId,
            issuedAt: uint64(block.timestamp),
            deadline: uint64(block.timestamp + 1 hours),
            nonce: nonce,
            memo: "fuzz"
        });
        bytes memory sig = _signBill(bill, merchantPk);

        uint256 customerBefore = token.balanceOf(customer);
        uint256 merchantBefore = token.balanceOf(merchant);

        vm.prank(customer);
        payment.pay(bill, sig);

        assertEq(customerBefore - token.balanceOf(customer), amount, "exact customer delta");
        assertEq(token.balanceOf(merchant) - merchantBefore, amount, "exact merchant delta");
        assertEq(token.balanceOf(address(payment)), 0, "zero custody");
        assertEq(payment.billPayer(billId), customer, "payer recorded");
        assertEq(payment.billPaidAt(billId), block.timestamp, "paidAt recorded");

        // A new signed bill reusing the same billId under a fresh nonce must fail.
        ShopBillPay.Bill memory reuse = bill;
        reuse.nonce = nonce + 1;
        bytes memory sig2 = _signBill(reuse, merchantPk);
        vm.prank(customer2);
        vm.expectRevert(abi.encodeWithSelector(ShopBillPay.BillIdAlreadyUsed.selector, billId));
        payment.pay(reuse, sig2);

        assertEq(payment.billPaidAt(billId), block.timestamp, "paidAt immutable");
        assertEq(payment.billPayer(billId), customer, "payer immutable");
    }
}

// ==========================================
// P2.6: Invariant test — zero custody & balance conservation
// ==========================================
contract ShopBillPayHandler is Test {
    ShopBillPay public immutable payment;
    MockUSD8 public immutable token;
    address public immutable merchant;
    uint256 public immutable merchantPk;
    uint256 public immutable customerPk;
    address public immutable customer;

    uint256 public totalPaid;
    uint256 public settleCount;
    uint256 public nonceCounter;

    bytes32 internal constant PERMIT_TYPEHASH =
        keccak256("Permit(address owner,address spender,uint256 value,uint256 nonce,uint256 deadline)");

    constructor(
        ShopBillPay _payment,
        MockUSD8 _token,
        address _merchant,
        uint256 _merchantPk,
        uint256 _customerPk,
        address _customer
    ) {
        payment = _payment;
        token = _token;
        merchant = _merchant;
        merchantPk = _merchantPk;
        customerPk = _customerPk;
        customer = _customer;
    }

    function settle(uint96 rawAmount, bool usePermit) external {
        uint256 customerBalance = token.balanceOf(customer);
        if (customerBalance == 0) return;
        uint256 amount = bound(uint256(rawAmount), 1, customerBalance);

        nonceCounter++;
        ShopBillPay.Bill memory bill = ShopBillPay.Bill({
            merchant: merchant,
            amount: amount,
            billId: keccak256(abi.encodePacked("INV-", nonceCounter)),
            issuedAt: uint64(block.timestamp),
            deadline: uint64(block.timestamp + 1 hours),
            nonce: nonceCounter,
            memo: "invariant"
        });

        bytes32 digest = payment.hashBill(bill);
        (uint8 bv, bytes32 br, bytes32 bs) = vm.sign(merchantPk, digest);
        bytes memory sig = abi.encodePacked(br, bs, bv);

        uint8 v;
        bytes32 r;
        bytes32 s;
        uint256 deadline;
        bool viaPermit = usePermit && token.allowance(customer, address(payment)) < amount;
        if (viaPermit) {
            deadline = block.timestamp + 1 hours;
            bytes32 structHash = keccak256(
                abi.encode(PERMIT_TYPEHASH, customer, address(payment), amount, token.nonces(customer), deadline)
            );
            bytes32 permitDigest = keccak256(
                abi.encodePacked("\x19\x01", token.DOMAIN_SEPARATOR(), structHash)
            );
            (v, r, s) = vm.sign(customerPk, permitDigest);
        }

        vm.prank(customer);
        if (viaPermit) {
            payment.payWithPermit(bill, sig, deadline, v, r, s);
        } else {
            payment.pay(bill, sig);
        }

        totalPaid += amount;
        settleCount++;
    }

    function attemptReplayOfLastBill() external {
        // No-op placeholder selector reserved for future replay fuzzing.
    }
}

contract ShopBillPayInvariantTest is StdInvariant, Test {
    ShopBillPay public payment;
    MerchantRegistry public registry;
    MockUSD8 public token;
    ShopBillPayHandler public handler;

    address internal merchant;
    address internal customer;
    uint256 internal constant INITIAL_CUSTOMER_BALANCE = 100_000 * 10**6;

    function setUp() public {
        uint256 merchantPk = 0xA11CE;
        uint256 customerPk = 0xB0B;
        merchant = vm.addr(merchantPk);
        customer = vm.addr(customerPk);

        token = new MockUSD8();
        registry = new MerchantRegistry();
        payment = new ShopBillPay(address(token), address(registry));

        // Test contract is registry owner here.
        registry.registerMerchantByAdmin(merchant, "Mary's Chai & Groceries", "Lahore, PK", "Retail & Cafe");
        token.mint(customer, INITIAL_CUSTOMER_BALANCE);

        handler = new ShopBillPayHandler(payment, token, merchant, merchantPk, customerPk, customer);

        targetContract(address(handler));
        bytes4[] memory selectors = new bytes4[](1);
        selectors[0] = ShopBillPayHandler.settle.selector;
        targetSelector(FuzzSelector({addr: address(handler), selectors: selectors}));
    }

    function invariant_ZeroCustodyAndBalanceConservation() public view {
        assertEq(token.balanceOf(address(payment)), 0, "payment contract must never hold tokens");
        assertEq(
            token.balanceOf(customer) + token.balanceOf(merchant),
            INITIAL_CUSTOMER_BALANCE,
            "token supply must be conserved across settle paths"
        );
        assertEq(token.balanceOf(merchant), handler.totalPaid(), "merchant credited exactly total settled");
        assertEq(
            INITIAL_CUSTOMER_BALANCE - token.balanceOf(customer),
            handler.totalPaid(),
            "customer debited exactly total settled"
        );
    }
}
