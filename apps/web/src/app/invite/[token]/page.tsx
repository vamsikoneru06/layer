import { InviteView } from "@/frontend/components/invite/invite-view";

export const metadata = { title: "Invite to edit · VASH", robots: { index: false, follow: false } };

type Props = { params: Promise<{ token: string }> };

export default async function InvitePage({ params }: Props) {
  const { token } = await params;
  return <InviteView token={token} />;
}
