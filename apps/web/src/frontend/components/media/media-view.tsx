"use client";

import { Film, Images, Shapes, Trash2, Upload } from "lucide-react";
import { useEffect, useRef, useState, type DragEvent } from "react";
import { useRetrySession, useSession } from "@/frontend/components/app/session";
import { Button, ButtonLink } from "@/frontend/components/ui/button";
import { Dialog } from "@/frontend/components/ui/dialog";
import { EmptyState } from "@/frontend/components/ui/empty-state";
import { useToast } from "@/frontend/components/ui/toast";
import { ApiError, deleteAsset, listClips, listGraphics, listPhotos, resolveAssets, uploadPhoto, uploadVideo, UPLOAD_TYPES, VIDEO_TYPES, type Photo } from "@/frontend/lib/api";
import { cn } from "@/frontend/lib/utils";

type Upload = { key: string; name: string; state: "uploading" | "done" | "failed"; message?: string };
type Kind = "photo" | "graphic" | "video";

const LISTS = { photo: listPhotos, graphic: listGraphics, video: listClips } as const;
const NOUNS = { photo: "photo", graphic: "graphic", video: "video" } as const;
const TABS: { kind: Kind; label: string; icon: typeof Images }[] = [
  { kind: "photo", label: "Photos", icon: Images },
  { kind: "graphic", label: "Graphics", icon: Shapes },
  { kind: "video", label: "Videos", icon: Film },
];

const NO_STORAGE = "Uploads aren't set up on this server yet: it needs file storage connected. Your other work isn't affected.";

const seconds = (ms: number | null | undefined) => (ms ? `${(ms / 1000).toFixed(1)} s` : "");

/** A clip: its icon, length and size. Clips aren't previewed here; they play in the video editor. */
function ClipTile({ clip, onDelete }: { clip: Photo; onDelete: () => void }) {
  return (
    <div className="group relative flex aspect-square flex-col items-center justify-center gap-2 overflow-hidden rounded-[14px] bg-bg2 text-muted">
      <Film aria-hidden className="size-8" />
      <span className="text-[13px] font-medium text-text tabular-nums">{seconds(clip.durationMs)}</span>
      <div className="absolute inset-x-0 bottom-0 flex items-center justify-between gap-2 px-2.5 pb-2 text-[12px]">
        <span className="tabular-nums">{clip.width && clip.height ? `${clip.width} × ${clip.height}` : ""}</span>
        <button
          type="button"
          aria-label="Delete video"
          onClick={onDelete}
          className="flex size-7 items-center justify-center rounded-lg bg-field text-text opacity-0 group-hover:opacity-100 hover:bg-line focus-visible:opacity-100"
        >
          <Trash2 aria-hidden className="size-4" />
        </button>
      </div>
    </div>
  );
}

/** A photo, cropped to fill its tile; or a graphic, shown whole so its transparent edges show. */
function PhotoTile({ photo, url, graphic = false, onDelete }: { photo: Photo; url: string | undefined; graphic?: boolean; onDelete: () => void }) {
  return (
    <div className="group relative aspect-square overflow-hidden rounded-[14px] bg-bg2">
      {url ? (
        <img src={url} alt="" loading="lazy" decoding="async" className={cn("size-full", graphic ? "object-contain p-4" : "object-cover")} />
      ) : (
        <div aria-hidden className="size-full animate-[shimmer_1.4s_ease-in-out_infinite] bg-field" />
      )}
      <div className="absolute inset-x-0 bottom-0 flex items-center justify-between gap-2 bg-gradient-to-t from-black/55 to-transparent px-2.5 pt-6 pb-2 text-[12px] text-white">
        <span className="tabular-nums">{photo.width && photo.height ? `${photo.width} × ${photo.height}` : ""}</span>
        <button
          type="button"
          aria-label={graphic ? "Delete graphic" : "Delete photo"}
          onClick={onDelete}
          className="flex size-7 items-center justify-center rounded-lg bg-black/40 opacity-0 group-hover:opacity-100 hover:bg-black/60 focus-visible:opacity-100"
        >
          <Trash2 aria-hidden className="size-4" />
        </button>
      </div>
    </div>
  );
}

export function MediaView() {
  const session = useSession();
  const retry = useRetrySession();
  const toast = useToast();
  const input = useRef<HTMLInputElement>(null);
  const [kind, setKind] = useState<Kind>("photo");
  const [photos, setPhotos] = useState<Photo[] | null>(null);
  const [urls, setUrls] = useState<Record<string, string>>({});
  const [cursor, setCursor] = useState<string | null>(null);
  const [uploads, setUploads] = useState<Upload[]>([]);
  const [noStorage, setNoStorage] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);
  const [confirm, setConfirm] = useState<Photo | null>(null);
  const [deleting, setDeleting] = useState(false);
  const signedIn = session.status === "user";

  async function showUrls(list: Photo[]) {
    if (list.length === 0) return;
    try {
      const { assets } = await resolveAssets(list.map((p) => p.id));
      setUrls((prev) => ({ ...prev, ...Object.fromEntries(assets.map((a) => [a.id, a.url])) }));
    } catch (err) {
      if (err instanceof ApiError && err.status === 503) setNoStorage(true);
      else setError("Photo previews couldn't be loaded. Reload the page to try again.");
    }
  }

  const list = LISTS[kind];
  const noun = NOUNS[kind];

  useEffect(() => {
    if (!signedIn) return;
    let live = true;
    setPhotos(null);
    setCursor(null);
    setError(null);
    LISTS[kind]()
      .then((page) => {
        if (!live) return;
        setPhotos(page.items);
        setCursor(page.nextCursor);
        if (kind !== "video") void showUrls(page.items);
      })
      .catch((err: Error) => live && setError(err.message));
    return () => {
      live = false;
    };
  }, [signedIn, kind]);

  async function loadMore() {
    if (!cursor) return;
    try {
      const page = await list(cursor);
      setPhotos((prev) => [...(prev ?? []), ...page.items]);
      setCursor(page.nextCursor);
      if (kind !== "video") void showUrls(page.items);
    } catch (err) {
      setError(err instanceof Error ? err.message : "More items couldn't be loaded. Try again.");
    }
  }

  async function upload(files: FileList | File[]) {
    const list = [...files];
    if (list.length === 0) return;
    const batch = list.map((f, i): Upload => ({ key: `${Date.now()}-${i}-${f.name}`, name: f.name, state: "uploading" }));
    setUploads((prev) => [...batch, ...prev]);
    for (const [i, file] of list.entries()) {
      const key = batch[i]!.key;
      try {
        // A video is always a clip; an image is a graphic on the Graphics tab and a photo anywhere else.
        const isVideo = file.type.startsWith("video/");
        const target: Kind = isVideo ? "video" : kind === "graphic" ? "graphic" : "photo";
        const asset = isVideo ? await uploadVideo(file) : await uploadPhoto(file, target === "graphic" ? "sticker" : "photo");
        if (target === kind) setPhotos((prev) => [asset, ...(prev ?? [])]);
        if (!isVideo) void showUrls([asset]);
        setUploads((prev) => prev.map((u) => (u.key === key ? { ...u, state: "done" } : u)));
      } catch (err) {
        if (err instanceof ApiError && err.status === 503) setNoStorage(true);
        const message = err instanceof Error ? err.message : "Upload failed.";
        setUploads((prev) => prev.map((u) => (u.key === key ? { ...u, state: "failed", message } : u)));
      }
    }
  }

  async function remove(photo: Photo) {
    setDeleting(true);
    try {
      await deleteAsset(photo.id);
      setPhotos((prev) => prev?.filter((p) => p.id !== photo.id) ?? null);
      toast({ message: `${noun[0]!.toUpperCase()}${noun.slice(1)} deleted.` });
      setConfirm(null);
    } catch (err) {
      toast({ message: err instanceof Error ? err.message : `Couldn't delete the ${noun}.` });
    } finally {
      setDeleting(false);
    }
  }

  const onDrop = (e: DragEvent) => {
    e.preventDefault();
    setDragging(false);
    if (signedIn) void upload(e.dataTransfer.files);
  };

  const uploadButton = (
    <Button onClick={() => input.current?.click()} icon={<Upload aria-hidden className="size-4" />}>
      Upload {noun}s
    </Button>
  );

  return (
    <div
      className={cn("flex flex-col gap-6 rounded-[20px]", dragging && "outline-2 outline-offset-8 outline-text outline-dashed")}
      onDragOver={(e) => {
        if (!signedIn) return;
        e.preventDefault();
        setDragging(true);
      }}
      onDragLeave={() => setDragging(false)}
      onDrop={onDrop}
    >
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-[clamp(30px,5vw,40px)] leading-[1.02] font-bold tracking-[-0.035em]">Media</h1>
        {signedIn && (
          <div className="flex flex-wrap items-center gap-3">
            <div role="radiogroup" aria-label="Media type" className="flex rounded-[10px] bg-field p-[3px]">
              {TABS.map(({ kind: k, label, icon: Icon }) => (
                <button
                  key={k}
                  type="button"
                  role="radio"
                  aria-checked={kind === k}
                  onClick={() => setKind(k)}
                  className={cn("flex h-[30px] items-center gap-1.5 rounded-[7px] px-3 text-[13px] text-muted hover:text-text sm:px-3.5", kind === k && "bg-(--seg) text-text shadow-(--segsh)")}
                >
                  <Icon aria-hidden className="size-4" />
                  {label}
                </button>
              ))}
            </div>
            {uploadButton}
          </div>
        )}
        <input
          ref={input}
          type="file"
          accept={(kind === "video" ? VIDEO_TYPES : UPLOAD_TYPES).join(",")}
          multiple
          hidden
          onChange={(e) => {
            if (e.target.files) void upload(e.target.files);
            e.target.value = "";
          }}
        />
      </div>

      {session.status === "loading" ? null : session.status === "error" ? (
        <div className="flex flex-wrap items-center gap-3">
          <p role="alert" className="text-sm text-danger">
            {session.message || "Couldn’t check your account."}
          </p>
          <Button variant="secondary" size="sm" onClick={retry}>
            Retry
          </Button>
        </div>
      ) : !signedIn ? (
        <EmptyState
          icon={<Images aria-hidden />}
          title="Sign in to use your own photos, graphics and videos"
          body="Sign in to upload photos, your own graphics (logos, cut-outs, stickers) and video clips, and use them in your designs. They stay private to your account."
          action={<ButtonLink href="/signin">Sign in</ButtonLink>}
        />
      ) : (
        <>
          {noStorage && (
            <p role="status" className="rounded-[14px] bg-bg2 px-4 py-3 text-sm text-muted">
              {NO_STORAGE}
            </p>
          )}
          {error && (
            <p role="alert" className="text-sm text-danger">
              {error}
            </p>
          )}
          {uploads.length > 0 && (
            <ul aria-label="Uploads" className="flex flex-col gap-1.5 text-sm">
              {uploads.slice(0, 8).map((u) => (
                <li key={u.key} className="flex items-center justify-between gap-3 rounded-lg bg-bg2 px-3 py-2">
                  <span className="truncate">{u.name}</span>
                  <span className={cn("flex-none text-[13px]", u.state === "failed" ? "text-danger" : "text-muted")}>
                    {u.state === "uploading" ? "Uploading…" : u.state === "done" ? "Uploaded" : u.message}
                  </span>
                </li>
              ))}
            </ul>
          )}
          {photos === null && !error ? (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
              {Array.from({ length: 10 }, (_, i) => (
                <div key={i} className="aspect-square animate-[shimmer_1.4s_ease-in-out_infinite] rounded-[14px] bg-field" />
              ))}
            </div>
          ) : photos && photos.length === 0 ? (
            kind === "photo" ? (
              <EmptyState
                icon={<Images aria-hidden />}
                title="No photos yet"
                body="Upload JPEG, PNG, WebP or GIF photos up to 15 MB each, or drop them onto this page. A GIF shows its first frame in the editor. They stay private to your account."
                action={uploadButton}
              />
            ) : kind === "graphic" ? (
              <EmptyState
                icon={<Shapes aria-hidden />}
                title="No graphics yet"
                body="Upload your logos, cut-outs and stickers as PNG or WebP (transparent edges stay transparent) or JPEG, up to 15 MB each. Add them from Stickers, then Yours, in the editor. They stay private to your account."
                action={uploadButton}
              />
            ) : (
              <EmptyState
                icon={<Film aria-hidden />}
                title="No videos yet"
                body="Upload MP4 or WebM clips up to 60 seconds and 50 MB each, or drop them onto this page. Use them in video designs. They stay private to your account."
                action={uploadButton}
              />
            )
          ) : (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
              {photos?.map((p) =>
                kind === "video" ? (
                  <ClipTile key={p.id} clip={p} onDelete={() => setConfirm(p)} />
                ) : (
                  <PhotoTile key={p.id} photo={p} url={urls[p.id]} graphic={kind === "graphic"} onDelete={() => setConfirm(p)} />
                ),
              )}
            </div>
          )}
          {cursor && (
            <div className="flex justify-center">
              <Button variant="secondary" onClick={() => void loadMore()}>
                Show more
              </Button>
            </div>
          )}
        </>
      )}

      <Dialog open={confirm !== null} onClose={() => setConfirm(null)} title={`Delete this ${noun}?`}>
        <p className="text-sm text-muted">
          This can&apos;t be undone.{" "}
          {kind === "graphic" ? "A graphic that a design still uses can't be deleted until it's removed from that design." : <>Designs that use it will show &ldquo;{kind === "photo" ? "Photo" : "Clip"} unavailable&rdquo; where it was.</>}
        </p>
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={() => setConfirm(null)} disabled={deleting}>
            Cancel
          </Button>
          <Button variant="danger" loading={deleting} onClick={() => confirm && void remove(confirm)}>
            {deleting ? "Deleting…" : `Delete ${noun}`}
          </Button>
        </div>
      </Dialog>
    </div>
  );
}
