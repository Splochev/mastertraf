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
    // Serve images straight from Supabase. They are already uploaded as
    // compressed WebP (see scripts/convert-images-to-webp.mjs), and Vercel's
    // Image Optimization quota on the Hobby plan ran out, which made every
    // uncached variant fail with 402 OPTIMIZED_IMAGE_REQUEST_PAYMENT_REQUIRED.
    unoptimized: true,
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
