const nextConfig = {
  reactStrictMode: true,

  images: {
    domains: [],
  },

  experimental: {
    serverActions: {
      bodySizeLimit: "6mb",
    },
  },
};

module.exports = nextConfig;
