import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import VideoAutoAnalysis from "./VideoAutoAnalysis";
import VideoReferenceImage from "./VideoReferenceImage";
import { Clapperboard, Film, ImagePlus } from "lucide-react";

export default function VideoFramePreview({ production = false, role = "operator" }) {
  const videoRef = useRef(null);
  const generation = useRef(0);
  const [videoUrl, setVideoUrl] = useState("");
  const [frame, setFrame] = useState(null);
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [monitoring, setMonitoring] = useState(false);
  const [referenceBusy, setReferenceBusy] = useState(false);

  useEffect(() => () => { if (videoUrl) URL.revokeObjectURL(videoUrl); }, [videoUrl]);
  useEffect(() => () => { if (frame?.url) URL.revokeObjectURL(frame.url); }, [frame]);
  useEffect(() => () => { generation.current += 1; }, []);

  function chooseVideo(event) {
    const file = event.target.files?.[0];
    generation.current += 1;
    setFrame(null);
    setReady(false);
    setBusy(false);
    setError("");
    if (!file) {
      setVideoUrl("");
      return;
    }
    if (!/\.mp4$/i.test(file.name)) {
      setVideoUrl("");
      setError("Hãy chọn một file MP4.");
      return;
    }
    setVideoUrl(URL.createObjectURL(file));
  }

  function capture() {
    const video = videoRef.current;
    if (!video || video.readyState < 2 || video.seeking || !video.videoWidth || !video.videoHeight) {
      setError("Frame chưa sẵn sàng. Hãy đợi video tải xong hoặc đợi tua xong.");
      return;
    }
    if (video.videoWidth * video.videoHeight > 20_000_000) {
      setError("Frame vượt giới hạn 20 triệu pixel của backend.");
      return;
    }
    setError("");
    video.pause();
    const width = video.videoWidth;
    const height = video.videoHeight;
    const seconds = video.currentTime;
    const version = generation.current;
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext("2d");
    if (!context) {
      setError("Trình duyệt không thể tạo canvas.");
      return;
    }
    setBusy(true);
    try {
      context.drawImage(video, 0, 0, width, height);
      canvas.toBlob((blob) => {
        if (generation.current !== version) return;
        setBusy(false);
        if (!blob || blob.type !== "image/jpeg") {
          setError("Không thể tạo ảnh JPEG từ frame này.");
          return;
        }
        setFrame({ url: URL.createObjectURL(blob), blob, seconds, width, height, size: blob.size });
      }, "image/jpeg", 0.92);
    } catch {
      setBusy(false);
      setError("Không thể đọc frame này. Hãy thử video khác.");
    }
  }

  return <div className={production ? "video-frame-preview" : "main-content video-frame-preview"}>
    <div className="video-monitor-layout">
    <section className="content-card video-player-card">
      <div className="section-heading"><span className="section-icon"><Clapperboard size={19} /></span><div><h2>Nguồn video</h2><p>Chọn MP4 trên thiết bị. Video được đọc trong trình duyệt của bạn.</p></div></div>
      <label className="video-frame-file">Video MP4
        <input type="file" accept=".mp4,video/mp4" onChange={chooseVideo} disabled={monitoring || referenceBusy} />
      </label>
      {!videoUrl && <div className="video-empty"><Film size={32} /><strong>Chưa chọn video</strong><span>Chọn tệp MP4 để xem, tua và trích frame phục vụ phân tích.</span></div>}
      {videoUrl && <video key={videoUrl} ref={videoRef} src={videoUrl} controls playsInline
        onLoadedData={(event) => {
          const video = event.currentTarget;
          const hasVideo = video.videoWidth > 0 && video.videoHeight > 0;
          setReady(hasVideo);
          setError(hasVideo ? "" : "Không tìm thấy hình ảnh video có thể phát. File có thể dùng codec không được trình duyệt hỗ trợ; hãy thử MP4 H.264.");
        }}
        onError={() => { setReady(false); setError("Trình duyệt không thể phát file này. Hãy thử MP4 với codec được trình duyệt hỗ trợ."); }} />}
      {videoUrl && <button className="manager-primary" type="button" onClick={capture} disabled={!ready || busy || monitoring || referenceBusy}>
        <ImagePlus size={16} aria-hidden="true" /> {busy ? "Đang tạo ảnh..." : "Chụp frame"}
      </button>}
      {error && <p className="manager-error" role="alert">{error}</p>}
      {frame && <section className="video-frame-result">
        <h2>Frame đã chụp</h2>
        <p>Vị trí trong video: {frame.seconds.toFixed(2)} giây · Kích thước: {frame.width} × {frame.height} px · Dung lượng: {(frame.size / 1024 / 1024).toFixed(2)} MB</p>
        <img src={frame.url} alt="Frame vừa trích từ video" />
        <p>Ảnh cần có cùng kích thước và góc camera với ảnh tham chiếu. Vị trí trong video không phải thời gian chụp thực tế.</p>
        <a className="manager-primary video-frame-download" href={frame.url} download="video-frame.jpg">Tải ảnh JPEG</a>
        {production && role === "admin" && <VideoReferenceImage frame={frame} disabled={monitoring} setReferenceBusy={setReferenceBusy} />}
        <p>Có thể phân tích frame bằng bảng cấu hình bên cạnh hoặc tải ảnh này lên Dashboard. Mỗi lần gửi ảnh sẽ tạo một snapshot trong Lịch sử.</p>
      </section>}
    </section>
    <aside className="video-side-panel" aria-label="Cấu hình phân tích"><VideoAutoAnalysis key={`analysis:${videoUrl}`} videoRef={videoRef} ready={ready && !referenceBusy} monitoring={monitoring} setMonitoring={setMonitoring} production={production} /><p className="video-back"><Link to="/">Về Dashboard</Link></p></aside>
    </div>
  </div>;
}
