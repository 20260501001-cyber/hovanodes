import { handleOrderPaid, handleSubscription } from "@/lib/billing";
import { getWebhookSecret, verifyWebhookSignature, type PolarOrder, type PolarSubscription } from "@/lib/polar";

export async function POST(req: Request) {
  const body = await req.text();
  const ok = verifyWebhookSignature(
    body,
    {
      id: req.headers.get("webhook-id"),
      timestamp: req.headers.get("webhook-timestamp"),
      signature: req.headers.get("webhook-signature"),
    },
    await getWebhookSecret(),
  );
  if (!ok) return new Response("invalid signature", { status: 403 });

  const event = JSON.parse(body) as { type: string; data: unknown };
  try {
    if (event.type === "order.paid") {
      const result = await handleOrderPaid(event.data as PolarOrder);
      return Response.json({ ok: true, result });
    }
    if (event.type.startsWith("subscription.")) {
      await handleSubscription(event.data as PolarSubscription);
    }
  } catch (e) {
    console.error("[polar webhook]", e);
    return new Response("error", { status: 500 });
  }
  return Response.json({ ok: true });
}
