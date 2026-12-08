import { route } from "@/server/context";

export const GET = route((app) => app.collab.listInvites);
export const POST = route((app) => app.collab.createInvite);
