
import { LogOut, ChevronRight, CircleUserRound } from "lucide-react";

function Header({ title, auth, onLogout }) {
  return (
    <header className="header">
      <div className="header-heading">
        <div className="breadcrumbs"><span>Không gian làm việc</span><ChevronRight size={14} aria-hidden="true" /><span aria-current="page">{title}</span></div>
        <h1>{title}</h1>
      </div>

      <div className="header-user">
        <div className="header-account"><CircleUserRound size={20} aria-hidden="true" /><span><strong>{auth.user?.username || "Người dùng"}</strong><small>{auth.role === "admin" ? "Quản trị viên" : "Nhân viên vận hành"}</small></span></div>

        <button
          type="button"
          className="logout-button"
          onClick={onLogout}
        >
          <LogOut size={16} />
          Đăng xuất
        </button>
      </div>
    </header>
  );
}

export default Header;
