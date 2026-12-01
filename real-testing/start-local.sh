#!/usr/bin/env bash
set -euo pipefail

# One-command launcher for the full local Dukaan Pay system:
#   1. Starts Anvil (Shanghai EVM, Chain ID 44005) on http://127.0.0.1:8545
#   2. Deploys LocalUSD8, MerchantRegistry, and ShopBillPay
#   3. Writes gitignored web/.env.local with deployed addresses
#   4. Starts Vite frontend on http://localhost:5173

export PATH="$HOME/.foundry/bin:/Users/imac/.pixi/bin:$PATH"
ROOT_DIR="$(cd "$(dirname "$0")/.." && pwd)"

echo "Starting Anvil (Shanghai EVM, Chain 44005) on 127.0.0.1:8545..."
anvil --hardfork shanghai --chain-id 44005 --port 8545 --block-time 1 > /tmp/dukaan-anvil.log 2>&1 &
ANVIL_PID=$!
trap 'kill $ANVIL_PID 2>/dev/null || true' EXIT
sleep 2

echo "Deploying LocalUSD8, MerchantRegistry, and ShopBillPay..."
cd "$ROOT_DIR/contracts"
DEPLOY_OUT=$(forge script script/DeployLocal.s.sol:DeployLocalScript --rpc-url http://127.0.0.1:8545 --broadcast)
echo "$DEPLOY_OUT"

TUSD8_ADDR=$(echo "$DEPLOY_OUT" | awk '/LOCAL_TUSD8=/ {print $2}')
REG_ADDR=$(echo "$DEPLOY_OUT" | awk '/LOCAL_REGISTRY=/ {print $2}')
PAY_ADDR=$(echo "$DEPLOY_OUT" | awk '/LOCAL_SHOP_BILL_PAY=/ {print $2}')

cat > "$ROOT_DIR/web/.env.local" <<EOF
VITE_CHAIN_ID=44005
VITE_RPC_URL=http://127.0.0.1:8545
VITE_BLOCK_EXPLORER=https://explorer-test.qday.info/
VITE_TUSD8_ADDRESS=$TUSD8_ADDR
VITE_MERCHANT_REGISTRY_ADDRESS=$REG_ADDR
VITE_SHOP_BILL_PAY_ADDRESS=$PAY_ADDR
VITE_LOCAL_MODE=true
VITE_LOCAL_MERCHANT_PK=0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80
VITE_LOCAL_CUSTOMER_PK=0x59c6995e998f97a5a0044966f0945389dc9e86dae88c7a8412f4603b6b78690d
EOF

echo "Starting Vite frontend at http://localhost:5173 ..."
cd "$ROOT_DIR/web"
npm run dev -- --port 5173
