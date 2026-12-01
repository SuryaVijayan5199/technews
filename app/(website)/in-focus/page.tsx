import type { Metadata } from "next";
import Link from "next/link";
import Image from "next/image";
import { getCachedInFocusStories, getCachedTrendingArticles } from "@/lib/cache/cached-queries";
import { checkAndPublishScheduledArticles } from "@/lib/actions/article.actions";
import { cleanAuthorName } from "@/lib/utils";
import { FeedList } from "@/components/article/feed-list";
import { TrendingSidebar } from "@/components/article/trending-sidebar";
import { siteConfig } from "@/config/site";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export const metadata: Metadata = {
  title: "In Focus — In-Depth Technology Coverage & Special Reports",
  description: "Comprehensive reports, deep investigative features, and technology shifts that demand closer inspection.",
  alternates: {
    canonical: `${siteConfig.url}/in-focus`,
  },
  openGraph: {
    title: "In Focus — In-Depth Technology Coverage & Special Reports",
    description: "Comprehensive reports, deep investigative features, and technology shifts that demand closer inspection.",
    type: "website",
    url: `${siteConfig.url}/in-focus`,
    siteName: siteConfig.name,
  },
  twitter: {
    card: "summary_large_image",
    title: "In Focus — In-Depth Technology Coverage & Special Reports",
    description: "Comprehensive reports, deep investigative features, and technology shifts that demand closer inspection.",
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

export default async function InFocusPage() {
  await checkAndPublishScheduledArticles();

  const [articles, trendingArticles] = await Promise.all([
    getCachedInFocusStories(50),
    getCachedTrendingArticles(15),
  ]);

  const lead = articles.length > 0 ? articles[0] : null;
  const gridArticles = articles.length > 1 ? articles.slice(1) : [];
  const themeColor = "#a855f7";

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
        name: "In Focus",
        item: `${siteConfig.url}/in-focus`,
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
              TechCrest / Special Coverage
            </span>
            <h1 className="cat-header__title">In Focus</h1>
            <p className="text-sm sm:text-base text-muted-foreground mt-2 max-w-2xl">
              Comprehensive reports, deep investigative features, and technology shifts that demand closer inspection.
            </p>
          </div>
        </div>
      </div>

      <div className="tc-wrap cat-body">
        {articles.length === 0 ? (
          <div className="cat-empty">
            <div className="cat-empty__icon">&#128240;</div>
            <h2>No In Focus stories yet</h2>
            <p>Our editorial team is preparing special coverage. Check back soon.</p>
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
                    {lead.category?.name ?? "Special"} &bull; IN FOCUS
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
