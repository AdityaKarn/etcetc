import type { MetadataRoute } from "next";
import { site } from "@/lib/site";

export default function robots(): MetadataRoute.Robots {
  // While the site holds sample content, keep search engines out altogether.
  if (site.previewNotice) return { rules: { userAgent: "*", disallow: "/" } };
  return { rules: { userAgent: "*", allow: "/", disallow: ["/admin", "/booking", "/api"] }, sitemap: `${site.url}/sitemap.xml` };
}
