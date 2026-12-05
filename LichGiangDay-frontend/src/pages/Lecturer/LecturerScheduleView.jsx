import { useState, useEffect, useCallback, useMemo, Fragment } from 'react';
import { useAuth } from '../../context/AuthContext';
import {
  GraduationCap, Calendar, Clock, Building, Users, BookOpen,
  ChevronLeft, ChevronRight, LogOut, RefreshCw, PlusCircle,
  AlertTriangle, Printer, Layers, Loader2, Sparkles, School,
  User, CheckCircle2, CalendarPlus, UserCheck, FlaskConical
} from 'lucide-react';
import { apiGetHocKyList } from '../../utils/api';
import { apiGetLecturerWeeklySchedule } from '../../utils/apiPhanCongGiangVien';
import { apiGetLichGiangVien, apiGetCaNghiChuaDayBu, apiGetLopThucHanhCanDangKy } from '../../utils/apiBienDongLich';

import LecturerClassDetailModal from './components/LecturerClassDetailModal';
import RequestDoiCaModal from './components/RequestDoiCaModal';
import RequestBaoNghiModal from './components/RequestBaoNghiModal';
import RequestDayThayModal from './components/RequestDayThayModal';
import TaoLichDayBuModal from './components/TaoLichDayBuModal';
import DangKyLichThucHanhModal from './components/DangKyLichThucHanhModal';

import './LecturerScheduleView.css';

const PERIOD_ROWS = [
  { maTiet: 1, label: 'Tiết 1 - 3', time: '07:00 - 09:25', session: 'Sáng', sessionClass: 'sang' },
  { maTiet: 2, label: 'Tiết 4 - 6', time: '09:35 - 12:00', session: 'Sáng', sessionClass: 'sang' },
  { maTiet: 3, label: 'Tiết 7 - 9', time: '13:00 - 15:25', session: 'Chiều', sessionClass: 'chieu' },
  { maTiet: 4, label: 'Tiết 10 - 12', time: '15:35 - 18:00', session: 'Chiều', sessionClass: 'chieu' },
  { maTiet: 5, label: 'Tiết 13 - 16', time: '18:00 - 21:30', session: 'Tối', sessionClass: 'toi' },
];

const DAYS_DEF = [
  { value: 2, label: 'Thứ 2' },
  { value: 3, label: 'Thứ 3' },
  { value: 4, label: 'Thứ 4' },
  { value: 5, label: 'Thứ 5' },
  { value: 6, label: 'Thứ 6' },
  { value: 7, label: 'Thứ 7' },
  { value: 8, label: 'Chủ nhật' },
];

// Helper: Get Monday of given date
const getMondayOfWeek = (d) => {
  const date = new Date(d);
  const day = date.getDay();
  const diff = date.getDate() - day + (day === 0 ? -6 : 1);
  return new Date(date.setDate(diff));
};

const addDays = (date, days) => {
  const result = new Date(date);
  result.setDate(result.getDate() + days);
  return result;
};

const formatDate = (date) => {
  if (!date) return '';
  const d = new Date(date);
  return `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()}`;
};

const parseLocalDate = (dateStr) => {
  if (!dateStr) return null;
  const s = String(dateStr).slice(0, 10);
  const parts = s.split('-');
  if (parts.length === 3) {
    return new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
  }
  const d = new Date(dateStr);
  return isNaN(d.getTime()) ? null : d;
};

const toYMD = (date) => {
  if (!date) return '';
  const d = new Date(date);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

export default function LecturerScheduleView({ onBackHome }) {
  const { user, logout } = useAuth();

  const [hocKyList, setHocKyList] = useState([]);
  const [selectedHocKy, setSelectedHocKy] = useState('');
  const [currentWeekStart, setCurrentWeekStart] = useState(() => getMondayOfWeek(new Date()));
  const [loading, setLoading] = useState(false);
  const [scheduleData, setScheduleData] = useState({ matrix: {}, schedule: [], giangVien: null });
  const [caNghiCount, setCaNghiCount] = useState(0);
  const [thPendingSessions, setThPendingSessions] = useState(0);

  // Modals state
  const [selectedClass, setSelectedClass] = useState(null);
  const [detailModalOpen, setDetailModalOpen] = useState(false);
  const [doiCaModalOpen, setDoiCaModalOpen] = useState(false);
  const [dayThayModalOpen, setDayThayModalOpen] = useState(false);
  const [baoNghiModalOpen, setBaoNghiModalOpen] = useState(false);
  const [taoLichDayBuModalOpen, setTaoLichDayBuModalOpen] = useState(false);
  const [thucHanhModalOpen, setThucHanhModalOpen] = useState(false);


  // Compute 7 days of the active week
  const weekDays = useMemo(() => {
    const now = new Date();
    const todayYear = now.getFullYear();
    const todayMonth = now.getMonth();
    const todayDate = now.getDate();

    return DAYS_DEF.map((def, idx) => {
      const d = addDays(currentWeekStart, idx);
      const isToday =
        d.getFullYear() === todayYear &&
        d.getMonth() === todayMonth &&
        d.getDate() === todayDate;

      return {
        ...def,
        dateObj: d,
        displayDate: `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}`,
        isToday
      };
    });
  }, [currentWeekStart]);

  // Week range label
  const weekRangeLabel = useMemo(() => {
    const end = addDays(currentWeekStart, 6);
    return `${formatDate(currentWeekStart)} - ${formatDate(end)}`;
  }, [currentWeekStart]);

  const currentWeekYMD = useMemo(() => toYMD(currentWeekStart), [currentWeekStart]);

  // Danh sách các tuần thuộc học kỳ đang chọn để nhảy nhanh
  const semesterWeeks = useMemo(() => {
    const hk = hocKyList.find(item => item.MaHocKy === selectedHocKy);
    if (!hk?.NgayBatDau || !hk?.NgayKetThuc) return [];

    const startDate = parseLocalDate(hk.NgayBatDau);
    const endDate = parseLocalDate(hk.NgayKetThuc);
    if (!startDate || !endDate || startDate > endDate) return [];

    const weeks = [];
    let cursor = getMondayOfWeek(startDate);
    let weekNum = 1;

    while (cursor <= endDate && weekNum <= 60) {
      const weekEnd = addDays(cursor, 6);
      weeks.push({
        weekNum,
        value: toYMD(cursor),
        label: `Tuần ${weekNum} (${formatDate(cursor).slice(0, 5)} - ${formatDate(weekEnd)})`
      });
      cursor = addDays(cursor, 7);
      weekNum++;
    }
    return weeks;
  }, [hocKyList, selectedHocKy]);

  // 1. Fetch Học Kỳ List
  useEffect(() => {
    const fetchHocKy = async () => {
      try {
        const hks = await apiGetHocKyList();
        if (hks && hks.length > 0) {
          setHocKyList(hks);
          setSelectedHocKy(hks[0].MaHocKy);
        }
      } catch (err) {
        console.error('Lỗi tải danh sách học kỳ:', err);
      }
    };
    fetchHocKy();
  }, []);

  // 2. Fetch Lecturer Schedule
  const fetchSchedule = useCallback(async () => {
    setLoading(true);
    try {
      const startD = new Date(currentWeekStart);
      const tuNgay = `${startD.getFullYear()}-${String(startD.getMonth() + 1).padStart(2, '0')}-${String(startD.getDate()).padStart(2, '0')}`;
      const endD = addDays(currentWeekStart, 6);
      const denNgay = `${endD.getFullYear()}-${String(endD.getMonth() + 1).padStart(2, '0')}-${String(endD.getDate()).padStart(2, '0')}`;

      // 1. Fetch BuoiHoc for this specific week from API lich-giang-vien
      const buoiHocList = await apiGetLichGiangVien({ tuNgay, denNgay }).catch(() => []);

      // 2. Fetch fallback/teacher info
      const profileData = selectedHocKy ? await apiGetLecturerWeeklySchedule({
        maHocKy: selectedHocKy,
        maGiangVien: user?.maGiangVien || ''
      }).catch(() => null) : null;

      if (buoiHocList && buoiHocList.length > 0) {
        // Build matrix from buoiHocList
        const matrix = {};
        DAYS_DEF.forEach(d => { matrix[d.value] = {}; });

        buoiHocList.forEach(bh => {
          const parts = String(bh.NgayHoc).split('-');
          let dow;
          if (parts.length === 3) {
            const d = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
            dow = d.getDay() === 0 ? 8 : d.getDay() + 1;
          } else {
            const d = new Date(bh.NgayHoc);
            dow = d.getDay() === 0 ? 8 : d.getDay() + 1;
          }
          const tiet = bh.MaTiet;
          if (!matrix[dow]) matrix[dow] = {};
          if (!matrix[dow][tiet]) matrix[dow][tiet] = [];
          matrix[dow][tiet].push({
            ...bh,
            Thu: dow,
            ThuTrongTuan: dow,
            LoaiHoc: bh.LoaiHoc || (bh.LoaiBuoiHoc === 'Makeup' ? 'BÙ' : 'LT')
          });
        });

        setScheduleData({
          matrix,
          schedule: buoiHocList,
          giangVien: profileData?.giangVien || { HoTen: user?.fullName, MaGiangVien: user?.maGiangVien }
        });
      } else {
        const emptyMatrix = {};
        DAYS_DEF.forEach(d => { emptyMatrix[d.value] = {}; });
        setScheduleData({
          matrix: emptyMatrix,
          schedule: [],
          giangVien: profileData?.giangVien || { HoTen: user?.fullName, MaGiangVien: user?.maGiangVien }
        });
      }
    } catch (err) {
      console.error('Lỗi tải lịch giảng dạy của giảng viên:', err);
      const emptyMatrix = {};
      DAYS_DEF.forEach(d => { emptyMatrix[d.value] = {}; });
      setScheduleData({ matrix: emptyMatrix, schedule: [], giangVien: null });
    } finally {
      setLoading(false);
    }
  }, [currentWeekStart, selectedHocKy, user?.maGiangVien, user?.fullName]);

  const fetchCaNghiCount = useCallback(async () => {
    try {
      const [list, thRes] = await Promise.all([
        apiGetCaNghiChuaDayBu({}).catch(() => []),
        apiGetLopThucHanhCanDangKy().catch(() => null)
      ]);
      setCaNghiCount(Array.isArray(list) ? list.length : 0);
      setThPendingSessions(thRes?.totalPendingSessions || 0);
    } catch (err) {
      setCaNghiCount(0);
      setThPendingSessions(0);
    }
  }, []);

  useEffect(() => {
    fetchSchedule();
    fetchCaNghiCount();
  }, [fetchSchedule, fetchCaNghiCount]);

  // Handlers for week navigation & semester jump
  const handlePrevWeek = () => setCurrentWeekStart(prev => addDays(prev, -7));
  const handleNextWeek = () => setCurrentWeekStart(prev => addDays(prev, 7));
  const handleCurrentWeek = () => setCurrentWeekStart(getMondayOfWeek(new Date()));

  const handleJumpToWeek = (ymd) => {
    const parsed = parseLocalDate(ymd);
    if (parsed) {
      setCurrentWeekStart(getMondayOfWeek(parsed));
    }
  };

  const handleHocKyChange = (maHocKy) => {
    setSelectedHocKy(maHocKy);
    const hk = hocKyList.find(item => item.MaHocKy === maHocKy);
    if (hk?.NgayBatDau && hk?.NgayKetThuc) {
      const startDate = parseLocalDate(hk.NgayBatDau);
      const endDate = parseLocalDate(hk.NgayKetThuc);
      const today = new Date();
      today.setHours(0, 0, 0, 0);

      if (startDate && endDate) {
        if (today >= startDate && today <= endDate) {
          setCurrentWeekStart(getMondayOfWeek(today));
        } else {
          setCurrentWeekStart(getMondayOfWeek(startDate));
        }
      }
    }
  };

  // Handlers for class clicks & actions
  const handleCardClick = (item) => {
    setSelectedClass(item);
    setDetailModalOpen(true);
  };

  const handleOpenDoiCa = (item) => {
    setSelectedClass(item);
    setDetailModalOpen(false);
    setDoiCaModalOpen(true);
  };

  const handleOpenBaoNghi = (item) => {
    setSelectedClass(item);
    setDetailModalOpen(false);
    setBaoNghiModalOpen(true);
  };

  const handleOpenDayThay = (item) => {
    setSelectedClass(item);
    setDetailModalOpen(false);
    setDayThayModalOpen(true);
  };

  const handleOpenTaoDayBu = (item = null) => {
    if (item) setSelectedClass(item);
    setTaoLichDayBuModalOpen(true);
  };

  const handlePrint = () => {
    window.print();
  };

  // KPIs
  const totalClasses = scheduleData.schedule?.length || 0;
  const totalPeriods = totalClasses * 3; // Ước tính 3 tiết/buổi
  const uniqueRooms = useMemo(() => {
    const set = new Set();
    scheduleData.schedule?.forEach(s => {
      if (s.TenPhong) set.add(s.TenPhong);
    });
    return set.size;
  }, [scheduleData.schedule]);

  const gvInfo = scheduleData.giangVien || {};

  // Render individual class card with container-query responsive action buttons
  const renderClassCard = (item, idx, day) => {
    const loaiClass = `loai-${(item.LoaiHoc || 'LT').toLowerCase()}`;
    const status = item.TrangThai || 'Normal';
    let statusClass = 'status-card-normal';
    let statusBadge = null;

    if (status.includes('_Pending')) {
      statusClass = 'status-card-pending';
      const label = status === 'Absence_Pending' ? 'Chờ duyệt nghỉ' : status === 'Swap_Pending' ? 'Chờ duyệt đổi ca' : 'Chờ duyệt dạy thay';
      statusBadge = <span className="status-badge-pill status-badge-pending" title={`⏳ ${label}`}>⏳ {label}</span>;
    } else if (status === 'Absent') {
      statusClass = 'status-card-absent';
      const label = `Đã nghỉ ${item.DaDayBu ? '(Đã bù)' : '(Chưa bù)'}`;
      statusBadge = <span className="status-badge-pill status-badge-absent" title={`⛔ ${label}`}>⛔ {label}</span>;
    } else if (status === 'Substituted') {
      statusClass = 'status-card-substituted';
      const label = `Dạy thay (${item.TenGiangVien || 'GV'})`;
      statusBadge = <span className="status-badge-pill status-badge-substituted" title={`🔄 ${label}`}>🔄 {label}</span>;
    } else if (status === 'Swapped') {
      statusClass = 'status-card-swapped';
      statusBadge = <span className="status-badge-pill status-badge-swapped" title="🔀 Đã đổi ca">🔀 Đã đổi ca</span>;
    } else if (item.LoaiBuoiHoc === 'Makeup') {
      statusClass = 'status-card-makeup';
      statusBadge = <span className="status-badge-pill status-badge-makeup" title="➕ Dạy Bù">➕ Dạy Bù</span>;
    }

    const isNormal = status === 'Normal';
    const isAbsentNotMadeUp = status === 'Absent' && !item.DaDayBu;
    const isPending = status.includes('_Pending');

    // Kiểm tra buổi học có trước ít nhất 3 ngày tính từ hôm nay không
    const itemDate = item.NgayHoc ? new Date(item.NgayHoc) : (day?.dateObj || new Date());
    const todayZero = new Date();
    todayZero.setHours(0, 0, 0, 0);

    const sessionZero = new Date(itemDate);
    sessionZero.setHours(0, 0, 0, 0);
    const diffDays = Math.round((sessionZero.getTime() - todayZero.getTime()) / (24 * 60 * 60 * 1000));
    const isAtLeast3DaysAhead = diffDays >= 3;

    // Chỉ các buổi học Normal từ 3 ngày tới trở đi mới hiển thị nút nhanh đổi ca/báo nghỉ/dạy thay
    const canActionNormal = isNormal && isAtLeast3DaysAhead && item.LoaiBuoiHoc !== 'Makeup';

    return (
      <div
        key={item.MaBuoiHoc || item.MaLopHocPhan || idx}
        className={`lgd-class-card ${loaiClass} ${statusClass}`}
        onClick={() => handleCardClick(item)}
        title="Nhấp để xem chi tiết buổi học & gửi yêu cầu"
      >
        <div className="lgd-card-header">
          <span className="lgd-card-subject" title={item.TenLopHocPhan || item.TenMonHoc}>
            {item.TenLopHocPhan || item.TenMonHoc}
          </span>
          <span className={`lgd-card-tag tag-${(item.LoaiHoc || 'LT').toLowerCase()}`}>
            {item.LoaiHoc || 'LT'}
          </span>
        </div>

        {statusBadge && (
          <div className="lgd-card-badge-wrap">
            {statusBadge}
          </div>
        )}

        <div className="lgd-card-meta">
          <div className="lgd-card-meta-row">
            <div className="lgd-room-wrap" title={`${item.TenPhong || 'Chưa xếp'}${item.TenToaNha ? ` (${item.TenToaNha})` : ''}`}>
              <Building size={12} color="#0284c7" className="meta-icon" />
              <span className="lgd-card-room">
                {item.TenPhong || 'Chưa xếp'} {item.TenToaNha ? `(${item.TenToaNha})` : ''}
              </span>
            </div>
            {item.SiSoDangKy ? (
              <span className="lgd-card-siso">
                {item.SiSoDangKy} SV
              </span>
            ) : null}
          </div>
        </div>

        {/* Action Chips: Đổi ca, Báo nghỉ, Dạy thay, Dạy bù */}
        {(canActionNormal || isAbsentNotMadeUp || isPending) && (
          <div className="lec-card-action-chips" onClick={e => e.stopPropagation()}>
            {canActionNormal && (
              <>
                {/* Tạm ẩn nút Đổi ca trên thẻ lịch
                <button
                  type="button"
                  className="lec-chip-btn btn-doi-ca"
                  onClick={() => handleOpenDoiCa(item)}
                  title="Xin đổi ca học này"
                  aria-label="Đổi ca"
                >
                  <RefreshCw size={12} />
                  <span className="btn-text">Đổi ca</span>
                </button>
                */}
                <button
                  type="button"
                  className="lec-chip-btn btn-bao-nghi"
                  onClick={() => handleOpenBaoNghi(item)}
                  title="Báo nghỉ buổi học này"
                  aria-label="Báo nghỉ"
                >
                  <AlertTriangle size={12} />
                  <span className="btn-text">Báo nghỉ</span>
                </button>
                <button
                  type="button"
                  className="lec-chip-btn btn-day-thay"
                  onClick={() => handleOpenDayThay(item)}
                  title="Nhờ giảng viên khác dạy thay"
                  aria-label="Dạy thay"
                >
                  <Users size={12} />
                  <span className="btn-text">Dạy thay</span>
                </button>
              </>
            )}

            {isAbsentNotMadeUp && (
              <button
                type="button"
                className="lec-chip-btn btn-day-bu"
                onClick={() => handleOpenTaoDayBu(item)}
                title="Đăng ký lịch dạy bù cho ca này"
                aria-label="Dạy bù"
              >
                <CalendarPlus size={12} />
                <span className="btn-text">Dạy bù</span>
              </button>
            )}

            {isPending && (
              <span className="lec-note-pending" title="Chờ Trưởng bộ môn phê duyệt">
                ⏳ Chờ TBM duyệt
              </span>
            )}
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="lec-portal-layout">
      {/* ========================================================
          TOP NAVIGATION HEADER
          ======================================================== */}
      <header className="lec-portal-nav">
        <div className="lec-nav-left">
          {onBackHome && (
            <button
              type="button"
              className="lec-btn-back-home"
              onClick={onBackHome}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px',
                padding: '0.45rem 0.85rem',
                borderRadius: '8px',
                border: '1px solid #bfdbfe',
                background: '#eff6ff',
                color: '#1d4ed8',
                fontWeight: 700,
                fontSize: '0.8rem',
                cursor: 'pointer',
                marginRight: '0.5rem',
                whiteSpace: 'nowrap',
                flexShrink: 0
              }}
              title="Quay lại Trang Chủ Giảng Viên"
            >
              <ChevronLeft size={16} />
              <span>Về Trang Chủ</span>
            </button>
          )}

          <div className="lec-nav-logo-box">
            <School size={22} />
          </div>
          <div>
            <div className="lec-nav-brand-title">CỔNG THÔNG TIN GIẢNG VIÊN</div>
            <div className="lec-nav-brand-sub">Hệ Thống Lịch Giảng Dạy & Thời Khóa Biểu</div>
          </div>
        </div>

        <div className="lec-nav-right">
          <div className="lec-user-badge">
            <div className="lec-user-avatar">
              {(user?.fullName || user?.username || 'GV').charAt(0).toUpperCase()}
            </div>
            <div className="lec-user-meta">
              <span className="lec-user-name">{user?.fullName || gvInfo.HoTen || user?.username}</span>
              <span className="lec-user-role">Giảng viên • {user?.maGiangVien || gvInfo.MaGiangVien || user?.username}</span>
            </div>
          </div>

          <button
            type="button"
            className="lec-btn-logout"
            onClick={logout}
            title="Đăng xuất khỏi Cổng Giảng Viên"
          >
            <LogOut size={16} />
            <span>Đăng xuất</span>
          </button>
        </div>
      </header>

      {/* ========================================================
          MAIN CONTENT
          ======================================================== */}
      <main className="lec-portal-main">
        {/* Profile & Control Toolbar Banner */}
        <div className="lec-banner-card">
          <div className="lec-banner-left">
            <div className="lec-profile-icon">
              <GraduationCap size={28} />
            </div>
            <div>
              <div className="lec-welcome-text">Xin chào Giảng viên,</div>
              <h2 className="lec-profile-name">{user?.fullName || gvInfo.HoTen || 'Giảng viên'}</h2>
              <div className="lec-profile-tags">
                <span className="lec-tag-item">Mã GV: <strong>{user?.maGiangVien || gvInfo.MaGiangVien || 'N/A'}</strong></span>
                {gvInfo.TenBoMon && <span className="lec-tag-item">Bộ môn: <strong>{gvInfo.TenBoMon}</strong></span>}
                {gvInfo.Email && <span className="lec-tag-item">Email: <strong>{gvInfo.Email}</strong></span>}
              </div>
            </div>
          </div>

          {/* Quick Action Buttons */}
          <div className="lec-banner-actions">
            <button
              type="button"
              className="lec-action-btn btn-taolichth"
              onClick={() => setThucHanhModalOpen(true)}
              title={thPendingSessions > 0 ? `Bạn còn ${thPendingSessions} buổi Thực hành cần đăng ký` : 'Đăng ký lịch cho các lớp Thực hành (5 buổi/lớp)'}
              style={{
                position: 'relative',
                background: 'linear-gradient(135deg, #2563eb 0%, #0d9488 100%)',
                border: 'none',
                color: '#ffffff',
                boxShadow: '0 4px 12px rgba(37, 99, 235, 0.25)'
              }}
            >
              <FlaskConical size={16} />
              <span>Đăng Ký Thực Hành</span>
              <span className={`lec-badge-ca-nghi ${thPendingSessions > 0 ? 'has-pending' : ''}`}>
                {thPendingSessions > 0 ? `${thPendingSessions} buổi cần xếp` : '0 buổi'}
              </span>
              {thPendingSessions > 0 && (
                <span className="lec-notif-count-dot" aria-label={`${thPendingSessions} buổi thực hành cần xếp`}>
                  {thPendingSessions}
                </span>
              )}
            </button>

            <button
              type="button"
              className="lec-action-btn btn-taodaybu"
              onClick={() => handleOpenTaoDayBu(null)}
              title={caNghiCount > 0 ? `Bạn có ${caNghiCount} ca đã báo nghỉ cần tạo lịch dạy bù` : 'Tạo lịch dạy bù cho các ca đã báo nghỉ'}
              style={{ position: 'relative' }}
            >
              <CalendarPlus size={16} />
              <span>Tạo Lịch Dạy Bù</span>
              <span className={`lec-badge-ca-nghi ${caNghiCount > 0 ? 'has-pending' : ''}`}>
                {caNghiCount > 0 ? `${caNghiCount} ca cần bù` : '0 ca'}
              </span>
              {caNghiCount > 0 && (
                <span className="lec-notif-count-dot" aria-label={`${caNghiCount} ca cần dạy bù`}>
                  {caNghiCount}
                </span>
              )}
            </button>

            <button
              type="button"
              className="lec-action-btn btn-print"
              onClick={handlePrint}
              title="In lịch giảng dạy tuần này"
            >
              <Printer size={16} />
              <span>In Thời Khóa Biểu</span>
            </button>
          </div>
        </div>

        {/* Schedule Filter & Week Navigator Bar */}
        <div className="lec-controls-bar">
          <div className="lec-controls-left">
            {/* Semester Select */}
            <div className="lec-select-group">
              <label className="lec-select-label">Học kỳ & Năm học:</label>
              <select
                className="lec-select"
                value={selectedHocKy}
                onChange={e => handleHocKyChange(e.target.value)}
              >
                {hocKyList.map(hk => (
                  <option key={hk.MaHocKy} value={hk.MaHocKy}>
                    {hk.TenHocKy} {hk.NamHoc ? `(${hk.NamHoc})` : ''}
                  </option>
                ))}
              </select>
            </div>

            {/* Week Navigator */}
            <div className="lec-week-navigator">
              <button
                type="button"
                className="lec-nav-btn"
                onClick={handlePrevWeek}
                title="Tuần trước"
              >
                <ChevronLeft size={18} />
              </button>
              <div className="lec-nav-date-text">
                <Calendar size={15} color="#2563eb" />
                <span>{weekRangeLabel}</span>
              </div>
              <button
                type="button"
                className="lec-nav-btn"
                onClick={handleNextWeek}
                title="Tuần sau"
              >
                <ChevronRight size={18} />
              </button>
              <button
                type="button"
                className="lec-btn-today"
                onClick={handleCurrentWeek}
              >
                Tuần hiện tại
              </button>

              {semesterWeeks.length > 0 && (
                <select
                  className="lec-week-jump-select"
                  value={semesterWeeks.some(w => w.value === currentWeekYMD) ? currentWeekYMD : ''}
                  onChange={(e) => {
                    if (e.target.value) handleJumpToWeek(e.target.value);
                  }}
                  title="Chọn nhanh theo tuần của học kỳ"
                >
                  <option value="" disabled>Chọn tuần học kỳ...</option>
                  {semesterWeeks.map(w => (
                    <option key={w.value} value={w.value}>{w.label}</option>
                  ))}
                </select>
              )}

              <input
                type="date"
                className="lec-week-date-input"
                value={currentWeekYMD}
                onChange={(e) => {
                  if (e.target.value) handleJumpToWeek(e.target.value);
                }}
                title="Chọn ngày bất kỳ (kể cả năm trước) để nhảy tới tuần tương ứng"
              />
            </div>
          </div>

          {/* Stats Badges */}
          <div className="lec-stats-strip">
            <div className="lec-stat-pill">
              <BookOpen size={15} color="#2563eb" />
              <span>Tổng số buổi: <strong>{totalClasses}</strong></span>
            </div>
            <div className="lec-stat-pill">
              <Clock size={15} color="#059669" />
              <span>Tổng số tiết: <strong>{totalPeriods}</strong></span>
            </div>
            <div className="lec-stat-pill">
              <Building size={15} color="#0284c7" />
              <span>Phòng học: <strong>{uniqueRooms}</strong></span>
            </div>
          </div>
        </div>

        {/* ========================================================
            SCHEDULE MATRIX TABLE
            ======================================================== */}
        <div className="lec-matrix-container">
          {loading && (
            <div className="lec-loading-state">
              <Loader2 size={32} className="animate-spin text-blue-600" />
              <span>Đang tải lịch giảng dạy của bạn...</span>
            </div>
          )}

          {!loading && (
            <>
              {/* 1. Desktop & Tablet Matrix Grid (CSS Grid with sticky headers) */}
              <div className="lec-matrix-scroll-wrapper">
                <div className="lec-matrix-grid">
                  {/* Top-Left Corner Header */}
                  <div className="lec-grid-cell lec-corner-cell">
                    <span>Ca / Tiết Học</span>
                  </div>

                  {/* Day Headers (Sticky Top) */}
                  {weekDays.map(d => {
                    const isToday = d.isToday;
                    return (
                      <div
                        key={d.value}
                        className={`lec-grid-cell lec-header-day ${isToday ? 'is-today' : ''}`}
                      >
                        <div className="lgd-day-name">{d.label}</div>
                        <div className="lgd-day-date">{d.displayDate}</div>
                        {isToday && <span className="lgd-today-badge">Hôm nay</span>}
                      </div>
                    );
                  })}

                  {/* Period Rows */}
                  {PERIOD_ROWS.map(period => (
                    <Fragment key={period.maTiet}>
                      {/* Sticky Left Period Cell */}
                      <div className="lec-grid-cell lec-period-cell">
                        <span className={`lgd-period-session ${period.sessionClass}`}>
                          {period.session}
                        </span>
                        <div className="lgd-period-name">{period.label}</div>
                        <div className="lgd-period-time">{period.time}</div>
                      </div>

                      {/* 7 Day Schedule Cells */}
                      {weekDays.map(d => {
                        const items = scheduleData.matrix?.[d.value]?.[period.maTiet] || [];
                        const isTodayCol = d.isToday;

                        return (
                          <div
                            key={d.value}
                            className={`lec-grid-cell lec-day-cell ${isTodayCol ? 'is-today-col' : ''}`}
                          >
                            {items.length === 0 ? (
                              <div className="lgd-empty-cell">Trống</div>
                            ) : (
                              <div className="lgd-cell-cards">
                                {items.map((item, idx) => renderClassCard(item, idx, d))}
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </Fragment>
                  ))}
                </div>
              </div>

              {/* 2. Mobile Schedule List View (<640px) */}
              <div className="lec-mobile-schedule-list">
                {weekDays.map(d => {
                  const isToday = d.isToday;
                  const dayClasses = [];
                  PERIOD_ROWS.forEach(period => {
                    const classes = scheduleData.matrix?.[d.value]?.[period.maTiet] || [];
                    classes.forEach(c => {
                      dayClasses.push({
                        ...c,
                        periodLabel: period.label,
                        periodTime: period.time,
                        session: period.session,
                        sessionClass: period.sessionClass
                      });
                    });
                  });

                  return (
                    <div key={d.value} className={`lec-mobile-day-block ${isToday ? 'is-today-block' : ''}`}>
                      <div className="lec-mobile-day-header">
                        <div className="lec-mobile-day-title">
                          <span className="day-name">{d.label}</span>
                          <span className="day-date">{d.displayDate}</span>
                          {isToday && <span className="lgd-today-badge">Hôm nay</span>}
                        </div>
                        <span className="lec-mobile-count">{dayClasses.length} ca học</span>
                      </div>

                      <div className="lec-mobile-day-body">
                        {dayClasses.length === 0 ? (
                          <div className="lec-mobile-empty-day">Không có ca giảng dạy trong ngày</div>
                        ) : (
                          <div className="lec-mobile-cards-wrap">
                            {dayClasses.map((item, idx) => (
                              <div key={item.MaBuoiHoc || idx} className="lec-mobile-card-item">
                                <div className="lec-mobile-period-tag">
                                  <Clock size={12} />
                                  <span>{item.periodLabel} ({item.periodTime})</span>
                                </div>
                                {renderClassCard(item, idx, d)}
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </>
          )}
        </div>
      </main>

      {/* ========================================================
          MODALS INTEGRATION
          ======================================================== */}
      {/* 1. Class Detail Modal */}
      <LecturerClassDetailModal
        isOpen={detailModalOpen}
        onClose={() => setDetailModalOpen(false)}
        item={selectedClass}
        onRequestDoiCa={handleOpenDoiCa}
        onRequestBaoNghi={handleOpenBaoNghi}
        onRequestDayThay={handleOpenDayThay}
      />

      {/* 2. Xin Đổi Ca Modal */}
      <RequestDoiCaModal
        isOpen={doiCaModalOpen}
        onClose={() => setDoiCaModalOpen(false)}
        classItem={selectedClass}
        onSuccess={() => { fetchSchedule(); fetchCaNghiCount(); }}
      />

      {/* 3. Báo Nghỉ Dạy Modal */}
      <RequestBaoNghiModal
        isOpen={baoNghiModalOpen}
        onClose={() => setBaoNghiModalOpen(false)}
        classItem={selectedClass}
        onSuccess={() => { fetchSchedule(); fetchCaNghiCount(); }}
      />

      {/* 4. Nhờ Dạy Thay Modal */}
      <RequestDayThayModal
        isOpen={dayThayModalOpen}
        onClose={() => setDayThayModalOpen(false)}
        classItem={selectedClass}
        onSuccess={() => { fetchSchedule(); fetchCaNghiCount(); }}
      />

      {/* 5. Tạo Lịch Dạy Bù Cho Các Ca Đã Nghỉ Modal */}
      <TaoLichDayBuModal
        isOpen={taoLichDayBuModalOpen}
        onClose={() => setTaoLichDayBuModalOpen(false)}
        onSuccess={() => { fetchSchedule(); fetchCaNghiCount(); }}
      />

      {/* 6. Đăng Ký Lịch Thực Hành (5 Buổi / Lớp TH) */}
      <DangKyLichThucHanhModal
        isOpen={thucHanhModalOpen}
        onClose={() => setThucHanhModalOpen(false)}
        onSuccess={() => { fetchSchedule(); fetchCaNghiCount(); }}
      />
    </div>
  );
}
