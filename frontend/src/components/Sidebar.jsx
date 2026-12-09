
import { NavLink } from "react-router-dom";
import {
  LayoutDashboard,
  CarFront,
  Camera,
  History,
  ChartColumn,
  ParkingCircle,
  Video,
  PanelLeftClose,
  PanelLeftOpen,
} from "lucide-react";

const menuItems = [
  { name: "Dashboard", path: "/", icon: LayoutDashboard },
  { name: "Quản lý bãi xe", path: "/parking-lots", icon: CarFront },
  { name: "Camera", path: "/cameras", icon: Camera },
  { name: "Phân tích video", path: "/video-monitoring", icon: Video },
  {
    name: "Vẽ ô đỗ",
    path: "/polygon-editor",
    icon: ParkingCircle,
    adminOnly: true,
  },
  { name: "Lịch sử", path: "/history", icon: History },
  { name: "Báo cáo", path: "/reports", icon: ChartColumn },
];

function Sidebar({ role, collapsed, onToggle }) {
  const visibleItems = menuItems.filter(
    (item) => !item.adminOnly || role === "admin"
  );

  return (
    <aside className="sidebar">
      <div className="sidebar-brand">
        <span className="brand-mark" aria-hidden="true"><ParkingCircle size={24} strokeWidth={2.4} /></span>
        <div className="brand-copy"><strong>AI Smart Parking</strong><small>Trung tâm vận hành</small></div>
      </div>

      <div className="sidebar-section-label">KHÔNG GIAN LÀM VIỆC</div>
      <nav aria-label="Điều hướng chính">
        {visibleItems.map((item) => {
          const Icon = item.icon;

          return (
            <NavLink
              key={item.path}
              to={item.path}
              end={item.path === "/"}
              className={({ isActive }) =>
                isActive
                  ? "menu-item active"
                  : "menu-item"
              }
              title={collapsed ? item.name : undefined}
              aria-label={item.name}
            >
              <Icon size={20} />
              <span>{item.name}</span>
            </NavLink>
          );
        })}
      </nav>
      <div className="sidebar-bottom">
        <span className="sidebar-bottom-note">Giám sát bãi đỗ bằng AI</span>
        <button type="button" className="sidebar-toggle" onClick={onToggle} aria-label={collapsed ? "Mở rộng thanh điều hướng" : "Thu gọn thanh điều hướng"} title={collapsed ? "Mở rộng" : "Thu gọn"}>
          {collapsed ? <PanelLeftOpen size={18} /> : <PanelLeftClose size={18} />}
          <span>Thu gọn</span>
        </button>
      </div>
    </aside>
  );
}

export default Sidebar;
