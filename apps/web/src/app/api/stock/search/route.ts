import { route } from "@/backend/context";

export const GET = route((app) => app.stock.search);
