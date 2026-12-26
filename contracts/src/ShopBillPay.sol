// SPDX-License-Identifier: MIT
pragma solidity 0.8.24;

import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {IERC20Permit} from "@openzeppelin/contracts/token/ERC20/extensions/IERC20Permit.sol";
import {SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import {EIP712} from "@openzeppelin/contracts/utils/cryptography/EIP712.sol";
import {ECDSA} from "@openzeppelin/contracts/utils/cryptography/ECDSA.sol";
import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";
import {Ownable2Step, Ownable} from "@openzeppelin/contracts/access/Ownable2Step.sol";
import {MerchantRegistry} from "./MerchantRegistry.sol";

/**
 * @title ShopBillPay
 * @notice Cryptographically verified small-shop payment receiver on QDay Aevum Testnet.
 * @dev Settles off-chain signed bills in 6-decimal tUSD8, enforcing strict idempotency and anti-tampering.
 */
contract ShopBillPay is EIP712, ReentrancyGuard, Ownable2Step {
    using SafeERC20 for IERC20;

    /// @notice EIP-712 Bill struct representing merchant payment request
    struct Bill {
        address merchant;      // Recipient address
        uint256 amount;        // Payment amount in tUSD8 (6 decimals)
        bytes32 billId;        // Shop's unique bill reference
        uint64  issuedAt;      // Bill creation timestamp
        uint64  deadline;      // Expiration timestamp
        uint256 nonce;         // Replay prevention nonce per merchant
        string  memo;          // Human-readable memo (e.g. "2 kg rice, 1 L oil")
    }

    bytes32 public constant BILL_TYPEHASH = keccak256(
        "Bill(address merchant,uint256 amount,bytes32 billId,uint64 issuedAt,uint64 deadline,uint256 nonce,string memo)"
    );

    /// @notice The accepted stablecoin token (tUSD8 on Aevum Testnet)
    IERC20 public immutable tUSD8;

    /// @notice On-chain merchant registry for Payee Confirmation
    MerchantRegistry public registry;

    /// @notice Tracks settled intent hashes to guarantee one bill = one payment
    mapping(bytes32 => bool) public isIntentSettled;

    /// @notice Tracks used nonces per merchant
    mapping(address => mapping(uint256 => bool)) public isNonceUsed;

    /// @notice Maps billId to the address that settled it
    mapping(bytes32 => address) public billPayer;

    /// @notice Maps billId to settlement timestamp
    mapping(bytes32 => uint256) public billPaidAt;

    // Events
    event BillPaid(
        bytes32 indexed billId,
        address indexed merchant,
        address indexed payer,
        uint256 amount,
        uint64  paidAt,
        bytes32 intentHash
    );

    event RegistryUpdated(address indexed newRegistry);

    // Named Custom Errors for precise UI error reporting
    error BadSignature();
    error BillExpired(uint64 deadline, uint256 blockTime);
    error BillAlreadyPaid(bytes32 intentHash);
    error BillIdAlreadyUsed(bytes32 billId);
    error PermitFailed();
    error NonceUsed(address merchant, uint256 nonce);
    error UnknownMerchant(address merchant);
    error FeeOnTransferToken();
    error ZeroAmount();
    error InvalidMerchant();
    error TokenTransferFailed();

    /**
     * @param _tUSD8 Address of tUSD8 ERC-20 token (0x456569838f1d43009A91ebA4263147Afd7233483 on Aevum)
     * @param _registry Address of the MerchantRegistry contract
     */
    constructor(address _tUSD8, address _registry)
        EIP712("DukaanPay", "1")
        Ownable(msg.sender)
    {
        require(_tUSD8 != address(0), "Invalid token address");
        tUSD8 = IERC20(_tUSD8);
        if (_registry != address(0)) {
            registry = MerchantRegistry(_registry);
        }
    }

    /**
     * @notice Set or update the MerchantRegistry contract address.
     */
    function setRegistry(address _registry) external onlyOwner {
        registry = MerchantRegistry(_registry);
        emit RegistryUpdated(_registry);
    }

    /**
     * @notice Computes the EIP-712 hash for a given Bill struct.
     */
    function hashBill(Bill calldata bill) public view returns (bytes32) {
        bytes32 structHash = keccak256(
            abi.encode(
                BILL_TYPEHASH,
                bill.merchant,
                bill.amount,
                bill.billId,
                bill.issuedAt,
                bill.deadline,
                bill.nonce,
                keccak256(bytes(bill.memo))
            )
        );
        return _hashTypedDataV4(structHash);
    }

    /**
     * @notice Verifies merchant signature for a bill.
     */
    function verifySignature(Bill calldata bill, bytes calldata merchantSig) public view returns (bool) {
        bytes32 digest = hashBill(bill);
        address recoveredSigner = ECDSA.recover(digest, merchantSig);
        return recoveredSigner == bill.merchant;
    }

    /**
     * @notice Executes payment for a shop bill using tUSD8 stablecoin.
     * @param bill The signed Bill struct.
     * @param merchantSig EIP-712 signature generated by the merchant.
     */
    function pay(Bill calldata bill, bytes calldata merchantSig) external nonReentrant {
        _settleBill(bill, merchantSig, msg.sender);
    }

    /**
     * @notice Executes payment in one transaction using an EIP-2612 permit signature
     *         instead of a separate ERC-20 approve transaction.
     * @dev If the customer already has enough allowance (e.g. a relayer or front-runner
     *      consumed the permit first), the permit step is skipped and the payment still settles.
     */
    function payWithPermit(
        Bill calldata bill,
        bytes calldata merchantSig,
        uint256 permitDeadline,
        uint8 v,
        bytes32 r,
        bytes32 s
    ) external nonReentrant {
        if (tUSD8.allowance(msg.sender, address(this)) < bill.amount) {
            try IERC20Permit(address(tUSD8)).permit(
                msg.sender, address(this), bill.amount, permitDeadline, v, r, s
            ) {} catch {
                if (tUSD8.allowance(msg.sender, address(this)) < bill.amount) {
                    revert PermitFailed();
                }
            }
        }
        _settleBill(bill, merchantSig, msg.sender);
    }

    /**
     * @dev Shared settlement path for pay() and payWithPermit().
     */
    function _settleBill(Bill calldata bill, bytes calldata merchantSig, address payer) internal {
        // 1. Invariant Checks
        if (bill.amount == 0) revert ZeroAmount();
        if (bill.merchant == address(0)) revert InvalidMerchant();
        if (block.timestamp > bill.deadline) revert BillExpired(bill.deadline, block.timestamp);

        // 2. Registry verification (Confirmation of Payee)
        if (address(registry) != address(0)) {
            if (!registry.isRegistered(bill.merchant)) {
                revert UnknownMerchant(bill.merchant);
            }
        }

        // 3. Nonce verification
        if (isNonceUsed[bill.merchant][bill.nonce]) {
            revert NonceUsed(bill.merchant, bill.nonce);
        }

        // 4. Intent Hash & Idempotency check
        bytes32 intentHash = hashBill(bill);
        if (isIntentSettled[intentHash]) {
            revert BillAlreadyPaid(intentHash);
        }

        // 4b. Bill ID uniqueness: a bill reference can only ever be settled once,
        //     even across different nonces, so historical payer/payment records stay immutable.
        if (billPaidAt[bill.billId] != 0) {
            revert BillIdAlreadyUsed(bill.billId);
        }

        // 5. Signature verification (Cryptographic anti-tamper guarantee)
        address signer = ECDSA.recover(intentHash, merchantSig);
        if (signer != bill.merchant) {
            revert BadSignature();
        }

        // 6. State updates before token transfer (Checks-Effects-Interactions)
        isNonceUsed[bill.merchant][bill.nonce] = true;
        isIntentSettled[intentHash] = true;
        billPayer[bill.billId] = payer;
        billPaidAt[bill.billId] = block.timestamp;

        // 7. Token Settlement (Three-way match balance guarantee)
        uint256 balanceBefore = tUSD8.balanceOf(bill.merchant);
        tUSD8.safeTransferFrom(payer, bill.merchant, bill.amount);
        uint256 balanceAfter = tUSD8.balanceOf(bill.merchant);

        if (balanceAfter - balanceBefore != bill.amount) {
            revert FeeOnTransferToken();
        }

        // 8. Event Emission (Verifiable receipt source on Aevum)
        emit BillPaid(
            bill.billId,
            bill.merchant,
            payer,
            bill.amount,
            uint64(block.timestamp),
            intentHash
        );
    }
}
