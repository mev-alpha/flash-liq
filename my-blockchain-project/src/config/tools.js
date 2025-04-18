export const TOOL_CONFIGS = {
  priceOracle: {
    provider: 'chainlink',
    refreshInterval: 30000,
    timeout: 5000
  },
  mempool: {
    provider: 'blocknative',
    apiKey: process.env.BLOCKNATIVE_API_KEY,
    networks: ['polygon']
  }
};
