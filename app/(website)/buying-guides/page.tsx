import type { Metadata } from "next";
import Link from "next/link";
import Image from "next/image";
import { ChevronRight, Award } from "lucide-react";
import { BUYING_GUIDES } from "@/lib/guides-data";
import { siteConfig } from "@/config/site";

export const metadata: Metadata = {
  title: "Tech Buying Guides 2026 — Expert Recommendations",
  description:
    "Curated tech buying guides to help you make informed decisions on laptops, smartphones, gaming PCs, headphones, and more.",
  alternates: {
    canonical: `${siteConfig.url}/buying-guides`,
  },
};

export default function BuyingGuidesPage() {
  return (
    <div className="container tc-page-section">
      <div className="mb-10">
        <nav aria-label="Breadcrumb" className="flex items-center gap-2 mb-4 tc-breadcrumb">
          <Link href="/" className="tc-breadcrumb__link">Home</Link>
          <ChevronRight className="tc-icon-xs" />
          <span className="tc-text-muted">Buying Guides</span>
        </nav>
        <h1 className="tc-page-title" style={{ fontFamily: "var(--font-outfit)" }}>
          Tech Buying Guides 2026
        </h1>
        <p className="tc-page-subtitle">
          Zero marketing hype. Rigorous testing. Transparent recommendations updated continuously as new devices release.
        </p>
      </div>

      <div className="tc-list-spaced">
        {BUYING_GUIDES.map((guide) => (
          <Link key={guide.id} href={`/buying-guides/${guide.slug}`} className="group card flex gap-6 p-6 tc-guide-card">
            <div className="tc-guide-card__img-wrap">
              <Image src={guide.image} alt={guide.title} fill className="tc-guide-card__img" />
            </div>
            <div className="tc-guide-card__body">
              <div>
                <div className="flex items-center gap-3 mb-2">
                  <span className="badge badge-news">{guide.category}</span>
                  <span className="tc-text-meta">{guide.updatedDate}</span>
                </div>
                <h2 className="tc-guide-card__title" style={{ fontFamily: "var(--font-outfit)" }}>
                  {guide.title}
                </h2>
                <p className="tc-guide-card__excerpt">{guide.excerpt}</p>
              </div>
              <div className="flex items-center gap-2 p-3 tc-guide-card__info">
                <Award className="tc-icon-brand" />
                <span>
                  Our Top Overall Pick: <strong className="text-[var(--color-text-primary)]">{guide.topPick}</strong>
                </span>
              </div>
            </div>
          </Link>
        ))}
      </div>
    </div>
  );
}
