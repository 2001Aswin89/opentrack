import { handleApi } from "@/server/composition";

/** The API (docs/LLD-backend.md 6.3): one catch-all that hands every request to the server. */
const handler = (request: Request) => handleApi(request);

export { handler as GET, handler as POST, handler as PATCH, handler as PUT, handler as DELETE };
