import { withPayload } from "@payloadcms/next/withPayload";
import { withBotId } from "botid/next/config";
import type { NextConfig } from "next";
import type { RemotePattern } from "next/dist/shared/lib/image-config";

const r2RemotePatterns: RemotePattern[] = [
  {
    protocol: "https",
    hostname: "**.r2.dev",
  },
];

if (process.env.R2_PUBLIC_URL) {
  try {
    const parsed = new URL(process.env.R2_PUBLIC_URL);
    if (parsed.protocol === "https:" || parsed.protocol === "http:") {
      r2RemotePatterns.push({
        protocol: parsed.protocol.replace(":", "") as "https" | "http",
        hostname: parsed.hostname,
      });
    }
  } catch {
    // Ignore invalid R2_PUBLIC_URL at config load time.
  }
}

const nextConfig: NextConfig = {
  cacheComponents: true,
  poweredByHeader: false,
  experimental: {
    globalNotFound: true,
    serverActions: {
      bodySizeLimit: "12mb",
    },
  },
  images: {
    remotePatterns: [
      {
        protocol: "https",
        hostname: "images.unsplash.com",
      },
      {
        protocol: "https",
        hostname: "utfs.io",
      },
      {
        protocol: "https",
        hostname: "hebbkx1anhila5yf.public.blob.vercel-storage.com",
      },
      ...r2RemotePatterns,
    ],
  },
  async headers() {
    return [
      {
        source: "/(.*)",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "SAMEORIGIN" },
          {
            key: "Referrer-Policy",
            value: "strict-origin-when-cross-origin",
          },
          {
            key: "Permissions-Policy",
            value: "camera=(), microphone=(), geolocation=()",
          },
        ],
      },
    ];
  },
  async redirects() {
    return [
      // Old service URLs
      {
        source: "/services/international-clients",
        destination: "/foreign-national-buy-to-let-mortgages",
        permanent: true,
      },
      {
        source: "/services/bridging-finance",
        destination: "/bridging-loans",
        permanent: true,
      },
      {
        source: "/services/commercial-mortgages",
        destination: "/commercial-mortgages",
        permanent: true,
      },
      {
        source: "/services/development-funding",
        destination: "/development-finance",
        permanent: true,
      },
      {
        source: "/services/buy-to-let-mortgages",
        destination: "/foreign-national-buy-to-let-mortgages",
        permanent: true,
      },
      {
        source: "/services/care-home-finance",
        destination: "/commercial-mortgages",
        permanent: true,
      },
      {
        source: "/services/property-sourcing",
        destination: "/",
        permanent: true,
      },
      // Other retired URLs
      { source: "/projects", destination: "/case-studies", permanent: true },
      { source: "/blogs", destination: "/blog", permanent: true },
      { source: "/blogs/:slug*", destination: "/blog", permanent: true },
      {
        source: "/resources/privacy-policy",
        destination: "/privacy-policy",
        permanent: true,
      },
      {
        source: "/resources/calculator",
        destination: "/contact-us",
        permanent: true,
      },
      {
        source: "/resources/:path*",
        destination: "/contact-us",
        permanent: true,
      },
      { source: "/get-a-quote", destination: "/contact-us", permanent: true },
      { source: "/contact", destination: "/contact-us", permanent: true },
      { source: "/about", destination: "/about-us", permanent: true },
    ];
  },
};

export default withPayload(withBotId(nextConfig), {
  devBundleServerPackages: false,
});
