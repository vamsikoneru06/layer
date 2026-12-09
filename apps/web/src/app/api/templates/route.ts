import { route } from "@/backend/context";

export const GET = route((app) => app.templates.list);
export const POST = route((app) => app.templates.publish);
