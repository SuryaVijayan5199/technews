import type { MetadataRoute } from "next";
import { desc, eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { articles, categories } from "@/lib/db/schema";
import { siteConfig } from "@/config/site";
import { BUYING_GUIDES } from "@/lib/guides-data";

export const dynamic = "force-dynamic";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const baseUrl = siteConfig.url;
  const now = new Date();

  const staticRoutes: MetadataRoute.Sitemap = [
    { url: baseUrl, lastModified: now, changeFrequency: "hourly", priority: 1.0 },
    { url: `${baseUrl}/editors-picks`, lastModified: now, changeFrequency: "daily", priority: 0.9 },
    { url: `${baseUrl}/in-focus`, lastModified: now, changeFrequency: "daily", priority: 0.9 },
    { url: `${baseUrl}/exclusive`, lastModified: now, changeFrequency: "daily", priority: 0.9 },
    { url: `${baseUrl}/buying-guides`, lastModified: now, changeFrequency: "weekly", priority: 0.8 },
    ...BUYING_GUIDES.map((guide) => ({
      url: `${baseUrl}/buying-guides/${guide.slug}`,
      lastModified: now,
      changeFrequency: "weekly" as const,
      priority: 0.7,
    })),
    { url: `${baseUrl}/deals`, lastModified: now, changeFrequency: "daily", priority: 0.7 },
    { url: `${baseUrl}/videos`, lastModified: now, changeFrequency: "weekly", priority: 0.6 },
    { url: `${baseUrl}/advertise`, lastModified: now, changeFrequency: "monthly", priority: 0.5 },
    { url: `${baseUrl}/about`, lastModified: now, changeFrequency: "monthly", priority: 0.5 },
    { url: `${baseUrl}/contact`, lastModified: now, changeFrequency: "monthly", priority: 0.5 },
    { url: `${baseUrl}/editorial-policy`, lastModified: now, changeFrequency: "monthly", priority: 0.3 },
    { url: `${baseUrl}/privacy`, lastModified: now, changeFrequency: "monthly", priority: 0.3 },
    { url: `${baseUrl}/terms`, lastModified: now, changeFrequency: "monthly", priority: 0.3 },
    { url: `${baseUrl}/cookies`, lastModified: now, changeFrequency: "monthly", priority: 0.3 },
    { url: `${baseUrl}/affiliate-disclosure`, lastModified: now, changeFrequency: "monthly", priority: 0.3 },
  ];

  let categoryRoutes: MetadataRoute.Sitemap = [];
  let articleRoutes: MetadataRoute.Sitemap = [];

  try {
    const [activeCats, publishedArticles] = await Promise.all([
      db.query.categories.findMany({
        where: eq(categories.isActive, true),
        columns: { slug: true, updatedAt: true },
        orderBy: [categories.sortOrder],
      }),
      db.query.articles.findMany({
        where: eq(articles.status, "published"),
        orderBy: [desc(articles.publishedAt), desc(articles.createdAt)],
        limit: 1000,
        columns: { slug: true, updatedAt: true, publishedAt: true },
        with: { category: { columns: { slug: true } } },
      }),
    ]);

    categoryRoutes = activeCats.map((cat) => ({
      url: `${baseUrl}/${cat.slug}`,
      lastModified: cat.updatedAt || now,
      changeFrequency: "daily",
      priority: 0.85,
    }));

    articleRoutes = publishedArticles.map((art) => {
      const catSlug = art.category?.slug || "news";
      return {
        url: `${baseUrl}/${catSlug}/${art.slug}`,
        lastModified: art.updatedAt || art.publishedAt || now,
        changeFrequency: "weekly",
        priority: 0.8,
      };
    });
  } catch (err) {
    console.error("Failed to fetch dynamic sitemap entries:", err);
  }

  return [...staticRoutes, ...categoryRoutes, ...articleRoutes];
}
