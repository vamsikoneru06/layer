"use client";

import { LogOut } from "lucide-react";
import { useEffect, useState } from "react";
import { Button } from "@/frontend/components/ui/button";
import { useToast } from "@/frontend/components/ui/toast";
import { listDevices, signOutDevice, signOutOtherDevices, type SignedInDevice } from "@/frontend/lib/api";
import { deviceLabel } from "@/frontend/lib/device-label";

const when = (iso: string) => new Date(iso).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });
const errorText = (err: unknown) => (err instanceof Error ? err.message : "Something went wrong. Try again.");

/** Every device the account is signed in on, with a way to sign the others out. */
export function DevicesSection() {
  const toast = useToast();
  const [devices, setDevices] = useState<SignedInDevice[] | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    listDevices().then(setDevices, () => setLoadFailed(true));
  }, []);

  async function run(work: () => Promise<void>) {
    setBusy(true);
    try {
      await work();
    } catch (err) {
      toast({ message: errorText(err) });
    } finally {
      setBusy(false);
    }
  }
  const signOutOne = (d: SignedInDevice) =>
    run(async () => {
      await signOutDevice(d.id);
      setDevices((list) => (list ?? []).filter((x) => x.id !== d.id));
      toast({ message: `${deviceLabel(d.userAgent)} is signed out.` });
    });
  const signOutOthers = () =>
    run(async () => {
      await signOutOtherDevices();
      setDevices((list) => (list ?? []).filter((d) => d.current));
      toast({ message: "Every other device is signed out." });
    });

  return (
    <section className="flex flex-col gap-4">
      <div className="flex flex-col gap-1">
        <h2 className="text-lg font-semibold tracking-[-0.02em]">Signed-in devices</h2>
        <p className="text-sm text-muted">If you don&apos;t recognise one, sign it out. It has to sign in again to get back in.</p>
      </div>
      {loadFailed ? (
        <p className="text-sm text-muted">Couldn&apos;t load your devices. Refresh the page to try again.</p>
      ) : devices === null ? (
        <div className="h-10 w-64 animate-[shimmer_1.4s_ease-in-out_infinite] rounded-xl bg-field" />
      ) : (
        <ul className="flex flex-col divide-y divide-line rounded-xl border border-line">
          {devices.map((d) => (
            <li key={d.id} className="flex items-center justify-between gap-3 p-4">
              <div className="flex min-w-0 flex-col gap-1 text-sm">
                <span className="font-medium">
                  {deviceLabel(d.userAgent)}
                  {d.current && <span className="font-normal text-muted"> · This device</span>}
                </span>
                <span className="text-muted">
                  Signed in {when(d.createdAt)} · Last used {when(d.lastUsedAt)}
                  {d.ipAddress ? ` · ${d.ipAddress}` : ""}
                </span>
              </div>
              {!d.current && (
                <Button variant="secondary" size="sm" disabled={busy} onClick={() => signOutOne(d)} aria-label={`Sign out ${deviceLabel(d.userAgent)}`} icon={<LogOut aria-hidden className="size-3.5" />}>
                  Sign out
                </Button>
              )}
            </li>
          ))}
        </ul>
      )}
      {devices && devices.some((d) => !d.current) && (
        <Button variant="secondary" className="self-start" disabled={busy} onClick={signOutOthers}>
          Sign out all other devices
        </Button>
      )}
    </section>
  );
}
