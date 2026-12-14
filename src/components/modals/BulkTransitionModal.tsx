import { todayYmd } from '../../utils/dateUtils';
import React from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { X, ChevronRight, Calendar, BookOpen, ArrowRight, AlertCircle, AlertTriangle } from 'lucide-react';
import { cn } from '../../lib/utils';

export interface BulkTransitionModalProps {
  isOpen: boolean;
  onClose: () => void;
  onConfirm: () => void;
  selectedCount: number;
  unitCodes: string[];
  targetStepLabel: string;
  targetStep?: string | null;
  updateField: { key: string; label: string; isRequired?: boolean } | null;
  value: string;
  onChangeValue: (v: string) => void;
  location?: 'PHUONG' | 'TP_DANANG';
  onChangeLocation?: (v: 'PHUONG' | 'TP_DANANG') => void;
  refCode?: string;
  onChangeRefCode?: (v: string) => void;
  ktHandover?: string;
  onChangeKtHandover?: (v: string) => void;
  theme: 'light' | 'dark';
  showToast: (msg: string, type?: 'success' | 'error' | 'warning' | 'info') => void;
  dateError?: string | null;
  validationSummary?: {
    errors: string[];
    warnings: string[];
    eligibleCount: number;
  } | null;
  isSelfService?: boolean;
}

export default function BulkTransitionModal({
  isOpen,
  onClose,
  onConfirm,
  selectedCount,
  unitCodes,
  targetStepLabel,
  targetStep,
  updateField,
  value,
  onChangeValue,
  location,
  onChangeLocation,
  refCode,
  onChangeRefCode,
  ktHandover,
  onChangeKtHandover,
  theme,
  showToast,
  dateError,
  validationSummary,
  isSelfService,
}: BulkTransitionModalProps) {
  if (!isOpen) return null;

  const backdropRef = React.useRef<HTMLDivElement>(null);
  const mousedownOnBackdrop = React.useRef(false);

  const isDateWarning = dateError?.startsWith('⚠️');
  const warningsList = validationSummary?.warnings || (dateError && isDateWarning ? [dateError] : []);
  const errorsList = validationSummary?.errors || (dateError && !isDateWarning ? [dateError] : []);
  const eligibleCount = validationSummary ? validationSummary.eligibleCount : (errorsList.length > 0 ? 0 : selectedCount);

  const [confirmSameBatch, setConfirmSameBatch] = React.useState(false);
  const needBatchConfirm = selectedCount > 1;

  const isConfirmDisabled = Boolean(
    (needBatchConfirm && !confirmSameBatch) ||
    (updateField?.isRequired !== false && updateField && !value) ||
    (targetStep === 'S2_KT_Ban_giao' && !ktHandover) ||
    (validationSummary ? eligibleCount === 0 : (dateError && !isDateWarning))
  );

  const isSubmittingVPDK = targetStep === 'S3_Nop_VPDK' || targetStep === 'GD3_Nop_VPDK';

  return (
    <AnimatePresence>
      <motion.div
        ref={backdropRef}
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        onMouseDown={(e) => {
          if (e.target === backdropRef.current) {
            mousedownOnBackdrop.current = true;
          } else {
            mousedownOnBackdrop.current = false;
          }
        }}
        onMouseUp={(e) => {
          if (e.target === backdropRef.current && mousedownOnBackdrop.current) {
            onClose();
          }
          mousedownOnBackdrop.current = false;
        }}
        className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-[60]"
      />
      <motion.div
        initial={{ opacity: 0, scale: 0.9, y: 20 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.9, y: 20 }}
        className={cn(
          "fixed left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-full max-w-lg z-[70] rounded-[2.5rem] shadow-2xl border p-8 max-h-[90vh] overflow-y-auto custom-scrollbar",
          theme === 'dark' ? "bg-slate-900 border-slate-800 text-white" : "bg-white border-slate-200 text-slate-900"
        )}
      >
        <div className="flex justify-between items-start mb-6">
          <div>
            <h2 className="text-xl font-black uppercase tracking-tight mb-1">Xác nhận chuyển bước</h2>
            <p className={cn("text-xs font-medium", theme === 'dark' ? "text-slate-400" : "text-slate-500")}>
              Bạn đang thực hiện thao tác hàng loạt cho {selectedCount} hồ sơ.
            </p>
          </div>
          <button onClick={onClose} className="p-2 hover:bg-slate-800 rounded-full transition-colors text-slate-400">
            <X size={20} />
          </button>
        </div>

        <div className={cn("mb-6 p-4 rounded-2xl text-xs font-mono max-h-32 overflow-y-auto", theme === 'dark' ? "bg-slate-950 border border-slate-800" : "bg-slate-50 border border-slate-200")}>
          <div className="font-bold mb-2 uppercase tracking-wider text-xs text-indigo-500">Danh sách mã căn:</div>
          <div className="flex flex-wrap gap-2 text-slate-400 font-unit text-[13px] font-bold">
            {unitCodes.join(", ")}
          </div>
        </div>

        <div className="space-y-6">
          <div className="p-5 rounded-3xl bg-indigo-500/5 border border-indigo-500/10">
            <label className="block text-xs font-bold uppercase tracking-wider text-indigo-500 mb-2">
              {isSelfService ? "Hình thức nhảy bước" : "Chuyển sang giai đoạn"}
            </label>
            <div className="flex items-center gap-3">
              <div className="p-2 bg-indigo-500 text-white rounded-lg">
                <ChevronRight size={16} />
              </div>
              <span className="font-bold text-sm uppercase">
                {isSelfService ? "Chuyển thẳng đến Chờ bàn giao" : targetStepLabel}
              </span>
            </div>
          </div>

          <div className="space-y-4">
            {updateField && (
              <div className="space-y-3">
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-500 ml-1">
                  {updateField.label} {updateField.isRequired !== false ? '(Bắt buộc)' : '(Không bắt buộc)'}
                </label>
                {/* Thêm đoạn này phía trên input date */}
                {updateField && selectedCount > 0 && updateField.isRequired === false && (
                  <p className="text-xs text-amber-600 mb-1 leading-relaxed">
                    💡 Ngày này chỉ áp dụng cho hồ sơ <strong>chưa có</strong> {updateField.label}. 
                    Hồ sơ đã có ngày sẽ được giữ nguyên.
                  </p>
                )}
                <div className="relative">
                  <div className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400">
                    <Calendar size={18} />
                  </div>
                  <input
                    type="date"
                    value={value}
                    max={(updateField?.key === 'bankCommitmentDeadline' || updateField?.key === 'commitmentDate') ? undefined : todayYmd()}
                    onChange={(e) => onChangeValue(e.target.value)}
                    className={cn(
                      "w-full pl-12 pr-4 py-4 rounded-3xl text-sm font-bold border outline-none focus:ring-2 focus:ring-indigo-500/20 transition-all",
                      theme === 'dark' ? "bg-slate-800 border-slate-700 text-white" : "bg-slate-50 border-slate-200 text-slate-900"
                    )}
                  />
                </div>
              </div>
            )}

            {needBatchConfirm && (
              <div className="p-4 rounded-3xl border bg-sky-500/10 border-sky-500/20 text-xs space-y-3 leading-relaxed">
                <div className="flex items-start gap-2.5 font-bold text-sky-600">
                  <AlertCircle size={16} className="mt-0.5 shrink-0" />
                  <span>Chỉ gom các hồ sơ bàn giao CÙNG MỘT ĐỢT để chuyển</span>
                </div>
                <p className={cn("font-medium", theme === 'dark' ? "text-slate-300" : "text-slate-600")}>
                  Thời hạn xử lý (SLA) của bước kế tiếp được tính từ lúc bạn bấm chuyển. Nếu dồn nhiều đợt rồi chuyển một lần,
                  SLA sẽ không phản ánh đúng thực tế. Hãy chuyển ngay sau mỗi đợt bàn giao.
                </p>
                <label className="flex items-start gap-2.5 cursor-pointer font-bold">
                  <input
                    type="checkbox"
                    checked={confirmSameBatch}
                    onChange={(e) => setConfirmSameBatch(e.target.checked)}
                    className="mt-0.5 h-4 w-4 accent-indigo-600"
                  />
                  <span>Tôi xác nhận {selectedCount} hồ sơ này được bàn giao trong cùng một đợt thực tế.</span>
                </label>
              </div>
            )}

            {warningsList.length > 0 && (
              <div className="p-4 rounded-3xl border bg-amber-500/10 border-amber-500/20 text-amber-500 text-xs space-y-2 leading-relaxed">
                <div className="flex items-start gap-2.5 font-bold">
                  <AlertTriangle size={16} className="mt-0.5 shrink-0" />
                  <span>
                    Cảnh báo dữ liệu lịch sử ({warningsList.length} căn) — các hồ sơ này vẫn được chuyển bước bình thường:
                  </span>
                </div>
                <ul className="list-disc pl-8 space-y-1 max-h-28 overflow-y-auto custom-scrollbar font-medium">
                  {warningsList.map((w, idx) => (
                    <li key={`warn-${idx}`}>{w}</li>
                  ))}
                </ul>
              </div>
            )}

            {errorsList.length > 0 && (
              <div className="p-4 rounded-3xl border bg-rose-500/10 border-rose-500/20 text-rose-500 text-xs space-y-2 leading-relaxed">
                <div className="flex items-start gap-2.5 font-bold">
                  <AlertCircle size={16} className="mt-0.5 shrink-0" />
                  <span>
                    {eligibleCount > 0
                      ? `Có ${errorsList.length} căn không đủ điều kiện (hệ thống sẽ tự động bỏ qua và chuyển ${eligibleCount}/${selectedCount} căn hợp lệ):`
                      : `Tất cả ${errorsList.length} căn đã chọn đều không đủ điều kiện chuyển bước:`}
                  </span>
                </div>
                <ul className="list-disc pl-8 space-y-1 max-h-28 overflow-y-auto custom-scrollbar font-medium">
                  {errorsList.map((err, idx) => (
                    <li key={`err-${idx}`}>{err}</li>
                  ))}
                </ul>
              </div>
            )}

            {(targetStep === 'S2_KT_Tiep_Nhan' || targetStep === 'GD1_Cho_KT_TiepNhan') && (
              <div className={cn("space-y-3 p-4 rounded-2xl border", theme === 'dark' ? "bg-amber-500/10 border-amber-500/20" : "bg-amber-50 border-amber-200")}>
                <label className={cn("block text-xs font-bold uppercase tracking-wider mb-2 flex items-center gap-2", theme === 'dark' ? "text-amber-500" : "text-amber-700")}>
                  <BookOpen size={14} /> Danh mục hồ sơ gốc tham khảo
                </label>
                <div className={cn("space-y-3 text-xs font-medium", theme === 'dark' ? "text-slate-300" : "text-slate-700")}>
                  <p className="italic text-xs opacity-70 mb-2 underline decoration-amber-500/30">Danh sách các hồ sơ cần chuẩn bị:</p>
                  <ul className="list-disc pl-4 space-y-1">
                    <li>HĐMB/HĐCN Gốc</li>
                    <li>Văn bản chuyển nhượng</li>
                    <li>Lệ phí trước bạ</li>
                    <li>Sổ hộ khẩu/CCCD/ĐKKD</li>
                    <li>Các biên bản liên quan (Bàn giao, Quyết toán...)</li>
                  </ul>
                </div>
              </div>
            )}

            {targetStep === 'S2_KT_Ban_giao' && (
              <div className="space-y-3">
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-500 ml-1">
                  Ngày Kế toán bàn giao cho PTDA (Bắt buộc)
                </label>
                <div className="relative">
                  <div className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400">
                    <Calendar size={18} />
                  </div>
                  <input
                    type="date"
                    value={ktHandover || ''}
                    max={todayYmd()}
                    onChange={(e) => onChangeKtHandover?.(e.target.value)}
                    className={cn(
                      "w-full pl-12 pr-4 py-4 rounded-3xl text-sm font-bold border outline-none focus:ring-2 focus:ring-indigo-500/20 transition-all",
                      theme === 'dark' ? "bg-slate-800 border-slate-700 text-white" : "bg-slate-50 border-slate-200 text-slate-900"
                    )}
                  />
                </div>
              </div>
            )}

            {isSubmittingVPDK && (
              <>
                <div className="space-y-3">
                  <label className="block text-xs font-bold uppercase tracking-wider text-slate-500 ml-1">
                    Nơi nộp hồ sơ (Bắt buộc)
                  </label>
                  <select
                    value={location}
                    onChange={(e) => onChangeLocation?.(e.target.value as 'PHUONG' | 'TP_DANANG')}
                    className={cn(
                      "w-full px-4 py-4 rounded-3xl text-sm font-bold border outline-none focus:ring-2 focus:ring-indigo-500/20 transition-all",
                      theme === 'dark' ? "bg-slate-800 border-slate-700 text-white" : "bg-slate-50 border-slate-200 text-slate-900"
                    )}
                  >
                    <option value="PHUONG">Phường/Xã</option>
                    <option value="TP_DANANG">Tỉnh/Thành phố</option>
                  </select>
                </div>

                <div className="space-y-3">
                  <label className="block text-xs font-bold uppercase tracking-wider text-slate-500 ml-1">
                    Mã hồ sơ / Số phiếu hẹn (Bắt buộc)
                  </label>
                  <input
                    type="text"
                    value={refCode || ''}
                    onChange={(e) => onChangeRefCode?.(e.target.value)}
                    placeholder="Nhập mã hồ sơ / số phiếu hẹn..."
                    className={cn(
                      "w-full px-6 py-4 rounded-3xl text-sm font-bold border outline-none focus:ring-2 focus:ring-indigo-500/20 transition-all",
                      theme === 'dark' ? "bg-slate-800 border-slate-700 text-white" : "bg-slate-50 border-slate-200 text-slate-900"
                    )}
                  />
                </div>
              </>
            )}
          </div>

          <p className="text-[10px] text-slate-400 italic ml-1">
            * Thông tin này sẽ được áp dụng cho toàn bộ {selectedCount} hồ sơ đã chọn.
          </p>
        </div>

        <div className="flex gap-4 mt-10">
          <button
            onClick={onClose}
            className={cn(
              "flex-1 py-4 rounded-3xl text-[10px] font-black uppercase tracking-widest border transition-all",
              theme === 'dark' ? "border-slate-800 text-slate-500 hover:bg-slate-800" : "border-slate-200 text-slate-500 hover:bg-slate-100"
            )}
          >
            Hủy bỏ
          </button>
          <button
            disabled={isConfirmDisabled}
            onClick={(e) => {
              // Khoá nút ngay lập tức (không dùng hook) để chặn bấm lặp trong lúc đang xử lý.
              const btn = e.currentTarget;
              if (btn.disabled) return;
              btn.disabled = true;
              btn.style.opacity = '0.6';
              btn.style.cursor = 'wait';
              // Dự phòng: nếu hộp thoại vẫn còn mở sau 60 giây (lỗi bất thường) thì mở lại nút.
              setTimeout(() => {
                btn.disabled = false;
                btn.style.opacity = '';
                btn.style.cursor = '';
              }, 60000);
              onConfirm();
            }}
            className={cn(
              "flex-1 py-4 rounded-3xl text-[10px] font-black uppercase tracking-widest transition-all flex items-center justify-center gap-2",
              isConfirmDisabled
                ? "bg-slate-800 text-slate-500 cursor-not-allowed border border-slate-700"
                : "bg-indigo-600 text-white hover:bg-indigo-500 shadow-xl shadow-indigo-900/40"
            )}
          >
            {isSelfService ? (
              <>Chuyển thẳng đến Chờ bàn giao <ArrowRight size={14} /></>
            ) : errorsList.length > 0 && eligibleCount > 0 ? (
              <>Xác nhận & Chuyển ({eligibleCount}/{selectedCount} căn) <ArrowRight size={14} /></>
            ) : (
              <>Xác nhận & Chuyển <ArrowRight size={14} /></>
            )}
          </button>
        </div>
      </motion.div>
    </AnimatePresence>
  );
}