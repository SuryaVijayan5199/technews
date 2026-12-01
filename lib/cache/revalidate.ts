import { clearMemoryCache } from "./cached-queries";
import { revalidatePath } from "next/cache";

export { clearMemoryCache };

export interface ArticleInvalidationParams {
  articleId: number;
  articleSlug?: string | null;
  categorySlug?: string | null;
  oldCategorySlug?: string | null;
  authorId?: number | null;
  authorSlug?: string | null;
  secondaryCategorySlugs?: string[];
}

/**
 * Targeted cache invalidation when an article is created, updated, published, or deleted.
 * Clears Node.js RAM cache and triggers targeted revalidatePath ONLY for the affected pages.
 * NOTE: Never call revalidatePath with "layout" on (website) — that purges all 150+ articles
 * and causes massive Vercel ISR write spikes.
 */
export async function invalidateArticleCache(params: ArticleInvalidationParams) {
  clearMemoryCache();
  try {
    // Revalidate homepage and curated showcase section pages
    revalidatePath("/");
    revalidatePath("/editors-picks");
    revalidatePath("/in-focus");
    revalidatePath("/exclusive");

    // Helper to revalidate category and any known aliases
    const revalidateCat = (slug?: string | null) => {
      if (!slug) return;
      const cleanSlug = slug.toLowerCase().trim();
      revalidatePath(`/${cleanSlug}`);
      if (cleanSlug === "robotic") revalidatePath("/robotics");
      if (cleanSlug === "robotics") revalidatePath("/robotic");
      if (cleanSlug === "home") revalidatePath("/smart-home");
      if (cleanSlug === "smart-home") revalidatePath("/home");
    };

    // Revalidate current category page
    revalidateCat(params.categorySlug);

    // Revalidate old category page if category was changed
    if (params.oldCategorySlug && params.oldCategorySlug !== params.categorySlug) {
      revalidateCat(params.oldCategorySlug);
    }

    // Revalidate secondary categories if any
    if (params.secondaryCategorySlugs && params.secondaryCategorySlugs.length > 0) {
      for (const secSlug of params.secondaryCategorySlugs) {
        if (secSlug && secSlug !== params.categorySlug) {
          revalidateCat(secSlug);
        }
      }
    }

    // Revalidate the specific article page
    if (params.articleSlug && params.categorySlug) {
      revalidatePath(`/${params.categorySlug}/${params.articleSlug}`);
    }
  } catch (err) {
    // Ignore outside server action context or during static generation
  }
}


/**
 * Invalidate category cache when category metadata changes.
 */
export async function invalidateCategoryCache(categorySlug: string) {
  clearMemoryCache();
}

/**
 * Invalidate author cache when author bio or details update.
 */
export async function invalidateAuthorCache(authorId: number, authorSlug?: string | null) {
  clearMemoryCache();
}

/**
 * Invalidate comment cache for a specific article.
 */
export async function invalidateCommentCache(articleId: number) {
  clearMemoryCache(`article-comments-${articleId}`);
}

