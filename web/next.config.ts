import path from 'node:path';
import type { NextConfig } from 'next';

const workspaceRoot = path.resolve(process.cwd(), '..');

const nextConfig: NextConfig = {
  output: 'standalone',
  outputFileTracingRoot: workspaceRoot,
  experimental: {
    externalDir: true,
  },
  turbopack: {
    root: workspaceRoot,
    resolveAlias: {
      react: './node_modules/react',
    },
    rules: {
      '*.css': {
        loaders: ['@tailwindcss/turbopack'],
        as: '*.css',
      },
    },
  },
};

export default nextConfig;