// SPDX-License-Identifier: MIT
pragma solidity 0.8.24;

import {Test, console2} from "forge-std/Test.sol";
import {ShopBillPay} from "../src/ShopBillPay.sol";
import {MerchantRegistry} from "../src/MerchantRegistry.sol";
import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {IERC20Permit} from "@openzeppelin/contracts/token/ERC20/extensions/IERC20Permit.sol";
import {IERC20Metadata} from "@openzeppelin/contracts/token/ERC20/extensions/IERC20Metadata.sol";

/**
 * @title ShopBillPayForkTest
 * @notice Runs against live QDay Aevum Testnet state (rpc_endpoints.aevum) using the real
 *         tUSD8 token (0x4565...3483), validating that its EIP-2612 permit domain
 *         (name = "tUSD8", version = "2") works end-to-end with payWithPermit.
 * @dev Enabled only when RUN_FORK_TESTS=true so offline `forge test` stays green:
 *      RUN_FORK_TESTS=true forge test --match-path test/ShopBillPayFork.t.sol -vvv
 */
contract ShopBillPayForkTest is Test {
    address internal constant AEVUM_TUSD8 = 0x456569838f1d43009A91ebA4263147Afd7233483;

    bytes32 internal constant PERMIT_TYPEHASH =
        keccak256("Permit(address owner,address spender,uint256 value,uint256 nonce,uint256 deadline)");

    ShopBillPay internal payment;
    MerchantRegistry internal registry;
    IERC20 internal tusd8;

    uint256 internal merchantPk = 0xA11CE;
    address internal merchant;
    uint256 internal customerPk = 0xB0B;
    address internal customer;

    function setUp() public {
        if (!vm.envOr("RUN_FORK_TESTS", false)) {
            vm.skip(true);
            return;
        }

        vm.createSelectFork("aevum");

        merchant = vm.addr(merchantPk);
        customer = vm.addr(customerPk);
        tusd8 = IERC20(AEVUM_TUSD8);

        registry = new MerchantRegistry();
        payment = new ShopBillPay(AEVUM_TUSD8, address(registry));
        registry.registerMerchantByAdmin(merchant, "Mary's Chai & Groceries", "Anarkali, Lahore", "Retail & Cafe");

        // Fund the test customer with real tUSD8 balance slot on the fork.
        deal(AEVUM_TUSD8, customer, 50 * 10**6);
        assertEq(tusd8.balanceOf(customer), 50 * 10**6, "customer funded on fork");
    }

    function testFork_AevumLiveTUSD8PayWithPermit() public {
        // Confirm we are talking to the real token and its EIP-712 domain.
        string memory name = IERC20Metadata(AEVUM_TUSD8).name();
        assertEq(keccak256(bytes(name)), keccak256(bytes("tUSD8")), "unexpected token name");
        assertEq(IERC20Metadata(AEVUM_TUSD8).decimals(), 6, "unexpected decimals");

        uint256 amount = 2 * 10**6; // $2.00
        ShopBillPay.Bill memory bill = ShopBillPay.Bill({
            merchant: merchant,
            amount: amount,
            billId: keccak256("FORK-LIVE-PERMIT-BILL"),
            issuedAt: uint64(block.timestamp),
            deadline: uint64(block.timestamp + 1 hours),
            nonce: 9001,
            memo: "Live tUSD8 fork test"
        });

        bytes32 billDigest = payment.hashBill(bill);
        (uint8 bv, bytes32 br, bytes32 bs) = vm.sign(merchantPk, billDigest);
        bytes memory billSig = abi.encodePacked(br, bs, bv);

        uint256 permitDeadline = block.timestamp + 30 minutes;
        bytes32 structHash = keccak256(
            abi.encode(
                PERMIT_TYPEHASH,
                customer,
                address(payment),
                amount,
                IERC20Permit(AEVUM_TUSD8).nonces(customer),
                permitDeadline
            )
        );
        bytes32 permitDigest = keccak256(
            abi.encodePacked("\x19\x01", IERC20Permit(AEVUM_TUSD8).DOMAIN_SEPARATOR(), structHash)
        );
        (uint8 v, bytes32 r, bytes32 s) = vm.sign(customerPk, permitDigest);

        uint256 merchantBefore = tusd8.balanceOf(merchant);

        vm.prank(customer);
        payment.payWithPermit(bill, billSig, permitDeadline, v, r, s);

        assertEq(tusd8.balanceOf(customer), 48 * 10**6, "customer debited $2.00");
        assertEq(tusd8.balanceOf(merchant), merchantBefore + amount, "merchant credited $2.00");
        assertEq(tusd8.balanceOf(address(payment)), 0, "contract holds nothing");
        assertEq(payment.billPayer(bill.billId), customer, "payer recorded");
        assertTrue(payment.isIntentSettled(billDigest), "intent settled");
        console2.log("Live fork tUSD8 payWithPermit settled, merchant received raw units:", amount);
    }
}
