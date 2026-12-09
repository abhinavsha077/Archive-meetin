/** @type {import('next').NextConfig} */
const nextConfig = {
  transpilePackages: ['@arcnotesai/shared', '@arcnotesai/ui'],
  experimental: {
    serverComponentsExternalPackages: ['@arcnotesai/db'],
  },
};

module.exports = nextConfig;
