import { useEffect, useRef, useState } from "react";
import { fetchCameras } from "../api/parking";
import { TOKEN_KEY } from "../api/auth";
import { getSnapshot, submitSnapshot } from "../api/snapshots";
import { captureTime, validateVideoCamera, waitBeforeNextFrame, waitForVideoSnapshot } from "../utils/videoJobs";
import { Link } from "react-router-dom";
import StatCard from "../components/StatCard";
import SpotLabels from "../components/SpotLabels";

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const PENDING_VIDEO_JOB = "asp_video_pending_job";
const spotLabels = { empty: "Trống", occupied: "Có xe", unknown: "Chưa xác định" };
const spotColors = { empty: "#16a34a", occupied: "#dc2626", unknown: "#64748b" };

function VideoAnalysisResult({ result }) {
  const [imageUrl, setImageUrl] = useState("");
  const { snapshot, position, cameraName, blob } = result;
  const predictions = Array.isArray(snapshot.predictions) ? snapshot.predictions : [];
  useEffect(() => {
    let active = true;
    const url = URL.createObjectURL(blob);
    Promise.resolve().then(() => { if (active) setImageUrl(url); });
    return () => { active = false; URL.revokeObjectURL(url); };
  }, [blob]);
  return <section className="video-analysis-result" aria-label="Kết quả phân tích frame gần nhất">
    <h3>Kết quả frame gần nhất</h3>
    <p>Camera: {cameraName} · Vị trí video: {position.toFixed(2)} giây · Thời gian ghi: {new Date(snapshot.captured_at).toLocaleString("vi-VN")}</p>
    <p>Đây là kết quả của frame đã chụp, không phải trạng thái trực tiếp của video.</p>
    {snapshot.summary ? <div className="stats-grid">
      <StatCard title="Tổng số ô" value={snapshot.summary.total} color="#2563eb" />
      <StatCard title="Ô trống" value={snapshot.summary.empty} color={spotColors.empty} />
      <StatCard title="Đã có xe" value={snapshot.summary.occupied} color={spotColors.occupied} />
      <StatCard title="Chưa xác định" value={snapshot.summary.unknown} color={spotColors.unknown} />
    </div> : <p>Không có thông tin tổng hợp cho snapshot này.</p>}
    {imageUrl && <div className="dashboard-image">
      <img src={imageUrl} alt="Frame vừa được phân tích" />
      <svg viewBox="0 0 1 1" preserveAspectRatio="none" aria-hidden="true">
        {predictions.filter((spot) => Array.isArray(spot.polygon)).map((spot) => <polygon key={spot.id}
          points={spot.polygon.map((point) => `${point.x},${point.y}`).join(" ")}
          fill={spotColors[spot.effective_label] || spotColors.unknown} fillOpacity="0.4"
          stroke={spotColors[spot.effective_label] || spotColors.unknown} strokeWidth="0.004" />)}
      </svg>
      <SpotLabels spots={predictions} />
    </div>}
    {predictions.length > 0 && <div className="manager-table-wrap"><table className="manager-table">
      <thead><tr><th>Mã ô</th><th>Trạng thái</th><th>Confidence</th></tr></thead>
      <tbody>{predictions.map((spot) => <tr key={spot.id}><td>{spot.spot_code}</td><td><span className="dashboard-dot" style={{ backgroundColor: spotColors[spot.effective_label] || spotColors.unknown }} />{spotLabels[spot.effective_label] || "Chưa xác định"}</td><td>{typeof spot.confidence === "number" ? `${(spot.confidence * 100).toFixed(1)}%` : "Không có"}</td></tr>)}</tbody>
    </table></div>}
    <p>Confidence là điểm tin cậy của mô hình, chưa được hiệu chuẩn.</p>
    <p><Link to="/history">Xem Lịch sử</Link></p>
  </section>;
}

function frameBlob(video) {
  return new Promise((resolve, reject) => {
    if (!video || video.readyState < 2 || video.seeking || !video.videoWidth || !video.videoHeight || video.videoWidth * video.videoHeight > 20_000_000) {
      reject(new Error("Frame chưa sẵn sàng hoặc vượt giới hạn kích thước."));
      return;
    }
    const canvas = document.createElement("canvas");
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const context = canvas.getContext("2d");
    if (!context) { reject(new Error("Không tạo được canvas.")); return; }
    try {
      context.drawImage(video, 0, 0, canvas.width, canvas.height);
      canvas.toBlob((blob) => blob?.type === "image/jpeg" ? resolve(blob) : reject(new Error("Không tạo được ảnh JPEG.")), "image/jpeg", 0.92);
    } catch { reject(new Error("Không đọc được frame.")); }
  });
}

export default function VideoAutoAnalysis({ videoRef, ready, monitoring, setMonitoring, production = false }) {
  const [cameras, setCameras] = useState([]);
  const [cameraId, setCameraId] = useState("");
  const [startAt, setStartAt] = useState("");
  const [interval, setIntervalSeconds] = useState(5);
  const [limit, setLimit] = useState(3);
  const [acknowledged, setAcknowledged] = useState(false);
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");
  const [locked, setLocked] = useState(() => Boolean(sessionStorage.getItem(PENDING_VIDEO_JOB)));
  const [cameraAttempt, setCameraAttempt] = useState(0);
  const [result, setResult] = useState(null);
  const stop = useRef(false);
  const active = useRef(false);
  const mounted = useRef(false);

  useEffect(() => {
    mounted.current = true;
    let current = true;
    Promise.resolve().then(() => {
      if (!sessionStorage.getItem(TOKEN_KEY)) throw new Error("not_signed_in");
      return fetchCameras();
    }).then((items) => {
      if (current) { setCameras(items); setCameraId(""); setError(""); }
    }).catch((err) => {
      if (!current) return;
      const statusCode = err.response?.status;
      setError(err.message === "not_signed_in" ? "Bạn chưa đăng nhập trong tab này. Hãy về Dashboard và đăng nhập trước." : statusCode === 401 ? "Phiên đăng nhập hết hạn. Hãy về Dashboard và đăng nhập lại trong tab này." : statusCode === 403 ? "Tài khoản không có quyền xem camera." : err.response ? "Backend không tải được danh sách camera. Hãy kiểm tra Backend và database." : "Không kết nối được Backend. Hãy kiểm tra cổng 8000 và cấu hình kết nối.");
    });
    return () => { current = false; mounted.current = false; stop.current = true; };
  }, [cameraAttempt]);

  async function start(manual = false) {
    if (active.current || locked || !ready || !cameraId || !acknowledged) return;
    const base = new Date(startAt).getTime();
    if (!startAt || !Number.isFinite(base)) { setError("Hãy nhập thời gian bắt đầu video hợp lệ."); return; }
    if (!videoRef.current || (!manual && (videoRef.current.paused || videoRef.current.ended))) { setError("Hãy phát video trước khi bắt đầu phân tích theo chu kỳ."); return; }
    const camera = cameras.find((item) => item.id === cameraId);
    const cameraError = validateVideoCamera(camera, videoRef.current);
    if (cameraError) { setError(cameraError); return; }
    const secondsBetween = Number(interval);
    const maxFrames = manual ? 1 : Number(limit);
    if (!Number.isInteger(secondsBetween) || secondsBetween < 5 || secondsBetween > 300 || !Number.isInteger(maxFrames) || maxFrames < 1 || maxFrames > 10) {
      setError("Chu kỳ phải từ 5–300 giây và số frame từ 1–10."); return;
    }
    active.current = true;
    stop.current = false;
    setMonitoring(true);
    setError("");
    let completed = 0;
    let lastPosition = -1;
    let uncertain = false;
    try {
      while (!stop.current && completed < maxFrames) {
        const video = videoRef.current;
        if (!video || (!manual && (video.paused || video.ended))) { setStatus(`Đã dừng vì video tạm dừng hoặc kết thúc. Hoàn thành ${completed}/${maxFrames} frame.`); break; }
        if (video.seeking || video.currentTime <= lastPosition) throw new Error("Video đang tua hoặc chưa tiến tới frame mới. Hãy phát video rồi thử lại.");
        const position = video.currentTime;
        const blob = await frameBlob(video);
        if (stop.current) break;
        const capturedAt = captureTime(base, position, production);
        setStatus(`Đang gửi frame tại ${position.toFixed(2)} giây (${completed + 1}/${maxFrames})...`);
        let job;
        sessionStorage.setItem(PENDING_VIDEO_JOB, "pending");
        try { job = await submitSnapshot(cameraId, new File([blob], "video-frame.jpg", { type: "image/jpeg" }), capturedAt); }
        catch (err) {
          if (!err.response || err.response.status >= 500) uncertain = true;
          throw new Error(err.response?.data?.error?.message || (uncertain ? "Không xác nhận được ảnh đã được Backend nhận hay chưa." : "Backend từ chối ảnh; kiểm tra camera, ô đỗ và kích thước ảnh."), { cause: err });
        }
        if (!job?.id) { uncertain = true; throw new Error("Backend không trả mã snapshot hợp lệ."); }
        job = await waitForVideoSnapshot(job, {
          getSnapshot,
          wait: sleep,
          onWait: () => { if (mounted.current) setStatus(`${stop.current ? "Đang dừng; chờ" : "Đang chờ"} AI xử lý frame tại ${position.toFixed(2)} giây...`); },
        });
        sessionStorage.removeItem(PENDING_VIDEO_JOB);
        completed += 1;
        lastPosition = position;
        if (mounted.current) {
          setResult({ snapshot: job, position, cameraName: camera.name, blob });
          setStatus(`Đã phân tích ${completed}/${maxFrames} frame.`);
        }
        if (!stop.current && completed < maxFrames) {
          await waitBeforeNextFrame({ intervalMs: secondsBetween * 1000, shouldStop: () => stop.current, wait: sleep });
        }
      }
      if (mounted.current && stop.current) setStatus(`Đã dừng. Hoàn thành ${completed}/${maxFrames} frame.`);
    } catch (err) {
      const resultUncertain = uncertain || err.uncertain;
      if (!resultUncertain) sessionStorage.removeItem(PENDING_VIDEO_JOB);
      if (mounted.current) {
        setError(`${err.message}${resultUncertain ? " Hãy kiểm tra Lịch sử trước khi chạy lại; snapshot có thể đã được tạo." : ""}`);
        setStatus("Đã dừng phân tích. Kết quả thành công gần nhất vẫn được hiển thị nếu có.");
        if (resultUncertain) setLocked(true);
      }
    } finally {
      active.current = false;
      if (mounted.current) setMonitoring(false);
    }
  }

  return <section className="video-auto-analysis">
    <h2>Phân tích frame video</h2>
    <p>Frame sẽ được gửi đến Backend và tạo snapshot thật trong Lịch sử. Chọn camera có ảnh tham chiếu cùng góc nhìn và kích thước video.</p>
    <div className="polygon-controls">
      <label>Camera<select className="manager-select" value={cameraId} disabled={monitoring} onChange={(event) => { setCameraId(event.target.value); setResult(null); }}><option value="">-- Chọn camera --</option>{cameras.map((camera) => <option key={camera.id} value={camera.id}>{camera.name}</option>)}</select></label>
      <label>Thời gian bắt đầu ghi video (vị trí 0 giây)<input type="datetime-local" step="1" value={startAt} disabled={monitoring} onChange={(event) => setStartAt(event.target.value)} /></label>
      <label>Chu kỳ sau mỗi lần hoàn tất (giây)<input type="number" min="5" max="300" step="1" value={interval} disabled={monitoring} onChange={(event) => setIntervalSeconds(event.target.value)} /></label>
      <label>Số frame tối đa<input type="number" min="1" max="10" step="1" value={limit} disabled={monitoring} onChange={(event) => setLimit(event.target.value)} /></label>
    </div>
    <p><label><input type="checkbox" checked={acknowledged} disabled={monitoring} onChange={(event) => setAcknowledged(event.target.checked)} /> {production ? "Tôi xác nhận đã nhập thời gian ghi thực tế và dùng đúng camera. Kết quả sẽ lưu vào Lịch sử và báo cáo." : "Tôi hiểu snapshot sẽ lưu vào lịch sử; nếu dùng thời gian giả lập thì dữ liệu lưu không được đánh dấu riêng."}</label></p>
    <div className="polygon-controls">
      <button type="button" className="manager-primary" disabled={!ready || !cameraId || !acknowledged || monitoring || locked} onClick={() => start(true)}>Phân tích frame hiện tại</button>
      <button type="button" className="manager-primary" disabled={!ready || !cameraId || !acknowledged || monitoring || locked} onClick={() => start(false)}>Phân tích theo chu kỳ</button>
      <button type="button" disabled={!monitoring} onClick={() => { stop.current = true; setStatus("Đang dừng; snapshot đã gửi vẫn sẽ được xử lý."); }}>Dừng</button>
    </div>
    {status && <p role="status">{status}</p>}
    {error && <p className="manager-error" role="alert">{error}</p>}
    {!cameras.length && <p><Link to={production ? "/cameras" : "/"}>{production ? "Đi tới quản lý camera" : "Về Dashboard để đăng nhập"}</Link>{" · "}<button type="button" disabled={monitoring} onClick={() => setCameraAttempt((value) => value + 1)}>Tải lại camera</button></p>}
    {locked && <p>Đã khóa chạy lại vì có snapshot đang xử lý hoặc chưa rõ trạng thái. Hãy kiểm tra Lịch sử và chờ job hoàn tất. <button type="button" onClick={() => {
      if (window.confirm("Bạn đã kiểm tra Lịch sử và xác nhận snapshot trước đã hoàn tất hoặc thất bại?")) {
        sessionStorage.removeItem(PENDING_VIDEO_JOB);
        setLocked(false);
      }
    }}>Đã kiểm tra, cho phép chạy lại</button></p>}
    <p>Video được đọc trên thiết bị của bạn. Đóng trang sẽ dừng gửi frame mới; snapshot đã gửi vẫn tiếp tục xử lý. Chu kỳ được tính sau khi lần trước hoàn tất.</p>
    {result && <VideoAnalysisResult key={result.snapshot.id} result={result} />}
  </section>;
}
