import type { MetadataRoute } from "next";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: "*",
        allow: ["/", "/tentang", "/katalog", "/tarif", "/keunggulan", "/partner"],
        disallow: ["/admin", "/login"],
      },
    ],
    sitemap: "https://caruhuntrans.com/sitemap.xml",
  };
}
