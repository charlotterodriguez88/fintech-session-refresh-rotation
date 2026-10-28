import assert from "node:assert/strict";
import { decideSessionAction } from "./payment_session.ts";

assert.equal(decideSessionAction(0.7), "revoke");
assert.equal(decideSessionAction(0.69), "retain");
console.log("risk threshold decision: pass");
