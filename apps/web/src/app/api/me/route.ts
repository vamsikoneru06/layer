import { route } from "@/backend/context";

export const GET = route((app) => app.me.get);
export const PATCH = route((app) => app.me.patch);
export const DELETE = route((app) => app.me.remove);
