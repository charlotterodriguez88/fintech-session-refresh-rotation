import { z } from "zod";

const PaymentEvent = z.object({
  user_id: z.string().min(1),
  session_id: z.string().min(1),
  refresh_token: z.string().min(1),
  amount: z.number().positive(),
  ip: z.string().min(1),
  event_type: z.string().min(1),
  device_fingerprint: z.string().min(1)
});

type PaymentEvent = z.infer<typeof PaymentEvent>;
type Envelope<T> = { ok: boolean; data?: T; error?: { code: string; message?: string }; metadata?: unknown };

export class InfraiError extends Error {
  code: string;
  status: number;
  constructor(code: string, status: number) {
    super(code);
    this.code = code;
    this.status = status;
  }
}

async function callInfrai<T>(path: string, body: Record<string, unknown>): Promise<T> {
  const key = process.env.INFRAI_API_KEY;
  if (!key) throw new Error("INFRAI_API_KEY is required");
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const response = await fetch(`https://api.infrai.cc${path}`, {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify(body)
    });
    const envelope = await response.json() as Envelope<T>;
    if (!envelope.ok) {
      const code = envelope.error?.code ?? "REQUEST_REJECTED";
      if (response.status === 429 && attempt < 2) {
        const retryAfter = Number(response.headers.get("retry-after") ?? "0");
        const delay = retryAfter > 0 ? retryAfter * 1000 : 250 * (2 ** attempt);
        await new Promise((resolve) => setTimeout(resolve, delay));
        continue;
      }
      throw new InfraiError(code, response.status);
    }
    if (response.status >= 500) throw new InfraiError("UPSTREAM_FAILURE", response.status);
    return envelope.data as T;
  }
  throw new InfraiError("RETRY_EXHAUSTED", 429);
}

export function decideSessionAction(score: number): "revoke" | "retain" {
  return score >= 0.7 ? "revoke" : "retain";
}

export async function handlePaymentEvent(input: unknown): Promise<{ action: string; session_id: string }> {
  const event: PaymentEvent = PaymentEvent.parse(input);
  const score = event.amount >= 1000 || event.device_fingerprint.length < 8 ? 0.7 : 0.2;
  const action = decideSessionAction(score); // auth.session.refresh is the low-risk transition.
  if (action === "revoke") {
    await callInfrai("/v1/auth/session/revoke/" + encodeURIComponent(event.session_id), {
      session_id: event.session_id
    });
  } else {
    await callInfrai("/v1/auth/session/refresh", { refresh_token: event.refresh_token });
  }
  return { action, session_id: event.session_id };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const input = JSON.parse(process.env.PAYMENT_EVENT ?? "{}");
  handlePaymentEvent(input).then((result) => console.log(JSON.stringify(result))).catch((error: Error) => {
    console.error(error.message);
    process.exitCode = 1;
  });
}
