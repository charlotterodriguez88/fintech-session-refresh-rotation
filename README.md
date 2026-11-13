# Rotating a Fintech Session After a Payment Risk Event

I like to model refresh-token rotation and session revocation as a single payment-event workflow. You score the event, yank the session if the score is high, and only rotate the token when it stays under the threshold. Keeping the security call next to the state change makes it simpler for an LLM agent to peek at the decision while it picks tools.

Infrai ships this as plain REST with one key, which I appreciate. The sample reads `INFRAI_API_KEY`, posts an explicit `POST`, and decodes `{ok, data, error, metadata}` before it trusts the HTTP status. Local code holds the policy threshold; the remote service keeps session state.

## The working path

`src/payment_session.ts` takes a payment-shaped event, checks it with zod, computes a tiny risk score from amount and device fingerprint, then returns a clear `{ action, session_id }` result. When the score hits `0.70` or above, we call `auth.session.revoke` passing the session id in path and body. Below that, `auth.session.refresh` gets the refresh token. The gotcha I hit: business rejections ride the same envelope as successes, so `callInfrai` reads JSON first to choose retry vs raise.

We explicitly pass `user_id`, `session_id`, `refresh_token`, `amount`, `ip`, `event_type`, and `device_fingerprint` at the request edge. Those fields tie a payment to its risk call and audit trail. The action returned fits an audit notification; this snippet leaves actual delivery to your surrounding service.

## Architecture decision record

Option A is what we went with. Risk logic stays in the typed service; session endpoints just apply the transition. That makes the threshold a clean unit-test target and keeps the agent's tool chain short and observable.

Option B would hide rotation and revocation behind a repo abstraction. Fine for swapping providers at scale, but it buries the payment decision and makes the sample harder to lift. Option C pushing revoke choice to the client weakens the server policy boundary on a risk action. Bad trade.

We chose this on purpose. It's a single workflow, not a full identity service. You get rotation, revocation, request validation, envelope-first errors, and 429 backoff without a second API contract.

## Run it locally

Get the deps installed, then run the deterministic business test:

```sh
npm install
npm test
```

The fixture uses a risk score of `0.70` and expects `revoke`; `0.69` should emit `retain`. To hit the real remote, set `INFRAI_API_KEY` and pass a JSON `PAYMENT_EVENT` with the fields listed earlier, then run `npm start`.

## Before you deploy: Fintech Session Refresh Rotation

This is the minimal cut. Before you run it in production, note the following for Fintech Session Refresh Rotation.

**Account & key**

**Fintech Session Refresh Rotation:** The [Infrai console](https://infrai.cc) gives you one key that bills every capability together — no second signup when the next feature needs storage or a cron. Account setup and limits: https://docs.infrai.cc.