import assert from "node:assert/strict";
import { daysLate, invoiceState, invoiceTotal } from "./invoice.ts";

assert.equal(invoiceTotal({ qty: 3, amount: 19.99 }), 59.97);
assert.equal(invoiceTotal({ qty: 1, amount: null }), null);
assert.equal(invoiceTotal({ qty: 1, amount: 0 }), 0);
assert.equal(daysLate({ dueDate: "2026-12-28" }, "2026-12-28"), 0);
assert.equal(daysLate({ dueDate: "2026-12-26" }, "2027-01-01"), 6);
assert.equal(invoiceState({ status: "sent", dueDate: "2026-12-28" }, "2026-12-28"), "sent");
assert.equal(invoiceState({ status: "sent", dueDate: "2026-12-27" }, "2026-12-28"), "overdue");
assert.equal(invoiceState({ status: "paid", dueDate: "2026-12-01" }, "2026-12-28"), "paid");
assert.equal(invoiceState({ status: "draft", dueDate: "2026-12-01" }, "2026-12-28"), "draft");
console.log("invoice ok");
