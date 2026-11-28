import path from 'node:path';
export const config = {
  port: Number(process.env.PORT || 8080), host: process.env.HOST || '127.0.0.1',
  dataDir: path.resolve(process.env.DATA_DIR || 'data'),
  baseUrl: (process.env.PUBLIC_BASE_URL || process.env.BASE_URL || 'http://localhost:8080').replace(/\/$/, ''),
  nvdMaxRequests: Math.max(1, Math.min(50, Number(process.env.NVD_MAX_REQUESTS_PER_RUN) || 10)),
  nvdApiKey: process.env.NVD_API_KEY || ''
};
