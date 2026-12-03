const db = require('../../config/db');

class GiangVienService {

  /**
   * 1. Lấy danh sách Giảng viên
   * Hỗ trợ lọc: maBoMon, trangThai, search (HoTen / Email / MaGiangVien)
   * LEFT JOIN BoMon → TenBoMon; LEFT JOIN Users → biết có tài khoản không
   */
  static getAll = async ({ maKhoa = '', maBoMon = '', trangThai = '', search = '' } = {}) => {
    let sql = `
      SELECT
        gv.MaGiangVien,
        gv.HoTen,
        gv.Email,
        gv.SoDienThoai,
        gv.MaBoMon,
        gv.TrangThai,
        gv.UserId,
        u.Username,
        u.FullName AS UserFullName,
        u.Role AS UserRole,
        r.RoleName,
        bm.TenBoMon,
        bm.MaKhoa,
        k.TenKhoa,
        CASE WHEN gv.UserId IS NOT NULL THEN 1 ELSE 0 END AS DaLienKetTaiKhoan
      FROM GiangVien gv
      LEFT JOIN BoMon bm ON gv.MaBoMon = bm.MaBoMon
      LEFT JOIN Khoa k   ON bm.MaKhoa   = k.MaKhoa
      LEFT JOIN Users u  ON gv.UserId   = u.UserId
      LEFT JOIN Roles r  ON u.Role     = r.RoleId
    `;

    const params = [];
    const conditions = [];

    // Lọc theo MaKhoa:
    if (maKhoa === '__NULL__') {
      conditions.push('bm.MaKhoa IS NULL');
    } else if (maKhoa && maKhoa.trim() !== '') {
      conditions.push('bm.MaKhoa = ?');
      params.push(maKhoa.trim());
    }

    // Lọc theo MaBoMon:
    //   - '' hoặc undefined → tất cả
    //   - '__NULL__'        → chỉ lấy GV chưa phân bộ môn (MaBoMon IS NULL)
    //   - giá trị thực     → lọc theo bộ môn đó
    if (maBoMon === '__NULL__') {
      conditions.push('gv.MaBoMon IS NULL');
    } else if (maBoMon && maBoMon.trim() !== '') {
      conditions.push('gv.MaBoMon = ?');
      params.push(maBoMon.trim());
    }

    if (trangThai && trangThai.trim() !== '') {
      conditions.push('gv.TrangThai = ?');
      params.push(trangThai.trim());
    }

    if (search && search.trim() !== '') {
      conditions.push('(gv.HoTen LIKE ? OR gv.Email LIKE ? OR gv.MaGiangVien LIKE ? OR u.Username LIKE ?)');
      const keyword = `%${search.trim()}%`;
      params.push(keyword, keyword, keyword, keyword);
    }

    if (conditions.length > 0) {
      sql += ' WHERE ' + conditions.join(' AND ');
    }

    sql += ' ORDER BY bm.MaKhoa ASC, gv.MaBoMon ASC, gv.HoTen ASC';

    const [rows] = await db.query(sql, params);
    return rows;
  };

  /**
   * Lấy thông tin cơ bản 1 Giảng viên theo MaGiangVien
   */
  static getById = async (maGiangVien) => {
    const [rows] = await db.query(`
      SELECT
        gv.MaGiangVien,
        gv.HoTen,
        gv.Email,
        gv.SoDienThoai,
        gv.MaBoMon,
        gv.TrangThai,
        gv.UserId,
        u.Username,
        u.FullName AS UserFullName,
        u.Email AS UserEmail,
        u.Role AS UserRole,
        r.RoleName,
        bm.TenBoMon,
        bm.MaKhoa,
        k.TenKhoa,
        CASE WHEN gv.UserId IS NOT NULL THEN 1 ELSE 0 END AS DaLienKetTaiKhoan
      FROM GiangVien gv
      LEFT JOIN BoMon bm ON gv.MaBoMon = bm.MaBoMon
      LEFT JOIN Khoa k   ON bm.MaKhoa   = k.MaKhoa
      LEFT JOIN Users u  ON gv.UserId   = u.UserId
      LEFT JOIN Roles r  ON u.Role     = r.RoleId
      WHERE gv.MaGiangVien = ?
      LIMIT 1
    `, [maGiangVien]);
    return rows[0] || null;
  };

  /**
   * 2. Thêm mới Giảng viên
   */
  static create = async ({ maGiangVien, hoTen, email, soDienThoai, maBoMon }) => {
    // Chuẩn hóa
    const normalizedMa = maGiangVien.trim().toUpperCase();

    // Validation 3: trùng mã
    const [existing] = await db.query(
      `SELECT MaGiangVien FROM GiangVien WHERE MaGiangVien = ? LIMIT 1`,
      [normalizedMa]
    );
    if (existing.length > 0) {
      throw new Error(`Mã giảng viên '${normalizedMa}' đã tồn tại.`);
    }

    // Validation 5: email định dạng (nếu có nhập)
    if (email && email.trim() !== '') {
      const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
      if (!emailRegex.test(email.trim())) {
        throw new Error('Địa chỉ email không đúng định dạng.');
      }
    }

    // Validation 5: SĐT định dạng (nếu có nhập)
    if (soDienThoai && soDienThoai.trim() !== '') {
      const sdtRegex = /^(0|\+84)[0-9]{8,10}$/;
      if (!sdtRegex.test(soDienThoai.trim())) {
        throw new Error('Số điện thoại không đúng định dạng (VD: 0912345678).');
      }
    }

    // Validation 4: MaBoMon tồn tại (nếu có chọn) và không phải Bộ môn đóng vai trò Khoa
    const boMonValue = maBoMon && maBoMon.trim() !== '' ? maBoMon.trim() : null;
    if (boMonValue) {
      const [bmRows] = await db.query(
        `SELECT MaBoMon, TenBoMon, LaBoMonKhoa FROM BoMon WHERE MaBoMon = ? LIMIT 1`,
        [boMonValue]
      );
      if (bmRows.length === 0) {
        throw new Error(`Không tìm thấy bộ môn có mã '${boMonValue}'.`);
      }
      if (bmRows[0].LaBoMonKhoa) {
        throw new Error(`Không thể gán giảng viên vào '${bmRows[0].TenBoMon}' (${boMonValue}) vì đây là Bộ môn đóng vai trò Khoa.`);
      }
    }

    await db.query(
      `INSERT INTO GiangVien (MaGiangVien, HoTen, Email, SoDienThoai, MaBoMon, TrangThai, UserId)
       VALUES (?, ?, ?, ?, ?, 'Active', NULL)`,
      [
        normalizedMa,
        hoTen.trim(),
        email && email.trim() !== '' ? email.trim() : null,
        soDienThoai && soDienThoai.trim() !== '' ? soDienThoai.trim() : null,
        boMonValue
      ]
    );

    return await this.getById(normalizedMa);
  };

  /**
   * 3. Cập nhật thông tin Giảng viên (kèm liên kết tài khoản nếu có)
   * Trả thêm cờ warnLanhDao nếu đổi MaBoMon mà GV đang là TruongBoMon/TruongKhoa
   */
  static update = async (maGiangVien, { hoTen, email, soDienThoai, maBoMon, userId }) => {
    const existing = await this.getById(maGiangVien);
    if (!existing) {
      throw new Error(`Không tìm thấy giảng viên có mã '${maGiangVien}'.`);
    }

    // Validation email (nếu có nhập)
    if (email && email.trim() !== '') {
      const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
      if (!emailRegex.test(email.trim())) {
        throw new Error('Địa chỉ email không đúng định dạng.');
      }
    }

    // Validation SĐT (nếu có nhập)
    if (soDienThoai && soDienThoai.trim() !== '') {
      const sdtRegex = /^(0|\+84)[0-9]{8,10}$/;
      if (!sdtRegex.test(soDienThoai.trim())) {
        throw new Error('Số điện thoại không đúng định dạng (VD: 0912345678).');
      }
    }

    // Validation MaBoMon (nếu có chọn)
    const newBoMon = maBoMon !== undefined
      ? (maBoMon && maBoMon.trim() !== '' ? maBoMon.trim() : null)
      : existing.MaBoMon;

    if (newBoMon) {
      const [bmRows] = await db.query(
        `SELECT MaBoMon, TenBoMon, LaBoMonKhoa FROM BoMon WHERE MaBoMon = ? LIMIT 1`,
        [newBoMon]
      );
      if (bmRows.length === 0) {
        throw new Error(`Không tìm thấy bộ môn có mã '${newBoMon}'.`);
      }
      if (bmRows[0].LaBoMonKhoa) {
        throw new Error(`Không thể chuyển giảng viên sang '${bmRows[0].TenBoMon}' (${newBoMon}) vì đây là Bộ môn đóng vai trò Khoa.`);
      }
    }

    // Xử lý UserId liên kết tài khoản
    let newUserId = existing.UserId;
    if (userId !== undefined) {
      if (!userId || userId === '' || userId === '__UNLINK__') {
        newUserId = null;
      } else {
        const targetUserId = userId.trim();
        const [userRows] = await db.query(
          `SELECT UserId, Username, FullName FROM Users WHERE UserId = ? LIMIT 1`,
          [targetUserId]
        );
        if (userRows.length === 0) {
          throw new Error(`Không tìm thấy tài khoản người dùng '${targetUserId}'.`);
        }

        // Kiểm tra xem tài khoản này đã liên kết với giảng viên khác chưa
        const [otherGv] = await db.query(
          `SELECT MaGiangVien, HoTen FROM GiangVien WHERE UserId = ? AND MaGiangVien != ? LIMIT 1`,
          [targetUserId, maGiangVien]
        );
        if (otherGv.length > 0) {
          throw new Error(`Tài khoản '${userRows[0].Username}' đã được liên kết với giảng viên khác (${otherGv[0].HoTen} - ${otherGv[0].MaGiangVien}).`);
        }

        newUserId = targetUserId;
      }
    }

    await db.query(
      `UPDATE GiangVien SET HoTen=?, Email=?, SoDienThoai=?, MaBoMon=?, UserId=? WHERE MaGiangVien=?`,
      [
        hoTen.trim(),
        email && email.trim() !== '' ? email.trim() : null,
        soDienThoai && soDienThoai.trim() !== '' ? soDienThoai.trim() : null,
        newBoMon,
        newUserId,
        maGiangVien
      ]
    );

    const updated = await this.getById(maGiangVien);

    // Cảnh báo nếu đổi MaBoMon mà GV đang là lãnh đạo
    let warnLanhDao = false;
    if (newBoMon !== existing.MaBoMon) {
      const [[bmCheck]] = await db.query(
        `SELECT COUNT(*) AS cnt FROM BoMon WHERE MaTruongBoMon = ? LIMIT 1`,
        [maGiangVien]
      );
      const [[khoaCheck]] = await db.query(
        `SELECT COUNT(*) AS cnt FROM Khoa WHERE MaTruongKhoa = ? LIMIT 1`,
        [maGiangVien]
      );
      warnLanhDao = bmCheck.cnt > 0 || khoaCheck.cnt > 0;
    }

    return { ...updated, warnLanhDao };
  };

  /**
   * Lấy danh sách tài khoản người dùng khả dụng để liên kết
   * (chưa liên kết với giảng viên nào, HOẶC đang liên kết với chính giảng viên này)
   */
  static getAvailableAccounts = async ({ maGiangVien = '' } = {}) => {
    const [rows] = await db.query(`
      SELECT 
        u.UserId,
        u.Username,
        u.FullName,
        u.Email,
        u.Role,
        r.RoleName,
        u.IsActive,
        CASE WHEN gv.MaGiangVien = ? THEN 1 ELSE 0 END AS IsCurrent
      FROM Users u
      LEFT JOIN Roles r ON u.Role = r.RoleId
      LEFT JOIN GiangVien gv ON u.UserId = gv.UserId
      WHERE u.IsActive = 1
        AND (gv.MaGiangVien IS NULL OR gv.MaGiangVien = ?)
      ORDER BY IsCurrent DESC, u.Role ASC, u.Username ASC
    `, [maGiangVien, maGiangVien]);
    return rows;
  };

  /**
   * Liên kết hoặc hủy liên kết tài khoản cho Giảng viên
   */
  static linkAccount = async (maGiangVien, { userId }) => {
    const existing = await this.getById(maGiangVien);
    if (!existing) {
      throw new Error(`Không tìm thấy giảng viên có mã '${maGiangVien}'.`);
    }

    let newUserId = null;
    if (userId && userId !== '__UNLINK__') {
      const targetUserId = userId.trim();
      const [userRows] = await db.query(
        `SELECT UserId, Username, FullName FROM Users WHERE UserId = ? LIMIT 1`,
        [targetUserId]
      );
      if (userRows.length === 0) {
        throw new Error(`Không tìm thấy tài khoản người dùng '${targetUserId}'.`);
      }

      const [otherGv] = await db.query(
        `SELECT MaGiangVien, HoTen FROM GiangVien WHERE UserId = ? AND MaGiangVien != ? LIMIT 1`,
        [targetUserId, maGiangVien]
      );
      if (otherGv.length > 0) {
        throw new Error(`Tài khoản '${userRows[0].Username}' đã được liên kết với giảng viên khác (${otherGv[0].HoTen} - ${otherGv[0].MaGiangVien}).`);
      }

      newUserId = targetUserId;
    }

    await db.query(`UPDATE GiangVien SET UserId = ? WHERE MaGiangVien = ?`, [newUserId, maGiangVien]);
    return await this.getById(maGiangVien);
  };

  /**
   * Tạo tài khoản người dùng mới và liên kết ngay với Giảng viên
   */
  static createAndLinkAccount = async (maGiangVien, { username, password, fullName, email }) => {
    const existing = await this.getById(maGiangVien);
    if (!existing) {
      throw new Error(`Không tìm thấy giảng viên có mã '${maGiangVien}'.`);
    }

    const UserService = require('./user.service');
    const createdUser = await UserService.createUser({
      username: username.trim(),
      password: password || '123456',
      fullName: fullName || existing.HoTen,
      email: email || existing.Email,
      role: 'GIANGVIEN',
      maGiangVien
    });

    return await this.getById(maGiangVien);
  };

  /**
   * 4. Đổi trạng thái Active ↔ Inactive
   */
  static toggleTrangThai = async (maGiangVien) => {
    const existing = await this.getById(maGiangVien);
    if (!existing) {
      throw new Error(`Không tìm thấy giảng viên có mã '${maGiangVien}'.`);
    }

    const newTrangThai = existing.TrangThai === 'Active' ? 'Inactive' : 'Active';

    // Cảnh báo khi chuyển sang Inactive: kiểm tra lớp học phần & buổi học sắp tới
    let warnHoatDong = null;
    if (newTrangThai === 'Inactive') {
      const [[lhpCheck]] = await db.query(
        `SELECT COUNT(*) AS cnt FROM LopHocPhan
         WHERE MaGiangVien = ? AND TrangThaiPhanCong NOT IN ('Completed', 'Cancelled')`,
        [maGiangVien]
      );
      const [[buoiCheck]] = await db.query(
        `SELECT COUNT(*) AS cnt FROM BuoiHoc
         WHERE MaGiangVien = ? AND NgayHoc >= CURDATE()`,
        [maGiangVien]
      );
      if (lhpCheck.cnt > 0 || buoiCheck.cnt > 0) {
        warnHoatDong = `Giảng viên đang có ${lhpCheck.cnt} lớp học phần chưa hoàn tất` +
          (buoiCheck.cnt > 0 ? ` và ${buoiCheck.cnt} buổi học sắp diễn ra` : '') +
          '. Xác nhận vẫn muốn ngừng công tác?';
      }
    }

    await db.query(
      `UPDATE GiangVien SET TrangThai = ? WHERE MaGiangVien = ?`,
      [newTrangThai, maGiangVien]
    );

    return { MaGiangVien: maGiangVien, TrangThai: newTrangThai, warnHoatDong };
  };

  /**
   * 5. Xem chi tiết Giảng viên (kèm các hoạt động liên quan)
   */
  static getChiTiet = async (maGiangVien) => {
    const giangVien = await this.getById(maGiangVien);
    if (!giangVien) {
      throw new Error(`Không tìm thấy giảng viên có mã '${maGiangVien}'.`);
    }

    const [
      [lopHocPhanList],
      [yeuCauNghiList],
      [dayThayList],
      [dayBuList],
      [monHocList]
    ] = await Promise.all([
      // Lớp học phần đang phụ trách
      db.query(`
        SELECT
          lhp.MaLopHocPhan,
          lhp.TenLopHocPhan,
          mh.TenMonHoc,
          hk.TenHocKy,
          lhp.LoaiHoc,
          lhp.TrangThaiPhanCong,
          lhp.NgayBatDau,
          lhp.NgayKetThuc
        FROM LopHocPhan lhp
        LEFT JOIN MonHoc mh ON lhp.MaMonHoc = mh.MaMonHoc
        LEFT JOIN HocKy  hk ON lhp.MaHocKy  = hk.MaHocKy
        WHERE lhp.MaGiangVien = ?
        ORDER BY lhp.NgayBatDau DESC
      `, [maGiangVien]),

      // Lịch sử yêu cầu nghỉ
      db.query(`
        SELECT
          ycn.MaYeuCauNghi,
          ycn.LoaiYeuCau,
          ycn.LyDo,
          ycn.ThoiGianGui,
          ycn.TrangThai,
          bh.NgayHoc
        FROM YeuCauNghi ycn
        LEFT JOIN BuoiHoc bh ON ycn.MaBuoiHoc = bh.MaBuoiHoc
        WHERE ycn.MaGiangVien = ?
        ORDER BY ycn.ThoiGianGui DESC
        LIMIT 50
      `, [maGiangVien]),

      // Lịch sử dạy thay
      db.query(`
        SELECT
          pcdt.MaPhanCongDayThay,
          pcdt.ThoiGianPhanCong,
          pcdt.TrangThai,
          bh.NgayHoc,
          bh.MaLopHocPhan
        FROM PhanCongDayThay pcdt
        LEFT JOIN BuoiHoc bh ON pcdt.MaBuoiHoc = bh.MaBuoiHoc
        WHERE pcdt.MaGiangVienDayThay = ?
        ORDER BY pcdt.ThoiGianPhanCong DESC
        LIMIT 50
      `, [maGiangVien]),

      // Lịch sử đăng ký dạy bù
      db.query(`
        SELECT
          dkdb.MaDangKyDayBu,
          dkdb.ThoiGianDangKy,
          dkdb.NgayDeXuat,
          dkdb.TrangThai,
          dkdb.MaLopHocPhan
        FROM DangKyDayBu dkdb
        WHERE dkdb.MaGiangVien = ?
        ORDER BY dkdb.ThoiGianDangKy DESC
        LIMIT 50
      `, [maGiangVien]),

      // Môn học có thể giảng dạy
      db.query(`
        SELECT
          gvmh.MaMonHoc,
          mh.TenMonHoc,
          mh.SoTinChi,
          mh.LoaiMonHoc,
          mh.MaBoMon,
          bm.TenBoMon,
          bm.MaKhoa,
          k.TenKhoa,
          gvmh.NgayTao
        FROM GiangVien_MonHoc gvmh
        JOIN MonHoc mh ON gvmh.MaMonHoc = mh.MaMonHoc
        LEFT JOIN BoMon bm ON mh.MaBoMon = bm.MaBoMon
        LEFT JOIN Khoa k ON bm.MaKhoa = k.MaKhoa
        WHERE gvmh.MaGiangVien = ?
        ORDER BY bm.MaKhoa ASC, mh.MaBoMon ASC, mh.TenMonHoc ASC
      `, [maGiangVien])
    ]);

    return { giangVien, lopHocPhanList, yeuCauNghiList, dayThayList, dayBuList, monHocList };
  };

  /**
   * 6. Xóa Giảng viên — kiểm tra tuần tự 7 bảng ràng buộc
   */
  static delete = async (maGiangVien) => {
    const existing = await this.getById(maGiangVien);
    if (!existing) {
      throw new Error(`Không tìm thấy giảng viên có mã '${maGiangVien}'.`);
    }

    // 1. Khoa.MaTruongKhoa
    const [[khoaCheck]] = await db.query(
      `SELECT COUNT(*) AS cnt FROM Khoa WHERE MaTruongKhoa = ?`,
      [maGiangVien]
    );
    if (khoaCheck.cnt > 0) {
      throw new Error(
        `Không thể xóa: Giảng viên đang là Trưởng khoa của ${khoaCheck.cnt} khoa. ` +
        `Vui lòng gỡ phân công Trưởng khoa trước.`
      );
    }

    // 2. BoMon.MaTruongBoMon
    const [[bmCheck]] = await db.query(
      `SELECT COUNT(*) AS cnt FROM BoMon WHERE MaTruongBoMon = ?`,
      [maGiangVien]
    );
    if (bmCheck.cnt > 0) {
      throw new Error(
        `Không thể xóa: Giảng viên đang là Trưởng bộ môn của ${bmCheck.cnt} bộ môn. ` +
        `Vui lòng gỡ phân công Trưởng bộ môn trước.`
      );
    }

    // 3. LopHocPhan.MaGiangVien
    const [[lhpCheck]] = await db.query(
      `SELECT COUNT(*) AS cnt FROM LopHocPhan WHERE MaGiangVien = ?`,
      [maGiangVien]
    );
    if (lhpCheck.cnt > 0) {
      throw new Error(
        `Không thể xóa: Giảng viên đang phụ trách ${lhpCheck.cnt} lớp học phần. ` +
        `Vui lòng gỡ phân công lớp học phần trước.`
      );
    }

    // 4. BuoiHoc.MaGiangVien
    const [[bhCheck]] = await db.query(
      `SELECT COUNT(*) AS cnt FROM BuoiHoc WHERE MaGiangVien = ?`,
      [maGiangVien]
    );
    if (bhCheck.cnt > 0) {
      throw new Error(
        `Không thể xóa: Giảng viên có ${bhCheck.cnt} buổi học trong lịch sử. ` +
        `Dữ liệu lịch sử không thể xóa. Hãy dùng chức năng "Ngừng công tác" thay thế.`
      );
    }

    // 5. YeuCauNghi.MaGiangVien hoặc MaGiangVienDuyet
    const [[ycnCheck]] = await db.query(
      `SELECT COUNT(*) AS cnt FROM YeuCauNghi
       WHERE MaGiangVien = ? OR MaGiangVienDuyet = ?`,
      [maGiangVien, maGiangVien]
    );
    if (ycnCheck.cnt > 0) {
      throw new Error(
        `Không thể xóa: Giảng viên liên quan đến ${ycnCheck.cnt} yêu cầu nghỉ trong lịch sử.`
      );
    }

    // 6. PhanCongDayThay.MaGiangVienDayThay
    const [[pcdtCheck]] = await db.query(
      `SELECT COUNT(*) AS cnt FROM PhanCongDayThay WHERE MaGiangVienDayThay = ?`,
      [maGiangVien]
    );
    if (pcdtCheck.cnt > 0) {
      throw new Error(
        `Không thể xóa: Giảng viên có ${pcdtCheck.cnt} bản ghi phân công dạy thay trong lịch sử.`
      );
    }

    // 7. DangKyDayBu.MaGiangVien
    const [[dkdbCheck]] = await db.query(
      `SELECT COUNT(*) AS cnt FROM DangKyDayBu WHERE MaGiangVien = ?`,
      [maGiangVien]
    );
    if (dkdbCheck.cnt > 0) {
      throw new Error(
        `Không thể xóa: Giảng viên có ${dkdbCheck.cnt} bản ghi đăng ký dạy bù trong lịch sử.`
      );
    }

    await db.query(`DELETE FROM GiangVien WHERE MaGiangVien = ?`, [maGiangVien]);
    return { success: true, maGiangVien };
  };

  /**
   * 7. Lấy danh sách môn học giảng viên có thể dạy
   */
  static getMonHocList = async (maGiangVien) => {
    const [rows] = await db.query(`
      SELECT
        gvmh.MaMonHoc,
        mh.TenMonHoc,
        mh.SoTinChi,
        mh.LoaiMonHoc,
        mh.MaBoMon,
        bm.TenBoMon,
        bm.MaKhoa,
        k.TenKhoa,
        gvmh.NgayTao
      FROM GiangVien_MonHoc gvmh
      JOIN MonHoc mh ON gvmh.MaMonHoc = mh.MaMonHoc
      LEFT JOIN BoMon bm ON mh.MaBoMon = bm.MaBoMon
      LEFT JOIN Khoa k ON bm.MaKhoa = k.MaKhoa
      WHERE gvmh.MaGiangVien = ?
      ORDER BY bm.MaKhoa ASC, mh.MaBoMon ASC, mh.TenMonHoc ASC
    `, [maGiangVien]);
    return rows;
  };

  /**
   * 8. Cập nhật/Đồng bộ danh sách môn học giảng viên có thể dạy (Sync checkbox list)
   */
  static updateMonHocList = async (maGiangVien, maMonHocList = []) => {
    const existing = await this.getById(maGiangVien);
    if (!existing) {
      throw new Error(`Không tìm thấy giảng viên có mã '${maGiangVien}'.`);
    }

    const conn = await db.getConnection();
    try {
      await conn.beginTransaction();

      // Xóa tất cả các môn đã gán trước đó
      await conn.query(`DELETE FROM GiangVien_MonHoc WHERE MaGiangVien = ?`, [maGiangVien]);

      // Thêm các môn mới được tick
      const cleanList = Array.isArray(maMonHocList)
        ? [...new Set(maMonHocList.map(m => String(m).trim()).filter(Boolean))]
        : [];

      if (cleanList.length > 0) {
        const values = cleanList.map(maMonHoc => [maGiangVien, maMonHoc]);
        await conn.query(
          `INSERT INTO GiangVien_MonHoc (MaGiangVien, MaMonHoc) VALUES ?`,
          [values]
        );
      }

      await conn.commit();
      return await this.getMonHocList(maGiangVien);
    } catch (err) {
      await conn.rollback();
      throw err;
    } finally {
      conn.release();
    }
  };
}

module.exports = GiangVienService;
