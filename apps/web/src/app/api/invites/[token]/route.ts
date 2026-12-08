import { route } from "@/server/context";

export const GET = route((app) => app.collab.previewInvite);
export const POST = route((app) => app.collab.acceptInvite);
