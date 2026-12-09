
import { useEffect, useRef, useState } from "react";
import { fetchCameras } from "../api/parking";
import { fetchCameraSpots, createSpot, updateSpot, deleteSpot } from "../api/spots";
import { fetchCameraReferenceImage, uploadCameraReferenceImage } from "../api/referenceImages";
import { useLocation } from "react-router-dom";
import { Image as ImageIcon, Search, Shapes } from "lucide-react";
import { makePolygonRow, validatePolygonRow } from "../utils/polygonRow";


const CAMERA_ID = "CAM-01";

function getStorageKey(file) {
  return [
    "asp-polygons-v1",
    CAMERA_ID,
    file.name,
    file.size,
    file.lastModified,
  ].join(":");
}



function isSelfIntersecting(points) {
  const cross = (a, b, c) =>
    (b.x - a.x) * (c.y - a.y) -
    (b.y - a.y) * (c.x - a.x);

  function onSegment(a, b, p) {
    const eps = 1e-9;

    return (
      Math.abs(cross(a, b, p)) < eps &&
      p.x >= Math.min(a.x, b.x) - eps &&
      p.x <= Math.max(a.x, b.x) + eps &&
      p.y >= Math.min(a.y, b.y) - eps &&
      p.y <= Math.max(a.y, b.y) + eps
    );
  }

  function intersects(a, b, c, d) {
    const abC = cross(a, b, c);
    const abD = cross(a, b, d);
    const cdA = cross(c, d, a);
    const cdB = cross(c, d, b);

    if (abC * abD < 0 && cdA * cdB < 0) {
      return true;
    }

    return (
      onSegment(a, b, c) ||
      onSegment(a, b, d) ||
      onSegment(c, d, a) ||
      onSegment(c, d, b)
    );
  }

  const n = points.length;

  for (let i = 0; i < n; i++) {
    const a = points[i];
    const b = points[(i + 1) % n];

    for (let j = i + 1; j < n; j++) {
      // Bỏ qua hai cạnh liền kề.
      if (
        j === i + 1 ||
        (i === 0 && j === n - 1)
      ) {
        continue;
      }

      const c = points[j];
      const d = points[(j + 1) % n];

      if (intersects(a, b, c, d)) {
        return true;
      }
    }
  }

  return false;
}


export default function PolygonEditor({
  role = "operator",
  demo: demoProp = false,
}) {
  const { pathname, search } = useLocation();
  const requestedCameraId = new URLSearchParams(search).get("cameraId");

  const demo =
    demoProp ||
    (import.meta.env.DEV &&
      pathname === "/dev/polygon-editor");
  const [imageUrl, setImageUrl] = useState("");
  const [draft, setDraft] = useState([]);
  const [polygons, setPolygons] = useState([]);
  const [usedSpotCodes, setUsedSpotCodes] = useState([]);
  const [message, setMessage] = useState("");
  const [cameras, setCameras] = useState([]);
  const [selectedCameraId, setSelectedCameraId] = useState("");
  const [loadingCameras, setLoadingCameras] = useState(!demo);
  const [cameraError, setCameraError] = useState("");
  const [storageKey, setStorageKey] = useState("");
  const [editingId, setEditingId] = useState(null);
  const [selectedPolygonId, setSelectedPolygonId] = useState(null);
  const [showPolygonActions, setShowPolygonActions] = useState(false);
  const [editingPoints, setEditingPoints] = useState([]);
  const draggingIndex = useRef(null);
  const [cameraVersion, setCameraVersion] = useState(null);
  const [loadingSpots, setLoadingSpots] = useState(false);
  const [spotsError, setSpotsError] = useState("");
  const [saving, setSaving] = useState(false);
  const [loadingReference, setLoadingReference] = useState(false);
  const [referenceError, setReferenceError] = useState("");
  const [uploadFile, setUploadFile] = useState(null);
  const [rowPreview, setRowPreview] = useState(false);
  const [rowCount, setRowCount] = useState(3);
  const [rowDx, setRowDx] = useState(0);
  const [rowDy, setRowDy] = useState(5);
  const [spotQuery, setSpotQuery] = useState("");

  const isAdmin = role === "admin";
  const rowSource = polygons.find((item) => item.id === selectedPolygonId);
  const rowCopies = rowPreview && rowSource && draft.length === 0 && editingId === null
    ? makePolygonRow(rowSource.polygon, rowCount, rowDx, rowDy)
    : [];
  const rowError = rowCopies.length ? validatePolygonRow(rowCopies, polygons.map((item) => item.polygon)) : "";

  const selectedCamera = cameras.find(
    (camera) => camera.id === selectedCameraId
  );
  
  const referenceImagePath =
    selectedCamera?.reference_image_path ?? null;

  const hasReferenceImage = Boolean(referenceImagePath);

  useEffect(() => {
    return () => {
      if (imageUrl) URL.revokeObjectURL(imageUrl);
    };
  }, [imageUrl]);
  

  
useEffect(() => {
  if (demo) return;

  let active = true;

  fetchCameras()
    .then((data) => {
      if (!active) return;

    const initialCamera = requestedCameraId
      ? data.find((camera) => camera.id === requestedCameraId)
      : data.find((camera) => camera.reference_image_path) || data[0];

    if (requestedCameraId && !initialCamera) {
      setCameraError("Không tìm thấy camera vừa chọn. Hãy chọn camera trong danh sách.");
    }

    setCameras(data);
    setLoadingReference(
      Boolean(initialCamera?.reference_image_path)
    );
    setSelectedCameraId(initialCamera?.id || "");
    })
    .catch((error) => {
      if (!active) return;

      setCameraError(
        error.response?.data?.error?.message ||
          "Không thể tải camera từ Backend."
      );
    })
    .finally(() => {
      if (active) setLoadingCameras(false);
    });

  return () => {
    active = false;
  };
}, [demo, requestedCameraId]);


useEffect(() => {
  if (demo || !selectedCameraId) return;

  let active = true;

  fetchCameraSpots(selectedCameraId, true)
    .then((data) => {
      if (!active) return;

      if (
        !Array.isArray(data?.items) ||
        !Number.isInteger(data?.camera_config_version)
      ) {
        throw new Error(
          "Dữ liệu polygon từ Backend không hợp lệ."
        );
      }

      setUsedSpotCodes(
        data.items.map((item) => item.spot_code)
      );

      setPolygons(
        data.items.filter((item) => item.is_active)
      );

      setCameraVersion(data.camera_config_version);
      setSpotsError("");
    })
    .catch((error) => {
      if (!active) return;

      setSpotsError(
        error.response?.data?.error?.message ||
        error.message ||
        "Không thể tải polygon từ Backend."
      );
    })
    .finally(() => {
      if (active) setLoadingSpots(false);
    });

  return () => {
    active = false;
  };
}, [demo, selectedCameraId]);




useEffect(() => {
  if (demo || !selectedCameraId || !referenceImagePath) {
    return;
  }

  let active = true;

  fetchCameraReferenceImage(selectedCameraId)
    .then((blob) => {
      if (!active) return;

      const url = URL.createObjectURL(blob);
      setImageUrl(url);
      setReferenceError("");
    })
    .catch((error) => {
      if (!active) return;

      setImageUrl("");
      setReferenceError(
        error.response?.data?.error?.message ||
          "Không thể tải ảnh tham chiếu từ Backend."
      );
    })
    .finally(() => {
      if (active) setLoadingReference(false);
    });

  return () => {
    active = false;
  };
}, [demo, selectedCameraId, referenceImagePath]);


  
  async function handleUploadReferenceImage() {
    if (demo || !isAdmin || saving) return;

    if (!selectedCameraId || cameraVersion === null) {
      setMessage("Vui lòng chọn camera và tải cấu hình trước.");
      return;
    }

    if (!uploadFile) {
      setMessage("Vui lòng chọn ảnh JPEG hoặc PNG.");
      return;
    }

    if (!["image/jpeg", "image/png"].includes(uploadFile.type)) {
      setMessage("Chỉ hỗ trợ ảnh JPEG hoặc PNG.");
      return;
    }

    if (loadingSpots || loadingReference) {
      setMessage("Hãy chờ tải dữ liệu camera hoàn tất.");
      return;
    }

    if (
      polygons.length > 0 ||
      draft.length > 0 ||
      editingId !== null
    ) {
      setMessage(
        "Camera đang có polygon hoặc thao tác chưa hoàn tất. " +
        "Không thể thay ảnh tham chiếu."
      );
      return;
    }

    const confirmed = window.confirm(
      referenceImagePath
        ? "Thay ảnh tham chiếu hiện tại? Chỉ tiếp tục nếu ảnh mới phù hợp với cấu hình camera."
        : "Upload ảnh này làm ảnh tham chiếu cho camera?"
    );

    if (!confirmed) return;

    setSaving(true);
    setMessage("");

    try {
      const updated = await uploadCameraReferenceImage(
        selectedCameraId,
        uploadFile,
        cameraVersion
      );

      // Cập nhật thông tin camera để tự kích hoạt GET ảnh mới.
      setCameras((current) =>
        current.map((camera) =>
          camera.id === updated.id ? updated : camera
        )
      );

      setCameraVersion(updated.config_version);
      setUploadFile(null);
      setLoadingReference(true);
      setReferenceError("");

      setMessage(
        "Đã upload ảnh tham chiếu thành công. " +
        "Đang tải lại ảnh từ Backend."
      );
    } catch (error) {
      const code = error.response?.data?.error?.code;

      if (code === "ACTIVE_SPOTS_EXIST") {
        setMessage(
          "Camera đang có ô đỗ hoạt động. " +
          "Bạn cần ngừng kích hoạt các ô đỗ trước khi thay ảnh."
        );
      } else if (code === "CAMERA_VERSION_CONFLICT") {
        setMessage(
          "Phiên bản cấu hình đã thay đổi. " +
          "Hãy nhấn F5 rồi thử lại."
        );
      } else {
        setMessage(
          error.response?.data?.error?.message ||
          "Không thể upload ảnh tham chiếu."
        );
      }
    } finally {
      setSaving(false);
    }
  }



  function handleImageChange(event) {
    const file = event.target.files?.[0];

    if (!file) return;

    if (!demo) {
        setMessage(
          "Không thể thay ảnh cục bộ ở chế độ Backend. " +
          "Hãy sử dụng chức năng Upload ảnh tham chiếu."
        );
        event.target.value = "";
        return;
      }

    if (!["image/jpeg", "image/png"].includes(file.type)) {
      setMessage("Chỉ hỗ trợ ảnh JPG hoặc PNG.");
      return;
    }

    if (
      imageUrl &&
      !window.confirm(
        "Đổi ảnh sẽ bỏ các thay đổi chưa lưu. Tiếp tục?"
      )
    ) {
      event.target.value = "";
      return;
    }

    const key = getStorageKey(file);
    let savedPolygons = [];

    try {
      const savedData = localStorage.getItem(key);

      if (savedData) {
        const parsed = JSON.parse(savedData);

        if (!Array.isArray(parsed)) {
          throw new Error("Invalid saved data");
        }

        savedPolygons = parsed;
      }
    } catch {
      setMessage("Dữ liệu đã lưu không hợp lệ.");
      return;
    }

    setImageUrl(URL.createObjectURL(file));
    setStorageKey(key);

    setDraft([]);
    setPolygons(savedPolygons);
    setEditingId(null);
    setEditingPoints([]);
    draggingIndex.current = null;

    setMessage(
      savedPolygons.length > 0
        ? `Đã tải lại ${savedPolygons.length} polygon từ trình duyệt.`
        : "Đã tải ảnh. Bạn có thể bắt đầu vẽ polygon."
    );
  }

  function handleCanvasClick(event) {
      if (
        !isAdmin ||
        !imageUrl ||
        editingId !== null ||
        saving ||
        (!demo &&
          (cameraVersion === null ||
            !selectedCameraId ||
            polygons.some((item) => item.pending)))
      ) {
        return;
      }

    const rect = event.currentTarget.getBoundingClientRect();

    const x = (event.clientX - rect.left) / rect.width;
    const y = (event.clientY - rect.top) / rect.height;

    if (x < 0 || x > 1 || y < 0 || y > 1) return;

    setDraft((current) => [
      ...current,
      {
        x: Number(x.toFixed(4)),
        y: Number(y.toFixed(4)),
      },
    ]);

    setMessage("");
  }


    function finishPolygon() {

    if (!demo && polygons.some((item) => item.pending)) {
      setMessage("Hãy lưu polygon trước khi tạo polygon tiếp theo.");
      return;
    }

    if (draft.length > 50) {
      setMessage("Polygon chỉ được có tối đa 50 đỉnh.");
      return;
    }

    if (draft.length < 3) {
        setMessage("Polygon phải có ít nhất 3 đỉnh.");
        return;
    }

    const uniquePoints = new Set(
        draft.map((p) => `${p.x},${p.y}`)
    );

    if (uniquePoints.size !== draft.length) {
        setMessage("Polygon có đỉnh trùng nhau.");
        return;
    }

    const area = Math.abs(
        draft.reduce((sum, point, index) => {
        const next = draft[(index + 1) % draft.length];
        return sum + point.x * next.y - next.x * point.y;
        }, 0)
    ) / 2;

    if (area < 0.000001) {
        setMessage("Polygon có diện tích quá nhỏ hoặc bằng 0.");
        return;
    }

    if (isSelfIntersecting(draft)) {
        setMessage(
        "Polygon không hợp lệ: Các cạnh đang cắt nhau."
        );
        return;
    }


    const allCodes = [
      ...usedSpotCodes,
      ...polygons.map((item) => item.spot_code),
    ];

    const nextNumber =
      Math.max(
        0,
        ...allCodes.map((code) => {
          if (!/^P\d+$/.test(code)) return 0;

          const number = Number(code.slice(1));

          return Number.isSafeInteger(number)
            ? number
            : 0;
        })
      ) + 1;


    setPolygons((current) => [
        ...current,
        {
        id: crypto.randomUUID(),
        spot_code: `P${String(nextNumber).padStart(2, "0")}`,
        polygon: draft,
        pending: !demo,
        },
    ]);

    setDraft([]);
    setMessage("Đã tạo polygon hợp lệ.");
    }

  function undoPoint() {
    setDraft((current) => current.slice(0, -1));
  }

  

async function deletePolygon(id) {
  if (
    !isAdmin ||
    saving ||
    editingId !== null ||
    draft.length > 0
  ) {
    return;
  }

  const item = polygons.find((polygon) => polygon.id === id);
  if (!item) return;

  // Chế độ DEV: giữ nguyên hành vi xóa trong trình duyệt.
  if (demo) {
    setPolygons((current) =>
      current.filter((polygon) => polygon.id !== id)
    );
    setMessage("Đã xóa polygon khỏi bản nháp.");
    return;
  }

  // Chế độ Backend: chỉ xóa polygon đã lưu.
  if (
    item.pending ||
    !selectedCameraId ||
    cameraVersion === null
  ) {
    setMessage("Polygon chưa sẵn sàng để xóa.");
    return;
  }

  const confirmed = window.confirm(
    `Bạn có chắc muốn ngừng kích hoạt ${item.spot_code}?`
  );

  if (!confirmed) return;

  setSaving(true);
  setMessage("");

  try {
    await deleteSpot(id, cameraVersion);

    // GET mặc định chỉ trả về các polygon đang hoạt động.
    setPolygons((current) =>
      current.filter((polygon) => polygon.id !== id)
    );

    // Backend tăng config_version sau khi xóa thành công.
    setCameraVersion((current) => current + 1);

    setMessage(
      `Đã ngừng kích hoạt ${item.spot_code} trong PostgreSQL.`
    );
  } catch (error) {
    const code = error.response?.data?.error?.code;

    if (code === "CAMERA_VERSION_CONFLICT") {
      setMessage(
        "Cấu hình camera đã thay đổi. " +
        "Hãy nhấn F5 để lấy phiên bản mới nhất."
      );
    } else {
      setMessage(
        error.response?.data?.error?.message ||
        "Không thể xóa polygon trên Backend."
      );
    }
  } finally {
    setSaving(false);
  }
}


    function cancelDraft() {
    setDraft([]);
    setMessage("Đã hủy polygon đang vẽ.");
    }

    
function startEditPolygon(item) {
  if (!isAdmin) return;

  setSelectedPolygonId(item.id);
  setDraft([]);
  setEditingId(item.id);
  setEditingPoints(item.polygon.map((point) => ({ ...point })));
  setMessage(`Đang chỉnh sửa ${item.spot_code}. Kéo các đỉnh màu cam.`);
}

function cancelEditPolygon() {
  setEditingId(null);
  setEditingPoints([]);
  draggingIndex.current = null;
  setMessage("Đã hủy chỉnh sửa. Polygon giữ nguyên.");
}

function moveVertex(event, index) {
  if (draggingIndex.current !== index) return;

  const svg = event.currentTarget.ownerSVGElement;
  if (!svg) return;

  const rect = svg.getBoundingClientRect();

  const x = Math.max(
    0,
    Math.min(1, (event.clientX - rect.left) / rect.width)
  );

  const y = Math.max(
    0,
    Math.min(1, (event.clientY - rect.top) / rect.height)
  );

  setEditingPoints((current) =>
    current.map((point, i) =>
      i === index
        ? {
            x: Number(x.toFixed(4)),
            y: Number(y.toFixed(4)),
          }
        : point
    )
  );
}


async function saveEditPolygon() {
  if (!editingId || !isAdmin || saving) return;

  if (
    !demo &&
    (!selectedCameraId || cameraVersion === null)
  ) {
    setMessage("Chưa tải xong cấu hình camera.");
    return;
  }

  if (
    editingPoints.length < 3 ||
    editingPoints.length > 50
  ) {
    setMessage("Polygon phải có từ 3 đến 50 đỉnh.");
    return;
  }

  const uniquePoints = new Set(
    editingPoints.map((point) => `${point.x},${point.y}`)
  );

  if (uniquePoints.size !== editingPoints.length) {
    setMessage("Polygon có các đỉnh trùng nhau.");
    return;
  }

  const area =
    Math.abs(
      editingPoints.reduce((sum, point, index) => {
        const next =
          editingPoints[(index + 1) % editingPoints.length];

        return (
          sum +
          point.x * next.y -
          next.x * point.y
        );
      }, 0)
    ) / 2;

  if (area < 0.000001) {
    setMessage("Polygon có diện tích quá nhỏ hoặc bằng 0.");
    return;
  }

  if (isSelfIntersecting(editingPoints)) {
    setMessage(
      "Không thể lưu: Các cạnh polygon đang cắt nhau."
    );
    return;
  }

  const pointsToSave = editingPoints.map(
    (point) => ({ ...point })
  );

  // Chế độ DEV: giữ chức năng cũ, chưa gọi API.
  if (demo) {
    setPolygons((current) =>
      current.map((item) =>
        item.id === editingId
          ? { ...item, polygon: pointsToSave }
          : item
      )
    );

    setEditingId(null);
    setEditingPoints([]);
    draggingIndex.current = null;
    setMessage("Đã lưu chỉnh sửa vào bản nháp.");
    return;
  }

  // Chế độ Backend: gửi PATCH đến PostgreSQL.
  setSaving(true);
  setMessage("");

  try {
    const updated = await updateSpot(
      editingId,
      pointsToSave,
      cameraVersion
    );

    setPolygons((current) =>
      current.map((item) =>
        item.id === editingId ? updated : item
      )
    );

    setCameraVersion(updated.camera_config_version);

    setEditingId(null);
    setEditingPoints([]);
    draggingIndex.current = null;

    setMessage(
      `Đã cập nhật ${updated.spot_code} vào PostgreSQL thành công.`
    );
  } catch (error) {
    const code = error.response?.data?.error?.code;

    if (code === "CAMERA_VERSION_CONFLICT") {
      setMessage(
        "Cấu hình camera đã thay đổi trên Backend. " +
        "Vui lòng tải lại trang trước khi chỉnh sửa tiếp."
      );
    } else {
      setMessage(
        error.response?.data?.error?.message ||
        "Không thể cập nhật polygon lên PostgreSQL."
      );
    }
  } finally {
    setSaving(false);
  }
}



  async function createPolygonRow() {
    if (!isAdmin || saving || !rowPreview || !rowSource || !rowCopies.length || rowError || draft.length || editingId !== null || polygons.some((item) => item.pending)) return;
    if (polygons.length + rowCopies.length > 100) {
      setMessage("Một camera chỉ được có tối đa 100 ô đang hoạt động.");
      return;
    }
    if (!demo && (!selectedCameraId || cameraVersion === null || loadingSpots || loadingReference)) return;
    const highest = Math.max(0, ...[...usedSpotCodes, ...polygons.map((item) => item.spot_code)].map((code) => {
      const match = /^P(\d+)$/.exec(code);
      const number = match ? Number(match[1]) : 0;
      return Number.isSafeInteger(number) ? number : 0;
    }));
    if (!Number.isSafeInteger(highest + rowCopies.length)) {
      setMessage("Không thể cấp mã ô tiếp theo.");
      return;
    }
    const items = rowCopies.map((polygon, index) => ({
      spot_code: `P${String(highest + index + 1).padStart(2, "0")}`,
      polygon,
    }));
    setRowPreview(false);
    if (demo) {
      setPolygons((current) => [...current, ...items.map((item) => ({ ...item, id: crypto.randomUUID() }))]);
      setMessage(`Đã tạo ${items.length} ô trong bản nháp DEV. Nhấn Lưu cấu hình polygon để lưu vào trình duyệt.`);
      return;
    }
    setSaving(true);
    let version = cameraVersion;
    let completed = 0;
    try {
      for (const item of items) {
        const saved = await createSpot(selectedCameraId, item.spot_code, item.polygon, version);
        version = saved.camera_config_version;
        completed += 1;
        setPolygons((current) => [...current, saved]);
        setUsedSpotCodes((current) => [...current, saved.spot_code]);
        setCameraVersion(version);
      }
      setMessage(`Đã lưu ${completed} ô mới vào PostgreSQL thành công.`);
    } catch {
      // A timeout can happen after the server saved the spot; reload authoritative data.
      try {
        const data = await fetchCameraSpots(selectedCameraId, true);
        if (!Array.isArray(data?.items) || !Number.isInteger(data?.camera_config_version)) throw new Error("Invalid data");
        setPolygons(data.items.filter((item) => item.is_active));
        setUsedSpotCodes(data.items.map((item) => item.spot_code));
        setCameraVersion(data.camera_config_version);
        setMessage(`Không thể hoàn tất. Đã xác nhận lưu ${completed}/${items.length} ô trước lỗi; danh sách đã tải lại từ Backend. Hãy kiểm tra trước khi tiếp tục.`);
      } catch {
        setCameraVersion(null);
        setMessage(`Không thể hoàn tất và không tải lại được dữ liệu. Đã xác nhận lưu ${completed}/${items.length} ô trước lỗi; có thể có thêm ô đã lưu. Hãy tải lại trang và kiểm tra trước khi tiếp tục.`);
      }
    } finally {
      setSaving(false);
    }
  }

  async function savePendingPolygon() {
    if (!isAdmin || demo || saving) return;

    if (!selectedCameraId || cameraVersion === null) {
      setMessage("Chưa chọn camera hoặc chưa tải xong cấu hình.");
      return;
    }

    if (draft.length > 0 || editingId !== null) {
      setMessage("Hãy hoàn thành hoặc hủy thao tác đang thực hiện.");
      return;
    }

    const pending = polygons.filter((item) => item.pending);

    if (pending.length !== 1) {
      setMessage("Hãy hoàn thành một polygon trước khi lưu.");
      return;
    }

    const item = pending[0];

    setSaving(true);
    setMessage("");

    try {
      const saved = await createSpot(
        selectedCameraId,
        item.spot_code,
        item.polygon,
        cameraVersion
      );

      setPolygons((current) =>
        current.map((polygon) =>
          polygon.id === item.id ? saved : polygon
        )
      );

      setCameraVersion(saved.camera_config_version);
      setUsedSpotCodes((current) => [
        ...new Set([...current, saved.spot_code]),
      ]);

      setMessage(
        `Đã lưu ${saved.spot_code} vào PostgreSQL thành công.`
      );
    } catch (error) {
      if (error.response?.status === 409) {
        setMessage(
          "Xung đột dữ liệu hoặc mã ô đỗ đã tồn tại. " +
          "Kiểm tra thông báo API và tải lại cấu hình nếu phiên bản đã thay đổi."
        );
      } else {
        setMessage(
          error.response?.data?.error?.message ||
            "Không thể lưu polygon lên PostgreSQL."
        );
      }
    } finally {
      setSaving(false);
    }
  }

  
  function savePolygons() {
    if (!isAdmin || !storageKey) {
      setMessage("Vui lòng chọn ảnh trước khi lưu.");
      return;
    }

    if (editingId !== null || draft.length > 0) {
      setMessage(
        "Hãy hoàn thành hoặc hủy thao tác đang thực hiện trước khi lưu."
      );
      return;
    }

    try {
      localStorage.setItem(
        storageKey,
        JSON.stringify(polygons)
      );

      setMessage(
        `Đã lưu ${polygons.length} polygon vào trình duyệt. ` +
        "Chưa lưu lên Backend."
      );
    } catch {
      setMessage("Không thể lưu dữ liệu vào trình duyệt.");
    }
  }

  function toSvgPoints(points) {
    return points
      .map((point) => `${point.x * 1000},${point.y * 1000}`)
      .join(" ");
  }

  return (
    <section className="content-card polygon-editor">
      <div className="section-heading"><span className="section-icon"><Shapes size={19} /></span><div><h2>Biên tập ô đỗ</h2><p>Đặt polygon trên ảnh tham chiếu của camera và lưu cấu hình theo phiên bản.</p></div></div>
      
      {!demo && (
        <div className="polygon-controls">
          <label htmlFor="polygon-camera">
            Camera cần cấu hình
          </label>

          <select
            id="polygon-camera"
            className="manager-select"
            value={selectedCameraId}
            disabled={loadingCameras || saving}
            onChange={(event) => {
              const cameraId = event.target.value;
              const camera = cameras.find(
                (item) => item.id === cameraId
              );

              setLoadingReference(Boolean(camera?.reference_image_path));
              setReferenceError("");
              setSelectedCameraId(cameraId);
              setPolygons([]);
              setUsedSpotCodes([]);
              setCameraVersion(null);
              setSpotsError("");
              setLoadingSpots(Boolean(cameraId));
              setDraft([]);
              setEditingId(null);
              setSelectedPolygonId(null);
              setShowPolygonActions(false);
              setEditingPoints([]);
              setImageUrl("");
              setMessage("");
              setUploadFile(null);
            }}
          >
            <option value="">-- Chọn camera --</option>

            {cameras.map((camera) => (
              <option key={camera.id} value={camera.id}>
                {camera.name}
              </option>
            ))}
          </select>

          {loadingCameras && <p>Đang tải camera...</p>}

          {cameraError && (
            <p className="manager-error" role="alert">
              {cameraError}
            </p>
          )}

          {!loadingCameras &&
            !cameraError &&
            cameras.length === 0 && (
              <p>Chưa có camera trong PostgreSQL.</p>
            )}

        </div>
      )}


      <p>
        Camera:{" "}
        {demo
          ? "CAM-01"
          : cameras.find(
              (camera) => camera.id === selectedCameraId
            )?.name || "Chưa chọn camera"}
        {" · "}
        {isAdmin ? "Admin" : "Operator"}
      </p>

      <p className="editor-guidance">
        {demo
          ? "Chế độ DEV: Polygon lưu trong trình duyệt."
          : "Chọn camera, tải ảnh tham chiếu, nhấp lên ảnh để đặt các đỉnh và hoàn thành polygon. Bấm Lưu để ghi ô mới vào PostgreSQL theo phiên bản camera."}
      </p>

      {isAdmin && demo && (
        <div className="polygon-controls">
          <label>
            Chọn ảnh tham chiếu (DEV):
            <input
              type="file"
              accept="image/jpeg,image/png"
              onChange={handleImageChange}
            />
          </label>

          <button
            type="button"
            onClick={undoPoint}
            disabled={draft.length === 0}
          >
            Hoàn tác điểm
          </button>

            <button
            type="button"
            onClick={cancelDraft}
            disabled={draft.length === 0}
            >
            Hủy polygon đang vẽ
            </button>

          <button
            type="button"
            onClick={finishPolygon}
            disabled={!imageUrl}
          >
            Hoàn thành polygon
          </button>

          
          <button
            type="button"
            onClick={savePolygons}
            disabled={!imageUrl || editingId !== null}
            className="polygon-save-button"
          >
            Lưu cấu hình polygon
          </button>

        </div>
      )}

      
      {isAdmin && !demo && (
        <div className="polygon-controls">
          <label>
            Upload ảnh tham chiếu:
            <input
              key={`${selectedCameraId}:${cameraVersion}`}
              type="file"
              accept="image/jpeg,image/png"
              disabled={
                !selectedCameraId ||
                cameraVersion === null ||
                saving ||
                loadingSpots ||
                loadingReference ||
                polygons.length > 0 ||
                draft.length > 0 ||
                editingId !== null
              }
              onChange={(event) => {
                setUploadFile(event.target.files?.[0] ?? null);
              }}
            />
          </label>

          <button
            type="button"
            onClick={handleUploadReferenceImage}
            disabled={
              !uploadFile ||
              !selectedCameraId ||
              cameraVersion === null ||
              saving ||
              loadingSpots ||
              loadingReference ||
              polygons.length > 0 ||
              draft.length > 0 ||
              editingId !== null
            }
          >
            {saving ? "Đang upload..." : "Upload ảnh lên Backend"}
          </button>

        <button
          type="button"
          onClick={undoPoint}
          disabled={draft.length === 0 || saving}
        >
          Hoàn tác điểm
        </button>

        <button
          type="button"
          onClick={cancelDraft}
          disabled={draft.length === 0 || saving}
        >
          Hủy polygon đang vẽ
        </button>

        <button
          type="button"
          onClick={finishPolygon}
          disabled={
            !imageUrl ||
            saving ||
            polygons.some((item) => item.pending)
          }
        >
          Hoàn thành polygon
        </button>

        <button
          type="button"
          className="polygon-save-button"
          onClick={savePendingPolygon}
          disabled={
            saving ||
            draft.length > 0 ||
            !polygons.some((item) => item.pending)
          }
        >
          {saving ? "Đang lưu..." : "Lưu lên PostgreSQL"}
        </button>
      </div>
    )}

      {isAdmin && imageUrl && (
        <div className="polygon-row-preview">
          <h3>Tạo hàng ô đỗ theo ô mẫu</h3>
          <p>Chọn polygon mẫu, chỉnh khoảng cách và kiểm tra ô nét đứt trước khi tạo. Công cụ không tự nhận diện vạch đỗ.</p>
          <div className="polygon-controls">
            <label>Số ô thêm <input type="number" min="1" max="30" step="1" disabled={saving} value={rowCount} onChange={(event) => setRowCount(Math.max(1, Math.min(30, Math.trunc(Number(event.target.value)) || 1)))} /></label>
            <label>Ngang (% ảnh) <input type="number" step="0.1" disabled={saving} value={rowDx} onChange={(event) => setRowDx(Number(event.target.value) || 0)} /></label>
            <label>Dọc (% ảnh) <input type="number" step="0.1" disabled={saving} value={rowDy} onChange={(event) => setRowDy(Number(event.target.value) || 0)} /></label>
            <button type="button" disabled={saving || !rowSource || editingId !== null || draft.length > 0} onClick={() => setRowPreview((current) => !current)}>{rowPreview ? "Ẩn xem trước" : "Xem trước các ô"}</button>
            <button type="button" className="polygon-save-button" disabled={saving || !rowCopies.length || Boolean(rowError) || polygons.some((item) => item.pending) || (!demo && (cameraVersion === null || loadingSpots || loadingReference))} onClick={createPolygonRow}>{saving ? "Đang lưu..." : demo ? "Tạo ô trong bản nháp" : "Tạo và lưu các ô"}</button>
          </div>
          <p>{rowSource ? `Ô mẫu: ${rowSource.spot_code}` : "Hãy chọn một polygon đã có làm ô mẫu."}</p>
          {rowError && <p className="manager-error" role="alert">{rowError}</p>}
          {rowPreview && <p>Kiểm tra lại từng ô: khoảng cách đều không bảo đảm khớp vạch hoặc phối cảnh. Kiểm tra chồng lấn dùng khung bao và có thể chặn các ô không thực sự giao nhau.</p>}
        </div>
      )}

      {message && <p role="status">{message}</p>}

      
      {!demo && loadingReference && (
        <p role="status">
          Đang tải ảnh tham chiếu từ Backend...
        </p>
      )}

      {!demo && referenceError && (
        <p className="manager-error" role="alert">
          {referenceError}
        </p>
      )}

      {!demo &&
          selectedCamera &&
          !hasReferenceImage && (
            <p className="manager-demo">
              Camera này chưa có ảnh tham chiếu trên Backend.
            </p>
          )}

      <div className="polygon-workspace-heading"><div><ImageIcon size={18} /><strong>Vùng ảnh tham chiếu</strong></div><span>{draft.length > 0 ? `${draft.length} đỉnh đang vẽ · chưa lưu` : editingId !== null ? "Đang chỉnh sửa đỉnh" : "Nhấp vào ảnh để đặt đỉnh"}</span></div>
      {imageUrl ? (
        <div className="polygon-canvas">
          <img
            src={imageUrl}
            alt="Ảnh tham chiếu bãi xe"
          />

          <svg
            className="polygon-overlay"
            viewBox="0 0 1000 1000"
            preserveAspectRatio="none"
            onClick={handleCanvasClick}
            role="img"
            aria-label="Vùng vẽ polygon"
          >

        {isAdmin && rowCopies.map((copy, index) => (
          <polygon key={`preview-${index}`} points={toSvgPoints(copy)} fill="rgba(37,99,235,0.16)" stroke="#2563eb" strokeWidth="3" strokeDasharray="8 5" vectorEffect="non-scaling-stroke" pointerEvents="none" />
        ))}
        {polygons.map((item) => (
          <polygon
            key={item.id}
            points={toSvgPoints(
              item.id === editingId
                ? editingPoints
                : item.polygon
            )}
            fill={
              item.id === editingId
                ? "rgba(245,158,11,0.25)"
                : "rgba(34,197,94,0.25)"
            }
            stroke={
              item.id === editingId
                ? "#f59e0b"
                : item.id === selectedPolygonId ? "#2563eb" : "#22c55e"
            }
            strokeWidth={item.id === selectedPolygonId ? "6" : "4"}
            vectorEffect="non-scaling-stroke"
            onClick={(event) => {
              if (saving || draft.length || editingId !== null) return;
              event.stopPropagation();
              setSelectedPolygonId(item.id);
              setShowPolygonActions(true);
            }}
          />
        ))}

        {editingId !== null &&
          editingPoints.map((point, index) => (
            <circle
              key={index}
              cx={point.x * 1000}
              cy={point.y * 1000}
              r="10"
              fill="#f59e0b"
              stroke="#ffffff"
              strokeWidth="3"
              className="polygon-vertex"
              onPointerDown={(event) => {
                event.preventDefault();
                event.stopPropagation();
                draggingIndex.current = index;
                event.currentTarget.setPointerCapture(
                  event.pointerId
                );
              }}
              onPointerMove={(event) => {
                moveVertex(event, index);
              }}
              onPointerUp={() => {
                draggingIndex.current = null;
              }}
              onPointerCancel={() => {
                draggingIndex.current = null;
              }}
              onClick={(event) => event.stopPropagation()}
            />
          ))}


            <polyline
              points={toSvgPoints(draft)}
              fill="none"
              stroke="#f59e0b"
              strokeWidth="3"
              vectorEffect="non-scaling-stroke"
            />

            {draft.map((point, index) => (
              <circle
                key={index}
                cx={point.x * 1000}
                cy={point.y * 1000}
                r="7"
                fill="#f59e0b"
              />
            ))}
          </svg>
          {polygons.map((item) => {
            const points = item.id === editingId ? editingPoints : item.polygon;
            if (!points.length) return null;
            const x = Math.min(96, Math.max(4, points.reduce((sum, p) => sum + p.x, 0) / points.length * 100));
            const y = Math.min(96, Math.max(4, points.reduce((sum, p) => sum + p.y, 0) / points.length * 100));
            return <span key={item.id} className={`polygon-label${item.id === selectedPolygonId ? " polygon-label-selected" : ""}`} style={{ left: `${x}%`, top: `${y}%` }}>{item.spot_code}</span>;
          })}
          {isAdmin && showPolygonActions && rowSource && editingId === null && draft.length === 0 && <div className="polygon-quick-actions" role="group" aria-label={`Thao tác ô ${rowSource.spot_code}`}>
            <strong>Ô {rowSource.spot_code}</strong>
            <button type="button" aria-label="Đóng thao tác" onClick={() => setShowPolygonActions(false)}>×</button>
            <button type="button" disabled={saving || polygons.some((polygon) => polygon.pending)} onClick={() => { setShowPolygonActions(false); startEditPolygon(rowSource); }}>Sửa</button>
            <button type="button" disabled={saving || (!demo && (cameraVersion === null || rowSource.pending))} onClick={() => deletePolygon(rowSource.id)}>{demo ? "Xóa" : "Ngừng kích hoạt"}</button>
          </div>}
        </div>
      ) : (
        <div className="manager-state">
          <h3>Chưa có ảnh tham chiếu</h3>
          <p>{demo ? "Admin hãy chọn ảnh để bắt đầu vẽ ô đỗ." : "Vui lòng upload ảnh tham chiếu lên Backend trước khi vẽ."}</p>
        </div>
      )}

      {editingId !== null && (
        <div className="polygon-edit-actions">
          <button type="button" onClick={saveEditPolygon} disabled={saving}>{saving ? "Đang cập nhật..." : demo ? "Lưu chỉnh sửa" : "Lưu chỉnh sửa lên PostgreSQL"}</button>
          <button type="button" onClick={cancelEditPolygon} disabled={saving}>Hủy chỉnh sửa</button>
        </div>
      )}

      {!demo && (
  <>
    {cameraVersion !== null && (
      <p>Camera config version: {cameraVersion}</p>
    )}

    {loadingSpots && <p>Đang tải polygon...</p>}

    {spotsError && (
      <p className="manager-error" role="alert">
        {spotsError}
      </p>
    )}
  </>
)}
      <div className="polygon-list-heading"><h3>Danh sách ô đỗ ({polygons.length})</h3>{polygons.length > 0 && <label className="manager-search"><Search size={16} /><span className="sr-only">Tìm mã ô đỗ</span><input type="search" placeholder="Tìm mã ô" value={spotQuery} onChange={(event) => setSpotQuery(event.target.value)} /></label>}</div>




      {polygons.filter((item) => item.spot_code.toLocaleLowerCase("vi-VN").includes(spotQuery.toLocaleLowerCase("vi-VN"))).map((item) => (
        <div key={item.id} className={`polygon-list-item${item.id === selectedPolygonId ? " polygon-list-item-selected" : ""}`}>
          <button type="button" className="polygon-select-button" disabled={saving} aria-pressed={item.id === selectedPolygonId} onClick={() => setSelectedPolygonId(item.id)}>
            {item.spot_code}: {item.polygon.length} đỉnh
            {item.pending ? " . Chưa lưu" : ""}
          </button>


          {isAdmin && (
            <div className="polygon-list-actions">
              <button
                type="button"
                onClick={() => startEditPolygon(item)}
                disabled={
                  saving ||
                  editingId !== null ||
                  draft.length > 0 ||
                  polygons.some((polygon) => polygon.pending)
                }
                className="polygon-edit-button"
              >
                Sửa
              </button>


              <button
                type="button"
                onClick={() => deletePolygon(item.id)}
                disabled={
                  saving ||
                  editingId !== null ||
                  draft.length > 0 ||
                  (!demo &&
                    (cameraVersion === null || item.pending))
                }
              >
                {demo ? "Xóa" : "Ngừng kích hoạt"}
              </button>

            </div>
          )}
        </div>
      ))}

    </section>
  );
}
