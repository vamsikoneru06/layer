import { DesignComments } from "@/frontend/components/designs/design-comments";

export const metadata = { title: "Comments · VASH" };

type Props = { params: Promise<{ id: string }> };

export default async function DesignCommentsPage({ params }: Props) {
  const { id } = await params;
  return <DesignComments designId={id} />;
}
