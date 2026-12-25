"use client";

import { useState } from "react";
import { Share2, CheckCircle2, AlertTriangle, Clock, RefreshCw, Loader2 } from "lucide-react";
import {
  SOCIAL_PLATFORMS,
  SOCIAL_PLATFORM_META,
  type SocialPlatform,
  type SocialPostRecord,
} from "@/lib/social/types";

interface SocialSharePanelProps {
  idPrefix: string;
  selectedPlatforms: SocialPlatform[];
  onChangePlatforms: (platforms: SocialPlatform[]) => void;
  customCaption: string;
  onChangeCaption: (value: string) => void;
  seoTitle: string;
  articleTitle: string;
  hasHeroImage: boolean;
  articleStatus?: string;
  existingPosts?: SocialPostRecord[];
  onRetryPlatform?: (platform: SocialPlatform) => Promise<void>;
}

export function SocialSharePanel({
  idPrefix,
  selectedPlatforms,
  onChangePlatforms,
  customCaption,
  onChangeCaption,
  seoTitle,
  articleTitle,
  hasHeroImage,
  articleStatus,
  existingPosts = [],
  onRetryPlatform,
}: SocialSharePanelProps) {
  const [retrying, setRetrying] = useState<SocialPlatform | null>(null);

  const togglePlatform = (platform: SocialPlatform) => {
    if (selectedPlatforms.includes(platform)) {
      onChangePlatforms(selectedPlatforms.filter((p) => p !== platform));
    } else {
      onChangePlatforms([...selectedPlatforms, platform]);
    }
  };

  const handleRetry = async (platform: SocialPlatform) => {
    if (!onRetryPlatform) return;
    setRetrying(platform);
    try {
      await onRetryPlatform(platform);
    } finally {
      setRetrying(null);
    }
  };

  const postsByPlatform = new Map<SocialPlatform, SocialPostRecord>();
  for (const post of existingPosts) {
    postsByPlatform.set(post.platform, post);
  }

  const effectiveDescription =
    customCaption.trim() || seoTitle.trim() || articleTitle.trim() || "(SEO Title or Article Title)";

  return (
    <div className="dashboard-editor__field mt-4 border-t border-[var(--color-surface-border)] pt-3">
      <p className="dashboard-editor__label mb-2 text-xs sm:text-sm font-bold text-[var(--color-text-primary)] flex items-center gap-1.5">
        <Share2 className="w-3.5 h-3.5 text-[#2D7FF9]" />
        Social Auto-Publish
      </p>

      <div className="flex flex-col gap-2">
        {SOCIAL_PLATFORMS.map((platform) => {
          const meta = SOCIAL_PLATFORM_META[platform];
          const checked = selectedPlatforms.includes(platform);
          const record = postsByPlatform.get(platform);
          const isPublished = record?.status === "published";
          const isFailed = record?.status === "failed";
          const isSkipped = record?.status === "skipped";

          return (
            <div
              key={platform}
              className={`p-2.5 rounded-lg border transition-colors ${
                checked
                  ? "border-[#2D7FF9] bg-[#2D7FF9]/10"
                  : "border-[var(--color-surface-border)]"
              }`}
            >
              <label
                htmlFor={`${idPrefix}-social-${platform}`}
                className="flex items-start gap-2.5 cursor-pointer"
              >
                <input
                  id={`${idPrefix}-social-${platform}`}
                  type="checkbox"
                  checked={checked}
                  disabled={isPublished}
                  onChange={() => togglePlatform(platform)}
                  className="mt-0.5 rounded border-gray-300 text-[#2D7FF9] focus:ring-[#2D7FF9]"
                />
                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-[11px] sm:text-xs text-[var(--color-text-primary)]">
                      {meta.label}
                    </span>
                    {isPublished && (
                      <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-emerald-500">
                        <CheckCircle2 className="w-3 h-3" /> Posted
                      </span>
                    )}
                    {isFailed && (
                      <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-red-500">
                        <AlertTriangle className="w-3 h-3" /> Failed
                      </span>
                    )}
                    {isSkipped && (
                      <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-amber-500">
                        <Clock className="w-3 h-3" /> Skipped
                      </span>
                    )}
                  </div>
                  <span className="text-[10px] text-muted-foreground block">{meta.hint}</span>
                </div>
              </label>

              {record?.errorMessage && !isPublished && (
                <p className="mt-1.5 ml-6 text-[10px] text-red-400 break-words">
                  {record.errorMessage}
                </p>
              )}

              {isPublished && record.postedAt && (
                <p className="mt-1 ml-6 text-[10px] text-emerald-500/90">
                  Posted {new Date(record.postedAt).toLocaleString("en-IN", { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" })}
                  {record.externalPostId ? ` • ID: ${record.externalPostId}` : ""}
                </p>
              )}

              {articleStatus === "published" && !isPublished && onRetryPlatform && (
                <button
                  type="button"
                  onClick={() => handleRetry(platform)}
                  disabled={retrying === platform}
                  className="mt-2 ml-6 inline-flex items-center gap-1 px-2.5 py-1 rounded text-[10px] font-semibold bg-[#2D7FF9]/15 text-[#2D7FF9] hover:bg-[#2D7FF9]/25 transition-colors disabled:opacity-60"
                >
                  {retrying === platform ? (
                    <Loader2 className="w-3 h-3 animate-spin" />
                  ) : (
                    <RefreshCw className="w-3 h-3" />
                  )}
                  {record ? "Retry Post" : "Post Now"}
                </button>
              )}
            </div>
          );
        })}
      </div>

      <div className="mt-2.5">
        <label
          htmlFor={`${idPrefix}-social-caption`}
          className="block text-[10px] font-semibold text-muted-foreground mb-1"
        >
          Custom Caption (optional)
        </label>
        <textarea
          id={`${idPrefix}-social-caption`}
          rows={2}
          value={customCaption}
          onChange={(e) => onChangeCaption(e.target.value)}
          placeholder="Defaults to SEO Title (or Article Title)"
          className="input dashboard-editor__input text-[11px] w-full p-2 bg-[var(--color-surface-2)] rounded-lg border border-[var(--color-surface-border)]"
        />
        <p className="text-[10px] text-muted-foreground mt-1">
          Preview: <span className="text-[var(--color-text-primary)]">{effectiveDescription}</span>
          {!hasHeroImage && (
            <span className="block text-amber-500 mt-0.5">
              Upload a cover image above to attach it on Facebook/Instagram.
            </span>
          )}
        </p>
      </div>
    </div>
  );
}
