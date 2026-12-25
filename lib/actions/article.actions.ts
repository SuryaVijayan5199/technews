"use server";

import { cache } from "react";
import { db } from "@/lib/db";
import { articles, authors, categories } from "@/lib/db/schema";
import { eq, or, ilike, and, desc, isNotNull, inArray, ne, sql, lte } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { invalidateArticleCache, clearMemoryCache } from "@/lib/cache/revalidate";
import { auth } from "@/lib/auth";
import { uploadBase64ToVercelBlob } from "@/lib/blob";
import { publishArticleToSocial } from "@/lib/social/autopost";
import type { SocialPlatform } from "@/lib/social/types";
import { cleanAuthorName } from "@/lib/utils";
import { ARTICLE_CARD_COLUMNS, STATIC_FALLBACK_CATEGORIES } from "@/lib/constants";

// ─────────────────────────────────────────────
// GET ALL CATEGORIES (for editor dropdown)
// ─────────────────────────────────────────────
export async function getAllCategories() {
  try {
    const all = await db.query.categories.findMany({
      where: eq(categories.isActive, true),
      with: { children: true },
      orderBy: [categories.sortOrder],
    });
    // Return parent categories only (children embedded)
    return all.filter((c: any) => c.parentId === null);
  } catch (error) {
    console.error("Error fetching categories:", error);
    return Object.values(STATIC_FALLBACK_CATEGORIES);
  }
}

// ─────────────────────────────────────────────
// GET ARTICLES BY CATEGORY SLUG
// Includes subcategories automatically
// ─────────────────────────────────────────────
const CATEGORY_SLUG_ALIASES: Record<string, string> = {
  robotics: "robotic",
  "smart-home": "home",
};

export async function getArticlesByCategory(categorySlug: string, limit = 30) {
  await checkAndPublishScheduledArticles();
  const rawSlug = categorySlug.toLowerCase().trim();
  const normalizedSlug = CATEGORY_SLUG_ALIASES[rawSlug] || rawSlug;
  let categoryObj: any = null;

  try {
    categoryObj = await db.query.categories.findFirst({
      where: ilike(categories.slug, normalizedSlug),
    });
  } catch (dbErr) {
    console.warn("Database query failed for category findFirst, using fallback:", dbErr);
  }

  if (!categoryObj && STATIC_FALLBACK_CATEGORIES[normalizedSlug]) {
    categoryObj = STATIC_FALLBACK_CATEGORIES[normalizedSlug];
  }

  if (!categoryObj) return { category: null, articles: [] };

  try {
    const result = await db.query.articles.findMany({
      where: and(
        eq(articles.status, "published"),
        isNotNull(articles.publishedAt),
        or(
          eq(articles.categoryId, categoryObj.id),
          sql`${categoryObj.id} = ANY(${articles.secondaryCategoryIds})`
        )
      ),
      columns: ARTICLE_CARD_COLUMNS,
      with: { author: true, category: true },
      orderBy: [desc(articles.publishedAt)],
      limit,
    });

    return { category: categoryObj, articles: result as any };
  } catch (error) {
    console.error("Error fetching articles by category:", error);
    return { category: categoryObj, articles: [] };
  }
}

export async function getArticlesByCategoryPaginated(
  categorySlug: string,
  page = 1,
  pageSize = 7
) {
  const rawSlug = categorySlug.toLowerCase().trim();
  const normalizedSlug = CATEGORY_SLUG_ALIASES[rawSlug] || rawSlug;
  let categoryObj: any = null;

  try {
    categoryObj = await db.query.categories.findFirst({
      where: ilike(categories.slug, normalizedSlug),
    });
  } catch (dbErr) {
    console.warn("Database query failed for category findFirst in paginated, using fallback:", dbErr);
  }

  if (!categoryObj && STATIC_FALLBACK_CATEGORIES[normalizedSlug]) {
    categoryObj = STATIC_FALLBACK_CATEGORIES[normalizedSlug];
  }

  if (!categoryObj) {
    return { category: null, articles: [], totalArticles: 0, totalPages: 0, currentPage: 1 };
  }

  try {
    const whereClause = and(
      eq(articles.status, "published"),
      isNotNull(articles.publishedAt),
      or(
        eq(articles.categoryId, categoryObj.id),
        sql`${categoryObj.id} = ANY(${articles.secondaryCategoryIds})`
      )
    );

    const [{ count }] = await db
      .select({ count: sql<number>`count(*)` })
      .from(articles)
      .where(whereClause);

    const totalArticles = Number(count || 0);
    const totalPages = Math.max(1, Math.ceil(totalArticles / pageSize));
    const currentPage = Math.min(Math.max(1, page), totalPages);
    const offset = (currentPage - 1) * pageSize;

    const result = await db.query.articles.findMany({
      where: whereClause,
      columns: ARTICLE_CARD_COLUMNS,
      with: { author: true, category: true },
      orderBy: [desc(articles.publishedAt)],
      limit: pageSize,
      offset,
    });

    return {
      category: categoryObj,
      articles: result as any[],
      totalArticles,
      totalPages,
      currentPage,
    };
  } catch (error) {
    console.error("Error fetching paginated articles by category:", error);
    return {
      category: categoryObj,
      articles: [],
      totalArticles: 0,
      totalPages: 1,
      currentPage: 1,
    };
  }
}


// ─────────────────────────────────────────────
// GET LATEST 3 ARTICLES FOR ALL ACTIVE TOPICS (DYNAMIC)
// ─────────────────────────────────────────────
export async function getArticlesGroupedByTopics() {
  try {
    await checkAndPublishScheduledArticles();
    const activeCategories = await db.query.categories.findMany({
      where: eq(categories.isActive, true),
      orderBy: [categories.sortOrder],
    });

    const categoryTopicResults = await Promise.all(
      activeCategories.map(async (catObj: any) => {
        const catArticles = await db.query.articles.findMany({
          where: and(
            eq(articles.status, "published"),
            isNotNull(articles.publishedAt),
            eq(articles.categoryId, catObj.id)
          ),
          columns: ARTICLE_CARD_COLUMNS,
          with: { author: true, category: true },
          orderBy: [desc(articles.publishedAt)],
          limit: 3,
        });

        return {
          category: catObj,
          articles: catArticles,
        };
      })
    );

    return categoryTopicResults.filter((item: any) => item.articles.length > 0);
  } catch (error) {
    console.error("Error fetching articles grouped by topics:", error);
    return [];
  }
}


// ─────────────────────────────────────────────
// HELPERS
// ─────────────────────────────────────────────
function generateSlug(title: string): string {
  return title
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, "")
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-")
    .trim()
    .substring(0, 200);
}

function estimateReadingTime(html: string): number {
  const words = html.replace(/<[^>]*>/g, "").split(/\s+/).length;
  return Math.max(1, Math.ceil(words / 200));
}

async function sanitizeHeroImage(image?: string | null): Promise<string | null> {
  if (!image) return null;
  if (image.startsWith("data:image/")) {
    try {
      const uploadedUrl = await uploadBase64ToVercelBlob(image, "hero");
      if (uploadedUrl) return uploadedUrl;
    } catch (err) {
      console.error("Failed to auto-upload base64 hero image to Vercel Blob:", err);
    }
  }
  return image;
}

async function sanitizeContentHtml(html?: string | null): Promise<string | null> {
  if (!html) return null;
  const base64Regex = /src=["'](data:image\/[^"']+)["']/gi;
  let match;
  let sanitizedHtml = html;

  const base64Images: string[] = [];
  while ((match = base64Regex.exec(html)) !== null) {
    if (match[1]) {
      base64Images.push(match[1]);
    }
  }

  if (base64Images.length === 0) return html;

  for (const imgBase64 of base64Images) {
    try {
      const uploadedUrl = await uploadBase64ToVercelBlob(imgBase64, "inline");
      if (uploadedUrl) {
        sanitizedHtml = sanitizedHtml.replaceAll(imgBase64, uploadedUrl);
      }
    } catch (uploadErr) {
      console.error("Failed to upload inline content image to Vercel Blob:", uploadErr);
    }
  }

  return sanitizedHtml;
}

// NOTE: Local Excel backup is disabled in production (Vercel filesystem is read-only).
// Use the authenticated /api/backup/export endpoint for on-demand backups.
async function updateExcelBackupFile() {
  // No-op: removed to prevent EROFS crashes on Vercel and full-table scan overhead.
  // Backups are available via the authenticated GET /api/backup/export route.
}

export async function getAuthorsList() {
  try {
    return await db.query.authors.findMany({
      orderBy: [authors.displayName],
    });
  } catch (error) {
    console.error("Error fetching authors list:", error);
    return [];
  }
}

// ─────────────────────────────────────────────
// CREATE ARTICLE
// ─────────────────────────────────────────────
export async function createArticle(data: {
  title: string;
  excerpt: string;
  contentHtml: string;
  heroImage?: string;
  heroImageAlt?: string;
  heroImageCaption?: string;
  seoTitle?: string;
  seoDescription?: string;
  customSlug?: string;
  canonicalUrl?: string;
  sources?: string;
  categorySlug: string;
  secondaryCategoryIds?: number[];
  status: string;
  authorId?: number;
  isFeatured?: boolean;
  isTopStories?: boolean;
  isEditorsPick?: boolean;
  isInFocus?: boolean;
  isBreaking?: boolean;
  isTrending?: boolean;
  isLatest?: boolean;
  isBriefing?: boolean;
  isGlobalBriefing?: boolean;
  isExclusive?: boolean;
  publishedAt?: Date | string | null;
  scheduledAt?: Date | string | null;
  socialPlatforms?: SocialPlatform[];
  socialCaption?: string;
}) {
  const session = await auth();
  if (!session?.user?.id) {
    return { success: false, error: "Not authenticated" };
  }

  // Prevent subscribers from publishing directly
  const { isStaff, canPerformAction } = await import("@/lib/permissions");
  if (!isStaff(session.user.role)) {
    return { success: false, error: "Staff access required to create articles." };
  }
  if (data.status === "published" && !canPerformAction(session.user.role, "publish_article")) {
    // Downgrade to pending_review for non-publishers
    data = { ...data, status: "pending_review" };
  }

  try {
    let authorIdToAssign: number | null = null;

    if (data.authorId) {
      const explicitAuthor = await db.query.authors.findFirst({
        where: eq(authors.id, data.authorId),
      });
      if (explicitAuthor) {
        authorIdToAssign = explicitAuthor.id;
      }
    }

    if (!authorIdToAssign) {
      // Get or create author record for this user
      let author = await db.query.authors.findFirst({
        where: eq(authors.userId, session.user.id),
      });

      if (!author) {
        const baseSlug = (
          session.user.email
            ?.split("@")[0]
            .toLowerCase()
            .replace(/[^a-z0-9]/g, "-") || `author`
        ).substring(0, 80);

        let authorSlug = baseSlug;
        const existingAuthorSlug = await db.query.authors.findFirst({
          where: eq(authors.slug, authorSlug),
        });
        if (existingAuthorSlug) {
          authorSlug = `${baseSlug}-${Date.now()}`;
        }

        const [newAuthor] = await db
          .insert(authors)
          .values({
            userId: session.user.id,
            displayName: cleanAuthorName(session.user.name ?? session.user.email?.split("@")[0] ?? "Editor"),
            slug: authorSlug,
            avatar: session.user.image ?? `https://api.dicebear.com/9.x/avataaars/svg?seed=${encodeURIComponent(session.user.email || "author")}`,
          })
          .returning();
        author = newAuthor;
      }
      authorIdToAssign = author.id;
    }

    // Look up category
    const category = await db.query.categories.findFirst({
      where: eq(categories.slug, data.categorySlug),
    });

    // Generate a unique slug or use custom
    let slug = data.customSlug ? generateSlug(data.customSlug) : generateSlug(data.title);
    const existing = await db.query.articles.findFirst({
      where: eq(articles.slug, slug),
    });
    if (existing) {
      slug = `${slug}-${Date.now()}`;
    }

    const isScheduled = data.status === "scheduled";
    let scheduledAt: Date | null = null;
    let publishedAt: Date | null = null;

    if (isScheduled) {
      scheduledAt = data.scheduledAt
        ? new Date(data.scheduledAt)
        : data.publishedAt
        ? new Date(data.publishedAt)
        : new Date(Date.now() + 24 * 60 * 60 * 1000);
      publishedAt = null;
    } else {
      publishedAt = data.publishedAt
        ? new Date(data.publishedAt)
        : data.status === "published"
        ? new Date()
        : null;
      scheduledAt = data.scheduledAt ? new Date(data.scheduledAt) : null;
    }

    const [article] = await db
      .insert(articles)
      .values({
        title: data.title,
        slug,
        excerpt: data.excerpt || null,
        contentHtml: await sanitizeContentHtml(data.contentHtml),
        heroImage: await sanitizeHeroImage(data.heroImage),
        heroImageAlt: data.heroImageAlt || null,
        heroImageCaption: data.heroImageCaption || null,
        seoTitle: data.seoTitle || null,
        seoDescription: data.seoDescription || null,
        canonicalUrl: data.canonicalUrl || null,
        authorId: authorIdToAssign,
        categoryId: category?.id ?? null,
        secondaryCategoryIds: data.secondaryCategoryIds && data.secondaryCategoryIds.length > 0 ? data.secondaryCategoryIds : null,
        status: data.status as any,
        isFeatured: !!data.isFeatured,
        isTopStories: !!data.isTopStories,
        isEditorsPick: !!data.isEditorsPick,
        isInFocus: !!data.isInFocus,
        isBreaking: !!data.isBreaking,
        isTrending: !!data.isTrending,
        isLatest: data.isLatest ? true : !(data.isFeatured || data.isTopStories || data.isEditorsPick || data.isInFocus || data.isBreaking || data.isTrending || data.isBriefing || data.isGlobalBriefing || data.isExclusive),
        isBriefing: !!data.isBriefing,
        isGlobalBriefing: !!data.isGlobalBriefing,
        isExclusive: !!data.isExclusive,
        publishedAt: publishedAt ?? null,
        scheduledAt: scheduledAt ?? null,
        readingTimeMinutes: estimateReadingTime(data.contentHtml ?? ""),
      })
      .returning();

    let parentCatSlug: string | undefined = undefined;
    if (category?.parentId) {
      const parentCat = await db.query.categories.findFirst({
        where: eq(categories.id, category.parentId),
      });
      if (parentCat) parentCatSlug = parentCat.slug;
    }

    // Only invalidate public caches if the article is published!
    // Drafts, pending reviews, and scheduled articles do not exist on the public site and must not burn ISR writes.
    if (data.status === "published") {
      let secSlugs: string[] = [];
      if (data.secondaryCategoryIds && data.secondaryCategoryIds.length > 0) {
        const secCats = await db.query.categories.findMany({
          where: inArray(categories.id, data.secondaryCategoryIds),
        });
        secSlugs = secCats.map((sc) => sc.slug);
      }

      await invalidateArticleCache({
        articleId: article.id,
        articleSlug: article.slug,
        categorySlug: data.categorySlug,
        oldCategorySlug: parentCatSlug,
        authorId: authorIdToAssign,
        secondaryCategorySlugs: secSlugs,
      });

      if (data.socialPlatforms && data.socialPlatforms.length > 0) {
        const articleIdToShare = article.id;
        const platformsToShare = data.socialPlatforms;
        const captionToShare = data.socialCaption;
        after(async () => {
          try {
            await publishArticleToSocial(articleIdToShare, platformsToShare, captionToShare);
          } catch (err) {
            console.error("Social auto-post failed on createArticle:", err);
          }
        });
      }
    }

    await updateExcelBackupFile();
    return { success: true, article };
  } catch (error) {
    console.error("Error creating article:", error);
    return { success: false, error: "Failed to create article" };
  }
}

// ─────────────────────────────────────────────
// GET ARTICLES (Dashboard)
// ─────────────────────────────────────────────
export async function deleteArticleAction(id: number) {
  const session = await auth();
  if (!session?.user) return { success: false, error: "Not authenticated" };
  const { canPerformAction } = await import("@/lib/permissions");
  if (!canPerformAction(session.user.role, "delete_article")) {
    return { success: false, error: "Insufficient permissions to delete articles." };
  }

  try {
    const existing = await db.query.articles.findFirst({ where: eq(articles.id, id), with: { category: true } });
    await db.delete(articles).where(eq(articles.id, id));
    if (existing && existing.status === "published") {
      await invalidateArticleCache({
        articleId: id,
        articleSlug: existing.slug,
        categorySlug: existing.category?.slug,
        authorId: existing.authorId ?? undefined,
      });
    }
    await updateExcelBackupFile();
    return { success: true };
  } catch (error) {
    console.error("Error deleting article:", error);
    return { success: false, error: "Failed to delete article" };
  }
}

export async function searchPublicArticles(query: string, limit = 5) {
  if (!query || query.trim().length === 0) return [];
  try {
    const q = `%${query.trim()}%`;
    const results = await db.query.articles.findMany({
      where: and(
        eq(articles.status, "published"),
        isNotNull(articles.publishedAt),
        or(ilike(articles.title, q), ilike(articles.excerpt, q))
      ),
      columns: ARTICLE_CARD_COLUMNS,
      with: { author: true, category: true },
      orderBy: [desc(articles.publishedAt)],
      limit,
    });
    return results;
  } catch (error) {
    console.error("Error searching articles:", error);
    return [];
  }
}

let lastScheduledCheckTimestamp = 0;
const SCHEDULED_CHECK_COOLDOWN_MS = 60 * 1000; // 60 seconds throttle to save Neon DB compute

/**
 * Automatically checks for scheduled articles whose scheduled release time has arrived,
 * publishes them, and invalidates all associated caches.
 * Uses a 60-second memory cooldown across serverless invocations to protect Neon compute.
 */
export async function checkAndPublishScheduledArticles(force = false) {
  const nowMs = Date.now();
  if (!force && nowMs - lastScheduledCheckTimestamp < SCHEDULED_CHECK_COOLDOWN_MS) {
    return { success: true, count: 0, throttled: true };
  }
  lastScheduledCheckTimestamp = nowMs;

  try {
    const now = new Date();
    const dueArticles = await db.query.articles.findMany({
      where: and(
        eq(articles.status, "scheduled"),
        isNotNull(articles.scheduledAt),
        lte(articles.scheduledAt, now)
      ),
      columns: {
        id: true,
        slug: true,
        scheduledAt: true,
        categoryId: true,
        authorId: true,
        secondaryCategoryIds: true,
      },
      with: {
        category: true,
      },
    });

    if (!dueArticles || dueArticles.length === 0) {
      return { success: true, count: 0 };
    }

    const affectedCategories = new Set<string>();
    const affectedArticles: { categorySlug: string; slug: string }[] = [];

    for (const item of dueArticles) {
      await db
        .update(articles)
        .set({
          status: "published",
          publishedAt: item.scheduledAt || now,
          updatedAt: now,
        })
        .where(eq(articles.id, item.id));

      if (item.category?.slug) {
        affectedCategories.add(item.category.slug);
        affectedArticles.push({ categorySlug: item.category.slug, slug: item.slug });
      }

      if (item.secondaryCategoryIds && item.secondaryCategoryIds.length > 0) {
        const secCats = await db.query.categories.findMany({
          where: inArray(categories.id, item.secondaryCategoryIds),
        });
        secCats.forEach((sc) => affectedCategories.add(sc.slug));
      }
    }

    // Purge in-memory listing cache so new queries immediately pick up newly published stories
    clearMemoryCache();

    // Targeted ISR revalidations: ONLY homepage, affected categories, and published articles
    try {
      revalidatePath("/");
      for (const catSlug of affectedCategories) {
        revalidatePath(`/${catSlug}`);
      }
      for (const a of affectedArticles) {
        revalidatePath(`/${a.categorySlug}/${a.slug}`);
      }
    } catch {
      // outside server action context
    }

    const dueArticleIds = dueArticles.map((item) => item.id);
    if (dueArticleIds.length > 0) {
      const dispatchScheduled = async () => {
        for (const dueId of dueArticleIds) {
          try {
            await publishArticleToSocial(dueId);
          } catch (err) {
            console.error(`Social auto-post failed for scheduled article ${dueId}:`, err);
          }
        }
      };
      try {
        after(dispatchScheduled);
      } catch {
        void dispatchScheduled();
      }
    }

    return { success: true, count: dueArticles.length };
  } catch (error) {
    console.error("Error auto-publishing scheduled articles:", error);
    return { success: false, error: String(error), count: 0 };
  }
}

export async function getArticles(search: string = "", tab: string = "all") {
  try {
    await checkAndPublishScheduledArticles(true);

    const conditions = [];

    if (search) {
      conditions.push(
        or(
          ilike(articles.title, `%${search}%`),
          ilike(articles.excerpt, `%${search}%`)
        )
      );
    }

    if (tab !== "all") {
      if (tab === "featured") {
        conditions.push(eq(articles.isFeatured, true));
      } else {
        conditions.push(eq(articles.status, tab as any));
      }
    }

    const whereClause =
      conditions.length > 0 ? and(...conditions) : undefined;

    const results = await db.query.articles.findMany({
      where: whereClause,
      columns: ARTICLE_CARD_COLUMNS,
      with: {
        author: { with: { user: true } },
        category: true,
      },
      orderBy: [desc(articles.createdAt)],
    });

    return results;
  } catch (error) {
    console.error("Error fetching articles:", error);
    return [];
  }
}

export async function toggleFeaturedArticleAction(id: number, isFeatured: boolean) {
  const session = await auth();
  const { isStaff } = await import("@/lib/permissions");
  if (!session?.user || !isStaff(session.user.role)) {
    return { success: false, error: "Unauthorized" };
  }

  try {
    await db
      .update(articles)
      .set({ isFeatured, updatedAt: new Date() })
      .where(eq(articles.id, id));

    await invalidateArticleCache({
      articleId: id,
    });

    return { success: true };
  } catch (error: any) {
    console.error("Error toggling featured article:", error);
    return { success: false, error: error.message || "Failed to update featured status" };
  }
}

// ─────────────────────────────────────────────
// PUBLIC HOMEPAGE QUERIES
// ─────────────────────────────────────────────
// ─────────────────────────────────────────────
// PUBLIC HOMEPAGE QUERIES
// ─────────────────────────────────────────────
export async function getBreakingArticle() {
  try {
    const result = await db.query.articles.findFirst({
      where: and(
        eq(articles.status, "published"),
        eq(articles.isBreaking, true),
        isNotNull(articles.publishedAt)
      ),
      columns: ARTICLE_CARD_COLUMNS,
      with: { author: true, category: true },
      orderBy: [desc(articles.publishedAt)],
    });
    return result ?? null;
  } catch (error) {
    console.error("Error fetching breaking article:", error);
    return null;
  }
}

export async function getBreakingArticles(limit = 10): Promise<any[]> {
  try {
    const flagged = await db.query.articles.findMany({
      where: and(
        eq(articles.status, "published"),
        eq(articles.isBreaking, true),
        isNotNull(articles.publishedAt)
      ),
      columns: ARTICLE_CARD_COLUMNS,
      with: { author: true, category: true },
      orderBy: [desc(articles.publishedAt)],
      limit,
    });

    if (flagged.length >= 3) return flagged;

    const latest = await db.query.articles.findMany({
      where: and(
        eq(articles.status, "published"),
        isNotNull(articles.publishedAt)
      ),
      columns: ARTICLE_CARD_COLUMNS,
      with: { author: true, category: true },
      orderBy: [desc(articles.publishedAt)],
      limit,
    });

    const existingIds = new Set((flagged as any[]).map((a: any) => a.id));
    const fallback = (latest as any[]).filter((a: any) => !existingIds.has(a.id));
    return [...flagged, ...fallback].slice(0, limit) as any;
  } catch (error) {
    console.error("Error fetching breaking articles:", error);
    return [];
  }
}

export async function getFeaturedArticles(limit = 5): Promise<any[]> {
  try {
    await checkAndPublishScheduledArticles();
    // First, fetch articles explicitly flagged as featured
    const flagged = await db.query.articles.findMany({
      where: and(
        eq(articles.status, "published"),
        eq(articles.isFeatured, true)
      ),
      columns: ARTICLE_CARD_COLUMNS,
      with: { author: true, category: true },
      orderBy: [desc(articles.publishedAt), desc(articles.createdAt)],
      limit,
    });

    if (flagged.length >= limit) return flagged as any;

    // Fill remaining slots with latest published articles
    const existingIds = new Set((flagged as any[]).map((a: any) => a.id));
    const latest = await db.query.articles.findMany({
      where: eq(articles.status, "published"),
      columns: ARTICLE_CARD_COLUMNS,
      with: { author: true, category: true },
      orderBy: [desc(articles.publishedAt), desc(articles.createdAt)],
      limit: limit * 2,
    });

    const fallback = (latest as any[]).filter((a: any) => !existingIds.has(a.id));
    return [...flagged, ...fallback].slice(0, limit) as any;
  } catch (error) {
    console.error("Error fetching featured articles:", error);
    return [];
  }
}

export async function getEditorsPicks(limit = 4): Promise<any[]> {
  try {
    const flagged = await db.query.articles.findMany({
      where: and(
        eq(articles.status, "published"),
        eq(articles.isEditorsPick, true),
        eq(articles.isExclusive, false),
        eq(articles.isInFocus, false),
        isNotNull(articles.publishedAt)
      ),
      columns: ARTICLE_CARD_COLUMNS,
      with: { author: true, category: true },
      orderBy: [desc(articles.publishedAt)],
      limit,
    });

    if (flagged.length >= limit) return flagged as any;

    // Fallback if not enough flagged: fetch published articles sorted by publishedAt (excluding exclusive and in-focus)
    const latest = await db.query.articles.findMany({
      where: and(
        eq(articles.status, "published"),
        eq(articles.isExclusive, false),
        eq(articles.isInFocus, false),
        isNotNull(articles.publishedAt)
      ),
      columns: ARTICLE_CARD_COLUMNS,
      with: { author: true, category: true },
      orderBy: [desc(articles.publishedAt)],
      limit: limit * 2,
    });

    const existingIds = new Set((flagged as any[]).map((a: any) => a.id));
    const fallback = (latest as any[]).filter((a: any) => !existingIds.has(a.id));
    return [...flagged, ...fallback].slice(0, limit) as any;
  } catch (error) {
    console.error("Error fetching editor's picks:", error);
    return [];
  }
}

export async function getExclusiveArticles(limit = 4): Promise<any[]> {
  try {
    const exclusive = await db.query.articles.findMany({
      where: and(
        eq(articles.status, "published"),
        eq(articles.isExclusive, true),
        isNotNull(articles.publishedAt)
      ),
      columns: ARTICLE_CARD_COLUMNS,
      with: { author: true, category: true },
      orderBy: [desc(articles.publishedAt)],
      limit,
    });

    return exclusive as any;
  } catch (error) {
    console.error("Error fetching exclusive articles:", error);
    return [];
  }
}

export async function getAuthorStories(authorSlug = "bibhu", limit = 4): Promise<any[]> {
  try {
    const author = await db.query.authors.findFirst({
      where: eq(authors.slug, authorSlug),
    });

    if (author) {
      const authorArts = await db.query.articles.findMany({
        where: and(
          eq(articles.status, "published"),
          eq(articles.authorId, author.id),
          isNotNull(articles.publishedAt)
        ),
        columns: ARTICLE_CARD_COLUMNS,
        with: { author: true, category: true },
        orderBy: [desc(articles.publishedAt)],
        limit,
      });

      if (authorArts.length > 0) return authorArts as any;
    }

    return await getEditorsPicks(limit);
  } catch (error) {
    console.error("Error fetching author stories:", error);
    return [];
  }
}

export async function getCryptoStories(limit = 4): Promise<any[]> {
  try {
    const cryptoCat = await db.query.categories.findFirst({
      where: ilike(categories.slug, "crypto"),
    });

    if (cryptoCat) {
      const cryptoArts = await db.query.articles.findMany({
        where: and(
          eq(articles.status, "published"),
          eq(articles.categoryId, cryptoCat.id),
          isNotNull(articles.publishedAt)
        ),
        columns: ARTICLE_CARD_COLUMNS,
        with: { author: true, category: true },
        orderBy: [desc(articles.publishedAt)],
        limit,
      });

      if (cryptoArts.length > 0) return cryptoArts as any;
    }
    return [];
  } catch (error) {
    console.error("Error fetching crypto stories:", error);
    return [];
  }
}

export async function getTopStories(limit = 6): Promise<any[]> {
  try {
    const flagged = await db.query.articles.findMany({
      where: and(
        eq(articles.status, "published"),
        eq(articles.isTopStories, true),
        isNotNull(articles.publishedAt)
      ),
      columns: ARTICLE_CARD_COLUMNS,
      with: { author: true, category: true },
      orderBy: [desc(articles.publishedAt)],
      limit,
    });

    if (flagged.length >= limit) return flagged as any;

    const fallbackArticles = await db.query.articles.findMany({
      where: and(
        eq(articles.status, "published"),
        isNotNull(articles.publishedAt)
      ),
      columns: ARTICLE_CARD_COLUMNS,
      with: { author: true, category: true },
      orderBy: [desc(articles.publishedAt)],
      limit: limit * 2,
    });

    const existingIds = new Set((flagged as any[]).map((a: any) => a.id));
    const fallback = (fallbackArticles as any[]).filter((a: any) => !existingIds.has(a.id));
    return [...flagged, ...fallback].slice(0, limit) as any;
  } catch (error) {
    console.error("Error fetching top stories:", error);
    return [];
  }
}

export async function getInFocusStories(limit = 4): Promise<any[]> {
  try {
    const inFocus = await db.query.articles.findMany({
      where: and(
        eq(articles.status, "published"),
        eq(articles.isInFocus, true),
        isNotNull(articles.publishedAt)
      ),
      columns: ARTICLE_CARD_COLUMNS,
      with: { author: true, category: true },
      orderBy: [desc(articles.publishedAt)],
      limit,
    });

    return inFocus as any;
  } catch (error) {
    console.error("Error fetching in-focus stories:", error);
    return [];
  }
}

export async function getMostReadArticles(limit = 6): Promise<any[]> {
  try {
    const mostRead = await db.query.articles.findMany({
      where: and(
        eq(articles.status, "published"),
        isNotNull(articles.publishedAt)
      ),
      columns: ARTICLE_CARD_COLUMNS,
      with: { author: true, category: true },
      orderBy: [desc(articles.viewCount), desc(articles.publishedAt)],
      limit,
    });

    return mostRead as any;
  } catch (error) {
    console.error("Error fetching most read articles:", error);
    return [];
  }
}

export async function getRelatedArticles(
  currentArticleId: number,
  categorySlug?: string,
  limit = 3
): Promise<any[]> {
  try {
    let categoryId: number | undefined;
    if (categorySlug) {
      const normalizedSlug = categorySlug.toLowerCase().trim();
      const cat = await db.query.categories.findFirst({
        where: eq(categories.slug, normalizedSlug),
      });
      categoryId = cat?.id ?? STATIC_FALLBACK_CATEGORIES[normalizedSlug]?.id;
    }

    const conditions: any[] = [
      eq(articles.status, "published"),
      isNotNull(articles.publishedAt),
      ne(articles.id, currentArticleId),
    ];

    if (categoryId) {
      conditions.push(eq(articles.categoryId, categoryId));
    }

    let results = await db.query.articles.findMany({
      where: and(...conditions),
      columns: ARTICLE_CARD_COLUMNS,
      with: { author: true, category: true },
      orderBy: [desc(articles.publishedAt)],
      limit,
    });

    if (results.length < limit) {
      const fallback = await db.query.articles.findMany({
        where: and(
          eq(articles.status, "published"),
          isNotNull(articles.publishedAt),
          ne(articles.id, currentArticleId)
        ),
        columns: ARTICLE_CARD_COLUMNS,
        with: { author: true, category: true },
        orderBy: [desc(articles.publishedAt)],
        limit: limit * 2,
      });
      const existingIds = new Set((results as any[]).map((a: any) => a.id));
      const needed = (fallback as any[]).filter((a: any) => !existingIds.has(a.id));
      results = [...results, ...needed].slice(0, limit);
    }

    return results as any;
  } catch (error) {
    console.error("Error fetching related articles:", error);
    return [];
  }
}

export async function getLatestArticles(limit = 6, categorySlug?: string): Promise<any[]> {
  try {
    await checkAndPublishScheduledArticles();
    // 1. Fetch articles explicitly flagged as isLatest
    const flagged = await db.query.articles.findMany({
      where: and(
        eq(articles.status, "published"),
        eq(articles.isLatest, true),
        isNotNull(articles.publishedAt)
      ),
      columns: ARTICLE_CARD_COLUMNS,
      with: { author: true, category: true },
      orderBy: [desc(articles.publishedAt)],
      limit,
    });

    if (flagged.length >= limit) {
      if (categorySlug) return (flagged as any[]).filter((a: any) => a.category?.slug === categorySlug) as any;
      return flagged as any;
    }

    // 2. Fallback: published articles sorted by publishedAt DESC
    const fallback = await db.query.articles.findMany({
      where: and(
        eq(articles.status, "published"),
        isNotNull(articles.publishedAt)
      ),
      columns: ARTICLE_CARD_COLUMNS,
      with: { author: true, category: true },
      orderBy: [desc(articles.publishedAt)],
      limit: limit * 2,
    });

    const existingIds = new Set((flagged as any[]).map((a: any) => a.id));
    const extra = (fallback as any[]).filter((a: any) => !existingIds.has(a.id));
    const combined = [...flagged, ...extra].slice(0, limit);

    if (categorySlug) {
      return (combined as any[]).filter((a: any) => a.category?.slug === categorySlug) as any;
    }

    return combined as any;
  } catch (error) {
    console.error("Error fetching latest articles:", error);
    return [];
  }
}

const lastViewIncrementMap = new Map<number, number>();
const BOT_REGEX = /bot|spider|crawl|slurp|facebookexternalhit|whatsapp|telegram|twitterbot|pinterest|googlebot|bingbot|yandex|duckduckgo|baiduspider|headless|semrush|ahrefs/i;

export async function incrementArticleViewCount(articleId: number): Promise<void> {
  try {
    if (!articleId) return;

    // Filter out bots and search crawlers to save Neon DB compute hours
    try {
      const { headers } = await import("next/headers");
      const h = await headers();
      const ua = h.get("user-agent") || "";
      if (BOT_REGEX.test(ua)) return;
    } catch {
      // outside request context or during static generation
    }

    const now = Date.now();
    const last = lastViewIncrementMap.get(articleId) || 0;
    // Throttle write to once every 60 seconds per article per serverless instance
    // Protects Neon DB compute hours and free tier limits from traffic spikes
    if (now - last < 60000) return;
    lastViewIncrementMap.set(articleId, now);

    // Evict old entries periodically to prevent memory growth
    if (lastViewIncrementMap.size > 200) {
      for (const [id, time] of lastViewIncrementMap.entries()) {
        if (now - time > 120000) lastViewIncrementMap.delete(id);
      }
    }

    await db
      .update(articles)
      .set({ viewCount: sql`${articles.viewCount} + 1` })
      .where(eq(articles.id, articleId));
  } catch (error) {
    // Non-critical background operation — suppress to prevent unhandled rejection
  }
}

export async function getTrendingArticles(limit = 4): Promise<any[]> {
  try {
    await checkAndPublishScheduledArticles();

    // 1. Fetch articles explicitly flagged as trending, prioritizing recent ones
    const flagged = await db.query.articles.findMany({
      where: and(
        eq(articles.status, "published"),
        eq(articles.isTrending, true),
        isNotNull(articles.publishedAt)
      ),
      columns: ARTICLE_CARD_COLUMNS,
      with: { author: true, category: true },
      orderBy: [desc(articles.publishedAt), desc(articles.viewCount)],
      limit,
    });

    if (flagged.length >= limit) return flagged as any;

    // 2. Fallback: recent published articles with highest views
    const latest = await db.query.articles.findMany({
      where: and(
        eq(articles.status, "published"),
        isNotNull(articles.publishedAt)
      ),
      columns: ARTICLE_CARD_COLUMNS,
      with: { author: true, category: true },
      orderBy: [desc(articles.publishedAt), desc(articles.viewCount)],
      limit: limit * 3,
    });

    const existingIds = new Set((flagged as any[]).map((a: any) => a.id));
    const fallback = (latest as any[]).filter((a: any) => !existingIds.has(a.id));
    return [...flagged, ...fallback].slice(0, limit) as any;
  } catch (error) {
    console.error("Error fetching trending articles:", error);
    return [];
  }
}

export async function getBriefingArticles(limit = 5): Promise<any[]> {
  try {
    const flagged = await db.query.articles.findMany({
      where: and(
        eq(articles.status, "published"),
        eq(articles.isBriefing, true),
        isNotNull(articles.publishedAt)
      ),
      columns: ARTICLE_CARD_COLUMNS,
      with: { author: true, category: true },
      orderBy: [desc(articles.publishedAt)],
      limit,
    });

    if (flagged.length >= limit) return flagged as any;

    const latest = await db.query.articles.findMany({
      where: and(
        eq(articles.status, "published"),
        isNotNull(articles.publishedAt)
      ),
      columns: ARTICLE_CARD_COLUMNS,
      with: { author: true, category: true },
      orderBy: [desc(articles.publishedAt)],
      limit: limit * 2,
    });

    const existingIds = new Set((flagged as any[]).map((a: any) => a.id));
    const fallback = (latest as any[]).filter((a: any) => !existingIds.has(a.id));
    return [...flagged, ...fallback].slice(0, limit) as any;
  } catch (error) {
    console.error("Error fetching briefing articles:", error);
    return [];
  }
}

export async function getGlobalBriefingArticles(limit = 3): Promise<any[]> {
  try {
    const flagged = await db.query.articles.findMany({
      where: and(
        eq(articles.status, "published"),
        eq(articles.isGlobalBriefing, true),
        isNotNull(articles.publishedAt)
      ),
      columns: ARTICLE_CARD_COLUMNS,
      with: { author: true, category: true },
      orderBy: [desc(articles.publishedAt)],
      limit,
    });

    if (flagged.length >= limit) return flagged as any;

    const latest = await db.query.articles.findMany({
      where: and(
        eq(articles.status, "published"),
        isNotNull(articles.publishedAt)
      ),
      columns: ARTICLE_CARD_COLUMNS,
      with: { author: true, category: true },
      orderBy: [desc(articles.publishedAt)],
      limit: limit * 2,
    });

    const existingIds = new Set((flagged as any[]).map((a: any) => a.id));
    const fallback = (latest as any[]).filter((a: any) => !existingIds.has(a.id));
    return [...flagged, ...fallback].slice(0, limit) as any;
  } catch (error) {
    console.error("Error fetching global briefing articles:", error);
    return [];
  }
}

export const getArticleBySlug = cache(async (slug: string) => {
  if (!slug) return null;
  try {
    const article = await db.query.articles.findFirst({
      where: eq(articles.slug, slug),
      with: {
        author: {
          with: {
            user: true,
          },
        },
        category: true,
      },
    });

    if (
      article &&
      article.status === "scheduled" &&
      article.scheduledAt &&
      new Date(article.scheduledAt) <= new Date()
    ) {
      await db
        .update(articles)
        .set({
          status: "published",
          publishedAt: article.scheduledAt,
          updatedAt: new Date(),
        })
        .where(eq(articles.id, article.id));

      await invalidateArticleCache({
        articleId: article.id,
        articleSlug: article.slug,
        categorySlug: article.category?.slug,
      });

      return {
        ...article,
        status: "published",
        publishedAt: article.scheduledAt,
      };
    }

    return article;
  } catch (error) {
    console.error("Error fetching article by slug:", error);
    return null;
  }
});

// ─────────────────────────────────────────────
// GET ARTICLE BY ID (for editing)
// ─────────────────────────────────────────────
export async function getArticleById(id: number) {
  try {
    const article = await db.query.articles.findFirst({
      where: eq(articles.id, id),
      with: {
        author: true,
        category: true,
      },
    });
    return article ?? null;
  } catch (error) {
    console.error("Error fetching article by id:", error);
    return null;
  }
}

// ─────────────────────────────────────────────
// UPDATE ARTICLE (Edit action)
// ─────────────────────────────────────────────
export async function updateArticleAction(
  id: number,
  data: {
    title: string;
    excerpt: string;
    contentHtml: string;
    heroImage?: string;
    heroImageAlt?: string;
    heroImageCaption?: string;
    seoTitle?: string;
    seoDescription?: string;
    customSlug?: string;
    canonicalUrl?: string;
    sources?: string;
    categorySlug: string;
    secondaryCategoryIds?: number[];
    status: string;
    authorId?: number;
    isFeatured?: boolean;
    isTopStories?: boolean;
    isEditorsPick?: boolean;
    isInFocus?: boolean;
    isBreaking?: boolean;
    isTrending?: boolean;
    isLatest?: boolean;
    isBriefing?: boolean;
    isGlobalBriefing?: boolean;
    isExclusive?: boolean;
    publishedAt?: Date | string | null;
    scheduledAt?: Date | string | null;
    socialPlatforms?: SocialPlatform[];
    socialCaption?: string;
  }
) {
  const session = await auth();
  if (!session?.user?.id) {
    return { success: false, error: "Not authenticated" };
  }

  const { isStaff, canPerformAction } = await import("@/lib/permissions");
  if (!isStaff(session.user.role)) {
    return { success: false, error: "Staff access required." };
  }
  if (data.status === "published" && !canPerformAction(session.user.role, "publish_article")) {
    data = { ...data, status: "pending_review" };
  }

  try {
    const category = await db.query.categories.findFirst({
      where: eq(categories.slug, data.categorySlug),
    });

    const existingArticle = await db.query.articles.findFirst({
      where: eq(articles.id, id),
    });

    if (!existingArticle) {
      return { success: false, error: "Article not found" };
    }

    const wasPublished = existingArticle.status === "published";
    const isNowPublished = data.status === "published";
    const isNowScheduled = data.status === "scheduled";

    let scheduledAt: Date | null = existingArticle.scheduledAt;
    let publishedAt: Date | null = existingArticle.publishedAt;

    if (isNowScheduled) {
      scheduledAt = data.scheduledAt
        ? new Date(data.scheduledAt)
        : data.publishedAt
        ? new Date(data.publishedAt)
        : existingArticle.scheduledAt ?? new Date(Date.now() + 24 * 60 * 60 * 1000);
      if (!wasPublished) {
        publishedAt = null;
      }
    } else if (isNowPublished) {
      publishedAt = data.publishedAt
        ? new Date(data.publishedAt)
        : !wasPublished
        ? new Date()
        : existingArticle.publishedAt ?? new Date();
    } else {
      publishedAt = data.publishedAt
        ? new Date(data.publishedAt)
        : existingArticle.publishedAt;
      if (data.scheduledAt !== undefined) {
        scheduledAt = data.scheduledAt ? new Date(data.scheduledAt) : null;
      }
    }

    let newSlug = data.customSlug ? generateSlug(data.customSlug) : existingArticle.slug;
    if (data.customSlug) {
      const slugConflict = await db.query.articles.findFirst({
        where: and(eq(articles.slug, newSlug), ne(articles.id, id)),
      });
      if (slugConflict) {
        newSlug = `${newSlug}-${Date.now()}`;
      }
    }

    const updatePayload: any = {
      title: data.title,
      slug: newSlug,
      excerpt: data.excerpt || null,
      contentHtml: await sanitizeContentHtml(data.contentHtml),
      heroImage: await sanitizeHeroImage(data.heroImage),
      heroImageAlt: data.heroImageAlt || null,
      heroImageCaption: data.heroImageCaption || null,
      seoTitle: data.seoTitle || null,
      seoDescription: data.seoDescription || null,
      canonicalUrl: data.canonicalUrl || null,
      categoryId: category?.id ?? null,
      secondaryCategoryIds: data.secondaryCategoryIds && data.secondaryCategoryIds.length > 0 ? data.secondaryCategoryIds : null,
      status: data.status as any,
      isFeatured: !!data.isFeatured,
      isTopStories: !!data.isTopStories,
      isEditorsPick: !!data.isEditorsPick,
      isInFocus: !!data.isInFocus,
      isBreaking: !!data.isBreaking,
      isTrending: !!data.isTrending,
      isLatest: data.isLatest ? true : !(data.isFeatured || data.isTopStories || data.isEditorsPick || data.isInFocus || data.isBreaking || data.isTrending || data.isBriefing || data.isGlobalBriefing || data.isExclusive),
      isBriefing: !!data.isBriefing,
      isGlobalBriefing: !!data.isGlobalBriefing,
      isExclusive: !!data.isExclusive,
      publishedAt,
      scheduledAt,
      readingTimeMinutes: estimateReadingTime(data.contentHtml ?? ""),
      updatedAt: new Date(),
    };

    if (data.authorId) {
      updatePayload.authorId = data.authorId;
    }

    const [updated] = await db
      .update(articles)
      .set(updatePayload)
      .where(eq(articles.id, id))
      .returning();

    // Only invalidate public caches if the article was or now is published!
    // Draft-to-draft or draft-to-scheduled edits do not touch the live public website and must not burn ISR writes.
    if (existingArticle.status === "published" || data.status === "published") {
      const oldCategory = await db.query.categories.findFirst({ where: eq(categories.id, existingArticle.categoryId ?? 0) });
      let secSlugs: string[] = [];
      if (data.secondaryCategoryIds && data.secondaryCategoryIds.length > 0) {
        const secCats = await db.query.categories.findMany({
          where: inArray(categories.id, data.secondaryCategoryIds),
        });
        secSlugs = secCats.map((sc) => sc.slug);
      }

      await invalidateArticleCache({
        articleId: updated.id,
        articleSlug: updated.slug,
        categorySlug: data.categorySlug,
        oldCategorySlug: oldCategory?.slug,
        authorId: updated.authorId ?? undefined,
        secondaryCategorySlugs: secSlugs,
      });

      if (!wasPublished && isNowPublished && data.socialPlatforms && data.socialPlatforms.length > 0) {
        const articleIdToShare = updated.id;
        const platformsToShare = data.socialPlatforms;
        const captionToShare = data.socialCaption;
        after(async () => {
          try {
            await publishArticleToSocial(articleIdToShare, platformsToShare, captionToShare);
          } catch (err) {
            console.error("Social auto-post failed on updateArticleAction:", err);
          }
        });
      }
    }

    await updateExcelBackupFile();
    return { success: true, article: updated };
  } catch (error) {
    console.error("Error updating article:", error);
    return { success: false, error: "Failed to update article" };
  }
}

export async function bumpArticlePublishDateAction(id: number) {
  const session = await auth();
  const { isStaff } = await import("@/lib/permissions");
  if (!session?.user || !isStaff(session.user.role)) {
    return { success: false, error: "Unauthorized" };
  }

  try {
    const existing = await db.query.articles.findFirst({
      where: eq(articles.id, id),
      with: { category: true },
    });
    if (!existing) return { success: false, error: "Article not found" };

    const now = new Date();
    await db
      .update(articles)
      .set({ publishedAt: now, updatedAt: now, status: "published" })
      .where(eq(articles.id, id));

    await invalidateArticleCache({
      articleId: id,
      articleSlug: existing.slug,
      categorySlug: existing.category?.slug,
      authorId: existing.authorId ?? undefined,
    });

    await updateExcelBackupFile();
    return { success: true, publishedAt: now };
  } catch (error: any) {
    console.error("Error bumping article publish date:", error);
    return { success: false, error: error.message || "Failed to bump publish date" };
  }
}

export async function getTopPublishedArticleParams(limit = 200) {
  try {
    const list = await db.query.articles.findMany({
      where: and(eq(articles.status, "published"), isNotNull(articles.publishedAt)),
      columns: { slug: true },
      with: { category: true },
      orderBy: [desc(articles.publishedAt)],
      limit,
    });
    return list
      .filter((a: any) => a.category?.slug && a.slug)
      .map((a: any) => ({
        category: a.category.slug,
        slug: a.slug,
      }));
  } catch {
    return [];
  }
}



