import { route } from "@/backend/context";

export const GET = route((app) => app.designPages.get);
export const PUT = route((app) => app.designPages.save);
export const DELETE = route((app) => app.designPages.remove);
