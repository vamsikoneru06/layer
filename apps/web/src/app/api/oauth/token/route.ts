import { route } from "@/backend/context";

export const POST = route((app) => app.oauth.token);
export const OPTIONS = route((app) => app.oauth.preflight);
