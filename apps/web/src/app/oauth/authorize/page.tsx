import { ConsentView } from "@/frontend/components/oauth/consent-view";

export const metadata = { title: "Connect an assistant · VASH", robots: { index: false, follow: false } };

export default function AuthorizePage() {
  return (
    <main className="mx-auto flex min-h-dvh max-w-[520px] flex-col justify-center px-6 py-16">
      <ConsentView />
    </main>
  );
}
