import Link from "next/link";
import Image from "next/image";
import {
  Sparkles,
  TrendingUp,
  ArrowRight,
} from "lucide-react";

interface ShowcaseArticle {
  id: number | string;
  title: string;
  slug: string;
  excerpt?: string | null;
  heroImage?: string | null;
  publishedAt?: Date | string | null;
  readingTimeMinutes?: number | null;
  category?: {
    slug?: string | null;
    name?: string | null;
  } | null;
  author?: {
    displayName?: string | null;
  } | null;
}

interface CuratedShowcaseProps {
  editorsPicks: ShowcaseArticle[];
  inFocus: ShowcaseArticle[];
  cryptoWatch: ShowcaseArticle[];
  exclusive: ShowcaseArticle[];
  mostRead?: ShowcaseArticle[];
}

function timeAgo(date: Date | string | null | undefined): string {
  if (!date) return "";
  const d = new Date(date);
  const diff = Math.floor((Date.now() - d.getTime()) / 1000);
  if (diff < 60) return `${diff}s ago`;
  if (diff < 3600) return `${Math.floor(diff / 60)}m ago`;
  if (diff < 86400) return `${Math.floor(diff / 3600)}h ago`;
  return d.toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

interface BoxItemProps {
  title: string;
  accentColor: string;
  viewAllHref?: string;
  articles: ShowcaseArticle[];
}

function ShowcaseBox({
  title,
  accentColor,
  viewAllHref,
  articles,
}: BoxItemProps) {
  const lead = articles[0] ?? null;
  const list = articles.slice(1, 4);
  const leadCategorySlug = lead?.category?.slug || "ai";
  const leadHref = lead ? `/${leadCategorySlug}/${lead.slug}` : "#";

  return (
    <div className="tc-curated-box">
      {/* Box Header (Formal Editorial Standard) */}
      <div className="tc-curated-box__head">
        <div className="tc-curated-box__title-wrap">
          <span
            className="tc-curated-box__accent-bar"
            style={{ backgroundColor: accentColor }}
          />
          <h3 className="tc-curated-box__title">{title}</h3>
        </div>
        {viewAllHref && (
          <Link href={viewAllHref} className="tc-curated-box__more-link">
            <span>View All</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        )}
      </div>

      {/* Lead Story (Hero of Box) */}
      {lead && (
        <article className="tc-curated-box__lead">
          <Link href={leadHref} className="tc-curated-box__lead-art">
            {lead.heroImage ? (
              <Image
                src={lead.heroImage}
                alt={lead.title}
                fill
                sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 400px"
                className="tc-curated-box__lead-img"
              />
            ) : (
              <div className="tc-curated-box__lead-placeholder" />
            )}
          </Link>
          <div className="tc-curated-box__lead-body">
            <div className="tc-curated-box__lead-kicker" style={{ color: accentColor }}>
              {lead.category?.name ?? "Special Coverage"}
            </div>
            <h4 className="tc-curated-box__lead-title">
              <Link href={leadHref}>
                {lead.title}
              </Link>
            </h4>
            {lead.excerpt && (
              <p className="tc-curated-box__lead-excerpt">
                {lead.excerpt}
              </p>
            )}
            <div className="tc-curated-box__lead-meta">
              <span>{timeAgo(lead.publishedAt)}</span>
              {lead.readingTimeMinutes ? (
                <>
                  <span>&bull;</span>
                  <span>{lead.readingTimeMinutes} min read</span>
                </>
              ) : null}
            </div>
          </div>
        </article>
      )}

      {/* Additional List Stories to Fully Cover Card Space */}
      {list.length > 0 && (
        <div className="tc-curated-box__list">
          {list.map((art) => {
            const artCatSlug = art.category?.slug || "ai";
            const artHref = `/${artCatSlug}/${art.slug}`;
            return (
              <article key={art.id} className="tc-curated-box__list-item">
                <Link
                  href={artHref}
                  className="tc-curated-box__list-thumb"
                >
                  {art.heroImage ? (
                    <Image
                      src={art.heroImage}
                      alt={art.title}
                      fill
                      sizes="54px"
                      className="object-cover rounded-md"
                    />
                  ) : (
                    <div className="w-full h-full bg-slate-800 rounded-md" />
                  )}
                </Link>
                <div className="tc-curated-box__list-content">
                  <h5 className="tc-curated-box__list-title">
                    <Link href={artHref}>
                      {art.title}
                    </Link>
                  </h5>
                  <span className="tc-curated-box__list-meta">
                    {timeAgo(art.publishedAt)}
                  </span>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}

export function CuratedShowcase({
  editorsPicks,
  inFocus,
  cryptoWatch,
  exclusive,
  mostRead = [],
}: CuratedShowcaseProps) {
  const topMostRead = (mostRead || []).slice(0, 10);

  return (
    <section className="tc-section tc-curated-showcase-section">
      <div className="tc-wrap">
        <div className="tc-curated-layout-3col">
          {/* ──────────────────────────────────────────────
              LEFT 2 COLUMNS: 4 Boxes in a 2x2 Grid
             ────────────────────────────────────────────── */}
          <div className="tc-curated-boxes-grid">
            {/* Box 1: Editor's Picks */}
            <ShowcaseBox
              title="Editor’s Picks"
              accentColor="#2D7FF9"
              viewAllHref="/editors-picks"
              articles={editorsPicks}
            />

            {/* Box 2: In Focus */}
            <ShowcaseBox
              title="In Focus"
              accentColor="#a855f7"
              viewAllHref="/in-focus"
              articles={inFocus}
            />

            {/* Box 3: Crypto Watch */}
            <ShowcaseBox
              title="Crypto Watch"
              accentColor="#f97316"
              viewAllHref="/crypto"
              articles={cryptoWatch}
            />

            {/* Box 4: Exclusive */}
            <ShowcaseBox
              title="Exclusive"
              accentColor="#10b981"
              viewAllHref="/exclusive"
              articles={exclusive}
            />
          </div>

          {/* ──────────────────────────────────────────────
              THIRD RIGHT COLUMN: Single Unified Card
              (Top: Dark Editorial Most Read Stories + Bottom: Clean Light Combined Banner)
             ────────────────────────────────────────────── */}
          <div className="tc-curated-right-col">
            <aside className="tc-curated-unified-card" aria-label="Most Read Stories and TechCrest Editorial Highlight">
              {/* Top Half: Dark Editorial Card — Most Read Stories */}
              <div className="tc-curated-unified-card__top">
                <div className="tc-curated-box__head">
                  <div className="tc-curated-box__title-wrap">
                    <span
                      className="tc-curated-box__accent-bar"
                      style={{ backgroundColor: "#2D7FF9" }}
                    />
                    <h3 className="tc-curated-box__title">Most Read Stories</h3>
                  </div>
                  <span className="tc-curated-most-read__badge">
                    <TrendingUp className="w-3.5 h-3.5" />
                    <span>Top {topMostRead.length || 10}</span>
                  </span>
                </div>

                {topMostRead.length > 0 && (
                  <div className="tc-curated-most-read__list">
                    {topMostRead.map((art, idx) => {
                      const artCatSlug = art.category?.slug || "ai";
                      const artHref = `/${artCatSlug}/${art.slug}`;
                      return (
                        <article key={art.id} className="tc-curated-most-read__item">
                          <span className="tc-curated-most-read__rank">
                            {String(idx + 1).padStart(2, "0")}
                          </span>
                          <div className="tc-curated-most-read__content">
                            <div className="tc-curated-most-read__kicker">
                              <span>{art.category?.name ?? "Technology"}</span>
                              {art.readingTimeMinutes ? (
                                <>
                                  <span>&bull;</span>
                                  <span>{art.readingTimeMinutes} min read</span>
                                </>
                              ) : null}
                            </div>
                            <h4 className="tc-curated-most-read__title">
                              <Link href={artHref}>{art.title}</Link>
                            </h4>
                          </div>
                          <Link
                            href={artHref}
                            className="tc-curated-box__list-thumb"
                            aria-hidden="true"
                            tabIndex={-1}
                          >
                            {art.heroImage ? (
                              <Image
                                src={art.heroImage}
                                alt={art.title}
                                fill
                                sizes="52px"
                                className="object-cover rounded-md"
                              />
                            ) : (
                              <div className="w-full h-full bg-slate-800 rounded-md" />
                            )}
                          </Link>
                        </article>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Bottom Half: Light Editorial Card — Combined TechCrest Banner */}
              <div className="tc-curated-unified-card__banner">
                <div className="tc-curated-banner-card__pattern-bg tc-curated-banner-card__pattern-bg--blue" />
                <div className="tc-curated-banner-card__watermark tc-curated-banner-card__watermark--light">
                  <Sparkles className="w-56 h-56" />
                </div>

                <div className="tc-curated-unified-card__banner-inner">
                  <div className="tc-curated-unified-card__kicker">
                    EXPLORE TECHCREST
                  </div>
                  <div className="tc-curated-unified-card__headlines">
                    <h3 className="tc-curated-unified-card__headline">
                      STAY AHEAD. STAY INFORMED.
                    </h3>
                    <p className="tc-curated-unified-card__subhead">
                      The future is happening. We cover it.
                    </p>
                  </div>
                  <p className="tc-curated-unified-card__desc">
                    Your world of technology, AI, innovation and digital breakthroughs. From next-generation gadgets and AI breakthroughs to crypto and emerging technologies, stay connected to what matters.
                  </p>
                  <div className="tc-curated-unified-card__callout">
                    <span>Discover the stories shaping tomorrow, today. Make TechCrest your daily read.</span>
                  </div>
                </div>
              </div>
            </aside>
          </div>
        </div>
      </div>
    </section>
  );
}
