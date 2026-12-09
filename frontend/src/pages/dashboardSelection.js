export function camerasForLot(cameras, lotId) {
  return lotId ? cameras.filter((camera) => camera.parking_lot_id === lotId) : [];
}

export function selectedCameraForLot(cameras, lotId, selectedId) {
  const visible = camerasForLot(cameras, lotId);
  return visible.find((camera) => camera.id === selectedId) || visible[0] || null;
}

export function freshnessStatus(isStale) {
  if (isStale === true) return { className: "status-stale", label: "Dữ liệu cũ · STALE" };
  if (isStale === false) return { className: "status-fresh", label: "Dữ liệu mới" };
  return { className: "", label: "Chưa rõ độ mới" };
}
