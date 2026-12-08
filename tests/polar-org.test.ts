import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/settings", () => ({
  getSettings: async () => ({ "polar.accessToken": "polar_oat_x", "polar.sandbox": "true" }),
}));

import { enableMultipleSubscriptions } from "@/lib/polar";

afterEach(() => vi.unstubAllGlobals());

describe("Polar çoklu abonelik", () => {
  it("mevcut ayarları koruyarak allow_multiple_subscriptions açar", async () => {
    const calls: { url: string; init?: RequestInit }[] = [];
    vi.stubGlobal("fetch", async (url: string, init?: RequestInit) => {
      calls.push({ url, init });
      if (!init?.method || init.method === "GET")
        return new Response(
          JSON.stringify({
            items: [
              {
                id: "org1",
                name: "Hova",
                subscription_settings: { allow_multiple_subscriptions: false, proration_behavior: "invoice", benefit_revocation_grace_period: 3, prevent_trial_abuse: true, allow_customer_updates: false },
              },
            ],
          }),
        );
      return new Response("{}");
    });
    await enableMultipleSubscriptions();
    const patch = calls.find((c) => c.init?.method === "PATCH")!;
    expect(patch.url).toBe("https://sandbox-api.polar.sh/v1/organizations/org1");
    expect(JSON.parse(String(patch.init!.body))).toEqual({
      subscription_settings: { allow_multiple_subscriptions: true, proration_behavior: "invoice", benefit_revocation_grace_period: 3, prevent_trial_abuse: true, allow_customer_updates: false },
    });
  });
});
