#!/usr/bin/env node

/**
 * Aave V3 Liquidation Bot - Main Entry Point
 * 
 * This script initializes and runs the liquidation bot with
 * all integrated components (AI optimization, dashboard, etc.)
 */

// Load environment variables
require('dotenv').config();

// Import required modules
const fs = require('fs');
const path = require('path');
const winston = require('winston');
const { EventEmitter } = require('events');

// Import the compiled TypeScript module
const { LiquidationBot } = require('./dist/liquidation-bot');

// Set up logging
const logsDir = path.join(__dirname, 'logs');
if (!fs.existsSync(logsDir)) {
  fs.mkdirSync(logsDir, { recursive: true });
}

const logger = winston.createLogger({
  level: process.env.LOG_LEVEL || 'info',
  format: winston.format.combine(
    winston.format.timestamp(),
    winston.format.json()
  ),
  defaultMeta: { service: 'liquidation-bot' },
  transports: [
    new winston.transports.Console({
      format: winston.format.combine(
        winston.format.colorize(),
        winston.format.simple()
      )
    }),
    new winston.transports.File({ 
      filename: path.join(logsDir, 'error.log'), 
      level: 'error' 
    }),
    new winston.transports.File({ 
      filename: path.join(logsDir, 'combined.log')
    })
  ]
});

// Import the dashboard server
let dashboard;
try {
  dashboard = require('./dist/src/dashboard/server');
  logger.info('Dashboard module loaded successfully');
} catch (error) {
  logger.warn('Dashboard module not available:', error.message);
  logger.warn('The bot will run without the web dashboard');
}

// Check for required environment variables
const requiredVars = [
  'POLYGON_RPC_URL',
  'PRIVATE_KEY',
  'AAVE_POOL_ADDRESS_PROVIDER'
];

const missingVars = requiredVars.filter(name => !process.env[name]);
if (missingVars.length > 0) {
  logger.error('Missing required environment variables:');
  missingVars.forEach(name => logger.error(`  - ${name}`));
  logger.error('Please add these to your .env file and try again.');
  process.exit(1);
}

// Create necessary directories
const dirs = ['data', 'logs'];
dirs.forEach(dir => {
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
    logger.info(`Created directory: ${dir}`);
  }
});

// Bot instance and event emitter
let bot = null;
const botEvents = new EventEmitter();

/**
 * Handle graceful shutdown
 */
async function handleShutdown(signal) {
  logger.info(`${signal} received, shutting down gracefully...`);
  
  if (bot) {
    try {
      logger.info('Stopping liquidation bot...');
      await bot.stop();
      logger.info('Bot stopped successfully.');
    } catch (error) {
      logger.error('Error stopping bot:', error);
    }
  }
  
  // Exit after a short delay to allow cleanup to complete
  setTimeout(() => {
    logger.info('Exiting process.');
    process.exit(0);
  }, 1000);
}

// Register shutdown handlers
process.on('SIGINT', () => handleShutdown('SIGINT'));
process.on('SIGTERM', () => handleShutdown('SIGTERM'));

// Handle uncaught exceptions
process.on('uncaughtException', (error) => {
  logger.error('Uncaught Exception:', error);
  handleShutdown('UNCAUGHT_EXCEPTION');
});

// Handle unhandled promise rejections
process.on('unhandledRejection', (reason, promise) => {
  logger.error('Unhandled Promise Rejection:', reason);
  handleShutdown('UNHANDLED_REJECTION');
});

/**
 * Initialize and start the bot
 */
async function main() {
  logger.info('=================================================');
  logger.info('  Aave V3 Liquidation Bot with AI Optimization');
  logger.info('=================================================');
  
  try {
    // Start dashboard first if available
    if (dashboard) {
      // Initial dashboard state
      dashboard.updateBotState({
        status: 'initializing',
        startTime: Date.now(),
        scanCount: 0,
        lastUpdate: Date.now()
      });
    }
    
    // Create the bot instance
    logger.info('Initializing liquidation bot...');
    bot = new LiquidationBot();
    
    // Add events to the bot
    bot.events = botEvents;
    
    // Initialize the bot
    await bot.initialize();
    
    // Set up event handlers for the dashboard
    if (dashboard) {
      logger.info('Setting up dashboard integration...');
      
      botEvents.on('scan', (data) => {
        dashboard.updateBotState({
          lastScan: Date.now(),
          scanCount: data.scanCount || 0,
          status: 'active'
        });
      });
      
      botEvents.on('opportunity', (opportunity) => {
        dashboard.addOpportunity(opportunity);
      });
      
      botEvents.on('transaction', (transaction) => {
        dashboard.addTransaction(transaction);
      });
      
      botEvents.on('error', (error) => {
        dashboard.updateBotState({
          lastError: {
            time: Date.now(),
            message: error.message
          }
        });
      });
    }
    
    // Start the bot
    logger.info('Starting liquidation bot...');
    await bot.start();
    
    // Update dashboard status to active
    if (dashboard) {
      dashboard.updateBotState({
        status: 'active',
        lastUpdate: Date.now()
      });
      
      const port = process.env.DASHBOARD_PORT || 3000;
      logger.info(`Dashboard available at: http://localhost:${port}`);
    }
    
    logger.info('Bot is running. Press Ctrl+C to stop.');
    logger.info('=================================================');
    
  } catch (error) {
    logger.error('Failed to start liquidation bot:', error);
    
    if (dashboard) {
      dashboard.updateBotState({
        status: 'error',
        lastError: {
          time: Date.now(),
          message: error.message
        }
      });
    }
    
    // Exit after a delay to ensure dashboard gets updated
    setTimeout(() => {
      process.exit(1);
    }, 2000);
  }
}

// Run the main function
main().catch(error => {
  logger.error('Fatal error:', error);
  process.exit(1);
});