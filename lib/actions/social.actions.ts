"use server";

import { eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { socialPosts } from "@/lib/db/schema";
import { auth } from "@/lib/auth";
import { isStaff, canPerformAction } from "@/lib/permissions";
import { publishArticleToSocial } from "@/lib/social/autopost";
import {
  SOCIAL_PLATFORMS,
  type SocialPlatform,
  type SocialPostRecord,
  type SocialPostStatus,
} from "@/lib/social/types";

function mapRow(row: typeof socialPosts.$inferSelect): SocialPostRecord {
  return {
    id: row.id,
    articleId: row.articleId,
    platform: row.platform as SocialPlatform,
    status: row.status as SocialPostStatus,
    messageText: row.messageText ?? null,
    imageUrl: row.imageUrl ?? null,
    externalPostId: row.externalPostId ?? null,
    errorMessage: row.errorMessage ?? null,
    postedAt: row.postedAt ? row.postedAt.toISOString() : null,
    updatedAt: row.updatedAt.toISOString(),
  };
}

export async function getArticleSocialPostsAction(
  articleId: number
): Promise<SocialPostRecord[]> {
  const session = await auth();
  if (!session?.user || !isStaff(session.user.role)) {
    return [];
  }

  try {
    const rows = await db.query.socialPosts.findMany({
      where: eq(socialPosts.articleId, articleId),
    });
    return rows
      .filter((r) => SOCIAL_PLATFORMS.includes(r.platform as SocialPlatform))
      .map(mapRow);
  } catch (error) {
    console.error("Failed to fetch social posts:", error);
    return [];
  }
}

export async function retrySocialPostAction(
  articleId: number,
  platform: SocialPlatform,
  customCaption?: string
): Promise<{
  success: boolean;
  result?: { status: SocialPostStatus; errorMessage?: string; externalPostId?: string };
  posts?: SocialPostRecord[];
  error?: string;
}> {
  const session = await auth();
  if (!session?.user || !canPerformAction(session.user.role, "publish_article")) {
    return { success: false, error: "Insufficient permissions to publish to social accounts." };
  }

  try {
    const results = await publishArticleToSocial(articleId, [platform], customCaption);
    const updatedRows = await db.query.socialPosts.findMany({
      where: eq(socialPosts.articleId, articleId),
    });
    const first = results[0];
    return {
      success: first ? first.status === "published" : true,
      result: first
        ? {
            status: first.status,
            errorMessage: first.errorMessage,
            externalPostId: first.externalPostId,
          }
        : undefined,
      posts: updatedRows
        .filter((r) => SOCIAL_PLATFORMS.includes(r.platform as SocialPlatform))
        .map(mapRow),
      error: first?.status !== "published" ? first?.errorMessage : undefined,
    };
  } catch (error: any) {
    console.error("Failed to retry social post:", error);
    return { success: false, error: error?.message || "Failed to publish to social account." };
  }
}
