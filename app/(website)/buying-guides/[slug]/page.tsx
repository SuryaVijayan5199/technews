import type { Metadata } from "next";
import Link from "next/link";
import Image from "next/image";
import { notFound } from "next/navigation";
import { ChevronRight, Award, CheckCircle2, ArrowRight } from "lucide-react";
import { BUYING_GUIDES, getBuyingGuideBySlug } from "@/lib/guides-data";
import { siteConfig } from "@/config/site";

interface GuidePageProps {
  params: Promise<{ slug: string }>;
}

export async function generateStaticParams() {
  return BUYING_GUIDES.map((guide) => ({ slug: guide.slug }));
}

export async function generateMetadata({ params }: GuidePageProps): Promise<Metadata> {
  const { slug } = await params;
  const guide = getBuyingGuideBySlug(slug);
  if (!guide) return { title: "Buying Guide Not Found" };

  const canonicalUrl = `${siteConfig.url}/buying-guides/${guide.slug}`;
  return {
    title: guide.title,
    description: guide.excerpt,
    alternates: { canonical: canonicalUrl },
    openGraph: {
      title: guide.title,
      description: guide.excerpt,
      url: canonicalUrl,
      images: [{ url: guide.image }],
    },
  };
}

export default async function BuyingGuideDetailPage({ params }: GuidePageProps) {
  const { slug } = await params;
  const guide = getBuyingGuideBySlug(slug);
  if (!guide) notFound();

  return (
    <div className="container tc-page-section">
      <nav aria-label="Breadcrumb" className="flex items-center gap-2 mb-6 tc-breadcrumb">
        <Link href="/" className="tc-breadcrumb__link">Home</Link>
        <ChevronRight className="tc-icon-xs" />
        <Link href="/buying-guides" className="tc-breadcrumb__link">Buying Guides</Link>
        <ChevronRight className="tc-icon-xs" />
        <span className="tc-text-muted">{guide.title}</span>
      </nav>

      <header className="mb-8">
        <div className="flex items-center gap-3 mb-3">
          <span className="badge badge-news">{guide.category}</span>
          <span className="tc-text-meta">{guide.updatedDate}</span>
        </div>
        <h1 className="tc-page-title mb-3" style={{ fontFamily: "var(--font-outfit)" }}>
          {guide.title}
        </h1>
        <p className="tc-page-subtitle max-w-3xl">{guide.excerpt}</p>
      </header>

      <div className="relative w-full h-64 sm:h-80 rounded-2xl overflow-hidden mb-10 border border-[var(--color-surface-border)]">
        <Image src={guide.image} alt={guide.title} fill className="object-cover" />
      </div>

      <section className="mb-10 p-6 rounded-2xl border border-[var(--color-surface-border)] bg-[var(--color-surface-card)]">
        <div className="flex items-center gap-2 mb-2 text-sm font-bold text-[#2D7FF9]">
          <Award className="w-4 h-4" />
          <span>Our Testing Methodology</span>
        </div>
        <p className="text-sm text-[var(--color-text-secondary)] leading-relaxed m-0">
          {guide.methodology}
        </p>
      </section>

      <section className="space-y-6 mb-10">
        {guide.picks.map((pick) => (
          <div
            key={pick.name}
            className="p-6 rounded-2xl border border-[var(--color-surface-border)] bg-[var(--color-surface-card)]"
          >
            <span className="inline-block text-[11px] font-bold uppercase tracking-wider text-[#2D7FF9] mb-2">
              {pick.rankLabel}
            </span>
            <h2 className="text-xl font-bold text-[var(--color-text-primary)] mb-2" style={{ fontFamily: "var(--font-outfit)" }}>
              {pick.name}
            </h2>
            <p className="text-sm text-[var(--color-text-secondary)] leading-relaxed mb-4">
              {pick.summary}
            </p>
            <ul className="space-y-2 m-0 p-0 list-none">
              {pick.highlights.map((h) => (
                <li key={h} className="flex items-center gap-2 text-sm text-[var(--color-text-primary)]">
                  <CheckCircle2 className="w-4 h-4 text-emerald-500 flex-shrink-0" />
                  <span>{h}</span>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </section>

      <div className="flex flex-wrap items-center justify-between gap-4 pt-6 border-t border-[var(--color-surface-border)]">
        <Link href="/buying-guides" className="text-sm font-semibold text-[#2D7FF9] hover:underline">
          ← Back to all Buying Guides
        </Link>
        <Link
          href={guide.relatedCategoryHref}
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#2D7FF9] hover:underline"
        >
          Explore latest {guide.category} news <ArrowRight className="w-4 h-4" />
        </Link>
      </div>
    </div>
  );
}
