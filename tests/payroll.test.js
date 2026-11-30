import test from "node:test";
import assert from "node:assert/strict";
import { splitHours, computePay, payableOvertime, localDateString, round2 } from "../utils/payroll.js";

test("splitHours caps regular hours at 8 and moves the rest to overtime", () => {
  assert.deepEqual(splitHours("2026-11-04T08:00:00", "2026-11-04T17:30:00"), { regular: 8, overtime: 1.5 });
  assert.deepEqual(splitHours("2026-11-04T08:00:00", "2026-11-04T12:00:00"), { regular: 4, overtime: 0 });
  assert.deepEqual(splitHours("2026-11-04T12:00:00", "2026-11-04T08:00:00"), { regular: 0, overtime: 0 });
});

test("only approved overtime is payable", () => {
  assert.equal(payableOvertime(3, 0), 0);
  assert.equal(payableOvertime(3, 2), 2);
  assert.equal(payableOvertime(1, 5), 1);
});

test("pay computation matches the README formulas", () => {
  const p = computePay({ regularHours: 80, overtimeHours: 4, rate: 100, multiplier: 1.25, deductions: 500 });
  assert.deepEqual(p, { basic_pay: 8000, overtime_pay: 500, gross_pay: 8500, deductions: 500, net_pay: 8000 });
  assert.equal(computePay({ regularHours: 1, overtimeHours: 0, rate: 10, deductions: 999 }).net_pay, 0);
});

test("localDateString uses the local calendar date, not UTC", () => {
  assert.equal(localDateString(new Date(2026, 10, 4, 6, 30)), "2026-11-04");
  assert.equal(round2(1.005 + 0.0000001), 1.01);
});
