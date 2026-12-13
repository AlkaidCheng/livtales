import { serveGuide } from "./serve-guide";

export const dynamic = "force-dynamic";

export function GET(request: Request) {
  return serveGuide(request);
}
