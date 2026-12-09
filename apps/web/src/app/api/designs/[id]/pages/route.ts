import { route } from "@/backend/context";

export const GET = route((app) => app.designPages.list);
export const POST = route((app) => app.designPages.create);
