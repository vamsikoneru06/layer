import { route } from "@/server/context";

export const GET = route((app) => app.designPages.list);
export const POST = route((app) => app.designPages.create);
