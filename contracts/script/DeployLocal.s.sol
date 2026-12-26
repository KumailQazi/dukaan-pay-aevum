// SPDX-License-Identifier: MIT
pragma solidity 0.8.24;

import {Script, console2} from "forge-std/Script.sol";
import {ERC20} from "@openzeppelin/contracts/token/ERC20/ERC20.sol";
import {ShopBillPay} from "../src/ShopBillPay.sol";
import {MerchantRegistry} from "../src/MerchantRegistry.sol";

contract LocalUSD8 is ERC20 {
    constructor() ERC20("Test USD8 (Local)", "tUSD8") {}

    function decimals() public pure override returns (uint8) {
        return 6;
    }

    function mint(address to, uint256 amount) external {
        _mint(to, amount);
    }
}

/**
 * @title DeployLocalScript
 * @notice Deploys LocalUSD8, MerchantRegistry, and ShopBillPay onto a local Anvil Shanghai node.
 *         Registers Anvil Account #0 as Merchant and mints 1,000 tUSD8 to Anvil Account #1 (Customer).
 */
contract DeployLocalScript is Script {
    // Standard Anvil #0 (Merchant) and #1 (Customer) addresses
    address constant MERCHANT_ADDR = 0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92266;
    address constant CUSTOMER_ADDR = 0x70997970C51812dc3A010C7d01b50e0d17dc79C8;

    function run() external {
        // Default Anvil account #0 key passed via --private-key or vm.envUint
        uint256 deployerPk = vm.envOr(
            "LOCAL_DEPLOYER_PK",
            uint256(0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80)
        );

        vm.startBroadcast(deployerPk);

        LocalUSD8 tusd8 = new LocalUSD8();
        MerchantRegistry registry = new MerchantRegistry();
        ShopBillPay payment = new ShopBillPay(address(tusd8), address(registry));

        // Register Merchant (#0) in Confirmation of Payee Registry
        registry.registerMerchantByAdmin(MERCHANT_ADDR, "Mary's Chai & Groceries", "Shop #4, Anarkali, Lahore", "Retail & Cafe");

        // Mint 1,000.00 tUSD8 (6 decimals) to Customer (#1) and 100.00 tUSD8 to Merchant (#0)
        tusd8.mint(CUSTOMER_ADDR, 1_000 * 10**6);
        tusd8.mint(MERCHANT_ADDR, 100 * 10**6);

        vm.stopBroadcast();

        console2.log("LOCAL_TUSD8=", address(tusd8));
        console2.log("LOCAL_REGISTRY=", address(registry));
        console2.log("LOCAL_SHOP_BILL_PAY=", address(payment));
        console2.log("MERCHANT_ADDR=", MERCHANT_ADDR);
        console2.log("CUSTOMER_ADDR=", CUSTOMER_ADDR);
    }
}
