// SPDX-License-Identifier: MIT
pragma solidity 0.8.24;

import {Script, console2} from "forge-std/Script.sol";
import {ShopBillPay} from "../src/ShopBillPay.sol";
import {MerchantRegistry} from "../src/MerchantRegistry.sol";

/**
 * @title DeployScript
 * @notice Deploys MerchantRegistry and ShopBillPay to QDay Aevum Testnet.
 * @dev Usage:
 * forge script script/Deploy.s.sol:DeployScript --rpc-url https://rpc-test.qday.info --broadcast
 */
contract DeployScript is Script {
    // Official QDay Aevum Testnet tUSD8 token
    address public constant AEVUM_TUSD8 = 0x456569838f1d43009A91ebA4263147Afd7233483;

    function run() external {
        uint256 deployerPrivateKey = vm.envOr("DEPLOYER_PRIVATE_KEY", uint256(0));
        
        vm.startBroadcast(deployerPrivateKey != 0 ? deployerPrivateKey : vm.deriveKey(vm.envOr("MNEMONIC", string("test test test test test test test test test test test junk")), 0));

        console2.log("--- Deploying Dukaan Pay Contracts to QDay Aevum ---");
        console2.log("Chain ID:", block.chainid);
        console2.log("tUSD8 Address:", AEVUM_TUSD8);

        // 1. Deploy MerchantRegistry
        MerchantRegistry registry = new MerchantRegistry();
        console2.log("MerchantRegistry deployed at:", address(registry));

        // 2. Deploy ShopBillPay
        ShopBillPay payment = new ShopBillPay(AEVUM_TUSD8, address(registry));
        console2.log("ShopBillPay deployed at:", address(payment));

        // 3. Register initial demo shop
        registry.registerMerchantByAdmin(msg.sender, "Mary's Chai & Groceries", "Shop #4, Anarkali, Lahore", "Retail & Cafe");
        console2.log("Registered initial demo shop for deployer");

        vm.stopBroadcast();

        console2.log("--- Deployment Completed Successfully ---");
    }
}
