import assert from "node:assert/strict";
import { legDiff, legInputs, legKinds, legTotal, switchLegs } from "./legs.ts";

assert.deepEqual(legKinds("import"), ["pickup", "delivery"]);
assert.equal(legTotal([0.1, 0.2]), 0.3);
assert.equal(legTotal(["33.33", "33.33", "33.34"]), 100);

const asExport = legInputs({ pickup: 30, loading: 30.1, delivery: 35 });
assert.equal(legDiff(legKinds("export"), "95.10", asExport), 0);
const asImport = switchLegs(asExport, "import");
assert.equal(asImport.pickup.amount, "60.10");
assert.equal(legDiff(legKinds("import"), "95.10", asImport), 0);
const back = switchLegs(asImport, "export");
assert.equal(back.loading.amount, "0.00");
assert.equal(legDiff(legKinds("export"), "95.10", back), 0);
assert.equal(legDiff(legKinds("import"), "100", asImport), -4.9);
assert.equal(switchLegs(legInputs(), "import").pickup.amount, "");
console.log("legs ok");
