import { route } from "@/backend/context";

export const POST = route((app) => app.oauth.register);
export const OPTIONS = route((app) => app.oauth.preflight);
