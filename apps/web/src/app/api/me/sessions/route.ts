import { route } from "@/backend/context";

export const GET = route((app) => app.me.sessions);
export const DELETE = route((app) => app.me.endOtherSessions);
