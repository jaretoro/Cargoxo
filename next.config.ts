import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  experimental: {
    serverActions: {
      // Logistics registration uploads two identity documents in one Server
      // Action. Next's default 1MB can't hold them; 4MB stays under Vercel's
      // 4.5MB request cap with room for the form's own overhead. Per-file
      // limits are enforced in src/lib/storage.ts.
      bodySizeLimit: "4mb",
    },
  },
};

export default nextConfig;
