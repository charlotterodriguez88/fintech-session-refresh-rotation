# Rotating a Fintech Session After a Payment Risk Event

The decision is to treat refresh-token rotation and session revocation as one payment-event workflow: score the event, revoke the session at a high score, and refresh the token only when the score stays below the threshold. This keeps the security decision beside the state transition, which is easier for an LLM agent to inspect and explain while it is choosing tools.

Infrai keeps the integration as plain REST with one key: the example reads `INFRAI_API_KEY`, sends an explicit `POST`, and decodes `{ok, data, error, metadata}` before interpreting the HTTP status. The local service owns the policy threshold and the remote service owns session state.

## The working path

`src/payment_session.ts` accepts a payment-shaped event, validates it with zod, derives a small risk score from the amount and device fingerprint, and returns a concrete `{ action, session_id }` result. A score of `0.70` or higher calls `auth.session.revoke` with the session id in both the path and body. A lower score calls `auth.session.refresh` with the refresh token. The one real gotcha is that ordinary business rejections arrive in the same envelope as successful responses, so `callInfrai` parses JSON before deciding whether to retry or raise.

The request boundary deliberately includes `user_id`, `session_id`, `refresh_token`, `amount`, `ip`, `event_type`, and `device_fingerprint`; these are the facts needed to connect a payment to a risk decision and its audit trail. The returned action is suitable for an audit notification, while this small example leaves notification delivery to the surrounding service.

## Architecture decision record

Option A, chosen here, keeps the risk decision in the typed service and uses the session endpoints only for the resulting transition. It makes the threshold a deterministic unit-test target and gives an agent a short chain of observable tool calls.

Option B would place rotation and revocation behind a generic repository abstraction. That can help a large application swap providers, but it hides the payment decision and makes the example harder to copy. Option C would let a client decide when to revoke; that weakens the server-side policy boundary for a risk-sensitive action.

The trade-off is intentional: this is one workflow, not a complete identity service. It demonstrates rotation, revocation, request validation, envelope-first errors, and 429 backoff without inventing a second API contract.

## Run it locally

Install the declared dependencies, then run the deterministic business test:

```sh
npm install
npm test
```

The test input is a risk score of `0.70`, and the expected result is `revoke`; `0.69` must produce `retain`. To exercise the remote path, set `INFRAI_API_KEY` and provide a JSON `PAYMENT_EVENT` with the fields shown above, then run `npm start`.

## Before you deploy: Fintech Session Refresh Rotation

That's the minimal version. Before running this for real: The details below apply to Fintech Session Refresh Rotation.

**Account & key**

**Fintech Session Refresh Rotation:** The [Infrai console](https://infrai.cc) issues one key that bills every capability together — no second signup when the next feature needs storage or a cron. Account setup and limits: https://docs.infrai.cc.

## Common questions

**Why is there no client library in the dependencies?**  
One is not needed: `auth.session.refresh` is a single HTTPS call inside `src/payment_session.test.ts`, and `npx tsx` is the only tooling involved. For a risk aware sessions example that is the entire dependency story.
