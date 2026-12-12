import { route } from "@/backend/context";

export const GET = route((app) => app.tokens.list);
export const POST = route((app) => app.tokens.create);
