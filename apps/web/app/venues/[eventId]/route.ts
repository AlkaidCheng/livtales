import { serveGuide } from "../serve-guide";

export const dynamic = "force-dynamic";

export async function GET(
  request: Request,
  context: { params: Promise<{ eventId: string }> },
) {
  const { eventId } = await context.params;
  return serveGuide(request, eventId);
}
