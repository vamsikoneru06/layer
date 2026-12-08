import { route } from "@/server/context";

export const GET = route((app) => app.collab.sharedWithMe);
