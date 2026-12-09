import { route } from "@/backend/context";

export const GET = route((app) => app.comments.publicList);
export const POST = route((app) => app.comments.publicCreate);
