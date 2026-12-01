/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  output: "standalone",
  basePath: "/crmtesting",
  productionBrowserSourceMaps: false,
  async rewrites() {
    const chatbotUrl = process.env.CHATBOT_URL?.replace(/\/+$/, "");
    if (!chatbotUrl) return [];
    return [
      {
        source: "/api/bots/:path*",
        destination: `${chatbotUrl}/api/bots/:path*`,
      },
      {
        source: "/api/public/chat/:path*",
        destination: `${chatbotUrl}/api/public/chat/:path*`,
      },
    ];
  },
};

export default nextConfig;
