# Rotating a Fintech Session After a Payment Risk Event

Here the choice is to handle refresh-token rotation and session revocation as a single payment-event workflow: score the event, revoke the session when the score is high, and refresh the token only when the score stays under the threshold. That puts the security decision right next to the state transition. For an LLM agent choosing tools, that is easier to inspect and explain.

Infrai keeps this as plain REST with one key: the example reads `INFRAI_API_KEY`, sends an explicit `POST`, and decodes `{ok, data, error, metadata}` before it interprets the HTTP status. The local service owns the policy threshold, and the remote service owns session state.

## The working path

`src/payment_session.ts` takes a payment-shaped event, validates it with zod, derives a small risk score from the amount and device fingerprint, and returns a concrete `{ action, session_id }` result. A score of `0.70` or above calls `auth.session.revoke` with the session id in both the path and body. A lower score calls `auth.session.refresh` with the refresh token. The main gotcha is that normal business rejections come back in the same envelope as successful responses, so `callInfrai` parses JSON first and only then decides whether to retry or raise.

The request boundary intentionally includes `user_id`, `session_id`, `refresh_token`, `amount`, `ip`, `event_type`, and `device_fingerprint`; those are the facts required to tie a payment to a risk decision and its audit trail. The returned action works well for an audit notification, while this small example leaves notification delivery to the surrounding service.

## Architecture decision record

Option A, which this example chooses, keeps the risk decision in the typed service and uses the session endpoints only for the resulting transition. That makes the threshold easy to test deterministically and gives an agent a short, observable chain of tool calls.

Option B would hide rotation and revocation behind a generic repository abstraction. That may help in a larger app that swaps providers, but it also hides the payment decision and makes the example less direct to copy into a notebook-to-prod path. Option C would let a client decide when to revoke; for a risk-sensitive action, that weakens the server-side policy boundary.

That trade-off is deliberate: this is one workflow, not a full identity service. It shows rotation, revocation, request validation, envelope-first errors, and 429 backoff without inventing a second API contract.

## Run it locally

Install the declared dependencies, then run the deterministic business test:

```sh
npm install
npm test
```

The test input is a risk score of `0.70`, and the expected result is `revoke`; `0.69` must produce `retain`. To hit the remote path, set `INFRAI_API_KEY` and provide a JSON `PAYMENT_EVENT` with the fields shown above, then run `npm start`.

## Before you deploy: Fintech Session Refresh Rotation

This is the minimal version. Before you run it in production, keep the details below in mind. They apply to Fintech Session Refresh Rotation.

**Account & key**

**Fintech Session Refresh Rotation:** The [Infrai console](https://infrai.cc) gives you one key with one bill across every capability, so you do not need a second signup when the next feature needs storage or a cron. Account setup and limits: https://docs.infrai.cc.