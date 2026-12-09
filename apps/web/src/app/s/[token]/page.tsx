import { SharedView } from "@/components/shares/shared-view";

// Share links are unlisted: whoever has one can look, but search engines shouldn't list them.
export const metadata = { title: "Shared design · VASH", robots: { index: false, follow: false }, referrer: "no-referrer" as const };

export default async function SharedPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  return <SharedView token={token} />;
}
