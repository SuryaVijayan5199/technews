export interface BuyingGuideItem {
  id: number;
  slug: string;
  title: string;
  excerpt: string;
  image: string;
  topPick: string;
  updatedDate: string;
  category: string;
  relatedCategoryHref: string;
  picks: Array<{
    rankLabel: string;
    name: string;
    summary: string;
    highlights: string[];
  }>;
  methodology: string;
}

export const BUYING_GUIDES: BuyingGuideItem[] = [
  {
    id: 1,
    slug: "best-laptops-2026",
    title: "The Best Laptops of 2026",
    excerpt:
      "We tested 45 laptops across Apple, Dell, Lenovo, and Asus to find the absolute best options for work, gaming, and budget buyers.",
    image:
      "https://images.unsplash.com/photo-1496181133206-80ce9b88a853?w=600&h=400&fit=crop&q=80",
    topPick: "Apple MacBook Pro 14 M4",
    updatedDate: "Updated July 2026",
    category: "Laptops",
    relatedCategoryHref: "/ai",
    methodology:
      "Every laptop in this guide goes through calibrated display colorimetry tests, continuous web-browsing battery benchmarks at 200 nits, sustained thermal load runs, and daily keyboard/trackpad evaluations.",
    picks: [
      {
        rankLabel: "Best Overall",
        name: "Apple MacBook Pro 14 M4",
        summary:
          "Unmatched battery efficiency, whisper-quiet sustained performance, and a reference-grade Mini-LED XDR display make this the default recommendation for most professionals.",
        highlights: [
          "18+ hours real-world productivity battery life",
          "Bright 120Hz Liquid Retina XDR panel",
          "Cool chassis under heavy compile and AI workloads",
        ],
      },
      {
        rankLabel: "Best Windows Ultrabook",
        name: "Lenovo ThinkPad X1 Carbon Gen 13",
        summary:
          "Ultralight carbon-fiber durability paired with all-day battery life and the best typing feel in its class.",
        highlights: [
          "Sub-1 kg portable chassis",
          "Industry-leading tactile keyboard travel",
          "OLED anti-reflective display option",
        ],
      },
      {
        rankLabel: "Best Value",
        name: "Asus Zenbook 14 OLED",
        summary:
          "Brings flagship OLED contrast, generous port selection, and fast NPU acceleration down to a mid-range price tier.",
        highlights: [
          "Crisp 120Hz 2.8K OLED touchscreen",
          "Full-size HDMI + dual Thunderbolt 4 ports",
          "Competitive pricing under $1,000",
        ],
      },
    ],
  },
  {
    id: 2,
    slug: "best-phones-2026",
    title: "The Best Smartphones of 2026",
    excerpt:
      "From flagships like the Galaxy S26 Ultra to incredible budget options under $400, here are our top phone recommendations.",
    image:
      "https://images.unsplash.com/photo-1511707171634-5f897ff02aa9?w=600&h=400&fit=crop&q=80",
    topPick: "Samsung Galaxy S26 Ultra",
    updatedDate: "Updated July 2026",
    category: "Mobile",
    relatedCategoryHref: "/phone",
    methodology:
      "We compare low-light shutter accuracy, telephoto stabilization, 5G thermal throttling, charging curves from 0 to 100%, and seven-year software support commitments.",
    picks: [
      {
        rankLabel: "Best Overall",
        name: "Samsung Galaxy S26 Ultra",
        summary:
          "The most versatile flagship hardware on the market with top-tier zoom optics, anti-glare OLED glass, and multi-day stamina.",
        highlights: [
          "Industry-leading 5x optical periscope camera",
          "Anti-reflective LTPO AMOLED display",
          "Seven years of OS and security updates",
        ],
      },
      {
        rankLabel: "Best iPhone",
        name: "Apple iPhone 17 Pro",
        summary:
          "Ideal for mobile video creators and ecosystem users wanting reliable ProRes capture and best-in-class app optimization.",
        highlights: [
          "Consistent cinema-grade HDR video capture",
          "Efficient silicon with high sustained GPU clocks",
          "Seamless Continuity across Mac and iPad",
        ],
      },
      {
        rankLabel: "Best Budget",
        name: "Google Pixel 10a",
        summary:
          "Delivers flagship-grade still photography, clean Android software, and practical on-device AI tools at a mid-range price.",
        highlights: [
          "Accurate computational night photography",
          "Clean, bloat-free Pixel OS experience",
          "Long software support window",
        ],
      },
    ],
  },
  {
    id: 3,
    slug: "best-gaming-pcs-2026",
    title: "The Best Gaming PCs of 2026",
    excerpt:
      "Pre-built desktop gaming PCs tested for high-framerate 4K performance, thermal efficiency, and upgradability.",
    image:
      "https://images.unsplash.com/photo-1587202372775-e229f172b9d7?w=600&h=400&fit=crop&q=80",
    topPick: "Alienware Aurora R17",
    updatedDate: "Updated June 2026",
    category: "Gaming",
    relatedCategoryHref: "/gaming",
    methodology:
      "All pre-built rigs are benchmarked at 1440p and 4K Ultra across modern ray-traced titles, evaluated for acoustic levels in dBA, and inspected for standard ATX upgrade paths.",
    picks: [
      {
        rankLabel: "Best Overall",
        name: "Alienware Aurora R17",
        summary:
          "Clean airflow engineering, tool-less side panel access, and dependable warranty support make it our top pre-built desktop for 4K gaming.",
        highlights: [
          "High-airflow front intake design",
          "Quiet liquid-cooled CPU chamber under load",
          "Clean internal cable routing for future GPU upgrades",
        ],
      },
      {
        rankLabel: "Best Mid-Range Rig",
        name: "Corsair Vengeance i7600",
        summary:
          "Uses off-the-shelf retail motherboard and PSU components so future upgrades require zero proprietary adapters.",
        highlights: [
          "100% standard ATX off-the-shelf parts",
          "Strong 1440p high-refresh performance",
          "Clean out-of-box Windows installation",
        ],
      },
      {
        rankLabel: "Best Compact Desktop",
        name: "Asus ROG G22CH",
        summary:
          "Tiny 10-liter footprint tailored for dorm rooms and living-room 4K TV setups without sacrificing desktop GPU speed.",
        highlights: [
          "Ultra-compact vertical tower footprint",
          "Tool-free dual-panel maintenance",
          "Low idle noise for living-room setups",
        ],
      },
    ],
  },
];

export function getBuyingGuideBySlug(slug: string): BuyingGuideItem | undefined {
  return BUYING_GUIDES.find((g) => g.slug === slug);
}
