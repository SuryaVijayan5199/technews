import { NextResponse } from "next/server";
import { desc, eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { articles } from "@/lib/db/schema";
import { siteConfig } from "@/config/site";

export const dynamic = "force-dynamic";

function escapeXml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

export async function GET() {
  let feedItems: Array<{
    title: string;
    link: string;
    guid: string;
    pubDate: string;
    description: string;
    category: string;
    author: string;
  }> = [];

  try {
    const rows = await db.query.articles.findMany({
      where: eq(articles.status, "published"),
      orderBy: [desc(articles.publishedAt), desc(articles.createdAt)],
      limit: 50,
      columns: {
        slug: true,
        title: true,
        excerpt: true,
        publishedAt: true,
        createdAt: true,
      },
      with: {
        category: { columns: { slug: true, name: true } },
        author: { columns: { displayName: true } },
      },
    });

    feedItems = rows.map((row) => {
      const catSlug = row.category?.slug || "news";
      const link = `${siteConfig.url}/${catSlug}/${row.slug}`;
      const pubDate = new Date(row.publishedAt || row.createdAt).toUTCString();
      return {
        title: row.title,
        link,
        guid: link,
        pubDate,
        description: row.excerpt || row.title,
        category: row.category?.name || "Technology",
        author: row.author?.displayName || "TechCrest Editorial",
      };
    });
  } catch (err) {
    console.error("Failed to build RSS feed from DB:", err);
  }

  const lastBuildDate = feedItems[0]?.pubDate || new Date().toUTCString();

  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom" xmlns:dc="http://purl.org/dc/elements/1.1/">
  <channel>
    <title>${escapeXml(siteConfig.name)} — ${escapeXml(siteConfig.tagline)}</title>
    <link>${escapeXml(siteConfig.url)}</link>
    <description>${escapeXml(siteConfig.description)}</description>
    <language>en-us</language>
    <lastBuildDate>${escapeXml(lastBuildDate)}</lastBuildDate>
    <atom:link href="${escapeXml(siteConfig.url)}/feed.xml" rel="self" type="application/rss+xml" />
    ${feedItems
      .map(
        (item) => `<item>
      <title>${escapeXml(item.title)}</title>
      <link>${escapeXml(item.link)}</link>
      <guid isPermaLink="true">${escapeXml(item.guid)}</guid>
      <pubDate>${escapeXml(item.pubDate)}</pubDate>
      <category>${escapeXml(item.category)}</category>
      <dc:creator>${escapeXml(item.author)}</dc:creator>
      <description>${escapeXml(item.description)}</description>
    </item>`
      )
      .join("\n    ")}
  </channel>
</rss>`;

  return new NextResponse(xml, {
    headers: {
      "Content-Type": "application/rss+xml; charset=utf-8",
      "Cache-Control": "public, s-maxage=300, stale-while-revalidate=600",
    },
  });
}
