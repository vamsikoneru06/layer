import { route } from "@/server/context";

export const GET = route((app) => app.comments.publicList);
export const POST = route((app) => app.comments.publicCreate);
