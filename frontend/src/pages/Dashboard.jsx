import { useEffect, useRef, useState } from "react";
import StatCard from "../components/StatCard";
import SpotLabels from "../components/SpotLabels";
import { Camera, CircleAlert, ImagePlus } from "lucide-react";
import { Link } from "react-router-dom";
import { fetchCameras, fetchParkingLots } from "../api/parking";
import { getSnapshot, getSnapshotImage, listCompletedSnapshots, submitSnapshot } from "../api/snapshots";
import { shouldRetrySnapshotRead, camerasForLot, freshnessStatus, selectedCameraForLot } from "./dashboardSelection";

const labels = { empty: "Trống", occupied: "Có xe", unknown: "Chưa xác định" };
const colors = { empty: "#16a34a", occupied: "#dc2626", unknown: "#64748b" };
const statuses = { FULL: "Bãi đã đầy", AVAILABLE: "Còn ô trống", UNDETERMINED: "Chưa thể xác định bãi đã đầy", NO_SPOTS: "Chưa có ô đỗ" };

function errorMessage(error) {
  const code = error.response?.data?.error?.code;
  const messages = {
    CAMERA_NOT_CONFIGURED: "Camera chưa có ảnh tham chiếu.",
    NO_ACTIVE_SPOTS: "Camera chưa có ô đỗ đang hoạt động.",
    IMAGE_DIMENSIONS_MISMATCH: "Kích thước ảnh phải khớp ảnh tham chiếu của camera.",
    CAMERA_SPOT_LIMIT: "Camera vượt quá giới hạn 100 ô đỗ.",
  };
  if (messages[code]) return messages[code];
  if (error.response?.status === 401) return "Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.";
  if (error.response?.status === 413) return "Ảnh quá lớn. Vui lòng chọn ảnh nhỏ hơn.";
  if (error.response?.status === 415 || error.response?.status === 422) return "Ảnh hoặc thời gian chụp không hợp lệ. Hãy kiểm tra lại.";
  return error.response ? "Backend không thể xử lý yêu cầu. Vui lòng thử lại." : "Không kết nối được Backend. Vui lòng kiểm tra kết nối.";
}

function localNow() {
  const now = new Date();
  return new Date(now.getTime() - now.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
}

function SnapshotImage({ snapshot }) {
  const [image, setImage] = useState({ url: null, error: false });
  useEffect(() => {
    let active = true;
    let objectUrl;
    getSnapshotImage(snapshot.id).then((blob) => {
      if (!active) return;
      objectUrl = URL.createObjectURL(blob);
      setImage({ url: objectUrl, error: false });
    }).catch(() => {
      if (active) setImage({ url: null, error: true });
    });
    return () => { active = false; if (objectUrl) URL.revokeObjectURL(objectUrl); };
  }, [snapshot.id]);
  if (image.error) return <p role="alert">Không tải được ảnh snapshot. Hãy kiểm tra kết nối hoặc quyền truy cập.</p>;
  if (!image.url) return <p>Đang tải ảnh snapshot...</p>;
  return (
    <div className="dashboard-image">
      <img src={image.url} alt="Ảnh snapshot từ camera" />
      <svg viewBox="0 0 1 1" preserveAspectRatio="none" aria-hidden="true">
        {snapshot.predictions.map((spot) => (
          <polygon key={spot.id}
            points={spot.polygon.map((point) => `${point.x},${point.y}`).join(" ")}
            fill={colors[spot.effective_label] || colors.unknown} fillOpacity="0.4"
            stroke={colors[spot.effective_label] || colors.unknown} strokeWidth="0.004" />
        ))}
      </svg>
      <SpotLabels spots={snapshot.predictions} />
    </div>
  );
}

function CameraDashboard({ cameraId }) {
  const [snapshot, setSnapshot] = useState(null);
  const [initial, setInitial] = useState("loading");
  const [error, setError] = useState("");
  const [file, setFile] = useState(null);
  const [capturedAt, setCapturedAt] = useState(localNow);
  const [submitting, setSubmitting] = useState(false);
  const [pendingId, setPendingId] = useState(null);
  const completedNewJob = useRef(false);
  const snapshotId = snapshot?.id;

  useEffect(() => {
    let active = true;
    listCompletedSnapshots(cameraId)
      .then((items) => items.length ? getSnapshot(items[0].id) : null)
      .then((result) => { if (active && !completedNewJob.current) { setSnapshot(result); setInitial("ready"); } })
      .catch((err) => { if (active) { setError(errorMessage(err)); setInitial("error"); } });
    return () => { active = false; };
  }, [cameraId]);

  useEffect(() => {
    if (!pendingId) return;
    let active = true;
    let timer;
    let failures = 0;
    async function poll() {
      try {
        const result = await getSnapshot(pendingId);
        if (!active) return;
        if (result.job_status === "completed") {
          completedNewJob.current = true;
          setSnapshot(result);
          setInitial("ready");
          setPendingId(null);
          setError("");
        } else if (result.job_status === "failed") {
          setPendingId(null);
          setError(`Xử lý ảnh thất bại (${result.error_code || "lỗi AI"}). Kết quả thành công trước đó vẫn được giữ lại.`);
        } else {
          failures = 0;
          setError("");
          timer = setTimeout(poll, 2000);
        }
      } catch (err) {
        if (active) {
          failures += 1;
          if (!shouldRetrySnapshotRead(err.response?.status, failures)) {
            setPendingId(null);
            setError("Không lấy được kết quả. Hãy kiểm tra Lịch sử trước khi gửi lại ảnh.");
            return;
          }
          setError(`${errorMessage(err)} Đang thử lại trạng thái xử lý.`);
          timer = setTimeout(poll, 5000);
        }
      }
    }
    poll();
    return () => { active = false; clearTimeout(timer); };
  }, [pendingId]);

  useEffect(() => {
    if (!snapshotId || pendingId) return;
    let active = true;
    const timer = setInterval(() => {
      getSnapshot(snapshotId).then((result) => {
        if (active && result.job_status === "completed") setSnapshot(result);
      }).catch(() => { if (active) setError("Không cập nhật được trạng thái dữ liệu. Vui lòng kiểm tra kết nối."); });
    }, 30000);
    return () => { active = false; clearInterval(timer); };
  }, [snapshotId, pendingId]);

  async function handleSubmit(event) {
    event.preventDefault();
    if (!file || !capturedAt || Number.isNaN(new Date(capturedAt).getTime())) {
      setError("Hãy chọn ảnh và thời gian chụp hợp lệ.");
      return;
    }
    setError("");
    setSubmitting(true);
    try {
      const accepted = await submitSnapshot(cameraId, file, new Date(capturedAt).toISOString());
      // The POST response can already be completed or failed, but only GET returns details.
      if (!accepted?.id) {
        setError("Thiếu mã snapshot. Hãy kiểm tra Lịch sử trước khi gửi lại ảnh.");
        return;
      }
      setPendingId(accepted.id);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setSubmitting(false);
    }
  }

  const busy = submitting || Boolean(pendingId);
  const summary = snapshot?.summary;
  const freshness = freshnessStatus(snapshot?.is_stale);
  return (
    <div className="dashboard-page">
      <form className="content-card dashboard-upload" onSubmit={handleSubmit}>
        <div className="section-heading"><span className="section-icon"><ImagePlus size={19} /></span><div><h2>Phân tích ảnh snapshot</h2><p>Gửi ảnh chụp mới đến AI qua Backend.</p></div></div>
        <p>Chọn ảnh JPEG/PNG cùng kích thước với ảnh tham chiếu của camera.</p>
        <div className="dashboard-fields">
          <label>Ảnh snapshot<input type="file" accept="image/jpeg,image/png" onChange={(event) => setFile(event.target.files?.[0] || null)} required /></label>
          <label>Thời gian chụp<input type="datetime-local" value={capturedAt} onChange={(event) => setCapturedAt(event.target.value)} required /></label>
          <button className="manager-primary" disabled={busy || !file}>{submitting ? "Đang gửi ảnh và phân tích…" : "Tải ảnh và phân tích"}</button>
        </div>
        {busy && !submitting && <p role="status">Đang lấy kết quả phân tích…</p>}
        {error && <p className="manager-error" role="alert">{error}</p>}
      </form>

      {initial === "loading" && <section className="content-card dashboard-empty" role="status">Đang tải kết quả gần nhất...</section>}
      {initial === "error" && !snapshot && <section className="content-card dashboard-empty" role="alert"><CircleAlert size={26} /><h2>Không tải được kết quả</h2><p>Hãy kiểm tra kết nối Backend rồi tải lại trang.</p></section>}
      {initial === "ready" && !snapshot && !busy && <section className="content-card dashboard-empty"><ImagePlus size={26} /><h2>Chưa có kết quả phân tích</h2><p>Chọn ảnh chụp cùng góc nhìn và kích thước với ảnh tham chiếu, rồi gửi để bắt đầu.</p></section>}
      {snapshot && summary && <>
        <div className="stats-grid">
          <StatCard title="Tổng số ô" value={summary.total} color="#2563eb" />
          <StatCard title="Ô trống" value={summary.empty} color={colors.empty} />
          <StatCard title="Đã có xe" value={summary.occupied} color={colors.occupied} />
          <StatCard title="Chưa xác định" value={summary.unknown} color={colors.unknown} />
        </div>
        <section className="content-card">
          <h2>Kết quả snapshot gần nhất</h2>
          <div className="snapshot-meta"><span className={`status-pill status-${summary.status?.toLowerCase()}`}>{statuses[summary.status] || summary.status}</span><span className={`status-pill ${freshness.className}`}>{freshness.label}</span><span className="status-pill">Xử lý hoàn tất</span></div>
          <p>Chụp lúc {new Date(snapshot.captured_at).toLocaleString("vi-VN")} · Model: {snapshot.ai_model_version || "Không có thông tin"}</p>
          <p>Đây là kết quả của ảnh chụp tại một thời điểm, không phải video trực tiếp.</p>
          <div className="occupancy-heading"><strong>Tỷ lệ sử dụng</strong><span>{summary.occupancy_rate == null ? "Chưa xác định" : `${summary.occupancy_rate}%`}</span></div>
          <div className="occupancy-track" role="progressbar" aria-label="Tỷ lệ sử dụng" aria-valuemin="0" aria-valuemax="100" aria-valuenow={summary.occupancy_rate ?? 0}><span style={{ width: `${Math.max(0, Math.min(100, summary.occupancy_rate ?? 0))}%` }} /></div>
          <SnapshotImage key={snapshot.id} snapshot={snapshot} />
          <div className="spot-legend"><span><i className="legend-empty" />Trống</span><span><i className="legend-occupied" />Có xe</span><span><i className="legend-unknown" />Chưa xác định</span></div>
          <h3>Trạng thái từng ô</h3>
          <p>Confidence là điểm tin cậy của mô hình, chưa được hiệu chuẩn.</p>
          <div className="manager-table-wrap">
            <table className="manager-table">
              <thead><tr><th>Mã ô</th><th>Trạng thái</th><th>Confidence</th></tr></thead>
              <tbody>{snapshot.predictions.map((spot) => <tr key={spot.id}><td>{spot.spot_code}</td><td><span className="dashboard-dot" style={{ backgroundColor: colors[spot.effective_label] || colors.unknown }} />{labels[spot.effective_label] || "Chưa xác định"}</td><td>{typeof spot.confidence === "number" ? `${(spot.confidence * 100).toFixed(1)}%` : "Không có"}</td></tr>)}</tbody>
            </table>
          </div>
        </section>
      </>}
    </div>
  );
}

export default function Dashboard() {
  const [cameras, setCameras] = useState([]);
  const [lots, setLots] = useState([]);
  const [selectedLot, setSelectedLot] = useState("");
  const [selected, setSelected] = useState("");
  const [state, setState] = useState("loading");
  useEffect(() => {
    let active = true;
    Promise.all([fetchParkingLots(), fetchCameras()]).then(([lotItems, items]) => {
      if (!active) return;
      setLots(lotItems);
      setSelectedLot(lotItems[0]?.id || "");
      setCameras(items);
      setSelected("");
      setState("ready");
    }).catch(() => { if (active) setState("error"); });
    return () => { active = false; };
  }, []);
  if (state === "loading") return <section className="content-card" role="status">Đang tải danh sách camera...</section>;
  if (state === "error") return <section className="content-card" role="alert">Không tải được camera. Hãy kiểm tra kết nối backend và tải lại trang.</section>;
  if (!cameras.length) return <section className="content-card dashboard-empty"><Camera size={28} /><h2>Chưa có camera để giám sát</h2><p>Thêm bãi xe và camera, sau đó tải ảnh tham chiếu để bắt đầu phân tích.</p><Link className="manager-primary" to={lots.length ? "/cameras" : "/parking-lots"}>{lots.length ? "Đi tới Camera" : "Tạo bãi xe"}</Link></section>;
  const visibleCameras = camerasForLot(cameras, selectedLot);
  const activeCamera = selectedCameraForLot(cameras, selectedLot, selected);
  return <>
    <section className="content-card dashboard-camera">
      <div className="dashboard-camera-intro"><h2>Không gian giám sát</h2><p>Chọn nguồn ảnh cần theo dõi và xem kết quả gần nhất.</p></div>
      {lots.length > 0 && <label htmlFor="dashboard-lot">Bãi xe<select id="dashboard-lot" className="manager-select" value={selectedLot} onChange={(event) => { setSelectedLot(event.target.value); setSelected(""); }}>{lots.map((lot) => <option key={lot.id} value={lot.id}>{lot.name}</option>)}</select></label>}
      <label htmlFor="dashboard-camera">Camera
      <select id="dashboard-camera" className="manager-select" value={activeCamera?.id || ""} onChange={(event) => setSelected(event.target.value)}>
        {visibleCameras.map((camera) => <option key={camera.id} value={camera.id}>{camera.name}</option>)}
      </select></label>
    </section>
    {activeCamera ? <CameraDashboard key={activeCamera.id} cameraId={activeCamera.id} /> : <section className="content-card dashboard-empty"><Camera size={26} /><h2>Bãi này chưa có camera</h2><p>Chọn bãi xe khác hoặc thêm camera cho bãi đang chọn.</p><Link className="manager-primary" to="/cameras">Quản lý camera</Link></section>}
  </>;
}
