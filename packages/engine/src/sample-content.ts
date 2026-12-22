export type SampleCategory = "headline" | "tagline" | "price" | "date" | "cta" | "bio";

export const SAMPLE_COPY: Record<SampleCategory, readonly string[]> = {
  headline: [
    "Design faster with clear structure",
    "Autumn Studio Collection",
    "Built for teams who ship daily",
    "Small details make the poster",
  ],
  tagline: [
    "Simple templates ready in minutes",
    "Crafted with clean grids and bold type",
    "Less noise, sharper hierarchy",
    "Print quality in every pixel",
  ],
  price: ["$29 / mo", "$149 USD", "Free tier included", "25% off this week"],
  date: ["Friday, October 24 • 7:00 PM", "Doors open at 6:30 PM", "Nov 12 to Nov 14", "Limited Weekend Drop"],
  cta: ["Reserve your spot", "Download the guide", "Start for free", "Explore the release"],
  bio: [
    "Visual designer and typographer based in Bengaluru.",
    "Independent studio building digital systems and editorial print.",
    "Product builder sharing notes on craft and tools.",
  ],
};

/** Returns the next cycling realistic copy sample in `category`, avoiding `current` when possible. */
export function nextSampleCopy(category: SampleCategory, current?: string): string {
  const list = SAMPLE_COPY[category];
  const idx = current ? list.indexOf(current.trim()) : -1;
  return list[(idx + 1) % list.length]!;
}
