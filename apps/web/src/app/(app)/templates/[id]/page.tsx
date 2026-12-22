import { FORMATS, VIDEO_FORMATS, type Doc } from "@vash/schema";
import type { Metadata, ResolvingMetadata } from "next";
import { TemplateDetail } from "@/frontend/components/templates/template-detail";
import { server } from "@/backend/context";

type Props = { params: Promise<{ id: string }> };

const ALL_FORMATS = { ...FORMATS, ...VIDEO_FORMATS };

const load = async (id: string) => server().publicTemplate(id);

/** Real titles and descriptions, so a shared or searched-for template says what it is. */
export async function generateMetadata({ params }: Props, parent: ResolvingMetadata): Promise<Metadata> {
  const t = await load((await params).id);
  if (!t) return { title: "Template · VASH" };
  const format = t.format in ALL_FORMATS ? ALL_FORMATS[t.format as keyof typeof ALL_FORMATS].label : "Custom size";
  const description = t.description || `${format} template, ${t.width} × ${t.height}. Edit the text and colours in your browser and export ${t.format in VIDEO_FORMATS ? "a video" : "a PNG"}. Free.`;
  const title = `${t.title}: ${format} template · VASH`;
  return {
    title,
    description,
    alternates: { canonical: `/templates/${t.id}` },
    // Setting openGraph drops the site's link picture, so carry it over.
    openGraph: { title, description, type: "website", url: `/templates/${t.id}`, siteName: "VASH", images: (await parent).openGraph?.images },
  };
}

export default async function TemplatePage({ params }: Props) {
  const { id } = await params;
  const t = await load(id);
  return <TemplateDetail id={id} initial={t && { ...t, doc: t.doc as Doc }} />;
}
