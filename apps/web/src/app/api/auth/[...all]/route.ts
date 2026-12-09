import { route } from "@/backend/context";

export const GET = route((app) => app.auth.GET);
export const POST = route((app) => app.auth.POST);
