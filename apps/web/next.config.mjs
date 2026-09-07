/** @type {import('next').NextConfig} */
const nextConfig = {
  output: "export",
  reactStrictMode: true,
  transpilePackages: ["@netrunner/engine", "@netrunner/ai", "@netrunner/data"],
  images: { unoptimized: true },
  webpack: (config) => {
    // The workspace packages are TS-native-ESM: their own relative imports
    // use explicit ".js" extensions that resolve to ".ts" source files (the
    // convention tsc/vitest/tsx all understand natively). Webpack doesn't,
    // by default, so transpilePackages above would otherwise fail to
    // resolve every such import inside engine/ai/data.
    config.resolve.extensionAlias = {
      ".js": [".ts", ".tsx", ".js"],
    };
    return config;
  },
};

export default nextConfig;
