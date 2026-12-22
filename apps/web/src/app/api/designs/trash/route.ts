import { route } from "@/backend/context";

export const GET = route((app) => app.designs.listTrash);
export const DELETE = route((app) => app.designs.emptyTrash);
