// next.config.ts
import type { NextConfig } from 'next'

const config: NextConfig = {
  allowedDevOrigins: ['172.0.0.1'],
}

// next.config.js
module.exports = {
  allowedDevOrigins: ['127.0.0.1'],
}

export default config
