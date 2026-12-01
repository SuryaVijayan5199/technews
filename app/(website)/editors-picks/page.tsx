import type { Metadata } from "next";
import Link from "next/link";
import Image from "next/image";
import { getCachedEditorsPicks, getCachedTrendingArticles } from "@/lib/cache/cached-queries";
import { checkAndPublishScheduledArticles } from "@/lib/actions/article.actions";
import { cleanAuthorName } from "@/lib/utils";
import { FeedList } from "@/components/article/feed-list";
import { TrendingSidebar } from "@/components/article/trending-sidebar";
import { siteConfig } from "@/config/site";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export const metadata: Metadata = {
  title: "Editor's Picks — Curated Tech Stories & In-Depth Analysis",
  description: "Hand-selected stories, major investigative features, and essential reads chosen daily by the TechCrest editorial board.",
  alternates: {
    canonical: `${siteConfig.url}/editors-picks`,
  },
  openGraph: {
    title: "Editor's Picks — Curated Tech Stories & In-Depth Analysis",
    description: "Hand-selected stories, major investigative features, and essential reads chosen daily by the TechCrest editorial board.",
    type: "website",
    url: `${siteConfig.url}/editors-picks`,
    siteName: siteConfig.name,
  },
  twitter: {
    card: "summary_large_image",
    title: "Editor's Picks — Curated Tech Stories & In-Depth Analysis",
    description: "Hand-selected stories, major investigative features, and essential reads chosen daily by the TechCrest editorial board.",
  },
};

function timeAgo(date: Date | string | null | undefined): string {
  if (!date) return "";
  const d = new Date(date);
  const diff = Math.floor((Date.now() - d.getTime()) / 1000);
  if (diff < 60) return `${diff}s ago`;
  if (diff < 3600) return `${Math.floor(diff / 60)}m ago`;
  if (diff < 86400) return `${Math.floor(diff / 3600)}h ago`;
  return d.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
}

export default async function EditorsPicksPage() {
  await checkAndPublishScheduledArticles();

  const [articles, trendingArticles] = await Promise.all([
    getCachedEditorsPicks(50),
    getCachedTrendingArticles(15),
  ]);

  const lead = articles.length > 0 ? articles[0] : null;
  const gridArticles = articles.length > 1 ? articles.slice(1) : [];
  const themeColor = "#2D7FF9";

  const breadcrumbJsonLd = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      {
        "@type": "ListItem",
        position: 1,
        name: "Home",
        item: siteConfig.url,
      },
      {
        "@type": "ListItem",
        position: 2,
        name: "Editor's Picks",
        item: `${siteConfig.url}/editors-picks`,
      },
    ],
  };

  return (
    <div className="cat-page">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbJsonLd) }}
      />
      <div className="cat-header" style={{ borderColor: themeColor }}>
        <div className="tc-wrap">
          <div className="cat-header__inner">
            <span className="tc-eyebrow" style={{ color: themeColor }}>
              TechCrest / Curated Selection
            </span>
            <h1 className="cat-header__title">Editor’s Picks</h1>
            <p className="text-sm sm:text-base text-muted-foreground mt-2 max-w-2xl">
              Hand-selected stories, major investigative features, and essential reads chosen daily by the TechCrest editorial board.
            </p>
          </div>
        </div>
      </div>

      <div className="tc-wrap cat-body">
        {articles.length === 0 ? (
          <div className="cat-empty">
            <div className="cat-empty__icon">&#128240;</div>
            <h2>No Editor’s Picks articles yet</h2>
            <p>Our editorial team is curating top stories. Check back soon.</p>
            <Link href="/" className="cat-empty__link">Back to Homepage</Link>
          </div>
        ) : (
          <>
            {lead && (
              <article className="cat-lead">
                <Link href={`/${lead.category?.slug ?? "ai"}/${lead.slug}`} className="cat-lead__art-wrap">
                  <div className="cat-lead__art">
                    {lead.heroImage && (
                      <Image src={lead.heroImage} alt={lead.title} fill className="cat-lead__img" priority />
                    )}
                  </div>
                </Link>
                <div className="cat-lead__body">
                  <span className="tc-tag" style={{ color: themeColor }}>
                    {lead.category?.name ?? "Special"} &bull; EDITOR’S CHOICE
                  </span>
                  <h2>
                    <Link href={`/${lead.category?.slug ?? "ai"}/${lead.slug}`}>{lead.title}</Link>
                  </h2>
                  {lead.excerpt && <p className="cat-lead__excerpt">{lead.excerpt}</p>}
                  <div className="cat-lead__meta">
                    {lead.author?.displayName && <span>{cleanAuthorName(lead.author.displayName)}</span>}
                    <span>{timeAgo(lead.publishedAt)}</span>
                    <span>{lead.readingTimeMinutes ?? 5} min read</span>
                  </div>
                </div>
              </article>
            )}

            <div className="cat-layout">
              <div className="cat-layout__main">
                {gridArticles.length > 0 && (
                  <FeedList
                    articles={gridArticles}
                    fallbackCategorySlug="news"
                    initialCount={10}
                    step={10}
                  />
                )}
              </div>

              <TrendingSidebar
                articles={trendingArticles}
                currentArticleId={lead?.id}
                className="cat-layout__sidebar"
                limit={10}
              />
            </div>
          </>
        )}
      </div>
    </div>
  );
}
