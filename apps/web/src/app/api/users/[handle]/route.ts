import { route } from "@/backend/context";

export const GET = route((app) => app.users.get);
