// SPDX-License-Identifier: MIT
pragma solidity 0.8.24;

import {Ownable2Step, Ownable} from "@openzeppelin/contracts/access/Ownable2Step.sol";

/**
 * @title MerchantRegistry
 * @notice On-chain registry mapping merchant addresses to verified shop metadata.
 * @dev Enables Confirmation of Payee: customers see "Mary's Chai Shop" instead of 0x456...
 */
contract MerchantRegistry is Ownable2Step {
    struct Merchant {
        string name;
        string location;
        string category;
        bool isRegistered;
        uint256 registeredAt;
        bool isVerified;
    }

    mapping(address => Merchant) private _merchants;

    event MerchantRegistered(address indexed merchant, string name, string location, string category);
    event MerchantUpdated(address indexed merchant, string name, string location, string category);
    event MerchantRemoved(address indexed merchant);
    event MerchantVerified(address indexed merchant, bool verified);

    error InvalidMerchantAddress();
    error EmptyMerchantName();
    error MerchantNotRegistered();

    constructor() Ownable(msg.sender) {}

    /**
     * @notice Register or update calling shop's identity.
     * @param name Shop display name (e.g. "Mary's Chai & Bakery")
     * @param location Physical or city location (e.g. "Lahore, PK")
     * @param category Business category (e.g. "Grocery / Retail")
     */
    function registerMerchant(string calldata name, string calldata location, string calldata category) external {
        if (bytes(name).length == 0) revert EmptyMerchantName();

        bool exists = _merchants[msg.sender].isRegistered;
        bool wasVerified = _merchants[msg.sender].isVerified;
        // Self-registration is always unverified: editing a verified shop's metadata
        // resets its verified status so an admin-vetted name cannot be bait-and-switched.
        _merchants[msg.sender] = Merchant({
            name: name,
            location: location,
            category: category,
            isRegistered: true,
            registeredAt: exists ? _merchants[msg.sender].registeredAt : block.timestamp,
            isVerified: false
        });

        if (exists) {
            emit MerchantUpdated(msg.sender, name, location, category);
            if (wasVerified) {
                emit MerchantVerified(msg.sender, false);
            }
        } else {
            emit MerchantRegistered(msg.sender, name, location, category);
        }
    }

    /**
     * @notice Admin registration for verified merchants.
     */
    function registerMerchantByAdmin(
        address merchant,
        string calldata name,
        string calldata location,
        string calldata category
    ) external onlyOwner {
        if (merchant == address(0)) revert InvalidMerchantAddress();
        if (bytes(name).length == 0) revert EmptyMerchantName();

        _merchants[merchant] = Merchant({
            name: name,
            location: location,
            category: category,
            isRegistered: true,
            registeredAt: block.timestamp,
            isVerified: true
        });

        emit MerchantRegistered(merchant, name, location, category);
        emit MerchantVerified(merchant, true);
    }

    /**
     * @notice Admin vets or un-vets an already registered merchant.
     */
    function verifyMerchant(address merchant, bool verified) external onlyOwner {
        if (!_merchants[merchant].isRegistered) revert MerchantNotRegistered();
        _merchants[merchant].isVerified = verified;
        emit MerchantVerified(merchant, verified);
    }

    /**
     * @notice Get merchant metadata.
     */
    function getMerchant(address merchant) external view returns (Merchant memory) {
        return _merchants[merchant];
    }

    /**
     * @notice Check if address is registered.
     */
    function isRegistered(address merchant) external view returns (bool) {
        return _merchants[merchant].isRegistered;
    }

    /**
     * @notice Check if address is an admin-vetted (verified) merchant.
     */
    function isVerified(address merchant) external view returns (bool) {
        return _merchants[merchant].isVerified;
    }
}
