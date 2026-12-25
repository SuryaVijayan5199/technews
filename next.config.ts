import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  images: {
    formats: ["image/avif", "image/webp"],
    dangerouslyAllowSVG: true,
    remotePatterns: [
      {
        protocol: "https",
        hostname: "*.public.blob.vercel-storage.com",
        pathname: "/**",
      },
      {
        protocol: "https",
        hostname: "res.cloudinary.com",
        pathname: "/**",
      },
      {
        protocol: "https",
        hostname: "images.unsplash.com",
        pathname: "/**",
      },
      {
        protocol: "https",
        hostname: "avatars.githubusercontent.com",
        pathname: "/**",
      },
      {
        protocol: "https",
        hostname: "lh3.googleusercontent.com",
        pathname: "/**",
      },
      {
        protocol: "https",
        hostname: "api.dicebear.com",
        pathname: "/**",
      },
    ],
  },

  typescript: {
    ignoreBuildErrors: true,
  },
  // Disable source maps in production to save build time and memory
  productionBrowserSourceMaps: false,

  // React Compiler (stable in Next.js 16)
  reactCompiler: false,

  // Experimental features
  experimental: {
    // Turbopack filesystem caching for faster dev restarts
    turbopackFileSystemCacheForDev: true,
    // Server Actions
    serverActions: {
      bodySizeLimit: "10mb",
    },
  },

  async redirects() {
    return [
      {
        source: "/robotics",
        destination: "/robotic",
        permanent: true,
      },
      {
        source: "/robotics/:slug*",
        destination: "/robotic/:slug*",
        permanent: true,
      },
      {
        source: "/smart-home",
        destination: "/home",
        permanent: true,
      },
      {
        source: "/smart-home/:slug*",
        destination: "/home/:slug*",
        permanent: true,
      },
      {
        source: "/author/:slug*",
        destination: "/authors/:slug*",
        permanent: true,
      },
    ];
  },
};

export default nextConfig;
