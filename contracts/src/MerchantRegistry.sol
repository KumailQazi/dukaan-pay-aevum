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
    }

    mapping(address => Merchant) private _merchants;

    event MerchantRegistered(address indexed merchant, string name, string location, string category);
    event MerchantUpdated(address indexed merchant, string name, string location, string category);
    event MerchantRemoved(address indexed merchant);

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
        _merchants[msg.sender] = Merchant({
            name: name,
            location: location,
            category: category,
            isRegistered: true,
            registeredAt: exists ? _merchants[msg.sender].registeredAt : block.timestamp
        });

        if (exists) {
            emit MerchantUpdated(msg.sender, name, location, category);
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
            registeredAt: block.timestamp
        });

        emit MerchantRegistered(merchant, name, location, category);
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
}
