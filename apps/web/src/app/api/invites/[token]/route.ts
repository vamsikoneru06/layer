import { route } from "@/backend/context";

export const GET = route((app) => app.collab.previewInvite);
export const POST = route((app) => app.collab.acceptInvite);
