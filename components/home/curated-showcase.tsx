import Link from "next/link";
import Image from "next/image";
import {
  Sparkles,
  TrendingUp,
  Coins,
  ShieldCheck,
  ArrowRight,
  BookmarkCheck,
  Cpu,
  Layers,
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
}: CuratedShowcaseProps) {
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
              viewAllHref="/authors/bibhu"
              articles={editorsPicks}
            />

            {/* Box 2: In Focus */}
            <ShowcaseBox
              title="In Focus"
              accentColor="#a855f7"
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
              articles={exclusive}
            />
          </div>

          {/* ──────────────────────────────────────────────
              THIRD RIGHT COLUMN: 2 Light-Themed Engaging Banners
             ────────────────────────────────────────────── */}
          <div className="tc-curated-banners-col">
            {/* Banner 1: AI & Frontier Tech Radar (Light Theme Editorial Feature) */}
            <aside className="tc-curated-banner-card tc-curated-banner-card--light tc-curated-banner-card--light-blue">
              <div className="tc-curated-banner-card__pattern-bg tc-curated-banner-card__pattern-bg--blue" />
              <div className="tc-curated-banner-card__watermark tc-curated-banner-card__watermark--light">
                <Cpu className="w-64 h-64" />
              </div>

              <div className="tc-curated-banner-card__content tc-curated-banner-card__content--light">
                {/* Header */}
                <div className="tc-curated-banner-card__top">
                  <div className="tc-curated-banner-card__badge tc-curated-banner-card__badge--light-blue">
                    <span className="tc-curated-beacon tc-curated-beacon--blue" />
                    <span>AI &amp; FRONTIER LAB</span>
                  </div>
                  <span className="tc-curated-banner-card__pill tc-curated-banner-card__pill--light">
                    RADAR 2026
                  </span>
                </div>

                {/* Hero / Headline */}
                <div className="tc-curated-banner-card__hero">
                  <h3 className="tc-curated-banner-card__headline tc-curated-banner-card__headline--light">
                    INTELLIGENCE
                    <br />
                    REDEFINED.
                  </h3>
                  <p className="tc-curated-banner-card__desc tc-curated-banner-card__desc--light">
                    Deep coverage of neural architectures, humanoid robotics, 2nm silicon wafers, and the frontiers of autonomous computing.
                  </p>
                </div>

                {/* Metrics / Telemetry Bar to Eliminate Empty Space */}
                <div className="tc-curated-metrics-bar tc-curated-metrics-bar--blue">
                  <div className="tc-curated-metric-item">
                    <span className="tc-curated-metric-val">11</span>
                    <span className="tc-curated-metric-lbl">Verticals Tracked</span>
                  </div>
                  <div className="tc-curated-metric-div" />
                  <div className="tc-curated-metric-item">
                    <span className="tc-curated-metric-val">24/7</span>
                    <span className="tc-curated-metric-lbl">Neural Radar</span>
                  </div>
                  <div className="tc-curated-metric-div" />
                  <div className="tc-curated-metric-item">
                    <span className="tc-curated-metric-val">100%</span>
                    <span className="tc-curated-metric-lbl">Fact Verified</span>
                  </div>
                </div>

                {/* Interactive Clickable Topics Grid */}
                <div className="tc-curated-banner-card__tags">
                  <Link href="/ai" className="tc-curated-banner-tag tc-curated-banner-tag--light-blue">
                    ✦ Neural Models &amp; LLMs
                  </Link>
                  <Link href="/robotic" className="tc-curated-banner-tag tc-curated-banner-tag--light-blue">
                    ✦ Humanoid Robotics
                  </Link>
                  <Link href="/reviews" className="tc-curated-banner-tag tc-curated-banner-tag--light-blue">
                    ✦ Next-Gen Devices
                  </Link>
                  <Link href="/ai" className="tc-curated-banner-tag tc-curated-banner-tag--light-blue">
                    ✦ Quantum &amp; Chips
                  </Link>
                </div>

                {/* Editorial Quote */}
                <div className="tc-curated-banner-card__quote tc-curated-banner-card__quote--light-blue">
                  <span>&ldquo;From model weights to silicon wafers, tracking the breakthrough technologies shaping the next decade.&rdquo;</span>
                </div>

                {/* Action CTA Button */}
                <div className="tc-curated-banner-card__footer-light">
                  <Link href="/ai" className="tc-banner-btn tc-banner-btn--blue">
                    <span>Explore Full AI Desk</span>
                    <ArrowRight className="w-4 h-4" />
                  </Link>
                </div>
              </div>
            </aside>

            {/* Banner 2: Markets, Crypto & Networks (Light Theme Editorial Feature) */}
            <aside className="tc-curated-banner-card tc-curated-banner-card--light tc-curated-banner-card--light-emerald">
              <div className="tc-curated-banner-card__pattern-bg tc-curated-banner-card__pattern-bg--emerald" />
              <div className="tc-curated-banner-card__watermark tc-curated-banner-card__watermark--light">
                <TrendingUp className="w-64 h-64" />
              </div>

              <div className="tc-curated-banner-card__content tc-curated-banner-card__content--light">
                {/* Header */}
                <div className="tc-curated-banner-card__top">
                  <div className="tc-curated-banner-card__badge tc-curated-banner-card__badge--light-emerald">
                    <span className="tc-curated-beacon tc-curated-beacon--emerald" />
                    <span>MARKETS &amp; CRYPTO PULSE</span>
                  </div>
                  <span className="tc-curated-banner-card__pill tc-curated-banner-card__pill--light">
                    LIVE DISPATCH
                  </span>
                </div>

                {/* Hero / Headline */}
                <div className="tc-curated-banner-card__hero">
                  <h3 className="tc-curated-banner-card__headline tc-curated-banner-card__headline--light">
                    CAPITAL. CODE.
                    <br />
                    PROTOCOLS.
                  </h3>
                  <p className="tc-curated-banner-card__desc tc-curated-banner-card__desc--light">
                    Unbiased reporting on institutional crypto, decentralized finance, clean EV mobility, and global macroeconomic forces.
                  </p>
                </div>

                {/* Metrics / Telemetry Bar to Eliminate Empty Space */}
                <div className="tc-curated-metrics-bar tc-curated-metrics-bar--emerald">
                  <div className="tc-curated-metric-item">
                    <span className="tc-curated-metric-val">Live</span>
                    <span className="tc-curated-metric-lbl">Asset Signals</span>
                  </div>
                  <div className="tc-curated-metric-div" />
                  <div className="tc-curated-metric-item">
                    <span className="tc-curated-metric-val">Web3</span>
                    <span className="tc-curated-metric-lbl">DeFi Protocols</span>
                  </div>
                  <div className="tc-curated-metric-div" />
                  <div className="tc-curated-metric-item">
                    <span className="tc-curated-metric-val">Zero</span>
                    <span className="tc-curated-metric-lbl">Promo Hype</span>
                  </div>
                </div>

                {/* Interactive Clickable Topics Grid */}
                <div className="tc-curated-banner-card__tags">
                  <Link href="/crypto" className="tc-curated-banner-tag tc-curated-banner-tag--light-emerald">
                    ✦ Bitcoin &amp; Web3
                  </Link>
                  <Link href="/evs" className="tc-curated-banner-tag tc-curated-banner-tag--light-emerald">
                    ✦ Clean Mobility &amp; EVs
                  </Link>
                  <Link href="/cybersecurity" className="tc-curated-banner-tag tc-curated-banner-tag--light-emerald">
                    ✦ Cyber &amp; Defense
                  </Link>
                  <Link href="/crypto" className="tc-curated-banner-tag tc-curated-banner-tag--light-emerald">
                    ✦ Venture Trends
                  </Link>
                </div>

                {/* Editorial Quote */}
                <div className="tc-curated-banner-card__quote tc-curated-banner-card__quote--light-emerald">
                  <span>&ldquo;Real-time signal over noise across global digital economies, financial architecture, and capital shifts.&rdquo;</span>
                </div>

                {/* Action CTA Button */}
                <div className="tc-curated-banner-card__footer-light">
                  <Link href="/crypto" className="tc-banner-btn tc-banner-btn--emerald">
                    <span>Explore Crypto Desk</span>
                    <ArrowRight className="w-4 h-4" />
                  </Link>
                </div>
              </div>
            </aside>
          </div>
        </div>
      </div>
    </section>
  );
}
