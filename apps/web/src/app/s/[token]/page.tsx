import { SharedDesignView } from "@/frontend/components/shared/shared-design-view";

export const metadata = { title: "Shared design · VASH", robots: { index: false, follow: false } };

type Props = { params: Promise<{ token: string }> };

export default async function SharedDesignPage({ params }: Props) {
  const { token } = await params;
  return <SharedDesignView token={token} />;
}
