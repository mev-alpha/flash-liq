#!/bin/bash

# Start-Full-System.sh
#
# This script launches the complete liquidation bot system:
# - Main liquidation bot for monitoring and executing
# - Dashboard for monitoring
# - Contract deployment if needed

set -e  # Exit on any error

# Configuration
ENV_FILE=".env"
LOGS_DIR="./logs"
DATA_DIR="./data"

# Colors for output
YELLOW='\033[1;33m'
GREEN='\033[0;32m'
RED='\033[0;31m'
BLUE='\033[0;34m'
NC='\033[0m' # No Color

# Function to print colored messages
print_message() {
  local color=$1
  local message=$2
  echo -e "${color}${message}${NC}"
}

# Function to check if a command exists
command_exists() {
  command -v "$1" >/dev/null 2>&1
}

# Check if Node.js is installed
if ! command_exists node; then
  print_message "$RED" "Error: Node.js is required but not installed."
  exit 1
fi

# Check if npm is installed
if ! command_exists npm; then
  print_message "$RED" "Error: npm is required but not installed."
  exit 1
fi

# Create necessary directories
mkdir -p "$LOGS_DIR" "$DATA_DIR"

# Check if .env file exists
if [ ! -f "$ENV_FILE" ]; then
  print_message "$YELLOW" "Warning: $ENV_FILE file not found. Creating a template..."
  cat > "$ENV_FILE" << EOL
# Aave Liquidation Bot - Environment Configuration

# Blockchain connection
POLYGON_RPC_URL=https://polygon-rpc.com
PRIVATE_KEY=  # Your private key here (without 0x prefix)

# Aave contract addresses
AAVE_POOL_ADDRESS_PROVIDER=0xa97684ead0e402dC232d5A977953DF7ECBaB3CDb
LIQUIDATION_EXECUTOR_ADDRESS=  # Set this after deployment
FLASH_LOAN_RECEIVER_ADDRESS=  # Set this after deployment

# Bot configuration
SCAN_INTERVAL_MS=5000
MIN_PROFIT_THRESHOLD=0.01  # In MATIC
MAX_GAS_PRICE=300  # In Gwei
DATA_PERSISTENCE_PATH=./data/bot-knowledge.json
PERSISTENCE_INTERVAL_MS=300000  # 5 minutes

# AI integration
OPENAI_API_KEY=  # Optional, for AI-enhanced decisions

# Dashboard
DASHBOARD_PORT=3000
EOL
  print_message "$YELLOW" "Please edit $ENV_FILE with your configuration and run this script again."
  exit 1
fi

# Check if important environment variables are set
source "$ENV_FILE"
if [ -z "$POLYGON_RPC_URL" ] || [ -z "$PRIVATE_KEY" ]; then
  print_message "$RED" "Error: POLYGON_RPC_URL and PRIVATE_KEY must be set in $ENV_FILE"
  exit 1
fi

# Install dependencies if needed
if [ ! -d "node_modules" ]; then
  print_message "$BLUE" "Installing dependencies..."
  npm install
fi

# Compile TypeScript files
print_message "$BLUE" "Compiling TypeScript files..."
npm run build || npm run tsc || npx tsc

# Deploy contracts if needed
if [ -z "$LIQUIDATION_EXECUTOR_ADDRESS" ] || [ -z "$FLASH_LOAN_RECEIVER_ADDRESS" ]; then
  print_message "$YELLOW" "Liquidation contracts are not configured in $ENV_FILE"
  read -p "Do you want to deploy the contracts now? (y/n): " deploy_contracts
  
  if [[ $deploy_contracts =~ ^[Yy]$ ]]; then
    print_message "$BLUE" "Deploying contracts..."
    node dist/deploy-contracts.js
    
    print_message "$YELLOW" "Please update $ENV_FILE with the deployed contract addresses"
    exit 0
  else
    print_message "$YELLOW" "Skipping contract deployment. Note that the bot may not function correctly."
  fi
fi

# Start the dashboard in the background
print_message "$BLUE" "Starting dashboard server..."
node dist/dashboard/server.js > "$LOGS_DIR/dashboard.log" 2>&1 &
DASHBOARD_PID=$!
print_message "$GREEN" "Dashboard server started with PID $DASHBOARD_PID"

# Start the main liquidation bot
print_message "$BLUE" "Starting Aave liquidation bot..."
node dist/liquidation-bot-main.js > "$LOGS_DIR/bot.log" 2>&1 &
BOT_PID=$!
print_message "$GREEN" "Liquidation bot started with PID $BOT_PID"

# Store PIDs for cleanup
echo "$DASHBOARD_PID $BOT_PID" > .running_pids

# Cleanup function
cleanup() {
  print_message "$BLUE" "Shutting down services..."
  if [ -f .running_pids ]; then
    for pid in $(cat .running_pids); do
      if ps -p "$pid" > /dev/null; then
        print_message "$BLUE" "Stopping process with PID $pid..."
        kill "$pid" 2>/dev/null || true
      fi
    done
    rm .running_pids
  fi
  print_message "$GREEN" "All services have been stopped."
}

# Trap interrupts to handle cleanup
trap cleanup SIGINT SIGTERM

# Display information
print_message "$GREEN" "==================================================="
print_message "$GREEN" "Aave Liquidation Bot System Running"
print_message "$GREEN" "==================================================="
print_message "$BLUE" "Dashboard: http://localhost:${DASHBOARD_PORT:-3000}"
print_message "$BLUE" "Bot logs: $LOGS_DIR/bot.log"
print_message "$BLUE" "Dashboard logs: $LOGS_DIR/dashboard.log"
print_message "$BLUE" "Press Ctrl+C to stop all services"
print_message "$GREEN" "==================================================="

# Wait for interrupts
while true; do sleep 1; done