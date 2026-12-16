import { useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { ArrowRight, CarFront, Eye, EyeOff, LockKeyhole, ScanLine, ShieldCheck } from "lucide-react";

function Login({ onLogin }) {
  const navigate = useNavigate();
  const location = useLocation();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [visible, setVisible] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function handleSubmit(event) {
    event.preventDefault();
    if (!username.trim()) {
      setError("Vui lòng nhập tên đăng nhập.");
      return;
    }
    setError("");
    setLoading(true);
    try {
      await onLogin(username.trim(), password);
      navigate(location.state?.from || "/", { replace: true });
    } catch (err) {
      if (!err.response) {
        setError(err.message === "Network Error" ? "Không kết nối được Backend. Hãy kiểm tra API." : err.message || "Không thể đăng nhập.");
      } else if (err.response.status === 401) {
        setError("Tên đăng nhập hoặc mật khẩu không đúng.");
      } else {
        setError(err.response.data?.error?.message || "Đăng nhập thất bại. Vui lòng thử lại.");
      }
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="login-page">
      <div className="login-shell">
        <section className="login-showcase" aria-label="Giới thiệu hệ thống">
          <div className="showcase-brand"><span className="brand-mark"><CarFront size={26} /></span><strong>AI Smart Parking</strong></div>
          <div className="showcase-content">
            <span className="showcase-eyebrow"><ScanLine size={16} /> GIÁM SÁT BÃI ĐỖ THÔNG MINH</span>
            <h2>Quan sát rõ hơn.<br />Vận hành chủ động hơn.</h2>
            <p>Một không gian làm việc cho cấu hình camera, phân tích ảnh và theo dõi trạng thái từng ô đỗ.</p>
            <div className="parking-illustration" aria-hidden="true">
              <div className="illustration-top"><span>CAMERA / ẢNH CHỤP</span><ScanLine size={22} /></div>
              <div className="illustration-grid"><span><CarFront /></span><span /><span><CarFront /></span><span /><span /><span><CarFront /></span></div>
              <div className="illustration-bottom"><span>Phân tích theo từng ô</span><span>01 — 06</span></div>
            </div>
            <p className="showcase-caption">Sơ đồ minh họa · Dữ liệu thực hiển thị sau khi đăng nhập</p>
          </div>
          <div className="showcase-footer"><ShieldCheck size={16} /> Truy cập được bảo vệ theo vai trò</div>
        </section>

        <section className="login-panel">
          <div className="login-card">
            <div className="login-logo"><LockKeyhole size={24} aria-hidden="true" /></div>
            <span className="login-eyebrow">CỔNG VẬN HÀNH</span>
            <h1>Đăng nhập hệ thống</h1>
            <p className="login-subtitle">Sử dụng tài khoản được cấp để truy cập không gian giám sát bãi đỗ.</p>
            <form onSubmit={handleSubmit}>
              <label htmlFor="username">Tên đăng nhập</label>
              <input id="username" type="text" value={username} onChange={(event) => setUsername(event.target.value)} placeholder="Nhập tên đăng nhập" autoComplete="username" required disabled={loading} />
              <label htmlFor="password">Mật khẩu</label>
              <div className="password-field">
                <input id="password" type={visible ? "text" : "password"} value={password} onChange={(event) => setPassword(event.target.value)} placeholder="Nhập mật khẩu" autoComplete="current-password" required disabled={loading} />
                <button type="button" onClick={() => setVisible((value) => !value)} aria-label={visible ? "Ẩn mật khẩu" : "Hiện mật khẩu"} aria-pressed={visible} disabled={loading}>{visible ? <EyeOff size={18} /> : <Eye size={18} />}</button>
              </div>
              {error && <p className="login-error" role="alert">{error}</p>}
              <button className="login-button" type="submit" disabled={loading}>
                {loading ? "Đang đăng nhập..." : "Đăng nhập"}<ArrowRight size={18} />
              </button>
            </form>
            <p className="login-footer">Cần cấp quyền truy cập? Liên hệ quản trị viên của hệ thống.</p>
          </div>
        </section>
      </div>
    </main>
  );
}

export default Login;
