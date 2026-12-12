import { route } from "@/backend/context";

export const POST = route((app) => app.mcp.post);
export const GET = route((app) => app.mcp.notAllowed);
export const DELETE = route((app) => app.mcp.notAllowed);
