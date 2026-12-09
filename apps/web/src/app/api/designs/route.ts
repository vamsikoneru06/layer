import { route } from "@/backend/context";

export const GET = route((app) => app.designs.list);
export const POST = route((app) => app.designs.create);
