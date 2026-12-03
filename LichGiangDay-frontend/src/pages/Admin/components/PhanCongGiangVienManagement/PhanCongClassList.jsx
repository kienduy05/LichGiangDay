import React from 'react';
import { Search, Clock, Building, User, AlertCircle, CheckCircle2, AlertTriangle, Layers, BookOpen, Calendar } from 'lucide-react';
import './PhanCongGiangVien.css';

// Helper: Định dạng khoảng ngày hiển thị dạng DD/MM - DD/MM/YYYY
const formatScheduleDateRange = (startDate, endDate) => {
  if (!startDate && !endDate) return null;
  const sStr = String(startDate || '').slice(0, 10);
  const eStr = String(endDate || '').slice(0, 10);
  if (!sStr && !eStr) return null;

  const sParts = sStr.split('-');
  const eParts = eStr.split('-');

  if (sParts.length === 3 && eParts.length === 3) {
    return `${sParts[2]}/${sParts[1]} - ${eParts[2]}/${eParts[1]}/${eParts[0]}`;
  }
  return sStr && eStr ? `${sStr} - ${eStr}` : (sStr || eStr);
};

export default function PhanCongClassList({
  viewGroupMode = 'FAMILY',
  onViewGroupModeChange,
  families = [],
  selectedFamily = null,
  onSelectFamily,
  classes = [],
  selectedClass = null,
  onSelectClass,
  searchTerm = '',
  setSearchTerm,
  filterStatus = 'ALL',
  setFilterStatus,
  stats = {},
  loading = false
}) {
  const loaiHocLabels = {
    LT: 'Lý thuyết',
    TH: 'Thực hành',
    BT: 'Bài tập',
    BTL: 'Bài tập lớn'
  };

  const thuLabels = { 2: 'T2', 3: 'T3', 4: 'T4', 5: 'T5', 6: 'T6', 7: 'T7', 8: 'CN' };

  return (
    <div className="pcgv-master-panel">
      {/* Search & Filter Chips */}
      <div className="pcgv-master-header">
        {onViewGroupModeChange && (
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '4px', padding: '3px', background: '#f1f5f9', borderRadius: '8px', marginBottom: '0.55rem' }}>
            <button
              type="button"
              onClick={() => onViewGroupModeChange('FAMILY')}
              style={{
                padding: '0.36rem 0.5rem',
                borderRadius: '6px',
                border: 'none',
                fontSize: '0.76rem',
                fontWeight: 700,
                cursor: 'pointer',
                background: viewGroupMode === 'FAMILY' ? '#ffffff' : 'transparent',
                color: viewGroupMode === 'FAMILY' ? '#4f46e5' : '#64748b',
                boxShadow: viewGroupMode === 'FAMILY' ? '0 1px 3px rgba(15, 23, 42, 0.08)' : 'none',
                transition: 'all 0.15s'
              }}
            >
              Theo Cụm ({families.length})
            </button>
            <button
              type="button"
              onClick={() => onViewGroupModeChange('CLASS')}
              style={{
                padding: '0.36rem 0.5rem',
                borderRadius: '6px',
                border: 'none',
                fontSize: '0.76rem',
                fontWeight: 700,
                cursor: 'pointer',
                background: viewGroupMode === 'CLASS' ? '#ffffff' : 'transparent',
                color: viewGroupMode === 'CLASS' ? '#4f46e5' : '#64748b',
                boxShadow: viewGroupMode === 'CLASS' ? '0 1px 3px rgba(15, 23, 42, 0.08)' : 'none',
                transition: 'all 0.15s'
              }}
            >
              Từng lớp lẻ ({classes.length})
            </button>
          </div>
        )}

        <div className="pcgv-search-wrap">
          <Search size={14} className="pcgv-search-icon" />
          <input
            type="text"
            className="pcgv-search-input"
            placeholder="Tìm theo tên lớp, mã lớp, môn, GV..."
            value={searchTerm}
            onChange={e => setSearchTerm(e.target.value)}
          />
        </div>

        <div className="pcgv-filter-chips">
          <button
            className={`pcgv-chip-btn ${filterStatus === 'ALL' ? 'active' : ''}`}
            onClick={() => setFilterStatus('ALL')}
          >
            Tất cả ({stats.totalClasses || 0})
          </button>
          <button
            className={`pcgv-chip-btn chip-unassigned ${filterStatus === 'UNASSIGNED' ? 'active' : ''}`}
            onClick={() => setFilterStatus('UNASSIGNED')}
          >
            Chưa phân ({stats.unassignedScheduledCount || 0})
          </button>
          <button
            className={`pcgv-chip-btn ${filterStatus === 'ASSIGNED' ? 'active' : ''}`}
            onClick={() => setFilterStatus('ASSIGNED')}
          >
            Đã phân ({stats.assignedCount || 0})
          </button>
          <button
            className={`pcgv-chip-btn ${filterStatus === 'UNSCHEDULED' ? 'active' : ''}`}
            onClick={() => setFilterStatus('UNSCHEDULED')}
          >
            Chưa có TKB ({stats.unscheduledCount || 0})
          </button>
        </div>
      </div>

      {/* List */}
      <div className="pcgv-master-list">
        {loading && (
          <div style={{ padding: '2rem', textAlign: 'center', color: '#64748b', fontSize: '0.84rem' }}>
            Đang tải danh sách lớp học phần...
          </div>
        )}

        {!loading && viewGroupMode === 'FAMILY' && families.length === 0 && (
          <div style={{ padding: '2.5rem 1rem', textAlign: 'center', color: '#94a3b8' }}>
            <Layers size={36} style={{ margin: '0 auto 0.5rem auto' }} />
            <p style={{ margin: 0, fontSize: '0.84rem' }}>Không có cụm lớp học phần nào phù hợp</p>
          </div>
        )}

        {!loading && viewGroupMode === 'FAMILY' && families.map(fam => {
          const isSelected = selectedFamily?.familyKey === fam.familyKey;
          const uniqueTypes = Array.from(new Set(fam.classes.map(c => c.LoaiHoc || 'LT')));

          return (
            <div
              key={fam.familyKey}
              className={`pcgv-master-item ${isSelected ? 'active' : ''}`}
              onClick={() => onSelectFamily && onSelectFamily(fam)}
            >
              <div className="pcgv-item-header">
                <span className="pcgv-item-title">
                  {fam.familyTitle || fam.classes[0]?.TenLopHocPhan || fam.TenMonHoc || fam.familyKey}
                </span>
                <div style={{ display: 'flex', alignItems: 'center', gap: '3px', flexShrink: 0 }}>
                  {uniqueTypes.map(tp => (
                    <span key={tp} className={`pcgv-item-tag tag-${tp.toLowerCase()}`}>
                      {tp}
                    </span>
                  ))}
                </div>
              </div>

              <div style={{ fontSize: '0.74rem', color: '#4f46e5', fontWeight: 700, fontFamily: 'monospace', marginBottom: '0.25rem', display: 'flex', alignItems: 'center', gap: '4px' }}>
                <Layers size={11} />
                <span>{fam.familyKey}</span>
                <span style={{ color: '#64748b', fontFamily: 'inherit', fontWeight: 600 }}>• {fam.classes.length} lớp</span>
              </div>

              <div className="pcgv-item-schedules">
                {fam.classes.map(sub => (
                  <div key={sub.MaLopHocPhan} style={{ display: 'flex', flexDirection: 'column', gap: '3px' }}>
                    {sub.schedules && sub.schedules.length > 0 ? (
                      sub.schedules.map((sc, sIdx) => {
                        const dateRangeStr = formatScheduleDateRange(sc.NgayBatDau || sub.NgayBatDau, sc.NgayKetThuc || sub.NgayKetThuc);
                        return (
                          <div key={sIdx} className="pcgv-item-sched-row" style={{ flexWrap: 'wrap', gap: '4px' }}>
                            <span style={{ fontWeight: 700, color: '#334155', fontSize: '0.7rem' }}>[{sub.LoaiHoc || 'LT'}]</span>
                            <span><strong>{thuLabels[sc.ThuTrongTuan] || `T${sc.ThuTrongTuan}`}</strong> • {sc.TenTiet}</span>
                            {dateRangeStr && (
                              <span style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '3px',
                                padding: '1px 5px',
                                background: '#f0fdfa',
                                border: '1px solid #ccfbf1',
                                borderRadius: '4px',
                                color: '#0f766e',
                                fontSize: '0.68rem',
                                fontWeight: 600
                              }}>
                                <Calendar size={10} color="#0d9488" />
                                <span>{dateRangeStr}</span>
                              </span>
                            )}
                            <span style={{ marginLeft: 'auto', color: '#0284c7', display: 'flex', alignItems: 'center', gap: '2px' }}>
                              <Building size={11} />
                              P.{sc.TenPhong}
                            </span>
                          </div>
                        );
                      })
                    ) : (
                      <div className="pcgv-item-sched-row" style={{ flexWrap: 'wrap', gap: '4px' }}>
                        <span style={{ fontWeight: 700, color: '#334155', fontSize: '0.7rem' }}>[{sub.LoaiHoc || 'LT'}]</span>
                        {sub.LoaiHoc === 'TH' ? (
                          <span style={{ color: '#0f766e', fontStyle: 'italic' }}>GV tự ĐK (5 buổi)</span>
                        ) : (
                          <span style={{ color: '#94a3b8', fontStyle: 'italic' }}>Chưa xếp TKB</span>
                        )}
                      </div>
                    )}
                  </div>
                ))}
              </div>

              <div className="pcgv-item-footer">
                <span style={{ color: '#64748b', fontSize: '0.75rem' }}>
                  {fam.SoTinChi ? `${fam.SoTinChi} TC` : ''} • {fam.maxStudents} SV
                </span>

                {fam.isAllLocked ? (
                  <span className="pcgv-status-pill" style={{ background: '#f5f3ff', color: '#6d28d9', border: '1px solid #ddd6fe' }}>
                    <CheckCircle2 size={12} />
                    {fam.commonLecturerName || 'Đã khóa'}
                  </span>
                ) : fam.isAllAssigned && !fam.isMixedLecturers ? (
                  <span className="pcgv-status-pill status-assigned">
                    <CheckCircle2 size={12} />
                    {fam.commonLecturerName}
                  </span>
                ) : (fam.isPartiallyAssigned || fam.isMixedLecturers) ? (
                  <span className="pcgv-status-pill status-unassigned" title={fam.assignedLecturerNames.join(', ')}>
                    <AlertTriangle size={12} />
                    {fam.isMixedLecturers ? `${fam.assignedLecturerNames.length} GV` : 'Phân một phần'}
                  </span>
                ) : fam.hasAnyAssignable ? (
                  <span className="pcgv-status-pill status-unassigned">
                    <AlertTriangle size={12} />
                    Chưa phân công
                  </span>
                ) : (
                  <span className="pcgv-status-pill status-noschedule">
                    Chờ xếp TKB
                  </span>
                )}
              </div>
            </div>
          );
        })}

        {!loading && viewGroupMode === 'CLASS' && classes.length === 0 && (
          <div style={{ padding: '2.5rem 1rem', textAlign: 'center', color: '#94a3b8' }}>
            <Layers size={36} style={{ margin: '0 auto 0.5rem auto' }} />
            <p style={{ margin: 0, fontSize: '0.84rem' }}>Không có lớp học phần nào phù hợp</p>
          </div>
        )}

        {!loading && viewGroupMode === 'CLASS' && classes.map(item => {
          const isSelected = selectedClass?.MaLopHocPhan === item.MaLopHocPhan;
          const loaiTagClass = `tag-${(item.LoaiHoc || 'LT').toLowerCase()}`;

          return (
            <div
              key={item.MaLopHocPhan}
              className={`pcgv-master-item ${isSelected ? 'active' : ''}`}
              onClick={() => onSelectClass(item)}
            >
              <div className="pcgv-item-header">
                <span className="pcgv-item-title">
                  {item.TenLopHocPhan || item.TenMonHoc}
                </span>
                <span className={`pcgv-item-tag ${loaiTagClass}`}>
                  {item.LoaiHoc || 'LT'}
                </span>
              </div>

              {/* Schedules Info */}
              {item.schedules && item.schedules.length > 0 ? (
                <div className="pcgv-item-schedules">
                  {item.schedules.map((sc, idx) => {
                    const dateRangeStr = formatScheduleDateRange(sc.NgayBatDau || item.NgayBatDau, sc.NgayKetThuc || item.NgayKetThuc);
                    return (
                      <div key={idx} className="pcgv-item-sched-row" style={{ flexWrap: 'wrap', gap: '4px' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                          <Clock size={12} color="#4f46e5" />
                          <span><strong>{thuLabels[sc.ThuTrongTuan] || `T${sc.ThuTrongTuan}`}</strong> • {sc.TenTiet} ({sc.GioBatDau?.slice(0, 5)}-{sc.GioKetThuc?.slice(0, 5)})</span>
                        </div>
                        {dateRangeStr && (
                          <span style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '3px',
                            padding: '1px 5px',
                            background: '#f0fdfa',
                            border: '1px solid #ccfbf1',
                            borderRadius: '4px',
                            color: '#0f766e',
                            fontSize: '0.68rem',
                            fontWeight: 600
                          }}>
                            <Calendar size={10} color="#0d9488" />
                            <span>{dateRangeStr}</span>
                          </span>
                        )}
                        <span style={{ marginLeft: 'auto', color: '#0284c7', display: 'flex', alignItems: 'center', gap: '2px' }}>
                          <Building size={11} />
                          P.{sc.TenPhong}
                        </span>
                      </div>
                    );
                  })}
                </div>
              ) : item.LoaiHoc === 'TH' ? (
                <div style={{ fontSize: '0.71875rem', color: '#0f766e', fontStyle: 'italic', display: 'flex', alignItems: 'center', gap: '0.3rem' }}>
                  <Calendar size={12} />
                  Thực hành • GV tự đăng ký sau khóa
                </div>
              ) : (
                <div style={{ fontSize: '0.71875rem', color: '#94a3b8', fontStyle: 'italic', display: 'flex', alignItems: 'center', gap: '0.3rem' }}>
                  <AlertCircle size={12} />
                  Chưa xếp lịch thời khóa biểu
                </div>
              )}

              {/* Status Footer */}
              <div className="pcgv-item-footer">
                <span style={{ color: '#64748b', fontSize: '0.75rem' }}>
                  {item.SoTinChi ? `${item.SoTinChi} TC` : ''} • {item.SiSoDangKy || item.SiSoDuKien || 0} SV
                </span>

                {item.isAssigned ? (
                  <span className="pcgv-status-pill status-assigned">
                    <CheckCircle2 size={12} />
                    {item.TenGiangVien}
                  </span>
                ) : (item.hasSchedule || item.LoaiHoc === 'TH') ? (
                  <span className="pcgv-status-pill status-unassigned">
                    <AlertTriangle size={12} />
                    Chưa phân công
                  </span>
                ) : (
                  <span className="pcgv-status-pill status-noschedule">
                    Chờ xếp TKB
                  </span>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
