import { route } from "@/backend/context";

export const DELETE = route((app) => app.me.endSession);
