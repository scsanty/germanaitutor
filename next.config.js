const createNextIntlPlugin = require('next-intl/plugin');

const withNextIntl = createNextIntlPlugin('./i18n/request.ts');

/** @type {import('next').NextConfig} */
const nextConfig = {
  // Task 11: the Docker image runs .next/standalone/server.js (Dockerfile). Files read from process.cwd() at runtime
  // (data/, public/, lib/certificates/fonts/) aren't traced and are copied beside it (preflight S20).
  output: 'standalone',
};

module.exports = withNextIntl(nextConfig);
