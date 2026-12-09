import { route } from "@/backend/context";

export const POST = route((app) => app.comments.publicReport);
