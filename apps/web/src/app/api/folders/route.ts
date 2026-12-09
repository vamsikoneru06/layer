import { route } from "@/backend/context";

export const GET = route((app) => app.folders.list);
export const POST = route((app) => app.folders.create);
