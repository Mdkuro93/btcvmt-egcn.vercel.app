// Quy tắc kiểm soát dữ liệu khi nạp Excel.
// ĐỎ  = chặn cả file (không ghi dòng nào) · VÀNG = cảnh báo, vẫn cho nạp · XANH = đủ điều kiện.

export const IMPORT_FIELD_LABELS: Record<string, string> = {
  customerName: 'Khách hàng', contractSignerType: 'Đối tượng ký HĐCN', phoneNumber: 'Số điện thoại',
  loanStatus: 'Vay ngân hàng', propertyType: 'Loại tài sản', commitmentDate: 'Hạn GCN cam kết',
  bankCommitmentDeadline: 'Hạn cam kết vay', receivedDate: 'Ngày nhận hồ sơ', contractSigningDate: 'Ngày ký HĐCN', gcnDossierCollectedDate: 'Ngày thu hồ sơ cấp GCN',
  handoverApartmentDate: 'Ngày bàn giao căn hộ', isSelfService: 'Tự làm sổ', accountingHandoverDate: 'Ngày bàn giao sang KT',
  submissionLocation: 'Nơi nộp', vpdkCode: 'Mã VPĐK', submissionDate: 'Ngày nộp VPĐK',
  taxVpdkSubmissionDate: 'Ngày nộp hồ sơ NVTC vào VPĐK', taxNotificationDate: 'Ngày TB Thuế',
  taxNotificationReceivedDate: 'Ngày nhận TB Thuế', taxNoticeProvisionDate: 'Ngày cấp TB Thuế',
  taxReceiptDate: 'Ngày đóng thuế', gcnSignedDate: 'Ngày trình ký GCN', gcnReceivedDate: 'Ngày nhận GCN',
  ktHandoverToPtdaDate: 'Ngày KT bàn giao PTDA', ptdaHandoverDate: 'Ngày PTDA bàn giao PTT',
  customerHandoverDate: 'Ngày bàn giao GCN cho khách', gcnNumber: 'Số GCNQSDĐ',
  issueType: 'Phân loại sai sót', issueSeverity: 'Mức độ sai sót', issueNotes: 'Ghi chú sai sót',
};

// Các cột Excel được so sánh khi cập nhật hồ sơ có sẵn.
export const IMPORT_TRACKED_FIELDS = Object.keys(IMPORT_FIELD_LABELS);

// Các cột là ngày mốc tiến độ (thay đổi chúng = thay đổi tiến độ).
export const IMPORT_MILESTONE_FIELDS = [
  'receivedDate', 'contractSigningDate', 'accountingHandoverDate', 'ktHandoverToPtdaDate', 'submissionDate',
  'taxVpdkSubmissionDate', 'taxNotificationDate', 'taxNotificationReceivedDate', 'taxNoticeProvisionDate',
  'taxReceiptDate', 'gcnSignedDate', 'gcnReceivedDate', 'ptdaHandoverDate', 'customerHandoverDate',
];

const ISSUE_FIELDS = ['issueType', 'issueSeverity', 'issueNotes'];

// Cột mỗi bộ phận được phép sửa qua Excel (theo vai trò trong quy trình + mẫu Excel của bộ phận).
const ROLE_FIELDS: Record<string, string[]> = {
  PTT: [
    'customerName', 'contractSignerType', 'phoneNumber', 'loanStatus', 'propertyType', 'commitmentDate',
    'bankCommitmentDeadline', 'receivedDate', 'contractSigningDate', 'gcnDossierCollectedDate', 'handoverApartmentDate', 'isSelfService',
    'accountingHandoverDate', 'gcnNumber', 'gcnReceivedDate', 'customerHandoverDate',
    'taxReceiptDate', 'taxNotificationReceivedDate', ...ISSUE_FIELDS,
  ],
  KT: [
    'accountingHandoverDate', 'ktHandoverToPtdaDate', 'submissionLocation', 'vpdkCode', 'submissionDate',
    'taxVpdkSubmissionDate', 'taxNotificationDate', 'taxNotificationReceivedDate', 'taxNoticeProvisionDate',
    'taxReceiptDate', 'gcnReceivedDate', 'ptdaHandoverDate', 'gcnNumber', 'contractSigningDate', ...ISSUE_FIELDS,
  ],
  PTDA: [
    'ktHandoverToPtdaDate', 'submissionLocation', 'vpdkCode', 'submissionDate', 'taxVpdkSubmissionDate',
    'taxNotificationDate', 'taxNotificationReceivedDate', 'taxNoticeProvisionDate', 'taxReceiptDate',
    'gcnSignedDate', 'gcnReceivedDate', 'ptdaHandoverDate', 'gcnNumber', ...ISSUE_FIELDS,
  ],
};

// null = không giới hạn cột (quản trị / lãnh đạo).
export const getImportAllowedFields = (role: string): string[] | null => {
  if (['ADMIN', 'DIRECTOR', 'MANAGER', 'MANAGER_ALL'].includes(role)) return null;
  const base = role.startsWith('MANAGER_') ? role.slice('MANAGER_'.length) : role;
  return ROLE_FIELDS[base] || [];
};

export const isMissingValue = (v: any): boolean => {
  if (v === undefined || v === null) return true;
  const s = String(v).trim();
  return s === '' || s === '---' || s.toLowerCase() === 'none' || s.toLowerCase() === 'null' || s.toLowerCase() === 'undefined';
};