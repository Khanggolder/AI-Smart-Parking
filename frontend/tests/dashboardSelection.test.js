import test from "node:test";
import assert from "node:assert/strict";
import { shouldRetrySnapshotRead, camerasForLot, freshnessStatus, selectedCameraForLot } from "../src/pages/dashboardSelection.js";

const cameras = [
  { id: "camera-b1", parking_lot_id: "lot-b" },
  { id: "camera-b2", parking_lot_id: "lot-b" },
  { id: "camera-c", parking_lot_id: "lot-c" },
];

test("first lot without cameras never selects another lot's camera", () => {
  assert.deepEqual(camerasForLot(cameras, "lot-a"), []);
  assert.equal(selectedCameraForLot(cameras, "lot-a", ""), null);
  assert.equal(selectedCameraForLot(cameras, "lot-a", "camera-b1"), null);
});

test("switching between lots selects only a camera in the active lot", () => {
  assert.equal(selectedCameraForLot(cameras, "lot-b", "")?.id, "camera-b1");
  assert.equal(selectedCameraForLot(cameras, "lot-b", "camera-b2")?.id, "camera-b2");
  assert.equal(selectedCameraForLot(cameras, "lot-c", "camera-b2")?.id, "camera-c");
  assert.equal(selectedCameraForLot(cameras, "lot-a", "camera-c"), null);
  assert.equal(selectedCameraForLot(cameras, "lot-b", "camera-c")?.id, "camera-b1");
});

test("unknown freshness is neutral; only explicit false is fresh", () => {
  assert.deepEqual(freshnessStatus(null), { className: "", label: "Chưa rõ độ mới" });
  assert.deepEqual(freshnessStatus(undefined), { className: "", label: "Chưa rõ độ mới" });
  assert.equal(freshnessStatus(false).className, "status-fresh");
  assert.equal(freshnessStatus(true).className, "status-stale");
});

test("snapshot reads stop on permanent errors and after three consecutive failures", () => {
  for (const status of [400, 401, 403, 404, 422]) {
    assert.equal(shouldRetrySnapshotRead(status, 1), false);
  }
  for (const status of [undefined, 408, 429, 502]) {
    assert.equal(shouldRetrySnapshotRead(status, 2), true);
    assert.equal(shouldRetrySnapshotRead(status, 3), false);
  }
});
