import type { ReactNode } from "react";
import { AppShell } from "@/frontend/components/app/app-shell";
import { SessionProvider } from "@/frontend/components/app/session";
import { ToastProvider } from "@/frontend/components/ui/toast";

export default function AppLayout({ children }: { children: ReactNode }) {
  return (
    <SessionProvider>
      <ToastProvider>
        <AppShell>{children}</AppShell>
      </ToastProvider>
    </SessionProvider>
  );
}
