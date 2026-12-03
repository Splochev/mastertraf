import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  trailingSlash: false,
  poweredByHeader: false,
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Frame-Options", value: "SAMEORIGIN" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
        ],
      },
    ];
  },
  async redirects() {
    return [
      // Old *.vercel.app address -> main domain (avoids duplicate content in search engines)
      {
        source: "/:path*",
        has: [{ type: "host", value: "mastertraf.vercel.app" }],
        destination: "https://www.mastertraf.net/:path*",
        permanent: true,
      },
      // Legacy WordPress URLs from the old site
      { source: "/wp-content/:path*", destination: "/produkti", permanent: true },
      { source: "/page-sitemap.xml", destination: "/sitemap.xml", permanent: true },
      { source: "/sitemap_index.xml", destination: "/sitemap.xml", permanent: true },
      { source: "/wp-admin/:path*", destination: "/", permanent: true },
      { source: "/wp-login.php", destination: "/", permanent: true },
      // Old category filter URLs -> category landing pages
      {
        source: "/produkti",
        has: [{ type: "query", key: "category", value: "(?<cat>[a-z0-9-]+)" }],
        destination: "/produkti/kategoriya/:cat",
        permanent: true,
      },
    ];
  },
  images: {
    // Keep the number of distinct variants low: every uncached
    // (src, width, format) combination is a billed transformation on Vercel.
    formats: ["image/webp"],
    deviceSizes: [640, 828, 1200, 1920],
    imageSizes: [64, 128, 256],
    // Cache optimized images for 31 days instead of the 4h default, so
    // crawlers revisiting pages don't trigger re-transformations.
    // Note: replacing a Supabase file under the same name may serve the old
    // version for up to 31 days — upload under a new name to bust it.
    minimumCacheTTL: 2678400,
    remotePatterns: [
      {
        protocol: "https",
        hostname: "ngbiahcqjeaoeyhipygi.supabase.co",
        pathname: "/storage/v1/object/public/**",
      },
    ],
  },
};

export default nextConfig;
