export const SOCIAL_PLATFORMS = ["facebook", "instagram", "x"] as const;

export type SocialPlatform = (typeof SOCIAL_PLATFORMS)[number];

export type SocialPostStatus = "published" | "failed" | "skipped";

export const SOCIAL_PLATFORM_META: Record<
  SocialPlatform,
  { label: string; shortLabel: string; hint: string }
> = {
  facebook: {
    label: "Facebook Page",
    shortLabel: "Facebook",
    hint: "Posts uploaded cover image + SEO title + article link",
  },
  instagram: {
    label: "Instagram",
    shortLabel: "Instagram",
    hint: "Publishes uploaded cover image + SEO title + link caption",
  },
  x: {
    label: "X (Twitter)",
    shortLabel: "X",
    hint: "Tweets SEO title + article link (shows cover image card)",
  },
};

export interface SocialPostRecord {
  id: number;
  articleId: number;
  platform: SocialPlatform;
  status: SocialPostStatus;
  messageText: string | null;
  imageUrl: string | null;
  externalPostId: string | null;
  errorMessage: string | null;
  postedAt: string | null;
  updatedAt: string;
}
