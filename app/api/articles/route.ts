import { NextRequest, NextResponse } from "next/server";
import { and, desc, eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { articles, categories } from "@/lib/db/schema";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const searchParams = req.nextUrl.searchParams;
    const rawLimit = Number.parseInt(searchParams.get("limit") || "20", 10);
    const limit = Number.isFinite(rawLimit) ? Math.min(Math.max(rawLimit, 1), 100) : 20;
    const categorySlug = searchParams.get("category")?.trim().toLowerCase();

    const conditions = [eq(articles.status, "published")];

    if (categorySlug) {
      const cat = await db.query.categories.findFirst({
        where: eq(categories.slug, categorySlug),
        columns: { id: true },
      });
      if (!cat) {
        return NextResponse.json({ articles: [], count: 0 });
      }
      conditions.push(eq(articles.categoryId, cat.id));
    }

    const rows = await db.query.articles.findMany({
      where: and(...conditions),
      orderBy: [desc(articles.publishedAt), desc(articles.createdAt)],
      limit,
      columns: {
        id: true,
        slug: true,
        title: true,
        excerpt: true,
        heroImage: true,
        publishedAt: true,
        readingTimeMinutes: true,
        viewCount: true,
      },
      with: {
        category: { columns: { slug: true, name: true } },
        author: { columns: { slug: true, displayName: true } },
      },
    });

    const data = rows.map((row) => ({
      id: row.id,
      slug: row.slug,
      title: row.title,
      excerpt: row.excerpt,
      heroImage: row.heroImage,
      category: row.category?.name || "Technology",
      categorySlug: row.category?.slug || "news",
      author: row.author?.displayName || "TechCrest Editorial",
      publishedAt: row.publishedAt,
      readingTimeMinutes: row.readingTimeMinutes || 5,
      viewCount: row.viewCount,
    }));

    return NextResponse.json(
      { articles: data, count: data.length },
      {
        headers: {
          "Cache-Control": "public, s-maxage=60, stale-while-revalidate=120",
        },
      }
    );
  } catch (err) {
    console.error("Failed to fetch articles API:", err);
    return NextResponse.json({ error: "Failed to load articles" }, { status: 500 });
  }
}
