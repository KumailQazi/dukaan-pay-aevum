#!/usr/bin/env bash
set -euo pipefail

# Helper script to test and deploy Dukaan Pay contracts to QDay Aevum Testnet (Chain 44005).
# Requires DEPLOYER_PRIVATE_KEY exported in your shell (throwaway test wallet ONLY).

if [[ -z "${DEPLOYER_PRIVATE_KEY:-}" ]]; then
  echo "Error: DEPLOYER_PRIVATE_KEY is not set."
  echo "Usage: DEPLOYER_PRIVATE_KEY=0xYOUR_THROWAWAY_KEY ./real-testing/deploy-aevum.sh"
  exit 1
fi

# MetaMask exports 64-char hex without 0x; Foundry vm.envOr(..., uint256(0)) requires 0x prefix
if [[ "${DEPLOYER_PRIVATE_KEY}" != 0x* && "${DEPLOYER_PRIVATE_KEY}" != 0X* ]]; then
  export DEPLOYER_PRIVATE_KEY="0x${DEPLOYER_PRIVATE_KEY}"
fi

export PATH="$HOME/.foundry/bin:$PATH"
ROOT_DIR="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT_DIR/contracts"

echo "1/2 Running Foundry tests (evm_version = shanghai)..."
forge test -vvv

echo "2/2 Broadcasting DeployScript to QDay Aevum Testnet (https://rpc-test.qday.info)..."
forge script script/Deploy.s.sol:DeployScript \
  --rpc-url https://rpc-test.qday.info \
  --broadcast

echo ""
echo "Next steps:"
echo "  1. Copy MerchantRegistry and ShopBillPay addresses above into web/.env"
echo "  2. Update evidence/contracts.md and README.md"
echo "  3. Restart 'npm run dev' in web/ and pay with MetaMask to validate on https://explorer-test.qday.info/"
