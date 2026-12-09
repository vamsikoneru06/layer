import { route } from "@/backend/context";

export const GET = route((app) => app.shares.list);
export const POST = route((app) => app.shares.create);
