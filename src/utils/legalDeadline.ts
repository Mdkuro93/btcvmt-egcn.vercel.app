// Trục pháp lý: hồ sơ phải được nộp VPĐK chậm nhất 30 ngày LỊCH kể từ "Ngày thu hồ sơ cấp GCN".
// Độc lập với SLA nội bộ từng bước. Giai đoạn 1: chỉ cảnh báo, chưa chặn chuyển bước.
import type { Application } from '../types';

export const LEGAL_DEADLINE_DAYS = 30;
export const LEGAL_WARN_DAYS = 10;
export const LEGAL_DANGER_DAYS = 5;

export type LegalState = 'MISSING' | 'DONE' | 'EXPIRED' | 'DANGER' | 'WARN' | 'OK';

export interface LegalInfo {
  state: LegalState;
  startDate: string | null;   // YYYY-MM-DD
  deadline: string | null;    // YYYY-MM-DD
  daysLeft: number | null;    // âm = đã quá hạn
  round: number;              // lần thu thứ mấy
}

const ymd = (v: any): string | null => {
  if (!v) return null;
  const s = String(v).trim();
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s);
  return m ? `${m[1]}-${m[2]}-${m[3]}` : null;
};
const toUtc = (s: string) => { const [y, m, d] = s.split('-').map(Number); return Date.UTC(y, m - 1, d); };
const todayUtc = () => { const n = new Date(); return Date.UTC(n.getFullYear(), n.getMonth(), n.getDate()); };
const fmt = (ms: number) => { const d = new Date(ms); return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(d.getUTCDate()).padStart(2, '0')}`; };

export function calcLegalDeadline(app: Partial<Application>): LegalInfo {
  const start = ymd(app.gcnDossierCollectedDate);
  const round = app.gcnDossierRound || (start ? 1 : 0);
  // Đã nộp VPĐK (hoặc hoàn tất) thì dừng đếm.
  if (ymd(app.submissionDate) || app.currentStep === 'Hoan_Tat' || app.isHandedOver) {
    return { state: 'DONE', startDate: start, deadline: start ? fmt(toUtc(start) + LEGAL_DEADLINE_DAYS * 864e5) : null, daysLeft: null, round };
  }
  if (!start) return { state: 'MISSING', startDate: null, deadline: null, daysLeft: null, round };
  const deadlineMs = toUtc(start) + LEGAL_DEADLINE_DAYS * 864e5;
  const daysLeft = Math.round((deadlineMs - todayUtc()) / 864e5);
  const state: LegalState = daysLeft < 0 ? 'EXPIRED' : daysLeft <= LEGAL_DANGER_DAYS ? 'DANGER' : daysLeft <= LEGAL_WARN_DAYS ? 'WARN' : 'OK';
  return { state, startDate: start, deadline: fmt(deadlineMs), daysLeft, round };
}

export const legalLabel = (i: LegalInfo): string => {
  switch (i.state) {
    case 'EXPIRED': return `Quá hạn pháp lý ${Math.abs(i.daysLeft || 0)} ngày`;
    case 'DANGER':
    case 'WARN':
    case 'OK': return `Còn ${i.daysLeft} ngày pháp lý`;
    case 'MISSING': return 'Thiếu mốc pháp lý';
    default: return 'Đã nộp VPĐK';
  }
};

export const fmtDmy = (s: string | null): string => (s ? s.split('-').reverse().join('/') : '');