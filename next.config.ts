import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  // better-sqlite3 is a native module used only by the Node driver. Keep it external.
  serverExternalPackages: ['better-sqlite3'],
};

export default nextConfig;
