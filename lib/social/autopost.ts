import { and, eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { articles, socialPosts } from "@/lib/db/schema";
import { siteConfig } from "@/config/site";
import {
  SOCIAL_PLATFORMS,
  type SocialPlatform,
  type SocialPostStatus,
} from "./types";

const META_GRAPH_VERSION = "v22.0";

interface DispatchResult {
  platform: SocialPlatform;
  status: SocialPostStatus;
  externalPostId?: string;
  errorMessage?: string;
  messageText: string;
  imageUrl: string | null;
}

async function callMetaGraph(
  path: string,
  body: Record<string, string>
): Promise<{ ok: true; data: any } | { ok: false; error: string }> {
  const params = new URLSearchParams(body);
  const res = await fetch(
    `https://graph.facebook.com/${META_GRAPH_VERSION}/${path}`,
    {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: params.toString(),
    }
  );
  const json = await res.json().catch(() => ({}));
  if (!res.ok) {
    const msg = json?.error?.message || `Meta Graph API HTTP ${res.status}`;
    return { ok: false, error: msg };
  }
  return { ok: true, data: json };
}

async function resolveMetaPageToken(
  rawToken: string,
  pageId?: string
): Promise<string> {
  if (!pageId) return rawToken;
  try {
    const res = await fetch(
      `https://graph.facebook.com/${META_GRAPH_VERSION}/${pageId}?fields=access_token&access_token=${encodeURIComponent(rawToken)}`
    );
    const json = await res.json().catch(() => ({}));
    if (
      res.ok &&
      typeof json?.access_token === "string" &&
      json.access_token.length > 0
    ) {
      return json.access_token;
    }
  } catch {
    // Fall back to the configured token if it is already a Page Access Token
  }
  return rawToken;
}

async function waitForInstagramContainer(
  creationId: string,
  token: string,
  maxAttempts = 8
): Promise<{ ready: true } | { ready: false; error: string }> {
  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    const res = await fetch(
      `https://graph.facebook.com/${META_GRAPH_VERSION}/${creationId}?fields=status_code,status&access_token=${encodeURIComponent(token)}`
    );
    const json = await res.json().catch(() => ({}));
    const code = String(json?.status_code || "").toUpperCase();

    if (code === "FINISHED" || code === "PUBLISHED") {
      return { ready: true };
    }
    if (code === "ERROR" || code === "EXPIRED") {
      return {
        ready: false,
        error: json?.status || `Instagram media container status: ${code}`,
      };
    }

    await new Promise((resolve) => setTimeout(resolve, 2000));
  }
  return {
    ready: false,
    error: "Timed out waiting for Instagram media container processing.",
  };
}

async function postToFacebook(
  description: string,
  articleUrl: string,
  imageUrl: string | null
): Promise<DispatchResult> {
  const messageText = `${description}\n\n${articleUrl}`;
  const rawToken = process.env.META_PAGE_ACCESS_TOKEN?.trim();
  const pageId = process.env.META_FACEBOOK_PAGE_ID?.trim();

  if (!rawToken || !pageId) {
    return {
      platform: "facebook",
      status: "skipped",
      messageText,
      imageUrl,
      errorMessage:
        "Missing META_PAGE_ACCESS_TOKEN or META_FACEBOOK_PAGE_ID.",
    };
  }

  try {
    const token = await resolveMetaPageToken(rawToken, pageId);
    const result = imageUrl
      ? await callMetaGraph(`${pageId}/photos`, {
          url: imageUrl,
          message: messageText,
          access_token: token,
        })
      : await callMetaGraph(`${pageId}/feed`, {
          message: description,
          link: articleUrl,
          access_token: token,
        });

    if (!result.ok) {
      return {
        platform: "facebook",
        status: "failed",
        messageText,
        imageUrl,
        errorMessage: result.error,
      };
    }

    return {
      platform: "facebook",
      status: "published",
      messageText,
      imageUrl,
      externalPostId: result.data?.post_id || result.data?.id || undefined,
    };
  } catch (err: any) {
    return {
      platform: "facebook",
      status: "failed",
      messageText,
      imageUrl,
      errorMessage: err?.message || "Unexpected Facebook API error.",
    };
  }
}

async function postToInstagram(
  description: string,
  articleUrl: string,
  imageUrl: string | null
): Promise<DispatchResult> {
  const caption = `${description}\n\n${articleUrl}`;
  const rawToken = process.env.META_PAGE_ACCESS_TOKEN?.trim();
  const igUserId = process.env.META_INSTAGRAM_BUSINESS_ID?.trim();
  const pageId = process.env.META_FACEBOOK_PAGE_ID?.trim();

  if (!rawToken || !igUserId) {
    return {
      platform: "instagram",
      status: "skipped",
      messageText: caption,
      imageUrl,
      errorMessage:
        "Missing META_PAGE_ACCESS_TOKEN or META_INSTAGRAM_BUSINESS_ID.",
    };
  }

  if (!imageUrl) {
    return {
      platform: "instagram",
      status: "skipped",
      messageText: caption,
      imageUrl: null,
      errorMessage: "Instagram requires an uploaded cover image.",
    };
  }

  try {
    const token = await resolveMetaPageToken(rawToken, pageId);
    const container = await callMetaGraph(`${igUserId}/media`, {
      image_url: imageUrl,
      caption,
      access_token: token,
    });

    if (!container.ok || !container.data?.id) {
      return {
        platform: "instagram",
        status: "failed",
        messageText: caption,
        imageUrl,
        errorMessage: !container.ok
          ? container.error
          : "Meta did not return a media container ID.",
      };
    }

    const readyCheck = await waitForInstagramContainer(
      String(container.data.id),
      token
    );
    if (!readyCheck.ready) {
      return {
        platform: "instagram",
        status: "failed",
        messageText: caption,
        imageUrl,
        errorMessage: readyCheck.error,
      };
    }

    const published = await callMetaGraph(`${igUserId}/media_publish`, {
      creation_id: String(container.data.id),
      access_token: token,
    });

    if (!published.ok) {
      return {
        platform: "instagram",
        status: "failed",
        messageText: caption,
        imageUrl,
        errorMessage: published.error,
      };
    }

    return {
      platform: "instagram",
      status: "published",
      messageText: caption,
      imageUrl,
      externalPostId: published.data?.id || undefined,
    };
  } catch (err: any) {
    return {
      platform: "instagram",
      status: "failed",
      messageText: caption,
      imageUrl,
      errorMessage: err?.message || "Unexpected Instagram API error.",
    };
  }
}

async function recordSocialPost(articleId: number, result: DispatchResult) {
  const now = new Date();
  await db
    .insert(socialPosts)
    .values({
      articleId,
      platform: result.platform,
      status: result.status,
      messageText: result.messageText,
      imageUrl: result.imageUrl,
      externalPostId: result.externalPostId ?? null,
      errorMessage: result.errorMessage ?? null,
      postedAt: result.status === "published" ? now : null,
      updatedAt: now,
    })
    .onConflictDoUpdate({
      target: [socialPosts.articleId, socialPosts.platform],
      set: {
        status: result.status,
        messageText: result.messageText,
        imageUrl: result.imageUrl,
        externalPostId: result.externalPostId ?? null,
        errorMessage: result.errorMessage ?? null,
        postedAt: result.status === "published" ? now : null,
        updatedAt: now,
      },
    });
}

export async function publishArticleToSocial(
  articleId: number,
  requestedPlatforms: SocialPlatform[] = [...SOCIAL_PLATFORMS],
  customCaption?: string
): Promise<DispatchResult[]> {
  const validPlatforms = Array.from(
    new Set(
      requestedPlatforms.filter((p): p is SocialPlatform =>
        SOCIAL_PLATFORMS.includes(p)
      )
    )
  );
  if (validPlatforms.length === 0) return [];

  const article = await db.query.articles.findFirst({
    where: eq(articles.id, articleId),
    columns: {
      id: true,
      slug: true,
      title: true,
      seoTitle: true,
      heroImage: true,
      status: true,
    },
    with: {
      category: { columns: { slug: true } },
    },
  });

  if (!article || article.status !== "published") {
    return [];
  }

  const categorySlug = article.category?.slug || "news";
  const articleUrl = `${siteConfig.url}/${categorySlug}/${article.slug}`;
  const description = (
    customCaption?.trim() ||
    article.seoTitle?.trim() ||
    article.title
  ).trim();
  const imageUrl = article.heroImage?.trim() || null;

  const autoPostEnabled = process.env.SOCIAL_AUTOPOST_ENABLED === "true";

  const results: DispatchResult[] = [];
  const toDispatch: SocialPlatform[] = [];

  for (const platform of validPlatforms) {
    const existing = await db.query.socialPosts.findFirst({
      where: and(
        eq(socialPosts.articleId, articleId),
        eq(socialPosts.platform, platform)
      ),
    });

    if (existing?.status === "published") {
      continue;
    }

    if (!autoPostEnabled) {
      const skipped: DispatchResult = {
        platform,
        status: "skipped",
        messageText: `${description}\n\n${articleUrl}`,
        imageUrl,
        errorMessage:
          "Auto-post disabled. Set SOCIAL_AUTOPOST_ENABLED=true in environment variables.",
      };
      await recordSocialPost(articleId, skipped);
      results.push(skipped);
      continue;
    }

    toDispatch.push(platform);
  }

  if (toDispatch.length === 0) {
    return results;
  }

  const settled = await Promise.allSettled(
    toDispatch.map((platform) =>
      platform === "facebook"
        ? postToFacebook(description, articleUrl, imageUrl)
        : postToInstagram(description, articleUrl, imageUrl)
    )
  );

  for (let i = 0; i < settled.length; i++) {
    const platform = toDispatch[i];
    const outcome = settled[i];
    const res: DispatchResult =
      outcome.status === "fulfilled"
        ? outcome.value
        : {
            platform,
            status: "failed",
            messageText: description,
            imageUrl,
            errorMessage:
              outcome.reason?.message || "Unexpected dispatch failure.",
          };

    try {
      await recordSocialPost(articleId, res);
    } catch (dbErr) {
      console.error(`Failed to record social_posts row for ${platform}:`, dbErr);
    }
    results.push(res);
  }

  return results;
}
