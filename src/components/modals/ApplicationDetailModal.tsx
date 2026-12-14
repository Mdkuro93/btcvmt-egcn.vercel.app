import React from "react";
import { motion, AnimatePresence } from "motion/react";
import {
  Application,
  UserProfile,
  Dept,
  StepName,
  IssueType,
  IssueSeverity,
  ScannedFile,
  UnitStatus,
} from "../../types";
import { cn } from "../../lib/utils";
import { calcLegalDeadline, legalLabel, fmtDmy } from "../../utils/legalDeadline";
import { getRecordDept, canDeptActOnRecord } from "../../utils/appUtils";
import { WorkflowEngine } from "../../utils/workflowEngine";
import { fetchRecordDetail } from "../../stores/useDataStore";
import {
  X,
  CheckCircle,
  Clock,
  AlertCircle,
  RefreshCw,
  FileText,
  Download,
  User,
  Activity,
  Edit3,
  Save,
  MapPin,
  Hash,
  Trash2,
  Printer,
  ChevronDown,
  ChevronUp,
  Upload,
  CheckSquare,
  Search,
  Eye,
  RotateCcw,
  Edit2,
  CheckCircle2,
  ChevronRight,
  AlertTriangle,
  Users,
  Check,
  Plus,
  Camera,
  History as HistoryIcon,
} from "lucide-react";
import { DetailCard, StatusBadge, WorkflowBadge } from "../AppSubComponents";
import {
  WORKFLOW_1_STEPS,
  WORKFLOW_2_STEPS,
  STEP_CONFIG as INITIAL_STEP_CONFIG,
  getNextStep,
} from "../../constants";
import { getOverdueInfo, getPhaseIndex } from "../../utils/appUtils";
import { isMissingCoreInfo } from "../../utils/flagUtils";
import { KT_RECEIVE_STEPS } from "../../constants";

const formatLogTime = (timeStr: string) => {
  if (!timeStr) return "---";

  if (timeStr.includes(",") && timeStr.includes("/")) {
    const parts = timeStr.split(",");
    const timePart = parts[1] ? parts[1].trim() : "";
    const datePart = parts[0] ? parts[0].trim() : "";
    return timePart ? `${timePart} - ${datePart}` : datePart;
  }

  try {
    const date = new Date(timeStr);
    if (isNaN(date.getTime())) return timeStr;

    const d = date.getDate().toString().padStart(2, "0");
    const m = (date.getMonth() + 1).toString().padStart(2, "0");
    const y = date.getFullYear();
    const hh = date.getHours().toString().padStart(2, "0");
    const mm = date.getMinutes().toString().padStart(2, "0");

    const isDateOnly =
      (timeStr.length <= 10 && !timeStr.includes(":")) ||
      (hh === "00" &&
        mm === "00" &&
        !timeStr.includes(":") &&
        !timeStr.includes("T"));

    if (isDateOnly) {
      return `${d}/${m}/${y}`;
    }

    return `${hh}:${mm} - ${d}/${m}/${y}`;
  } catch (e) {
    return timeStr;
  }
};

// ─── Tab "Nhật ký & Lịch sử": gộp record_history + record_audit_trail ─────────
type LogFilter = "all" | "history" | "audit";

interface LogRow {
  type: "history" | "audit";
  id?: string;
  time: string;
  ms: number;
  user: string;
  action: string;
  content: string;
}

const DATE_ONLY_RE = /^\d{4}-\d{2}-\d{2}$/;

// Đọc thời gian an toàn: chuỗi chỉ có ngày coi là 00:00 giờ địa phương (đầu ngày),
// chuỗi không đọc được trả 0 (xếp cuối) thay vì NaN làm hỏng thứ tự sắp xếp.
const parseLogMs = (t?: string | null): number => {
  if (!t) return 0;
  const s = String(t).trim();
  if (DATE_ONLY_RE.test(s)) {
    const [y, m, d] = s.split("-").map(Number);
    return new Date(y, m - 1, d, 0, 0, 0, 0).getTime();
  }
  const ms = new Date(s).getTime();
  return Number.isNaN(ms) ? 0 : ms;
};

// Hợp hai danh sách theo id: ưu tiên bản từ DB, giữ thêm dòng chỉ có trong bộ nhớ.
const mergeById = <T extends { id?: string }>(fromDb: T[] = [], inMemory: T[] = []): T[] => {
  const seen = new Set<string>();
  const out: T[] = [];
  for (const item of fromDb) {
    if (item.id) seen.add(String(item.id));
    out.push(item);
  }
  for (const item of inMemory) {
    if (item.id && seen.has(String(item.id))) continue;
    out.push(item);
  }
  return out;
};

const buildLogRows = (
  app: Application | null | undefined,
  editApp: Application | null | undefined,
): { rows: LogRow[]; historyCount: number; auditCount: number } => {
  if (!app) return { rows: [], historyCount: 0, auditCount: 0 };
  const rawHistory =
    app.history && app.history.length > 0 ? app.history : editApp?.history || [];
  const rawAudit =
    app.auditTrail && app.auditTrail.length > 0
      ? app.auditTrail
      : editApp?.auditTrail || [];

  const h: LogRow[] = rawHistory.map((entry) => ({
    type: "history",
    id: entry.id,
    time: entry.receivedDate,
    ms: parseLogMs(entry.receivedDate),
    user: entry.performedByName || "Hệ thống",
    action: `[Tiến độ] ${entry.stepName}`,
    content: entry.note || "Cập nhật bước xử lý",
  }));
  const a: LogRow[] = rawAudit.map((entry) => ({
    type: "audit",
    id: entry.id,
    time: entry.timestamp,
    ms: parseLogMs(entry.timestamp),
    user: entry.userName,
    action: entry.action,
    content: entry.changes || "",
  }));

  // Mới nhất lên trên. Cùng thời điểm: dòng thao tác (audit) trên dòng tiến độ, rồi theo id → thứ tự ổn định.
  const rows = [...h, ...a].sort((x, y) => {
    if (y.ms !== x.ms) return y.ms - x.ms;
    if (x.type !== y.type) return x.type === "audit" ? -1 : 1;
    return String(x.id || "").localeCompare(String(y.id || ""));
  });
  return { rows, historyCount: h.length, auditCount: a.length };
};

export interface ApplicationDetailModalProps {
  selectedApp: Application | null;
  editApp: Application | null;
  setSelectedApp: (updater: Application | null | ((prev: Application | null) => Application | null)) => void;
  isEditing: boolean;
  setIsEditing: (editing: boolean) => void;
  dateErrors: Record<string, string>;
  theme: "light" | "dark";
  userCanEdit: boolean;
  userRole: string;
  currentUser: UserProfile | null;
  stepConfig: Record<
    string,
    {
      label: string;
      description?: string;
      dept: Dept;
      status: UnitStatus;
      slaDays?: number;
      active: boolean;
    }
  >;
  expandedSections: string[];
  setExpandedSections: React.Dispatch<React.SetStateAction<string[]>> | ((sections: string[]) => void);
  detailTab: "History" | "Issues" | "Documents";
  setDetailTab: React.Dispatch<React.SetStateAction<"History" | "Issues" | "Documents">> | ((tab: "History" | "Issues" | "Documents") => void);
  handleFieldChange: (field: keyof Application, value: any) => void;
  conflictWarning: string | null;
  handleUpdateApp: () => void;
  handleDeleteApp: (id: string, unitCode: string) => void;
  setIsHandoverTicketOpen: (open: boolean) => void;
  handleFileUpload: (e: React.ChangeEvent<HTMLInputElement>) => void;
  handleDeleteFile: (fileId: string) => void;
  setPreviewFile: (file: ScannedFile | null) => void;
  handleResolveIssue: (appId: string) => void;
  handleProposeException: (appId: string, reason: string) => void;
  handleApproveException: (appId: string, notes: string) => void;
  calculateDaysBetweenDates: (d1: string, d2: string) => string | number;
  formatDate: (dateStr: string) => string;
  handleSingleOrBulkReportIssue: (apps: Application[]) => void;
  handleRejectApp: (targetStepId: string, reason: string) => void;
  handleStepTransition: (nextStep: StepName, note?: string, overrideApp?: Application) => void;
  handleBulkStepTransition: (nextStep: StepName, overrideIds?: (string | number)[]) => void;
  handleResolveError: () => void;
  setEditApp: (app: Application | null) => void;
  setConflictWarning: (warning: string | null) => void;
  isManagement: boolean;
  isReportIssueFormOpen: boolean;
  setIsReportIssueFormOpen: (open: boolean) => void;
  reportIssueType: IssueType;
  setReportIssueType: React.Dispatch<React.SetStateAction<IssueType>> | ((type: IssueType) => void);
  reportIssueSeverity: IssueSeverity;
  setReportIssueSeverity: React.Dispatch<React.SetStateAction<IssueSeverity>> | ((severity: IssueSeverity) => void);
  reportIssueNote: string;
  setReportIssueNote: (note: string) => void;
  onConfirmKtReceipt?: (ids: (string | number)[]) => void;
  isFieldEditable: (field: string, app?: Application) => boolean;
  isFieldVisible: (field: string, app?: Application) => boolean;
  toggleSection: (section: string) => void;
  setPrintHandoverApps: (apps: Application[]) => void;
  setIsPrintingHandover: (printing: boolean) => void;
  slaConfig: Record<string, number>;
}

export const ApplicationDetailModal = ({
  selectedApp,
  editApp,
  setSelectedApp,
  isEditing,
  setIsEditing,
  dateErrors,
  theme,
  userCanEdit,
  userRole,
  currentUser,
  stepConfig,
  expandedSections,
  setExpandedSections,
  detailTab,
  setDetailTab,
  handleFieldChange,
  conflictWarning,
  handleUpdateApp,
  handleDeleteApp,
  setIsHandoverTicketOpen,
  handleFileUpload,
  handleDeleteFile,
  setPreviewFile,
  handleResolveIssue,
  handleProposeException,
  handleApproveException,
  calculateDaysBetweenDates,
  formatDate,
  handleSingleOrBulkReportIssue,
  handleRejectApp,
  handleStepTransition,
  handleBulkStepTransition,
  handleResolveError,
  setEditApp,
  setConflictWarning,
  isManagement,
  isReportIssueFormOpen,
  setIsReportIssueFormOpen,
  reportIssueType,
  setReportIssueType,
  reportIssueSeverity,
  setReportIssueSeverity,
  reportIssueNote,
  setReportIssueNote,
  isFieldEditable,
  onConfirmKtReceipt,
  isFieldVisible,
  toggleSection,
  setPrintHandoverApps,
  setIsPrintingHandover,
  slaConfig,
}: ApplicationDetailModalProps) => {
  const currentApp = editApp || selectedApp;

  const [proposeOpen, setProposeOpen] = React.useState(false);
  const [proposeReason, setProposeReason] = React.useState("");
  const [approveOpen, setApproveOpen] = React.useState(false);
  const [approveNotes, setApproveNotes] = React.useState("");
  const [isHistoryLoading, setIsHistoryLoading] = React.useState(false);
  const [logFilter, setLogFilter] = React.useState<LogFilter>("all");

  // Mỗi lần mở tab "Nhật ký & Lịch sử": luôn tải đầy đủ từ DB rồi hợp theo id với dữ liệu trong bộ nhớ.
  // (Trước đây bỏ qua nếu bộ nhớ đã có 1 dòng bất kỳ → thiếu nhật ký cũ sau khi chuyển bước hàng loạt.)
  React.useEffect(() => {
    const app = selectedApp || editApp;
    if (detailTab !== 'History') return;
    if (!app?.id) return;
    const appId = app.id;

    setIsHistoryLoading(true);
    fetchRecordDetail(appId, app.unitCode)
      .then(detail => {
        if (detail.history.length > 0 || detail.auditTrail.length > 0) {
          setSelectedApp(prev => {
            if (!prev || prev.id !== appId) return prev;
            return {
              ...prev,
              history: mergeById(detail.history, prev.history),
              auditTrail: mergeById(detail.auditTrail, prev.auditTrail),
            };
          });
        }
      })
      .catch(err => console.warn('[History tab] Lỗi tải nhật ký & lịch sử:', err))
      .finally(() => setIsHistoryLoading(false));
  }, [detailTab, selectedApp?.id, editApp?.id]);

  const detailBackdropRef = React.useRef<HTMLDivElement>(null);
  const mousedownOnDetailBackdrop = React.useRef(false);

  React.useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
        const confirmBtn = document.querySelector(
          "[data-confirm-transition]",
        ) as HTMLButtonElement | null;
        if (confirmBtn && !confirmBtn.disabled) {
          confirmBtn.click();
        }
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);

  const isStep2OrLater = currentApp
    ? currentApp.workflowType === "Quy_trinh_2"
      ? [
          "S2_KT_Tiep_Nhan",
          "S2_KT_Ban_giao",
          "S3_Nop_VPDK",
          "S5_Tai_Chinh_Khach_Hang",
          "S5_1_PTDA_TiepNhan",
          "S6_Nhan_So_GCN",
          "S7_PTDA_Ban_Giao",
          "S7_1_PTT_Tiep_Nhan",
          "S7_2_Ban_Giao_Khach",
          "Hoan_Tat",
        ].includes(currentApp.currentStep)
      : [
          "GD1_Cho_KT_TiepNhan",
          "GD2_Cho_Nop_VPDK",
          "GD3_Nop_VPDK",
          "GD4_Cho_Nop_NVTC",
          "GD4_Cho_KT_TiepNhan_LaySo",
          "GD5_Cho_Ky_In_GCN",
          "GD5_Cho_GCN",
          "GD5_Cho_PTT_TiepNhan_BG",
          "GD6_Cho_BG_Khach",
          "Hoan_Tat",
        ].includes(currentApp.currentStep)
    : false;

  const isStep3OrLater = currentApp
    ? currentApp.workflowType === "Quy_trinh_2"
      ? [
          "S3_Nop_VPDK",
          "S5_Tai_Chinh_Khach_Hang",
          "S5_1_PTDA_TiepNhan",
          "S6_Nhan_So_GCN",
          "S7_PTDA_Ban_Giao",
          "S7_1_PTT_Tiep_Nhan",
          "S7_2_Ban_Giao_Khach",
          "Hoan_Tat",
        ].includes(currentApp.currentStep)
      : [
          "GD3_Nop_VPDK",
          "GD4_Cho_Nop_NVTC",
          "GD4_Cho_KT_TiepNhan_LaySo",
          "GD5_Cho_Ky_In_GCN",
          "GD5_Cho_GCN",
          "GD5_Cho_PTT_TiepNhan_BG",
          "GD6_Cho_BG_Khach",
          "Hoan_Tat",
        ].includes(currentApp.currentStep)
    : false;

  const isFinishedStep = currentApp
    ? currentApp.currentStep === "Hoan_Tat"
    : false;

  const isSupportSpecial =
    currentApp &&
    currentApp.projectName?.includes("hỗ trợ") &&
    (currentApp.currentStep === "GD2_Cho_Nop_VPDK" ||
      currentApp.currentStep === "S3_Nop_VPDK");
  const effectiveDept = currentApp ? getRecordDept(currentApp, stepConfig) : "";

  const isRoleDeptMatch = (() => {
    if (!currentUser || !currentApp) return false;
    const role = currentUser.dept;
    if (
      role === "ADMIN" ||
      role === "DIRECTOR" ||
      role === "MANAGER" ||
      role === "MANAGER_ALL"
    )
      return true;
    if (role === "MANAGER_PTT" || role === "MANAGER_KT" || role === "MANAGER_PTDA")
      return canDeptActOnRecord(role, currentApp, stepConfig);
    return true; // Keep true or false for other roles or standard specialists (field level isFieldEditable handles fields)
  })();

  const effectiveUserCanEdit = userCanEdit && isRoleDeptMatch;

  return (
    <>
      <AnimatePresence>
        {selectedApp && (
          <>
            <motion.div
              ref={detailBackdropRef}
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onMouseDown={(e) => {
                if (e.target === detailBackdropRef.current) {
                  mousedownOnDetailBackdrop.current = true;
                } else {
                  mousedownOnDetailBackdrop.current = false;
                }
              }}
              onMouseUp={(e) => {
                if (
                  e.target === detailBackdropRef.current &&
                  mousedownOnDetailBackdrop.current
                ) {
                  setSelectedApp(null);
                }
                mousedownOnDetailBackdrop.current = false;
              }}
              className="fixed inset-0 bg-slate-900/40 backdrop-blur-sm z-50"
            />
            <motion.div
              initial={{ x: "100%" }}
              animate={{ x: 0 }}
              exit={{ x: "100%" }}
              transition={{ type: "spring", damping: 25, stiffness: 200 }}
              className={cn(
                "fixed right-0 top-0 bottom-0 w-full md:w-[750px] lg:w-[900px] z-50 shadow-2xl flex flex-col border-l",
                theme === "light"
                  ? "bg-slate-50 border-slate-200"
                  : "bg-[#1E293B] border-slate-700",
              )}
            >
              <div
                className={cn(
                  "p-4 sm:p-8 border-b flex flex-col md:flex-row items-start md:items-center justify-between gap-4",
                  theme === "light"
                    ? "bg-white border-slate-200"
                    : "bg-slate-900/50 border-slate-700",
                )}
              >
                <div className="flex-1">
                  <div className="flex flex-wrap items-center gap-3 mb-2">
                    <span
                      className={cn(
                        "text-lg font-bold font-unit uppercase",
                        theme === "light"
                          ? "text-slate-900"
                          : "text-indigo-400",
                      )}
                    >
                      {(editApp || selectedApp).unitCode}
                    </span>
                    <WorkflowBadge workflowType={(editApp || selectedApp).workflowType} />
                    {KT_RECEIVE_STEPS.includes((editApp || selectedApp).currentStep) && !(editApp || selectedApp).ktReceivedAt && !(editApp || selectedApp).isRejected && (
                      <>
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-sky-500/15 text-sky-700 border border-sky-500/30">Chờ KT xác nhận</span>
                        {['KT', 'MANAGER_KT', 'ADMIN', 'MANAGER', 'MANAGER_ALL', 'DIRECTOR'].includes(userRole) && onConfirmKtReceipt && (
                          <button
                            onClick={() => onConfirmKtReceipt([(editApp || selectedApp).id])}
                            className="px-3 py-1 rounded-full text-[11px] font-bold bg-sky-600 text-white hover:bg-sky-700"
                          >
                            KT xác nhận đã nhận hồ sơ
                          </button>
                        )}
                      </>
                    )}
                    <StatusBadge
                      status={(editApp || selectedApp).status}
                      app={editApp || selectedApp}
                    />
                    {isMissingCoreInfo(editApp || selectedApp) && (
                      <span className="px-2.5 py-1 rounded-full text-xs font-bold bg-rose-500/15 text-rose-600 dark:text-rose-400 border border-rose-500/20 animate-pulse flex items-center gap-1.5 shadow-[0_0_8px_rgba(244,63,94,0.1)]">
                        ⚠️ Nợ thông tin gốc
                      </span>
                    )}
                    <span
                      className={cn(
                        "px-2.5 py-1 rounded-full text-xs font-bold border flex items-center gap-1.5",
                        theme === "light"
                          ? "bg-slate-100 text-slate-600 border-slate-200"
                          : "bg-slate-800 text-slate-300 border-slate-700",
                      )}
                    >
                      <Activity size={12} />
                      {stepConfig[(editApp || selectedApp).currentStep]
                        ?.label || (editApp || selectedApp).currentStep}
                    </span>
                  </div>
                  <h3
                    className={cn(
                      "text-2xl font-black italic font-serif",
                      theme === "light" ? "text-slate-900" : "text-slate-100",
                    )}
                  >
                    {(editApp || selectedApp).projectName}
                  </h3>
                  <p
                    className={cn(
                      "text-sm font-bold uppercase tracking-widest mt-1 flex items-center gap-2",
                      theme === "light" ? "text-slate-500" : "text-slate-400",
                    )}
                  >
                    <User
                      size={14}
                      className={
                        theme === "light" ? "text-slate-400" : "text-slate-50"
                      }
                    />
                    {(editApp || selectedApp).customerName}
                  </p>

                  {((editApp || selectedApp).isRejected ||
                    (editApp || selectedApp).status === "Error" ||
                    ((editApp || selectedApp).issueType &&
                      (editApp || selectedApp).issueType !== "None")) && (
                    <div className="mt-3 flex flex-wrap items-center gap-3">
                      <div className="inline-flex items-center gap-2 px-3 py-1.5 bg-error/10 border border-error/20 text-error rounded-lg">
                        <AlertTriangle size={14} className="animate-pulse" />
                        <span className="text-xs font-bold">
                          Vướng mắc:{" "}
                          {(editApp || selectedApp).issueNotes ||
                            "Có sai sót cần xử lý"}
                        </span>
                        {(editApp || selectedApp).rejectionCount > 0 && (
                          <span className="ml-2 text-[10px] font-mono bg-error/20 px-1.5 py-0.5 rounded">
                            Trả về: {(editApp || selectedApp).rejectionCount}{" "}
                            lần
                          </span>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        {/* Standard Issue Resolution Button */}
                        {(effectiveUserCanEdit ||
                          ["ADMIN", "DIRECTOR", "MANAGER_ALL"].includes(
                            userRole,
                          )) && (
                          <button
                            disabled={
                              !(
                                effectiveUserCanEdit ||
                                ["ADMIN", "DIRECTOR", "MANAGER_ALL"].includes(
                                  userRole,
                                )
                              )
                            }
                            onClick={() => {
                              if (
                                !(
                                  effectiveUserCanEdit ||
                                  ["ADMIN", "DIRECTOR", "MANAGER_ALL"].includes(
                                    userRole,
                                  )
                                )
                              )
                                return;
                              handleResolveIssue((editApp || selectedApp).id as string);
                            }}
                            className="px-4 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white text-[10px] font-black uppercase tracking-widest rounded-lg transition-all shadow-md flex items-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed"
                          >
                            <CheckCircle2 size={14} />
                            Xác nhận khắc phục xong
                          </button>
                        )}

                        {/* Proposal Button for low-level staff */}
                        {![
                          "ADMIN",
                          "DIRECTOR",
                          "MANAGER",
                          "MANAGER_ALL",
                          "MANAGER_PTT",
                          "MANAGER_KT",
                          "MANAGER_PTDA",
                        ].includes(userRole) &&
                          !(editApp || selectedApp).checklist?.[
                            "bypass_proposed"
                          ] &&
                          !(editApp || selectedApp).checklist?.[
                            "bypass_gcn"
                          ] && (
                            <button
                              onClick={() => setProposeOpen(true)}
                              className="px-4 py-1.5 bg-amber-600 hover:bg-amber-500 text-white text-[10px] font-black uppercase tracking-widest rounded-lg transition-all shadow-md flex items-center gap-2"
                            >
                              <AlertTriangle size={14} />
                              Đề xuất Ngoại lệ
                            </button>
                          )}

                        {/* Approval Button for Managers / Dept Heads / Admins */}
                        {[
                          "ADMIN",
                          "DIRECTOR",
                          "MANAGER",
                          "MANAGER_ALL",
                          "MANAGER_PTT",
                          "MANAGER_KT",
                          "MANAGER_PTDA",
                        ].includes(userRole) &&
                          !(editApp || selectedApp).checklist?.[
                            "bypass_gcn"
                          ] && (
                            <button
                              onClick={() => {
                                setApproveNotes(
                                  (editApp || selectedApp).checklist?.[
                                    "bypass_proposed"
                                  ]
                                    ? "Đồng ý phê duyệt ngoại lệ theo đề xuất."
                                    : "",
                                );
                                setApproveOpen(true);
                              }}
                              className="px-4 py-1.5 bg-indigo-600 hover:bg-indigo-500 text-white text-[10px] font-black uppercase tracking-widest rounded-lg transition-all shadow-md flex items-center gap-2"
                            >
                              <Check size={14} />
                              {(editApp || selectedApp).checklist?.[
                                "bypass_proposed"
                              ]
                                ? "Phê duyệt Đề xuất Ngoại lệ"
                                : "Duyệt Ngoại lệ (Bypass)"}
                            </button>
                          )}
                      </div>
                    </div>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-3">
                  {isManagement && (
                    <button
                      onClick={() =>
                        setExpandedSections(
                          expandedSections.length > 0
                            ? []
                            : [
                                "PTT_SECTION",
                                "KT_SECTION",
                                "PTDA_SECTION",
                                "OTHER_SECTION",
                              ],
                        )
                      }
                      className={cn(
                        "px-4 py-3 text-xs font-bold uppercase tracking-widest rounded-2xl transition-all border mr-2",
                        theme === "light"
                          ? "bg-slate-100 hover:bg-slate-200 text-slate-600 border-slate-200"
                          : "bg-slate-800 hover:bg-slate-700 text-slate-300 border-slate-700",
                      )}
                    >
                      {expandedSections.length > 0
                        ? "Thu gọn"
                        : "Mở rộng tất cả"}
                    </button>
                  )}
                  {!isEditing ? (
                    effectiveUserCanEdit && (
                      <button
                        onClick={() => {
                          setIsEditing(true);
                          setEditApp(selectedApp);
                        }}
                        className="flex items-center gap-2 px-6 py-3 bg-festive-gold hover:bg-amber-400 text-slate-900 text-xs font-black uppercase tracking-widest rounded-2xl transition-all shadow-lg shadow-festive-gold/10"
                      >
                        <Edit3 size={16} />
                        Chỉnh sửa
                      </button>
                    )
                  ) : (
                    <div className="w-full flex flex-col">
                      {conflictWarning && (
                        <div
                          className={cn(
                            "flex items-start gap-2 px-4 py-3 rounded-2xl mb-4 border text-left",
                            theme === "dark"
                              ? "bg-amber-500/10 text-amber-400 border-amber-500/30 font-bold"
                              : "bg-amber-50 text-amber-700 border-amber-200",
                          )}
                        >
                          <AlertTriangle
                            size={16}
                            className="shrink-0 mt-0.5"
                          />
                          <div className="space-y-1">
                            <p className="font-bold text-sm">
                              Xung đột dữ liệu!
                            </p>
                            <p className="text-xs opacity-95 font-medium leading-relaxed">
                              {conflictWarning}
                            </p>
                            <div className="flex gap-2.5 pt-2">
                              <button
                                type="button"
                                onClick={() => {
                                  setEditApp(selectedApp);
                                  setConflictWarning(null);
                                }}
                                className="px-3 py-1.5 bg-amber-500 hover:bg-amber-600 text-white rounded-xl text-[10px] font-black uppercase tracking-wider transition-all shadow-md"
                              >
                                Tải lại version mới
                              </button>
                              <button
                                type="button"
                                onClick={() => setConflictWarning(null)}
                                className={cn(
                                  "px-3 py-1.5 rounded-xl text-[10px] font-bold uppercase tracking-wider border transition-all",
                                  theme === "dark"
                                    ? "border-amber-400/20 text-amber-400 hover:bg-amber-400/10"
                                    : "border-amber-300 text-amber-800 hover:bg-amber-100",
                                )}
                              >
                                Vẫn lưu của tôi
                              </button>
                            </div>
                          </div>
                        </div>
                      )}

                      <div className="flex items-center gap-2">
                        <button
                          onClick={() => {
                            setIsEditing(false);
                            setEditApp(null);
                            setConflictWarning(null);
                          }}
                          className={cn(
                            "px-6 py-3 text-xs font-bold uppercase tracking-widest rounded-2xl transition-all border",
                            theme === "light"
                              ? "bg-slate-100 hover:bg-slate-200 text-slate-600 border-slate-200"
                              : "bg-slate-800 hover:bg-slate-700 text-slate-300 border-slate-700",
                          )}
                        >
                          Hủy
                        </button>
                        <button
                          onClick={handleUpdateApp}
                          className="px-6 py-3 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-black uppercase tracking-widest rounded-2xl transition-all shadow-lg shadow-emerald-500/20"
                        >
                          Lưu thay đổi
                        </button>
                      </div>
                    </div>
                  )}

                  <button
                    onClick={() => {
                      setPrintHandoverApps([editApp || selectedApp]);
                      setIsPrintingHandover(true);
                    }}
                    className={cn(
                      "p-3 rounded-2xl transition-all border",
                      theme === "light"
                        ? "bg-indigo-50 hover:bg-indigo-100 text-indigo-600 border-indigo-100"
                        : "bg-indigo-500/10 hover:bg-indigo-500 text-indigo-400 hover:text-white border-indigo-500/20",
                    )}
                    title="In phiếu bàn giao"
                  >
                    <Printer size={18} />
                  </button>

                  {userRole === "ADMIN" && (
                    <button
                      onClick={() =>
                        handleDeleteApp(
                          (editApp || selectedApp).id as string,
                          (editApp || selectedApp).unitCode,
                        )
                      }
                      className={cn(
                        "p-3 rounded-2xl transition-all border",
                        theme === "light"
                          ? "bg-rose-50 hover:bg-rose-100 text-rose-500 border-rose-100"
                          : "bg-rose-500/10 hover:bg-rose-500 text-rose-500 hover:text-white border-rose-500/20",
                      )}
                      title="Xóa hồ sơ"
                    >
                      <Trash2 size={18} />
                    </button>
                  )}
                  <button
                    onClick={() => {
                      setSelectedApp(null);
                      setIsEditing(false);
                      setEditApp(null);
                    }}
                    className={cn(
                      "p-3 rounded-2xl transition-colors border border-transparent",
                      theme === "light"
                        ? "hover:bg-slate-100 text-slate-400 hover:border-slate-200"
                        : "hover:bg-slate-800 text-slate-500 hover:border-slate-700",
                    )}
                  >
                    <X size={24} />
                  </button>
                </div>
              </div>

              <div className="flex-1 overflow-y-auto p-4 sm:p-8 space-y-10 custom-scrollbar">
                {(editApp || selectedApp).isRejected && (
                  <motion.div
                    initial={{ opacity: 0, y: -10 }}
                    animate={{ opacity: 1, y: 0 }}
                    className={cn(
                      "p-4 border rounded-2xl flex items-start gap-4 mb-6",
                      theme === "light"
                        ? "bg-rose-50 border-rose-100"
                        : "bg-rose-500/10 border-rose-500/20",
                    )}
                  >
                    <div className="w-10 h-10 rounded-xl bg-rose-500 flex items-center justify-center shrink-0 shadow-lg shadow-rose-500/20">
                      <RotateCcw size={20} className="text-white" />
                    </div>
                    <div>
                      <div className="flex items-center gap-2 mb-1">
                        <p className="text-[10px] font-black text-rose-500 uppercase tracking-widest">
                          Hồ sơ Cần bổ sung / Sửa đổi
                        </p>
                        <span className="text-[10px] font-mono text-rose-400 bg-rose-500/5 px-2 py-0.5 rounded border border-rose-500/10">
                          Lần {(editApp || selectedApp).rejectionCount}
                        </span>
                      </div>
                      <p
                        className={cn(
                          "text-xs font-bold",
                          theme === "light"
                            ? "text-slate-800"
                            : "text-slate-200",
                        )}
                      >
                        {(editApp || selectedApp).rejectionReason}
                      </p>
                      <p
                        className={cn(
                          "text-[10px] mt-2 italic font-medium",
                          theme === "light"
                            ? "text-slate-500"
                            : "text-slate-500",
                        )}
                      >
                        Báo cáo bời bộ phận Kế toán. Vui lòng cập nhật thông tin
                        và bàn giao lại.
                      </p>
                    </div>
                  </motion.div>
                )}

                {(() => {
                  const activeApp = editApp || selectedApp;
                  const overdueInfo = getOverdueInfo(
                    activeApp,
                    stepConfig,
                    slaConfig,
                  );
                  if (overdueInfo.isPaused) {
                    return (
                      <motion.div
                        initial={{ opacity: 0, y: -10 }}
                        animate={{ opacity: 1, y: 0 }}
                        className="p-4 bg-slate-500/10 border border-amber-500/30 rounded-2xl flex items-start gap-4 mb-6"
                      >
                        <div className="w-10 h-10 rounded-xl bg-amber-500/20 border border-amber-500/40 flex items-center justify-center shrink-0">
                          <Clock size={20} className="text-amber-500" />
                        </div>
                        <div>
                          <div className="flex items-center gap-2 mb-1">
                            <p className="text-[10px] font-black text-amber-500 uppercase tracking-widest">
                              Đồng hồ SLA bước đang tạm dừng
                            </p>
                          </div>
                          <p className="text-sm font-bold text-amber-400">
                            {overdueInfo.label} — Đã chờ khắc phục {overdueInfo.pauseDays || 0} ngày làm việc
                          </p>
                          <p className="text-[10px] text-slate-500 mt-1.5 font-medium">
                            Tổng tích lũy bước (tham khảo): {overdueInfo.cumulativeStepDays || 0} ngày làm việc. Đồng hồ SLA bước sẽ chạy lại khi hoàn tất khắc phục / chuyển bước.
                          </p>
                        </div>
                      </motion.div>
                    );
                  }
                  if (!overdueInfo.isOverdue) return null;
                  return (
                    <motion.div
                      initial={{ opacity: 0, y: -10 }}
                      animate={{ opacity: 1, y: 0 }}
                      className="p-4 bg-amber-500/10 border border-amber-500/20 rounded-2xl flex items-start gap-4 mb-6"
                    >
                      <div className="w-10 h-10 rounded-xl bg-amber-500 flex items-center justify-center shrink-0 shadow-lg shadow-amber-500/20">
                        <Clock size={20} className="text-slate-900" />
                      </div>
                      <div>
                        <div className="flex items-center gap-2 mb-1">
                          <p className="text-[10px] font-black text-amber-500 uppercase tracking-widest">
                            Hồ sơ quá hạn SLA xử lý
                          </p>
                        </div>
                        <p className="text-sm font-bold text-amber-400">
                          Trễ hạn bước: {overdueInfo.label} (
                          {overdueInfo.daysLate} ngày quá hạn)
                        </p>
                        <p className="text-[10px] text-slate-500 mt-2 italic font-medium">
                          {overdueInfo.slaAnchorDate ? `Mốc lượt hiện tại: ${overdueInfo.slaAnchorDate} • Lượt HT: ${overdueInfo.currentTurnDays ?? 0}d LV` : 'Cảnh báo chậm trễ hiệu suất hệ thống.'}
                          {(overdueInfo.pauseDays || 0) > 0 ? ` • Tạm dừng/chờ sửa: ${overdueInfo.pauseDays}d LV` : ''}
                          {(overdueInfo.cumulativeStepDays || 0) > 0 ? ` • Tích lũy bước: ${overdueInfo.cumulativeStepDays}d LV` : ''}
                        </p>
                      </div>
                    </motion.div>
                  );
                })()}

                {/* Workflow Tracker - Wider Display */}
                <section
                  className={cn(
                    "p-8 rounded-[2.5rem] border relative overflow-hidden backdrop-blur-md",
                    theme === "dark"
                      ? "bg-slate-900/40 border-slate-800/50"
                      : "bg-white border-slate-200 shadow-sm",
                  )}
                >
                  <div className="absolute top-0 right-0 w-64 h-64 bg-indigo-500/5 blur-[100px] -mr-32 -mt-32"></div>
                  <div className="flex items-center justify-between mb-8">
                    <h4
                      className={cn(
                        "text-xs font-black uppercase tracking-[0.2em] flex items-center gap-2",
                        theme === "dark" ? "text-slate-500" : "text-slate-400",
                      )}
                    >
                      <Activity size={14} className="text-indigo-500" />
                      Bản đồ quy trình thực hiện
                    </h4>
                  </div>

                  <div className="relative pt-4 pb-12 px-6">
                    {/* Background Line */}
                    <div
                      className={cn(
                        "absolute top-[26px] left-10 right-10 h-1 rounded-full",
                        theme === "dark" ? "bg-slate-800" : "bg-slate-200",
                      )}
                    ></div>

                    <div className="flex justify-between relative z-10">
                      {["01", "02", "03", "04", "05", "06", "07"].map(
                        (label, idx) => {
                          const appData = editApp || selectedApp;
                          const currentPhase = getPhaseIndex(
                            appData.currentStep,
                          );
                          const isCompleted =
                            idx < currentPhase ||
                            appData.currentStep === "Hoan_Tat";
                          const isActive =
                            idx === currentPhase &&
                            appData.currentStep !== "Hoan_Tat";

                          // Nếu là Quy_trinh_1 thì không hiện label 07 (Hoàn tất không có icon riêng),
                          // Nhưng mà Hoan_Tat là phase 6, tức là index 6 (07).

                          return (
                            <div
                              key={`step-indicator-${label}-${idx}`}
                              className={cn(
                                "flex flex-col items-center gap-4",
                                appData.workflowType === "Quy_trinh_1" &&
                                  label === "07"
                                  ? "hidden"
                                  : "",
                              )}
                            >
                              <div
                                className={cn(
                                  "w-12 h-12 rounded-2xl flex items-center justify-center transition-all duration-700 text-sm font-black border-2",
                                  isCompleted
                                    ? "bg-emerald-500 border-emerald-500 text-slate-900 rotate-12"
                                    : isActive
                                      ? "bg-indigo-600 border-indigo-400 text-white shadow-[0_0_30px_rgba(99,102,241,0.4)] scale-125 -rotate-3"
                                      : theme === "dark"
                                        ? "bg-slate-900 border-slate-800 text-slate-700 hover:border-slate-700"
                                        : "bg-slate-100 border-slate-200 text-slate-400 hover:border-slate-300",
                                )}
                              >
                                {isCompleted ? <Check size={24} /> : label}
                              </div>
                              <span
                                className={cn(
                                  "text-[10px] font-black uppercase tracking-widest absolute -bottom-2 whitespace-nowrap text-center max-w-[60px]",
                                  isActive
                                    ? "text-indigo-400"
                                    : isCompleted
                                      ? theme === "dark"
                                        ? "text-emerald-400"
                                        : "text-emerald-600"
                                      : theme === "dark"
                                        ? "text-slate-600"
                                        : "text-slate-400",
                                )}
                              >
                                {appData.workflowType === "Quy_trinh_1" ? (
                                  <>
                                    {label === "01" && "Chuẩn bị"}
                                    {label === "02" && "Nộp VPĐK"}
                                    {label === "03" && "TB Thuế"}
                                    {label === "04" && "Cấp SN/NVTC"}
                                    {label === "05" && "Lấy GCN"}
                                    {label === "06" && "Bàn Giao"}
                                  </>
                                ) : (
                                  <>
                                    {label === "01" && "Chuẩn bị"}
                                    {label === "02" && "Chờ nộp"}
                                    {label === "03" && "Nộp VPĐK"}
                                    {label === "04" && "Thông báo"}
                                    {label === "05" && "Tài chính"}
                                    {label === "06" && "Nhận sổ"}
                                    {label === "07" && "Bàn giao"}
                                  </>
                                )}
                              </span>
                            </div>
                          );
                        },
                      )}
                    </div>
                  </div>

                  <div className="mt-8 grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div
                      className={cn(
                        "flex items-start gap-4 p-5 rounded-3xl border transition-colors",
                        theme === "dark"
                          ? "bg-indigo-500/5 border-indigo-500/10"
                          : "bg-indigo-50/50 border-indigo-100",
                      )}
                    >
                      <div className="w-12 h-12 rounded-2xl bg-indigo-600/20 text-indigo-500 flex items-center justify-center shrink-0">
                        <Clock size={24} />
                      </div>
                      <div>
                        <p
                          className={cn(
                            "text-[10px] font-black uppercase tracking-widest mb-1.5 opacity-70",
                            theme === "dark"
                              ? "text-indigo-400"
                              : "text-indigo-600",
                          )}
                        >
                          Bước hiện tại:
                        </p>
                        <p
                          className={cn(
                            "text-base font-black uppercase tracking-tight",
                            theme === "dark"
                              ? "text-slate-100"
                              : "text-slate-900",
                          )}
                        >
                          {
                            stepConfig[(editApp || selectedApp).currentStep]
                              ?.label
                          }
                        </p>
                      </div>
                    </div>
                    <div
                      className={cn(
                        "flex items-start gap-4 p-5 rounded-3xl border transition-colors",
                        theme === "dark"
                          ? "bg-slate-800/30 border-slate-700/30"
                          : "bg-slate-100/50 border-slate-200",
                      )}
                    >
                      <div
                        className={cn(
                          "w-12 h-12 rounded-2xl flex items-center justify-center shrink-0",
                          theme === "dark"
                            ? "bg-slate-800 text-slate-500"
                            : "bg-slate-200 text-slate-500",
                        )}
                      >
                        <Users size={24} />
                      </div>
                      <div>
                        <p
                          className={cn(
                            "text-[10px] font-black uppercase tracking-widest mb-1.5 opacity-70",
                            theme === "dark"
                              ? "text-slate-500"
                              : "text-slate-400",
                          )}
                        >
                          Phòng chủ trì:
                        </p>
                        <p
                          className={cn(
                            "text-base font-black uppercase tracking-tight",
                            theme === "dark"
                              ? "text-slate-300"
                              : "text-slate-700",
                          )}
                        >
                          {(() => {
                            const app = editApp || selectedApp;
                            const isSupportSpecial =
                              (app?.projectName?.includes("hỗ trợ") ||
                                app?.workflowType === "Quy_trinh_1") &&
                              (app?.currentStep === "GD2_Cho_Nop_VPDK" ||
                                app?.currentStep === "S3_Nop_VPDK");
                            return isSupportSpecial
                              ? "KT"
                              : stepConfig[app?.currentStep || ""]?.dept ||
                                  "---";
                          })()}
                        </p>
                      </div>
                    </div>
                  </div>
                </section>

                <div className="grid grid-cols-1 gap-6">
                  {/* PTT Section */}
                  <div
                    className={cn(
                      "border rounded-3xl overflow-hidden transition-all",
                      theme === "dark"
                        ? "border-slate-800 bg-slate-900/20"
                        : "border-slate-200 bg-white",
                    )}
                  >
                    <div
                      className={cn(
                        "flex flex-wrap items-center justify-between p-5 cursor-pointer transition-colors",
                        expandedSections.includes("PTT_SECTION") &&
                          (theme === "dark"
                            ? "border-b border-slate-800"
                            : "border-b border-slate-200"),
                        theme === "light"
                          ? "hover:bg-slate-50 text-slate-600"
                          : "hover:bg-indigo-500/5 text-slate-300",
                      )}
                      onClick={() => toggleSection("PTT_SECTION")}
                    >
                      <div className="flex items-center gap-3">
                        <div className="w-1.5 h-6 bg-indigo-500 rounded-full"></div>
                        <h4
                          className={cn(
                            "text-sm font-black uppercase tracking-widest",
                            theme === "dark" ? "text-white" : "text-slate-900",
                          )}
                        >
                          1. Thủ tục & Khách hàng (PTT)
                        </h4>
                      </div>
                      <div className="flex items-center gap-4">
                        {userRole === "PTT" && (
                          <span className="text-[10px] bg-indigo-500/10 text-indigo-400 px-3 py-1 rounded-full font-black uppercase border border-indigo-500/20">
                            Vùng của bạn
                          </span>
                        )}
                        {expandedSections.includes("PTT_SECTION") ? (
                          <ChevronUp size={20} className="text-slate-500" />
                        ) : (
                          <ChevronDown size={20} className="text-slate-500" />
                        )}
                      </div>
                    </div>
                    <AnimatePresence>
                      {expandedSections.includes("PTT_SECTION") && (
                        <motion.div
                          initial={{ height: 0, opacity: 0 }}
                          animate={{ height: "auto", opacity: 1 }}
                          exit={{ height: 0, opacity: 0 }}
                          className="overflow-hidden"
                        >
                          <div className="p-6 space-y-10">
                            {/* Row 1: Master Info */}
                            <section className="space-y-6">
                              <div
                                className={cn(
                                  "flex items-center justify-between border-b pb-4",
                                  theme === "dark"
                                    ? "border-slate-800/50"
                                    : "border-slate-200",
                                )}
                              >
                                <div className="flex items-center gap-3">
                                  <div className="w-1 h-6 bg-indigo-500 rounded-full opacity-50"></div>
                                  <h4
                                    className={cn(
                                      "text-sm font-black uppercase tracking-widest",
                                      theme === "dark"
                                        ? "text-slate-300"
                                        : "text-slate-700",
                                    )}
                                  >
                                    Thông tin Khách hàng
                                  </h4>
                                </div>
                              </div>
                              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                                <DetailCard
                                  theme={theme}
                                  label="Mã lô/ căn"
                                  value={(editApp || selectedApp).unitCode}
                                  isEditing={isEditing}
                                  isMono={true}
                                />
                                <DetailCard
                                  theme={theme}
                                  label="Dự án"
                                  value={(editApp || selectedApp).projectName}
                                  isEditing={isEditing}
                                />
                                <DetailCard
                                  theme={theme}
                                  label="Tên khách hàng"
                                  value={(editApp || selectedApp).customerName}
                                  editable={isFieldEditable("customerName")}
                                  isEditing={isEditing}
                                  onChange={(val: string) =>
                                    handleFieldChange("customerName", val)
                                  }
                                />
                                <DetailCard
                                  theme={theme}
                                  label="Đối tượng ký HĐCN"
                                  value={
                                    (editApp || selectedApp).contractSignerType
                                  }
                                  editable={isFieldEditable(
                                    "contractSignerType",
                                  )}
                                  isEditing={isEditing}
                                  onChange={(val: string) =>
                                    handleFieldChange("contractSignerType", val)
                                  }
                                />
                                <DetailCard
                                  theme={theme}
                                  label="Số điện thoại"
                                  value={(editApp || selectedApp).phoneNumber}
                                  editable={isFieldEditable("phoneNumber")}
                                  isEditing={isEditing}
                                  onChange={(val: string) =>
                                    handleFieldChange("phoneNumber", val)
                                  }
                                />
                                <DetailCard
                                  theme={theme}
                                  label="Loại tài sản"
                                  value={
                                    (editApp || selectedApp).propertyType ===
                                    "Dat_Nen"
                                      ? "Quyền sử dụng đất (Nhà đất/Đất nền)"
                                      : "Căn hộ"
                                  }
                                  type="select"
                                  editable={isFieldEditable("propertyType")}
                                  isEditing={isEditing}
                                  options={[
                                    "Quyền sử dụng đất (Nhà đất/Đất nền)",
                                    "Căn hộ",
                                  ]}
                                  onChange={(val: string) =>
                                    handleFieldChange(
                                      "propertyType",
                                      val === "Căn hộ" ? "Can_Ho" : "Dat_Nen",
                                    )
                                  }
                                />
                                <DetailCard
                                  theme={theme}
                                  label="Sử dụng gói vay"
                                  value={
                                    (editApp || selectedApp).loanStatus ===
                                    "Co_Vay"
                                      ? "Có vay"
                                      : "Không vay"
                                  }
                                  type="select"
                                  editable={isFieldEditable("loanStatus")}
                                  isEditing={isEditing}
                                  options={["Có vay", "Không vay"]}
                                  onChange={(val: string) =>
                                    handleFieldChange(
                                      "loanStatus",
                                      val === "Có vay" ? "Co_Vay" : "Khong_Vay",
                                    )
                                  }
                                />
                                <DetailCard
                                  theme={theme}
                                  label="Tự làm sổ"
                                  value={
                                    (editApp || selectedApp).isSelfService
                                      ? "Khách tự làm"
                                      : "Công ty làm"
                                  }
                                  type="select"
                                  editable={isFieldEditable("isSelfService")}
                                  isEditing={isEditing}
                                  options={["Công ty làm", "Khách tự làm"]}
                                  onChange={(val: string) =>
                                    handleFieldChange(
                                      "isSelfService",
                                      val === "Khách tự làm"
                                    )
                                  }
                                />
                                <DetailCard
                                  theme={theme}
                                  label="Ngày ký HĐCN/HĐMB"
                                  value={
                                    (editApp || selectedApp).contractSigningDate
                                  }
                                  type="date"
                                  errorMessage={dateErrors['contractSigningDate']}
                                  editable={isFieldEditable(
                                    "contractSigningDate",
                                  )}
                                  isEditing={isEditing}
                                  onChange={(val: string) =>
                                    handleFieldChange(
                                      "contractSigningDate",
                                      val,
                                    )
                                  }
                                />
                                <DetailCard
                                  theme={theme}
                                  label="Ngày thu hồ sơ cấp GCN"
                                  value={(editApp || selectedApp).gcnDossierCollectedDate || ""}
                                  type="date"
                                  editable={isFieldEditable("gcnDossierCollectedDate")}
                                  isEditing={isEditing}
                                  onChange={(val: string) =>
                                    handleFieldChange("gcnDossierCollectedDate", val || null)
                                  }
                                />
                                {(() => {
                                  const cur = editApp || selectedApp;
                                  const li = calcLegalDeadline(cur);
                                  const oldD = String(selectedApp.gcnDossierCollectedDate || "").split("T")[0];
                                  const newD = String(cur.gcnDossierCollectedDate || "").split("T")[0];
                                  const needReason = isEditing && !!oldD && newD !== oldD;
                                  const tone = li.state === "EXPIRED" ? "text-rose-600" : li.state === "DANGER" ? "text-rose-500" : li.state === "WARN" ? "text-amber-600" : "text-slate-500";
                                  return (
                                    <div className="col-span-full text-[11px] space-y-1.5">
                                      <div className={tone}>
                                        <b>Hạn pháp lý (30 ngày lịch):</b>{" "}
                                        {li.deadline ? fmtDmy(li.deadline) : "—"} · {legalLabel(li)}
                                        {li.round > 0 ? ` · Lần thu ${li.round}` : ""}
                                      </div>
                                      {needReason && (
                                        <input
                                          type="text"
                                          value={cur.gcnDossierChangeReason || ""}
                                          onChange={(e) => handleFieldChange("gcnDossierChangeReason", e.target.value)}
                                          placeholder="Bắt buộc: lý do thu lại / số văn bản sửa đổi"
                                          className="w-full px-3 py-2 rounded-lg border border-amber-400 bg-transparent text-xs"
                                        />
                                      )}
                                    </div>
                                  );
                                })()}
                                {(editApp || selectedApp).loanStatus ===
                                  "Co_Vay" && (
                                  <DetailCard
                                    theme={theme}
                                    label="Ngày cam kết hoàn thành (Ngân hàng)"
                                    value={
                                      (editApp || selectedApp)
                                        .bankCommitmentDeadline
                                    }
                                    type="date"
                                    errorMessage={dateErrors['bankCommitmentDeadline']}
                                    editable={isFieldEditable(
                                      "bankCommitmentDeadline",
                                    )}
                                    isEditing={isEditing}
                                    onChange={(val: string) =>
                                      handleFieldChange(
                                        "bankCommitmentDeadline",
                                        val,
                                      )
                                    }
                                  />
                                )}
                                {((editApp || selectedApp).propertyType ===
                                  "Can_Ho" ||
                                  (editApp || (selectedApp as any)).property_type ===
                                    "Can_Ho") && (
                                  <DetailCard
                                    theme={theme}
                                    label="Ngày bàn giao căn hộ thực tế"
                                    value={
                                      (editApp || selectedApp)
                                        .handoverApartmentDate
                                    }
                                    type="date"
                                    errorMessage={dateErrors['handoverApartmentDate']}
                                    editable={isFieldEditable(
                                      "handoverApartmentDate",
                                    )}
                                    isEditing={isEditing}
                                    onChange={(val: string) =>
                                      handleFieldChange(
                                        "handoverApartmentDate",
                                        val,
                                      )
                                    }
                                  />
                                )}
                              </div>
                            </section>

                            {/* Checklist - Visible to ADMIN/MANAGER/PTT */}
                            {isFieldVisible("checklist") && (
                              <section className="space-y-4">
                                <div className="flex items-center gap-3 border-b border-slate-800/30 pb-2">
                                  <h4 className="text-[10px] font-black uppercase tracking-widest text-slate-500">
                                    Danh mục hồ sơ gốc
                                  </h4>
                                </div>
                                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-x-6 gap-y-2">
                                  {[
                                    "HĐMB/HĐCN Gốc",
                                    "Văn bản chuyển nhượng",
                                    "Lệ phí trước bạ",
                                    "Sổ hộ khẩu/CCCD",
                                    "Giấy xác nhận tình trạng hôn nhân",
                                  ].map((item, idx) => {
                                    const checklist =
                                      (editApp || selectedApp).checklist || {};
                                    const isChecked = !!checklist[item];
                                    return (
                                      <div
                                        key={`chk-${item}-${idx}`}
                                        onClick={() => {
                                          if (
                                            !isEditing ||
                                            !isFieldEditable("checklist")
                                          )
                                            return;
                                          handleFieldChange("checklist", {
                                            ...checklist,
                                            [item]: !isChecked,
                                          });
                                        }}
                                        className={cn(
                                          "flex items-center gap-3 p-3 rounded-xl border transition-all cursor-pointer",
                                          isChecked
                                            ? "bg-indigo-500/10 border-indigo-500/30 text-indigo-400"
                                            : "bg-slate-800/20 border-slate-800/50 text-slate-500 hover:border-slate-700",
                                        )}
                                      >
                                        <div
                                          className={cn(
                                            "w-5 h-5 rounded-md border flex items-center justify-center transition-all",
                                            isChecked
                                              ? "bg-indigo-500 border-indigo-500 text-white"
                                              : "border-slate-700",
                                          )}
                                        >
                                          {isChecked && (
                                            <Check size={12} strokeWidth={4} />
                                          )}
                                        </div>
                                        <span className="text-[11px] font-bold uppercase tracking-wide">
                                          {item}
                                        </span>
                                      </div>
                                    );
                                  })}
                                </div>
                              </section>
                            )}
                          </div>
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </div>

                  {/* PROGRESS SECTION: TIẾN TRÌNH XỬ LÝ HỒ SƠ (Steps 2-7) */}
                  <div
                    className={cn(
                      "border rounded-3xl overflow-hidden transition-all",
                      theme === "dark"
                        ? "border-slate-800 bg-slate-900/20"
                        : "border-slate-200 bg-white",
                    )}
                  >
                    <div
                      className={cn(
                        "flex flex-wrap items-center justify-between p-5 cursor-pointer transition-colors",
                        expandedSections.includes("PROGRESS_SECTION") &&
                          (theme === "dark"
                            ? "border-b border-slate-800"
                            : "border-b border-slate-200"),
                        theme === "light"
                          ? "hover:bg-slate-50 text-slate-600"
                          : "hover:bg-emerald-500/5 text-slate-300",
                      )}
                      onClick={() => toggleSection("PROGRESS_SECTION")}
                    >
                      <div className="flex items-center gap-3">
                        <div className="w-1.5 h-6 bg-emerald-500 rounded-full"></div>
                        <h4
                          className={cn(
                            "text-sm font-black uppercase tracking-widest",
                            theme === "dark" ? "text-white" : "text-slate-900",
                          )}
                        >
                          2. TIẾN TRÌNH XỬ LÝ HỒ SƠ
                        </h4>
                      </div>
                      <div className="flex items-center gap-4">
                        {["KT", "PTDA"].includes(userRole) && (
                          <span className="text-[10px] bg-emerald-500/10 text-emerald-400 px-3 py-1 rounded-full font-black uppercase border border-emerald-500/20">
                            Vùng trọng tâm của bạn
                          </span>
                        )}
                        {expandedSections.includes("PROGRESS_SECTION") ? (
                          <ChevronUp size={20} className="text-slate-500" />
                        ) : (
                          <ChevronDown size={20} className="text-slate-500" />
                        )}
                      </div>
                    </div>
                    <AnimatePresence>
                      {expandedSections.includes("PROGRESS_SECTION") && (
                        <motion.div
                          initial={{ height: 0, opacity: 0 }}
                          animate={{ height: "auto", opacity: 1 }}
                          exit={{ height: 0, opacity: 0 }}
                          className="overflow-hidden"
                        >
                          <div className="p-6 space-y-10">
                            {/* Step 2/GĐ1 */}
                            <section className="space-y-4">
                              <div className="flex items-center gap-2 border-b border-slate-800/30 pb-2">
                                <div className="w-1 h-3 bg-emerald-500 rounded-full opacity-50"></div>
                                <h4 className="text-[10px] font-black uppercase tracking-[0.2em] text-slate-500">
                                  {(editApp || selectedApp).workflowType ===
                                  "Quy_trinh_2"
                                    ? "Bước 2: CHỜ NỘP VPĐK (KT)"
                                    : "GĐ1: BÀN GIAO & TIẾP NHẬN"}
                                </h4>
                              </div>
                              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                                {(editApp || selectedApp).workflowType ===
                                  "Quy_trinh_2" && (
                                  <DetailCard
                                    theme={theme}
                                    label={
                                      isStep3OrLater
                                        ? "(*) Ngày Kế toán bàn giao cho PTDA"
                                        : "Ngày Kế toán bàn giao cho PTDA"
                                    }
                                    value={
                                      (editApp || selectedApp)
                                        .ktHandoverToPtdaDate
                                    }
                                    type="date"
                                    errorMessage={dateErrors['ktHandoverToPtdaDate']}
                                    editable={isFieldEditable(
                                      "ktHandoverToPtdaDate",
                                    )}
                                    isEditing={isEditing}
                                    onChange={(val) =>
                                      handleFieldChange(
                                        "ktHandoverToPtdaDate",
                                        val,
                                      )
                                    }
                                  />
                                )}
                                <DetailCard
                                  theme={theme}
                                  label={
                                    isStep2OrLater
                                      ? "(*) Ngày ký HĐCN/HĐMB"
                                      : "Ngày ký HĐCN/HĐMB"
                                  }
                                  value={
                                    (editApp || selectedApp).contractSigningDate
                                  }
                                  type="date"
                                  errorMessage={dateErrors['contractSigningDate']}
                                  editable={isFieldEditable(
                                    "contractSigningDate",
                                  )}
                                  isEditing={isEditing}
                                  onChange={(val) =>
                                    handleFieldChange(
                                      "contractSigningDate",
                                      val,
                                    )
                                  }
                                />
                              </div>
                            </section>

                            {/* Step 3/GĐ2 */}
                            <section className="space-y-4">
                              <div className="flex items-center gap-2 border-b border-slate-800/30 pb-2">
                                <div className="w-1 h-3 bg-emerald-500 rounded-full opacity-50"></div>
                                <h4 className="text-[10px] font-black uppercase tracking-[0.2em] text-slate-500">
                                  {(editApp || selectedApp).workflowType ===
                                  "Quy_trinh_1"
                                    ? "GĐ2: NỘP VPĐK THEO DÕI THUẾ"
                                    : "Bước 3: NỘP VPĐK (PTDA)"}
                                </h4>
                              </div>
                              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                                <DetailCard
                                  theme={theme}
                                  label={
                                    isStep3OrLater
                                      ? "(*) Nơi nộp hồ sơ"
                                      : "Nơi nộp hồ sơ"
                                  }
                                  value={
                                    (editApp || selectedApp)
                                      .submissionLocation === "TP_DANANG"
                                      ? "VPĐK Thành phố"
                                      : (editApp || selectedApp)
                                            .submissionLocation === "PHUONG"
                                        ? "VPĐK Quận/Huyện/Phường"
                                        : undefined
                                  }
                                  type="select"
                                  options={[
                                    "---",
                                    "VPĐK Thành phố",
                                    "VPĐK Quận/Huyện/Phường",
                                  ]}
                                  editable={isFieldEditable(
                                    "submissionLocation",
                                  )}
                                  isEditing={isEditing}
                                  onChange={(val) =>
                                    handleFieldChange(
                                      "submissionLocation",
                                      val === "VPĐK Thành phố"
                                        ? "TP_DANANG"
                                        : val === "VPĐK Quận/Huyện/Phường"
                                          ? "PHUONG"
                                          : null,
                                    )
                                  }
                                />
                                <DetailCard
                                  theme={theme}
                                  label={
                                    isStep3OrLater
                                      ? "(*) Mã HS / Số phiếu hẹn"
                                      : "Mã HS / Số phiếu hẹn"
                                  }
                                  value={(editApp || selectedApp).vpdkCode}
                                  editable={isFieldEditable("vpdkCode")}
                                  isEditing={isEditing}
                                  onChange={(val) =>
                                    handleFieldChange("vpdkCode", val)
                                  }
                                />
                                <DetailCard
                                  theme={theme}
                                  label={
                                    isStep3OrLater
                                      ? "(*) Ngày nộp VPĐK"
                                      : "Ngày nộp VPĐK"
                                  }
                                  value={
                                    (editApp || selectedApp).submissionDate
                                  }
                                  type="date"
                                  errorMessage={dateErrors['submissionDate']}
                                  editable={isFieldEditable("submissionDate")}
                                  isEditing={isEditing}
                                  onChange={(val) =>
                                    handleFieldChange("submissionDate", val)
                                  }
                                />
                              </div>
                            </section>

                            {/* Step 4/GĐ3 */}
                            <section className="space-y-4">
                              <div className="flex items-center gap-2 border-b border-slate-800/30 pb-2">
                                <div className="w-1 h-3 bg-emerald-500 rounded-full opacity-50"></div>
                                <h4 className="text-[10px] font-black uppercase tracking-[0.2em] text-slate-500">
                                  {(editApp || selectedApp).workflowType ===
                                  "Quy_trinh_1"
                                    ? "GĐ3: THÔNG BÁO THUẾ"
                                    : "Bước 4: THÔNG BÁO THUẾ (PTDA)"}
                                </h4>
                              </div>
                              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                                <DetailCard
                                  theme={theme}
                                  label="Ngày TB Thuế"
                                  value={
                                    (editApp || selectedApp).taxNotificationDate
                                  }
                                  type="date"
                                  errorMessage={dateErrors['taxNotificationDate']}
                                  editable={isFieldEditable(
                                    "taxNotificationDate",
                                  )}
                                  isEditing={isEditing}
                                  onChange={(val) =>
                                    handleFieldChange(
                                      "taxNotificationDate",
                                      val,
                                    )
                                  }
                                />
                                {(editApp || selectedApp).workflowType !==
                                  "Quy_trinh_1" && (
                                  <DetailCard
                                    theme={theme}
                                    label="Ngày cung cấp TB Thuế"
                                    value={
                                      (editApp || selectedApp)
                                        .taxNoticeProvisionDate
                                    }
                                    type="date"
                                    editable={isFieldEditable(
                                      "taxNoticeProvisionDate",
                                    )}
                                    isEditing={isEditing}
                                    onChange={(val) =>
                                      handleFieldChange(
                                        "taxNoticeProvisionDate",
                                        val,
                                      )
                                    }
                                  />
                                )}
                              </div>
                            </section>

                            {/* Step 5/GĐ4 */}
                            <section className="space-y-4">
                              <div className="flex items-center gap-2 border-b border-slate-800/30 pb-2">
                                <div className="w-1 h-3 bg-emerald-500 rounded-full opacity-50"></div>
                                <h4 className="text-[10px] font-black uppercase tracking-[0.2em] text-slate-500">
                                  {(editApp || selectedApp).workflowType ===
                                  "Quy_trinh_1"
                                    ? "GĐ4: HOÀN THÀNH NVTC & LẤY SỔ"
                                    : "Bước 5: NỘP THUẾ & TÀI CHÍNH (KT)"}
                                </h4>
                              </div>
                              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                                <DetailCard
                                  theme={theme}
                                  label="Ngày nhận/cung cấp GNT / Nộp thuế"
                                  value={
                                    (editApp || selectedApp).taxReceiptDate
                                  }
                                  type="date"
                                  errorMessage={dateErrors['taxReceiptDate']}
                                  editable={isFieldEditable("taxReceiptDate")}
                                  isEditing={isEditing}
                                  onChange={(val) =>
                                    handleFieldChange("taxReceiptDate", val)
                                  }
                                />
                                <DetailCard
                                  theme={theme}
                                  label="Cách nộp thuế"
                                  value={(editApp || selectedApp).taxPaymentMethod || ""}
                                  type="select"
                                  editable={isFieldEditable("taxPaymentMethod")}
                                  isEditing={isEditing}
                                  options={["", "Khách tự nộp", "KT nộp thay khách", "KT dùng khoản đã thu"]}
                                  onChange={(val: string) =>
                                    handleFieldChange("taxPaymentMethod", val || undefined)
                                  }
                                />
                              </div>
                            </section>

                            {/* Step 6/GĐ5 */}
                            <section className="space-y-4">
                              <div className="flex items-center gap-2 border-b border-slate-800/30 pb-2">
                                <div className="w-1 h-3 bg-emerald-500 rounded-full opacity-50"></div>
                                <h4 className="text-[10px] font-black uppercase tracking-[0.2em] text-slate-500">
                                  {(editApp || selectedApp).workflowType ===
                                  "Quy_trinh_1"
                                    ? "GĐ5: TRÌNH KÝ & NHẬN GCN THỰC TẾ"
                                    : "Bước 6: TRÌNH KÝ & NHẬN GCN (PTDA)"}
                                </h4>
                              </div>
                              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                                <DetailCard
                                  theme={theme}
                                  label="Ngày trình ký/In GCN"
                                  value={(editApp || selectedApp).gcnSignedDate}
                                  type="date"
                                  errorMessage={dateErrors['gcnSignedDate']}
                                  editable={isFieldEditable("gcnSignedDate")}
                                  isEditing={isEditing}
                                  onChange={(val) =>
                                    handleFieldChange("gcnSignedDate", val)
                                  }
                                />
                                <DetailCard
                                  theme={theme}
                                  label="Ngày nhận GCN thực tế"
                                  value={
                                    (editApp || selectedApp).gcnReceivedDate
                                  }
                                  type="date"
                                  errorMessage={dateErrors['gcnReceivedDate']}
                                  editable={isFieldEditable("gcnReceivedDate")}
                                  isEditing={isEditing}
                                  onChange={(val) =>
                                    handleFieldChange("gcnReceivedDate", val)
                                  }
                                />
                                 <DetailCard
                                   theme={theme}
                                   label="Số GCNQSDĐ"
                                   value={(editApp || selectedApp).gcnNumber}
                                   type="text"
                                   editable={isFieldEditable("gcnNumber")}
                                   isEditing={isEditing}
                                   onChange={(val) => handleFieldChange("gcnNumber", val)}
                                 />
                              </div>
                            </section>

                            {/* Step 7/GĐ6 */}
                            <section className="space-y-4">
                              <div className="flex items-center gap-2 border-b border-slate-800/30 pb-2">
                                <div className="w-1 h-3 bg-emerald-500 rounded-full opacity-50"></div>
                                <h4 className="text-[10px] font-black uppercase tracking-[0.2em] text-slate-500">
                                  {(editApp || selectedApp).workflowType ===
                                  "Quy_trinh_1"
                                    ? "GĐ6: BÀN GIAO KHÁCH HÀNG"
                                    : "Bước 7: BÀN GIAO"}
                                </h4>
                              </div>
                              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                                <DetailCard
                                  theme={theme}
                                  label="Ngày bàn giao GCN cho PTT"
                                  value={
                                    (editApp || selectedApp).ptdaHandoverDate
                                  }
                                  type="date"
                                  errorMessage={dateErrors['ptdaHandoverDate']}
                                  editable={isFieldEditable("ptdaHandoverDate")}
                                  isEditing={isEditing}
                                  onChange={(val) =>
                                    handleFieldChange("ptdaHandoverDate", val)
                                  }
                                />
                                <DetailCard
                                  theme={theme}
                                  label={
                                    isFinishedStep
                                      ? "(*) Ngày BG GCN cho khách"
                                      : "Ngày BG GCN cho khách"
                                  }
                                  value={
                                    (editApp || selectedApp)
                                      .customerHandoverDate
                                  }
                                  type="date"
                                  errorMessage={dateErrors['customerHandoverDate']}
                                  editable={isFieldEditable(
                                    "customerHandoverDate",
                                  )}
                                  isEditing={isEditing}
                                  onChange={(val) =>
                                    handleFieldChange(
                                      "customerHandoverDate",
                                      val,
                                    )
                                  }
                                />
                              </div>
                            </section>
                          </div>
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </div>

                  {/* VƯỚNG MẮC & LỊCH SỬ HỒ SƠ */}
                  <div
                    className={cn(
                      "border rounded-3xl overflow-hidden transition-all",
                      theme === "dark"
                        ? "border-slate-800 bg-slate-900/20"
                        : "border-slate-200 bg-white",
                    )}
                  >
                    <div
                      className={cn(
                        "flex flex-wrap items-center justify-between p-5 transition-colors",
                        theme === "dark"
                          ? "border-b border-slate-800"
                          : "border-b border-slate-200",
                      )}
                    >
                      <div className="flex items-center gap-3">
                        <div className="w-1.5 h-6 bg-slate-500 rounded-full"></div>
                        <h4
                          className={cn(
                            "text-sm font-black uppercase tracking-widest",
                            theme === "dark" ? "text-white" : "text-slate-900",
                          )}
                        >
                          3. Vướng mắc & Lịch sử Hồ sơ
                        </h4>
                      </div>
                    </div>
                    <div className="p-6 space-y-6">
                      {/* Tabs for Issue Tracking/History/Documents */}
                      <div
                        className={cn(
                          "flex flex-wrap items-center gap-2 p-1 rounded-xl transition-all w-fit",
                          theme === "light"
                            ? "bg-slate-100 border border-slate-200"
                            : "bg-slate-900/50 border border-slate-800",
                        )}
                      >
                        <button
                          onClick={() => setDetailTab("Issues")}
                          className={cn(
                            "px-4 py-2 rounded-lg text-[10px] font-black uppercase transition-all flex items-center gap-2",
                            detailTab === "Issues"
                              ? "bg-rose-600 text-white shadow-lg"
                              : theme === "light"
                                ? "text-slate-500 hover:bg-slate-200"
                                : "text-slate-500 hover:text-slate-300",
                          )}
                        >
                          <AlertTriangle size={14} /> Vướng mắc
                        </button>
                        <button
                          onClick={() => setDetailTab("History")}
                          className={cn(
                            "px-4 py-2 rounded-lg text-[10px] font-black uppercase transition-all flex items-center gap-2",
                            detailTab === "History"
                              ? "bg-indigo-600 text-white shadow-lg"
                              : theme === "light"
                                ? "text-slate-500 hover:bg-slate-200"
                                : "text-slate-500 hover:text-slate-300",
                          )}
                        >
                          <HistoryIcon size={14} /> Nhật ký & Lịch sử
                        </button>
                        <button
                          onClick={() => setDetailTab("Documents")}
                          className={cn(
                            "px-4 py-2 rounded-lg text-[10px] font-black uppercase transition-all flex items-center gap-2",
                            detailTab === "Documents"
                              ? "bg-emerald-600 text-white shadow-lg"
                              : theme === "light"
                                ? "text-slate-500 hover:bg-slate-200"
                                : "text-slate-500 hover:text-slate-300",
                          )}
                        >
                          <FileText size={14} /> Tài liệu số
                        </button>
                      </div>

                      {detailTab === "Issues" && (
                        <div className="space-y-6">
                          <div
                            className={cn(
                              "p-5 rounded-2xl border space-y-4",
                              theme === "light"
                                ? "bg-rose-50 border-rose-100"
                                : "bg-rose-500/5 border-rose-500/20",
                            )}
                          >
                            <div className="flex items-center justify-between">
                              <div className="flex items-center gap-2">
                                <AlertTriangle
                                  size={16}
                                  className="text-rose-500"
                                />
                                <h4
                                  className={cn(
                                    "text-xs font-bold uppercase tracking-[0.2em]",
                                    theme === "light"
                                      ? "text-rose-700"
                                      : "text-rose-500",
                                  )}
                                >
                                  Cập nhật Vướng mắc & Sai sót
                                </h4>
                              </div>
                              {((editApp || selectedApp).status === "Error" ||
                                (editApp || selectedApp).isRejected) && (
                                <button
                                  onClick={handleResolveError}
                                  className={cn(
                                    "text-[9px] px-3 py-1 rounded-md font-bold uppercase border transition-all",
                                    theme === "light"
                                      ? "bg-emerald-600 text-white border-emerald-700 hover:bg-emerald-700 shadow-md shadow-emerald-200"
                                      : "bg-emerald-500/10 text-emerald-500 border-emerald-500/20 hover:bg-emerald-500 hover:text-white",
                                  )}
                                >
                                  Đã khắc phục xong
                                </button>
                              )}
                            </div>

                            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                              <DetailCard
                                theme={theme}
                                label="Phân loại Vướng mắc"
                                value={(editApp || selectedApp).issueType}
                                type="select"
                                editable={isEditing}
                                options={[
                                  "None",
                                  "Sai sót nội bộ",
                                  "Sai sót khách hàng",
                                  "Sai sót cơ quan nhà nước",
                                  "Sai sót chủ đầu tư",
                                  "Sai sót Khác",
                                ]}
                                isEditing={isEditing}
                                onChange={(val) =>
                                  handleFieldChange("issueType", val)
                                }
                              />
                              <DetailCard
                                theme={theme}
                                label="Mức độ"
                                value={(editApp || selectedApp).issueSeverity}
                                type="select"
                                editable={isEditing}
                                options={["Minor", "Moderate", "Critical"]}
                                isEditing={isEditing}
                                onChange={(val) =>
                                  handleFieldChange("issueSeverity", val)
                                }
                              />
                            </div>
                            <DetailCard
                              theme={theme}
                              label="Chi tiết vướng mắc / Ghi chú sai sót"
                              value={(editApp || selectedApp).issueNotes}
                              editable={isEditing}
                              isEditing={isEditing}
                              onChange={(val) =>
                                handleFieldChange("issueNotes", val)
                              }
                            />
                          </div>
                        </div>
                      )}

                      {detailTab === "History" && (
                        <div className="space-y-4">
                          {(() => {
                            const { historyCount, auditCount } = buildLogRows(
                              selectedApp || editApp,
                              editApp,
                            );
                            const options: { key: LogFilter; label: string; count: number }[] = [
                              { key: "all", label: "Tất cả", count: historyCount + auditCount },
                              { key: "history", label: "Tiến độ", count: historyCount },
                              { key: "audit", label: "Thao tác", count: auditCount },
                            ];
                            return (
                              <div className="flex flex-wrap items-center gap-2">
                                {options.map((opt) => (
                                  <button
                                    key={opt.key}
                                    type="button"
                                    onClick={() => setLogFilter(opt.key)}
                                    className={cn(
                                      "px-3 py-1.5 rounded-lg text-[10px] font-black uppercase tracking-wider transition-all border",
                                      logFilter === opt.key
                                        ? "bg-indigo-600 text-white border-indigo-600"
                                        : theme === "dark"
                                          ? "border-slate-700 text-slate-400 hover:bg-slate-800"
                                          : "border-slate-200 text-slate-500 hover:bg-slate-100",
                                    )}
                                  >
                                    {opt.label} ({opt.count})
                                  </button>
                                ))}
                              </div>
                            );
                          })()}
                          <div className="overflow-x-auto">
                            <table className="w-full text-left border-collapse min-w-[700px]">
                              <thead>
                                <tr
                                  className={cn(
                                    "border-b text-[10px] font-black uppercase tracking-wider",
                                    theme === "dark"
                                      ? "border-slate-800 text-slate-500"
                                      : "border-slate-200 text-slate-500",
                                  )}
                                >
                                  <th className="p-3 w-[180px]">Thời gian</th>
                                  <th className="p-3 w-[150px]">Người dùng</th>
                                  <th className="p-3">Nội dung & Hành động</th>
                                </tr>
                              </thead>
                              <tbody>
                                {(() => {
                                  const app = selectedApp || editApp;
                                  if (!app) return null;
                                  const { rows: allRows } = buildLogRows(app, editApp);
                                  const merged = allRows.filter(
                                    (r) => logFilter === "all" || r.type === logFilter,
                                  );

                                  if (merged.length === 0)
                                    return (
                                      <tr>
                                        <td
                                          colSpan={3}
                                          className="p-10 text-center text-[10px] text-slate-500 font-black uppercase tracking-widest"
                                        >
                                          {isHistoryLoading
                                            ? 'Đang tải lịch sử...'
                                            : allRows.length > 0
                                              ? 'Không có dòng nào trong bộ lọc này'
                                              : 'Chưa có lịch sử xử lý'}
                                        </td>
                                      </tr>
                                    );

                                  return merged.map((log, index) => (
                                    <tr
                                      key={`${log.type}-${log.id || "noid"}-${log.time || "notime"}-${index}`}
                                      className={cn(
                                        "border-b transition-colors group",
                                        theme === "dark"
                                          ? "border-slate-800/50 hover:bg-slate-800/20 text-slate-300"
                                          : "border-slate-100 hover:bg-slate-50 text-slate-700",
                                      )}
                                    >
                                      <td className="p-3 text-[11px] whitespace-nowrap align-top pt-4">
                                        <div className="font-bold">
                                          {formatLogTime(log.time)}
                                        </div>
                                      </td>
                                      <td className="p-3 text-[11px] font-bold text-indigo-400 align-top pt-4 whitespace-nowrap">
                                        {log.user}
                                      </td>
                                      <td className="p-3 text-[11px] py-4">
                                        <div className="flex items-center gap-2 mb-1">
                                          <span
                                            className={cn(
                                              "px-2 py-0.5 rounded-md font-black text-[9px] uppercase tracking-tighter",
                                              log.content === "Đã khắc phục"
                                                ? "bg-emerald-500/10 text-emerald-500"
                                                : log.action.includes(
                                                      "[Hàng loạt]",
                                                    )
                                                  ? "bg-purple-500/10 text-purple-500"
                                                  : log.action.includes(
                                                        "[Tiến độ]",
                                                      )
                                                    ? "bg-emerald-500/10 text-emerald-500"
                                                    : "bg-indigo-500/10 text-indigo-500",
                                            )}
                                          >
                                            {log.action}
                                          </span>
                                        </div>
                                        <div
                                          className={cn(
                                            "text-[11px] leading-relaxed",
                                            theme === "dark"
                                              ? "text-slate-400"
                                              : "text-slate-600",
                                          )}
                                        >
                                          {log.content}
                                        </div>
                                      </td>
                                    </tr>
                                  ));
                                })()}
                              </tbody>
                            </table>
                          </div>
                        </div>
                      )}

                      {detailTab === "Documents" && (
                        <div className="space-y-6 animate-in fade-in duration-300">
                          <div className="flex items-center justify-between mb-2 text-left">
                            <h4 className="text-[10px] font-black uppercase tracking-[0.2em] text-slate-500">
                              Danh sách tài liệu đã đính kèm
                            </h4>
                            <div className="relative">
                              <input
                                type="file"
                                id="doc-upload"
                                className="hidden"
                                onChange={handleFileUpload}
                              />
                              <button
                                onClick={() =>
                                  document.getElementById("doc-upload")?.click()
                                }
                                className="flex items-center gap-2 px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-[10px] font-bold uppercase transition-all shadow-lg shadow-emerald-900/20 active:scale-95"
                              >
                                <Plus size={14} /> Tải tài liệu lên
                              </button>
                            </div>
                          </div>

                          {(editApp || selectedApp).scannedFiles &&
                          (editApp || selectedApp).scannedFiles!.length > 0 ? (
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-left">
                              {(editApp || selectedApp).scannedFiles?.map(
                                (file, index) => (
                                  <div
                                    key={`${file.id || "scanned-file"}-${index}`}
                                    className={cn(
                                      "p-4 rounded-2xl border transition-all flex items-center justify-between group",
                                      theme === "dark"
                                        ? "bg-slate-800/40 border-slate-700 hover:border-indigo-500/50"
                                        : "bg-slate-50 border-slate-200 hover:border-indigo-300",
                                    )}
                                  >
                                    <div
                                      className="flex items-center gap-3 overflow-hidden cursor-pointer flex-1"
                                      onClick={() => setPreviewFile(file)}
                                    >
                                      <div className="w-10 h-10 rounded-xl bg-indigo-500/10 flex items-center justify-center text-indigo-500 shrink-0 group-hover:bg-indigo-500 group-hover:text-white transition-colors">
                                        {file.type.startsWith("image/") ? (
                                          <Camera size={20} />
                                        ) : (
                                          <FileText size={20} />
                                        )}
                                      </div>
                                      <div className="min-w-0">
                                        <div className="flex items-center gap-2">
                                          <p
                                            className={cn(
                                              "text-xs font-bold truncate",
                                              theme === "dark"
                                                ? "text-white"
                                                : "text-slate-900",
                                            )}
                                          >
                                            {file.name}
                                          </p>
                                          {file.isShared && (
                                            <span
                                              className="text-[10px] text-indigo-400 font-bold shrink-0"
                                              title="Tài liệu chung"
                                            >
                                              🔗
                                            </span>
                                          )}
                                        </div>
                                        <p className="text-[10px] text-slate-500 mt-0.5 uppercase tracking-tighter">
                                          {file.uploadDate}{" "}
                                          {file.isShared &&
                                            "• [🔗 Tài liệu chung]"}
                                        </p>
                                      </div>
                                    </div>
                                    <div className="flex items-center gap-2">
                                      <button
                                        onClick={() => setPreviewFile(file)}
                                        className="p-2 bg-slate-100 dark:bg-slate-900 text-slate-500 hover:text-indigo-500 rounded-lg transition-all"
                                        title="Xem nhanh"
                                      >
                                        <Eye size={16} />
                                      </button>
                                      <button
                                        onClick={() =>
                                          handleDeleteFile(file.id)
                                        }
                                        className="p-2 bg-slate-100 dark:bg-slate-900 text-slate-400 hover:text-rose-500 rounded-lg transition-all"
                                        title="Xóa"
                                      >
                                        <Trash2 size={16} />
                                      </button>
                                    </div>
                                  </div>
                                ),
                              )}
                            </div>
                          ) : (
                            <div
                              className={cn(
                                "p-12 border-2 border-dashed rounded-3xl text-center",
                                theme === "dark"
                                  ? "border-slate-800 bg-slate-900/10"
                                  : "border-slate-200 bg-slate-50",
                              )}
                            >
                              <div className="w-16 h-16 bg-slate-200 dark:bg-slate-800 rounded-full flex items-center justify-center mx-auto mb-4 opacity-50">
                                <Upload size={32} className="text-slate-400" />
                              </div>
                              <p className="text-[10px] text-slate-500 font-bold uppercase tracking-[0.2em]">
                                Chưa có tài liệu số đính kèm
                              </p>
                              <p className="text-[10px] text-slate-400 mt-1 uppercase">
                                Vui lòng nhấp nút bên trên để bắt đầu tải lên
                              </p>
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              </div>

              <div
                className={cn(
                  "p-6 border-t flex flex-wrap items-center gap-3 mt-auto sticky bottom-0 z-50",
                  theme === "light"
                    ? "bg-white border-slate-200"
                    : "bg-slate-950 border-slate-700",
                )}
              >
                {!isEditing &&
                (editApp || selectedApp).status !== "Completed" ? (
                  <>
                    <div className="flex items-center gap-2">
                      {/* Báo lỗi / Sai sót */}
                      {[
                        "PTT",
                        "KT",
                        "PTDA",
                        "MANAGER",
                        "DIRECTOR",
                        "ADMIN",
                        "MANAGER_ALL",
                        "MANAGER_PTT",
                        "MANAGER_KT",
                        "MANAGER_PTDA",
                      ].includes(userRole) && (
                        <div className="relative">
                          {!isReportIssueFormOpen ? (
                            <button
                              disabled={
                                ![
                                  "PTT",
                                  "KT",
                                  "PTDA",
                                  "MANAGER",
                                  "DIRECTOR",
                                  "ADMIN",
                                  "MANAGER_ALL",
                                  "MANAGER_PTT",
                                  "MANAGER_KT",
                                  "MANAGER_PTDA",
                                ].includes(userRole)
                              }
                              onClick={() => {
                                if (
                                  ![
                                    "PTT",
                                    "KT",
                                    "PTDA",
                                    "MANAGER",
                                    "DIRECTOR",
                                    "ADMIN",
                                    "MANAGER_ALL",
                                    "MANAGER_PTT",
                                    "MANAGER_KT",
                                    "MANAGER_PTDA",
                                  ].includes(userRole)
                                )
                                  return;
                                setIsReportIssueFormOpen(true);
                              }}
                              className="p-4 border border-rose-500/30 text-rose-500 rounded-2xl hover:bg-rose-500 hover:text-white transition-all shadow-lg shadow-rose-900/20 flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed"
                              title="Báo sai sót"
                            >
                              <AlertTriangle size={20} />
                              <span className="text-[10px] font-black uppercase tracking-widest hidden lg:inline">
                                Báo lỗi
                              </span>
                            </button>
                          ) : (
                            <div
                              className={cn(
                                "absolute bottom-full mb-3 right-0 w-80 p-6 rounded-[2rem] border space-y-4 shadow-2xl z-[101]",
                                theme === "dark"
                                  ? "bg-slate-950 border-rose-500/30 shadow-black"
                                  : "bg-white border-rose-200 shadow-[0_12px_40px_rgba(244,63,94,0.15)]",
                              )}
                            >
                              <div className="flex justify-between items-center">
                                <label className="text-[10px] font-black uppercase text-slate-500 tracking-tighter">
                                  Thông tin vướng mắc
                                </label>
                                <button
                                  onClick={() =>
                                    setIsReportIssueFormOpen(false)
                                  }
                                  className="text-slate-400 hover:text-rose-500 p-1"
                                >
                                  <X size={18} />
                                </button>
                              </div>
                              <div className="grid grid-cols-2 gap-2">
                                <select
                                  value={reportIssueType}
                                  onChange={(e) =>
                                    setReportIssueType(
                                      e.target.value as IssueType,
                                    )
                                  }
                                  className={cn(
                                    "w-full p-3 rounded-xl border text-[10px] font-black uppercase",
                                    theme === "dark"
                                      ? "bg-slate-900 border-slate-700 text-white"
                                      : "bg-white border-slate-200 text-slate-900",
                                  )}
                                >
                                  <option value="Sai sót nội bộ">Nội bộ</option>
                                  <option value="Sai sót khách hàng">
                                    Khách hàng
                                  </option>
                                  <option value="Sai sót cơ quan nhà nước">
                                    CQNN
                                  </option>
                                  <option value="Sai sót chủ đầu tư">
                                    CĐT
                                  </option>
                                  <option value="Sai sót Khác">Khác</option>
                                </select>
                                <select
                                  value={reportIssueSeverity}
                                  onChange={(e) =>
                                    setReportIssueSeverity(
                                      e.target.value as IssueSeverity,
                                    )
                                  }
                                  className={cn(
                                    "w-full p-3 rounded-xl border text-[10px] font-black uppercase",
                                    theme === "dark"
                                      ? "bg-slate-900 border-slate-700 text-white"
                                      : "bg-white border-slate-200 text-slate-900",
                                  )}
                                >
                                  <option value="Critical">Khẩn cấp</option>
                                  <option value="Moderate">Vừa</option>
                                  <option value="Minor">Nhẹ</option>
                                </select>
                              </div>
                              <textarea
                                value={reportIssueNote}
                                onChange={(e) =>
                                  setReportIssueNote(e.target.value)
                                }
                                placeholder="Mô tả chi tiết sai sót..."
                                className={cn(
                                  "w-full p-4 rounded-2xl border text-xs font-bold min-h-[100px] outline-none focus:ring-2 focus:ring-rose-500/20",
                                  theme === "dark"
                                    ? "bg-slate-900 border-slate-800 text-white"
                                    : "bg-white border-slate-200 text-slate-900",
                                )}
                              />
                              <button
                                disabled={
                                  ![
                                    "PTT",
                                    "KT",
                                    "PTDA",
                                    "MANAGER",
                                    "DIRECTOR",
                                    "ADMIN",
                                    "MANAGER_ALL",
                                    "MANAGER_PTT",
                                    "MANAGER_KT",
                                    "MANAGER_PTDA",
                                  ].includes(userRole)
                                }
                                onClick={() => {
                                  if (
                                    ![
                                      "PTT",
                                      "KT",
                                      "PTDA",
                                      "MANAGER",
                                      "DIRECTOR",
                                      "ADMIN",
                                      "MANAGER_ALL",
                                      "MANAGER_PTT",
                                      "MANAGER_KT",
                                      "MANAGER_PTDA",
                                    ].includes(userRole)
                                  )
                                    return;
                                  handleSingleOrBulkReportIssue(
                                    [editApp || selectedApp].filter(
                                      Boolean,
                                    ) as Application[],
                                  );
                                }}
                                className="w-full py-4 bg-rose-600 text-white rounded-2xl text-[10px] font-black uppercase tracking-widest hover:bg-rose-500 transition-all shadow-lg shadow-rose-900/30 disabled:opacity-50 disabled:cursor-not-allowed"
                              >
                                Xác nhận gửi báo cáo
                              </button>
                            </div>
                          )}
                        </div>
                      )}

                      {/* Trả về */}
                      {(editApp || selectedApp).currentStep !== "S1_ChuanBi" &&
                        (editApp || selectedApp).currentStep !==
                          "GD1_ChuanBi" && (
                          <button
                            disabled={
                              ![
                                "PTT",
                                "KT",
                                "PTDA",
                                "MANAGER",
                                "DIRECTOR",
                                "ADMIN",
                                "MANAGER_ALL",
                                "MANAGER_PTT",
                                "MANAGER_KT",
                                "MANAGER_PTDA",
                              ].includes(userRole)
                            }
                            onClick={() => {
                              if (
                                ![
                                  "PTT",
                                  "KT",
                                  "PTDA",
                                  "MANAGER",
                                  "DIRECTOR",
                                  "ADMIN",
                                  "MANAGER_ALL",
                                  "MANAGER_PTT",
                                  "MANAGER_KT",
                                  "MANAGER_PTDA",
                                ].includes(userRole)
                              )
                                return;
                              const app = selectedApp || editApp;
                              let returnStep = "";
                              const workflowType =
                                app.workflowType || "Quy_trinh_1";
                              const steps =
                                workflowType === "Quy_trinh_2"
                                  ? WORKFLOW_2_STEPS
                                  : WORKFLOW_1_STEPS;
                              const currentIdx = steps.indexOf(app.currentStep);
                              if (currentIdx > 0)
                                returnStep = steps[currentIdx - 1];

                              const reason = prompt(
                                "Lý do trả hồ sơ / quay lại bước trước:",
                              );
                              if (reason) {
                                handleRejectApp(returnStep, reason);
                              }
                            }}
                            className={cn(
                              "p-4 rounded-2xl transition-all shadow-lg flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed border",
                              theme === "light"
                                ? "bg-slate-100 border-slate-200 text-slate-500 hover:bg-slate-200 hover:text-slate-700"
                                : "bg-slate-800 border-slate-700 text-slate-400 hover:text-white hover:bg-slate-700",
                            )}
                            title="Trả về"
                          >
                            <RotateCcw size={20} />
                            <span className="text-[10px] font-black uppercase tracking-widest hidden lg:inline">
                              Trả về
                            </span>
                          </button>
                        )}

                      {/* Edit Icon */}
                      {effectiveUserCanEdit && (
                        <button
                          onClick={() => {
                            setEditApp(selectedApp);
                            setIsEditing(true);
                          }}
                          className="p-4 bg-indigo-500/10 border border-indigo-500/20 text-indigo-400 hover:bg-indigo-500 hover:text-white rounded-2xl transition-all shadow-lg flex items-center justify-center gap-2"
                          title="Sửa"
                        >
                          <Edit2 size={20} />
                          <span className="text-[10px] font-black uppercase tracking-widest hidden lg:inline">
                            Sửa hồ sơ
                          </span>
                        </button>
                      )}
                    </div>

                    {/* Main Transition Action */}
                    <div className="flex-1">
                      {(() => {
                        const app = editApp || selectedApp;
                        const role = userRole;
                        if (app.status === "Error") {
                          const effectiveDept = getRecordDept(app, stepConfig);

                          let canAction = canDeptActOnRecord(role, app, stepConfig);

                          // Cô lập phân quyền cho Quy trình 1
                          if (app.workflowType === "Quy_trinh_1") {
                            if (
                              app.currentStep === "GD2_Cho_Nop_VPDK" &&
                              role === "KT"
                            ) {
                              canAction = true;
                            }
                          }

                          return (
                            <button
                              disabled={!canAction}
                              onClick={() => {
                                if (!canAction) return;
                                handleResolveError();
                              }}
                              className="w-full py-4 bg-emerald-600 text-white rounded-2xl text-[11px] font-black uppercase tracking-widest hover:bg-emerald-500 shadow-xl shadow-emerald-900/20 transition-all flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed"
                            >
                              <CheckCircle2 size={20} /> Xác nhận đã khắc phục
                              lỗi
                            </button>
                          );
                        }

                        const effectiveDept = getRecordDept(app, stepConfig);

                        let canAction = canDeptActOnRecord(role, app, stepConfig);

                        // Cô lập phân quyền cho Quy trình 1
                        if (app.workflowType === "Quy_trinh_1") {
                          if (
                            app.currentStep === "GD2_Cho_Nop_VPDK" &&
                            role === "KT"
                          ) {
                            canAction = true;
                          }
                        }
                        // Luôn lấy bước kế tiếp bình thường; với khách tự làm, WorkflowEngine
                        // sẽ tự nhảy tới bước Bàn giao khi hợp lệ.
                        const nextStep =
                          app.currentStep === "Hoan_Tat"
                            ? null
                            : getNextStep(
                                app.currentStep,
                                app.workflowType || "Quy_trinh_1",
                              );
                        const isJumpTransition = nextStep
                          ? WorkflowEngine.determineTargetStep(app, nextStep).isJump
                          : false;

                        if (canAction && nextStep) {
                          const nextLabel = (
                            stepConfig[nextStep] ||
                            INITIAL_STEP_CONFIG[nextStep]
                          )?.label;
                          return (
                            <button
                              onClick={() => {
                                const bulkSteps = [
                                  "S2_KT_Tiep_Nhan",
                                  "S2_KT_Ban_giao",
                                  "S3_Nop_VPDK",
                                  "S5_Tai_Chinh_Khach_Hang",
                                  "S5_1_PTDA_TiepNhan",
                                  "S6_Nhan_So_GCN",
                                  "S7_PTDA_Ban_Giao",
                                  "S7_1_PTT_Tiep_Nhan",
                                  "S7_2_Ban_Giao_Khach",
                                  "Hoan_Tat",
                                  "GD1_Cho_KT_TiepNhan",
                                  "GD2_Cho_Nop_VPDK",
                                  "GD3_Nop_VPDK",
                                  "GD4_Cho_Nop_NVTC",
                                  "GD4_Cho_KT_TiepNhan_LaySo",
                                  "GD5_Cho_Ky_In_GCN",
                                  "GD5_Cho_GCN",
                                  "GD5_Cho_PTT_TiepNhan_BG",
                                  "GD6_Cho_BG_Khach",
                                ];
                                if (bulkSteps.includes(nextStep)) {
                                  handleBulkStepTransition(nextStep, [app.id]);
                                } else {
                                  handleStepTransition(nextStep);
                                }
                              }}
                              data-confirm-transition
                              className="w-full py-4 bg-indigo-600 text-white rounded-2xl text-[11px] font-black uppercase tracking-[0.15em] hover:bg-indigo-500 shadow-2xl shadow-indigo-900/40 transition-all flex items-center justify-center gap-3 hover:scale-[1.02] active:scale-95 border-b-4 border-indigo-800"
                            >
                              {isJumpTransition ? (
                                <>
                                  Chuyển thẳng đến Chờ bàn giao{" "}
                                  <ChevronRight size={20} />
                                </>
                              ) : (
                                <>
                                  <span className="opacity-70">
                                    Chuyển tới:
                                  </span>{" "}
                                  {nextLabel} <ChevronRight size={20} />
                                </>
                              )}
                            </button>
                          );
                        }
                        return null;
                      })()}
                    </div>
                  </>
                ) : isEditing ? (
                  <div className="flex flex-col gap-4 w-full text-left">
                    {conflictWarning && (
                      <div
                        className={cn(
                          "flex items-start gap-2 px-4 py-3 rounded-2xl mb-2 border",
                          theme === "dark"
                            ? "bg-amber-500/10 text-amber-400 border-amber-500/30 font-bold"
                            : "bg-amber-50 text-amber-700 border-amber-200",
                        )}
                      >
                        <AlertTriangle size={16} className="shrink-0 mt-0.5" />
                        <div className="space-y-1">
                          <p className="font-bold text-sm">Xung đột dữ liệu!</p>
                          <p className="text-xs opacity-95 font-medium leading-relaxed">
                            {conflictWarning}
                          </p>
                          <div className="flex gap-2 pt-2">
                            <button
                              type="button"
                              onClick={() => {
                                setEditApp(selectedApp);
                                setConflictWarning(null);
                              }}
                              className="px-3 py-1.5 bg-amber-500 hover:bg-amber-600 text-white rounded-xl text-[10px] font-black uppercase tracking-wider transition-all"
                            >
                              Tải lại version mới
                            </button>
                            <button
                              type="button"
                              onClick={() => setConflictWarning(null)}
                              className={cn(
                                "px-3 py-1.5 rounded-xl text-[10px] font-bold uppercase tracking-wider border transition-all",
                                theme === "dark"
                                  ? "border-amber-400/20 text-amber-400 hover:bg-amber-400/10"
                                  : "border-amber-300 text-amber-800 hover:bg-amber-100",
                              )}
                            >
                              Vẫn lưu của tôi
                            </button>
                          </div>
                        </div>
                      </div>
                    )}
                    <div className="flex gap-4 w-full">
                      <button
                        onClick={() => {
                          setIsEditing(false);
                          setEditApp(null);
                          setConflictWarning(null);
                        }}
                        className={cn(
                          "flex-1 py-4 rounded-2xl text-[10px] font-black uppercase tracking-widest transition-all border",
                          theme === "light"
                            ? "bg-slate-100 text-slate-500 border-slate-200 hover:bg-slate-200"
                            : "bg-slate-800 text-slate-400 border-slate-700 hover:bg-slate-700",
                        )}
                      >
                        Hủy bỏ
                      </button>
                      <button
                        onClick={handleUpdateApp}
                        className="flex-[2] py-4 bg-emerald-600 text-white rounded-2xl text-[11px] font-black uppercase tracking-[0.2em] hover:bg-emerald-500 shadow-xl shadow-emerald-900/20 transition-all flex items-center justify-center gap-2"
                      >
                        <Save size={20} /> Lưu thay đổi hồ sơ
                      </button>
                    </div>
                  </div>
                ) : null}
              </div>
            </motion.div>

            {/* Propose Exception Dialog Modal */}
            {proposeOpen && (
              <div className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-md">
                <div
                  className={cn(
                    "w-full max-w-md rounded-3xl p-6 shadow-2xl border transition-all",
                    theme === "light"
                      ? "bg-white border-slate-200 text-slate-900"
                      : "bg-slate-900 border-slate-800 text-slate-100",
                  )}
                >
                  <div className="flex items-center gap-3 mb-4">
                    <div className="p-3 bg-amber-500/10 text-amber-500 rounded-2xl">
                      <AlertTriangle size={24} />
                    </div>
                    <div>
                      <h4 className="text-lg font-black tracking-tight uppercase font-serif">
                        Đề xuất Ngoại lệ
                      </h4>
                      <p className="text-xs text-slate-500">
                        Gửi đề xuất xin duyệt bỏ qua kiểm tra tự động lệch tiến
                        độ GCN
                      </p>
                    </div>
                  </div>

                  <div className="space-y-4">
                    <div>
                      <label className="block text-[10px] font-black uppercase tracking-wider text-slate-400 mb-1.5 ms-1">
                        Lý do đề xuất / Thực trạng tế
                      </label>
                      <textarea
                        value={proposeReason}
                        onChange={(e) => setProposeReason(e.target.value)}
                        placeholder="Nhập lý do chi tiết (ví dụ: GCN được cấp thực tế sớm hơn chu trình bàn giao standard do có chỉ thị gấp...)"
                        rows={4}
                        className={cn(
                          "w-full rounded-2xl p-4 text-sm font-medium focus:ring-2 focus:ring-amber-500 outline-none border transition-all resize-none",
                          theme === "light"
                            ? "bg-slate-50 border-slate-200 focus:bg-white focus:border-amber-500 text-slate-900"
                            : "bg-slate-950 border-slate-800 focus:bg-slate-900 focus:border-amber-500 text-slate-100 placeholder:text-slate-600",
                        )}
                      />
                    </div>
                  </div>

                  <div className="flex gap-3 mt-6">
                    <button
                      onClick={() => {
                        setProposeOpen(false);
                        setProposeReason("");
                      }}
                      className={cn(
                        "flex-1 py-3 rounded-2xl text-[10px] font-black uppercase tracking-widest border transition-all",
                        theme === "light"
                          ? "bg-slate-50 border-slate-200 text-slate-500 hover:bg-slate-100"
                          : "bg-slate-950 border-slate-800 text-slate-400 hover:bg-slate-900",
                      )}
                    >
                      Hủy bỏ
                    </button>
                    <button
                      disabled={!proposeReason.trim()}
                      onClick={async () => {
                        await handleProposeException(
                          currentApp.id as string,
                          proposeReason,
                        );
                        setProposeOpen(false);
                        setProposeReason("");
                      }}
                      className="flex-1 py-3 bg-amber-600 hover:bg-amber-500 text-white rounded-2xl text-[10px] font-black uppercase tracking-widest transition-all disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                      Gửi Đề xuất
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* Approve Exception Dialog Modal */}
            {approveOpen && (
              <div className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-md">
                <div
                  className={cn(
                    "w-full max-w-md rounded-3xl p-6 shadow-2xl border transition-all",
                    theme === "light"
                      ? "bg-white border-slate-200 text-slate-900"
                      : "bg-slate-900 border-slate-800 text-slate-100",
                  )}
                >
                  <div className="flex items-center gap-3 mb-4">
                    <div className="p-3 bg-indigo-500/10 text-indigo-500 rounded-2xl">
                      <CheckCircle2 size={24} />
                    </div>
                    <div>
                      <h4 className="text-lg font-black tracking-tight uppercase font-serif">
                        Phê duyệt Ngoại lệ
                      </h4>
                      <p className="text-xs text-slate-500">
                        Xác nhận bỏ qua cảnh báo và tiếp tục tiến độ chuẩn của
                        hồ sơ
                      </p>
                    </div>
                  </div>

                  <div className="space-y-4">
                    {currentApp?.checklist?.["bypass_proposed"] && (
                      <div
                        className={cn(
                          "p-4 rounded-2xl border border-dashed text-xs font-semibold leading-relaxed",
                          theme === "light"
                            ? "bg-amber-50/50 border-amber-200 text-amber-800"
                            : "bg-amber-950/20 border-amber-900/40 text-amber-300",
                        )}
                      >
                        <p className="font-extrabold uppercase tracking-wider text-[10px] text-amber-500 mb-1">
                          Đề xuất từ Chuyên viên:
                        </p>
                        <p>
                          "
                          {currentApp.issueNotes?.replace(
                            "Đang chờ duyệt ngoại lệ: ",
                            "",
                          )}
                          "
                        </p>
                      </div>
                    )}

                    <div>
                      <label className="block text-[10px] font-black uppercase tracking-wider text-slate-400 mb-1.5 ms-1">
                        Ghi chú phê duyệt / Ý kiến lãnh đạo
                      </label>
                      <textarea
                        value={approveNotes}
                        onChange={(e) => setApproveNotes(e.target.value)}
                        placeholder="Ghi nhận các ý kiến chỉ đạo hoặc ghi chú kiểm soát tại đây..."
                        rows={4}
                        className={cn(
                          "w-full rounded-2xl p-4 text-sm font-medium focus:ring-2 focus:ring-indigo-500 outline-none border transition-all resize-none",
                          theme === "light"
                            ? "bg-slate-50 border-slate-200 focus:bg-white focus:border-indigo-500 text-slate-900"
                            : "bg-slate-950 border-slate-800 focus:bg-slate-900 focus:border-indigo-500 text-slate-100 placeholder:text-slate-600",
                        )}
                      />
                    </div>
                  </div>

                  <div className="flex gap-3 mt-6">
                    <button
                      onClick={() => {
                        setApproveOpen(false);
                        setApproveNotes("");
                      }}
                      className={cn(
                        "flex-1 py-3 rounded-2xl text-[10px] font-black uppercase tracking-widest border transition-all",
                        theme === "light"
                          ? "bg-slate-50 border-slate-200 text-slate-500 hover:bg-slate-100"
                          : "bg-slate-950 border-slate-800 text-slate-400 hover:bg-slate-900",
                      )}
                    >
                      Hủy bỏ
                    </button>
                    <button
                      disabled={!approveNotes.trim()}
                      onClick={async () => {
                        await handleApproveException(
                          currentApp.id as string,
                          approveNotes || "Lãnh đạo phê duyệt ngoại lệ.",
                        );
                        setApproveOpen(false);
                        setApproveNotes("");
                      }}
                      className="flex-1 py-3 bg-indigo-600 hover:bg-indigo-500 text-white rounded-2xl text-[10px] font-black uppercase tracking-widest transition-all disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                      Phê duyệt
                    </button>
                  </div>
                </div>
              </div>
            )}
          </>
        )}
      </AnimatePresence>
    </>
  );
};