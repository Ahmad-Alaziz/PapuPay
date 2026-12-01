import type { MetadataRoute } from "next";
import { siteConfig } from "@/lib/site";

const robots = (): MetadataRoute.Robots => {
  return {
    rules: { userAgent: "*", allow: "/", disallow: "/api/" },
    sitemap: `${siteConfig.url}/sitemap.xml`,
    host: siteConfig.url,
  };
};

export default robots;
