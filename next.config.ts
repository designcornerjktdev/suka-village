import type { NextConfig } from "next";
import { INDEXABLE } from "./lib/site-url";

/* The brief renamed "Stay" to "Rooms" and gave rooms readable slugs. The old
   paths still land somewhere useful. Temporary until launch, so a browser
   that has seen them does not cache the move forever. */
const movedRooms = [
  ["mainVilla", "main-villa"],
  ["familyCabin", "family-cabin"],
  ["singleCabin", "single-cabin"],
] as const;

/* Pages a search engine must never list say so in a header as well as in
   their own metadata, so it holds for anything served under the path: a 404,
   a redirect, a file. */
const hidden = (value: string) => [{ key: "X-Robots-Tag", value }];

/* On every response. HSTS only counts over HTTPS: browsers ignore it on plain
   HTTP. DOKU's pop-up and the map are pages we frame, so X-Frame-Options
   (who may frame us) does not touch them. */
const security = [
  { key: "Strict-Transport-Security", value: "max-age=31536000" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "SAMEORIGIN" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
];

const nextConfig: NextConfig = {
  poweredByHeader: false,
  /* Shared build hosts (Hostinger) report dozens of CPUs but cap threads per
     account; one worker per CPU exhausts that cap and the build aborts with
     "OS can't spawn worker thread". A few workers is plenty for this site. */
  experimental: {
    cpus: 2,
  },
  /* `next dev` refuses other origins by default. A Cloudflare quick tunnel
     lets DOKU's sandbox reach a local server for payment notifications.
     Dev only: production builds ignore this. */
  allowedDevOrigins: ["*.trycloudflare.com"],
  /* AVIF where the browser takes it (most phones now), WebP otherwise: the
     same photographs at a fraction of the bytes. */
  images: {
    formats: ["image/avif", "image/webp"],
    qualities: [75],
  },
  headers() {
    return [
      { source: "/:path*", headers: security },
      { source: "/admin/:path*", headers: hidden("noindex, nofollow") },
      /* Order status and booking lookup. /[lang]/booking itself stays open. */
      { source: "/:lang(id|en)/booking/:rest+", headers: hidden("noindex") },
      /* Without SITE_URL this is a preview, and nothing on it is indexed. */
      ...(INDEXABLE ? [] : [{ source: "/:path*", headers: hidden("noindex, nofollow") }]),
    ];
  },
  redirects() {
    return [
      /* The admin has no dashboard: it opens on the bookings. */
      { source: "/admin", destination: "/admin/bookings", permanent: false },
      { source: "/:lang(id|en)/stay", destination: "/:lang/rooms", permanent: false },
      ...movedRooms.map(([from, to]) => ({
        source: `/:lang(id|en)/stay/${from}`,
        destination: `/:lang/rooms/${to}`,
        permanent: false,
      })),
    ];
  },
};

export default nextConfig;
