"use client";

import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { createDesignFromDoc, getMe, saveDesign, uploadPhoto, type Me } from "@/frontend/lib/api";
import { localDesigns, moveToAccount } from "@/frontend/lib/local-designs";
import { forgetUnusedPhotos, localPhotos, saveWithUploadedPhotos, withUploadedPhotos } from "@/frontend/lib/local-photos";

/** Device photos upload under their own id, so a retry after a lost response finds the same photo. */
const uploadDevicePhoto = (file: File, id?: string) => uploadPhoto(file, "photo", id);

/** `moved`: designs made in this browser before signing in, moved to the account when this session started. */
export type Moved = { count: number; failed: number };
type Session = { status: "loading" } | { status: "guest" } | { status: "user"; me: Me; moved?: Moved } | { status: "error"; message: string };

/** One move at a time: the session can start twice (a remount), and two runs would upload and create twice. */
let moving: Promise<Moved | undefined> | null = null;
const moveLocalDesigns = () => (moving ??= moveAll().finally(() => (moving = null)));

/** Designs left in this browser go to the account before any screen lists the account's designs. */
async function moveAll(): Promise<Moved | undefined> {
  try {
    // Each design's photos on this device are uploaded with it; ones no remaining design uses are then removed.
    const { moved, failed } = await moveToAccount(localDesigns, withUploadedPhotos(createDesignFromDoc, uploadDevicePhoto), saveWithUploadedPhotos(saveDesign, uploadDevicePhoto));
    await forgetUnusedPhotos(localPhotos, (await localDesigns.list()).map((d) => d.doc));
    return moved.length || failed ? { count: moved.length, failed } : undefined;
  } catch {
    return undefined; // No site storage in this browser: nothing was kept here.
  }
}

const SessionContext = createContext<Session>({ status: "loading" });
const SetMeContext = createContext<(me: Me) => void>(() => {});
const RetrySessionContext = createContext<() => void>(() => {});

export function SessionProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session>({ status: "loading" });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let live = true;
    setSession({ status: "loading" });
    getMe()
      .then(async (me) => {
        if (!me) return live && setSession({ status: "guest" });
        const moved = await moveLocalDesigns();
        if (live) setSession({ status: "user", me, moved });
      })
      .catch((err: Error) => live && setSession({ status: "error", message: err.message }));
    return () => {
      live = false;
    };
  }, [attempt]);

  const retry = () => setAttempt((n) => n + 1);

  return (
    <SessionContext value={session}>
      <SetMeContext value={(me: Me) => setSession({ status: "user", me })}>
        <RetrySessionContext value={retry}>{children}</RetrySessionContext>
      </SetMeContext>
    </SessionContext>
  );
}

export const useSession = () => useContext(SessionContext);

/** Replaces the signed-in profile everywhere it's shown (after the user edits it). */
export const useSetMe = () => useContext(SetMeContext);

/** Re-runs the /api/me session check after a failed load. */
export const useRetrySession = () => useContext(RetrySessionContext);
