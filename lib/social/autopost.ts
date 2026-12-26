import crypto from "node:crypto";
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

function rfc3986Encode(value: string): string {
  return encodeURIComponent(value).replace(
    /[!'()*]/g,
    (ch) => `%${ch.charCodeAt(0).toString(16).toUpperCase()}`
  );
}

function truncateText(text: string, maxLen: number): string {
  const clean = text.replace(/\s+/g, " ").trim();
  if (clean.length <= maxLen) return clean;
  return `${clean.slice(0, Math.max(0, maxLen - 1)).trimEnd()}…`;
}

function buildXAuthHeader(
  method: string,
  url: string,
  creds: {
    apiKey: string;
    apiSecret: string;
    accessToken: string;
    accessTokenSecret: string;
  }
): string {
  const oauthParams: Record<string, string> = {
    oauth_consumer_key: creds.apiKey,
    oauth_nonce: crypto.randomBytes(16).toString("hex"),
    oauth_signature_method: "HMAC-SHA1",
    oauth_timestamp: Math.floor(Date.now() / 1000).toString(),
    oauth_token: creds.accessToken,
    oauth_version: "1.0",
  };

  const paramString = Object.keys(oauthParams)
    .sort()
    .map((k) => `${rfc3986Encode(k)}=${rfc3986Encode(oauthParams[k])}`)
    .join("&");

  const baseString = [
    method.toUpperCase(),
    rfc3986Encode(url),
    rfc3986Encode(paramString),
  ].join("&");

  const signingKey = `${rfc3986Encode(creds.apiSecret)}&${rfc3986Encode(
    creds.accessTokenSecret
  )}`;

  const signature = crypto
    .createHmac("sha1", signingKey)
    .update(baseString)
    .digest("base64");

  oauthParams.oauth_signature = signature;

  const headerValue = Object.keys(oauthParams)
    .sort()
    .map((k) => `${rfc3986Encode(k)}="${rfc3986Encode(oauthParams[k])}"`)
    .join(", ");

  return `OAuth ${headerValue}`;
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
    const msg =
      json?.error?.message || `Meta Graph API HTTP ${res.status}`;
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
    if (res.ok && typeof json?.access_token === "string" && json.access_token.length > 0) {
      return json.access_token;
    }
  } catch {
    // Fall back to the configured token (e.g. if it is already a Page Access Token)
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
  return { ready: false, error: "Timed out waiting for Instagram media container processing." };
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
        errorMessage:
          !container.ok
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

async function postToX(
  description: string,
  articleUrl: string,
  imageUrl: string | null
): Promise<DispatchResult> {
  // X counts every URL as 23 characters via t.co + 1 newline character
  const shortDesc = truncateText(description, 280 - 23 - 1);
  const tweetText = `${shortDesc}\n${articleUrl}`;

  const apiKey = process.env.X_API_KEY?.trim();
  const apiSecret = process.env.X_API_SECRET?.trim();
  const accessToken = process.env.X_ACCESS_TOKEN?.trim();
  const accessTokenSecret = process.env.X_ACCESS_TOKEN_SECRET?.trim();

  if (!apiKey || !apiSecret || !accessToken || !accessTokenSecret) {
    return {
      platform: "x",
      status: "skipped",
      messageText: tweetText,
      imageUrl,
      errorMessage:
        "Missing X_API_KEY, X_API_SECRET, X_ACCESS_TOKEN, or X_ACCESS_TOKEN_SECRET.",
    };
  }

  try {
    const endpoint = "https://api.x.com/2/tweets";
    const authHeader = buildXAuthHeader("POST", endpoint, {
      apiKey,
      apiSecret,
      accessToken,
      accessTokenSecret,
    });

    const res = await fetch(endpoint, {
      method: "POST",
      headers: {
        Authorization: authHeader,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ text: tweetText }),
    });

    const json = await res.json().catch(() => ({}));
    if (!res.ok) {
      const msg =
        json?.detail || json?.title || `X API HTTP ${res.status}`;
      return {
        platform: "x",
        status: "failed",
        messageText: tweetText,
        imageUrl,
        errorMessage: msg,
      };
    }

    return {
      platform: "x",
      status: "published",
      messageText: tweetText,
      imageUrl,
      externalPostId: json?.data?.id || undefined,
    };
  } catch (err: any) {
    return {
      platform: "x",
      status: "failed",
      messageText: tweetText,
      imageUrl,
      errorMessage: err?.message || "Unexpected X API error.",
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
        messageText:
          platform === "x"
            ? `${truncateText(description, 256)}\n${articleUrl}`
            : `${description}\n\n${articleUrl}`,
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
    toDispatch.map((platform) => {
      if (platform === "facebook") {
        return postToFacebook(description, articleUrl, imageUrl);
      }
      if (platform === "instagram") {
        return postToInstagram(description, articleUrl, imageUrl);
      }
      return postToX(description, articleUrl, imageUrl);
    })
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
