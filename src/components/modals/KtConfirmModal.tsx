import React, { useEffect, useMemo, useState } from 'react';
import { X, CheckCircle } from 'lucide-react';
import { isPendingKtConfirm } from '../../utils/statusEngine';

export interface KtConfirmModalProps {
  isOpen: boolean;
  onClose: () => void;
  applications: any[];
  initialProject?: string;
  onConfirm: (ids: (string | number)[]) => Promise<void> | void;
}

const normalizeCode = (s: string) => s.trim().toLowerCase();

export default function KtConfirmModal({ isOpen, onClose, applications, initialProject = '', onConfirm }: KtConfirmModalProps) {
  const [project, setProject] = useState(initialProject);
  const [excluded, setExcluded] = useState<Set<string>>(new Set());
  const [missingText, setMissingText] = useState('');
  const [search, setSearch] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (isOpen) { setProject(initialProject); setExcluded(new Set()); setMissingText(''); setSearch(''); }
  }, [isOpen, initialProject]);

  const pending = useMemo(() => (applications || []).filter(a => isPendingKtConfirm(a)), [applications]);
  const projects = useMemo(() => Array.from(new Set(pending.map(a => a.projectName || ''))).filter(Boolean).sort(), [pending]);
  const inScope = useMemo(() => pending.filter(a => !project || (a.projectName || '') === project), [pending, project]);
  const shown = useMemo(() => {
    const q = search.trim().toLowerCase();
    return q ? inScope.filter(a => `${a.unitCode} ${a.customerName || ''}`.toLowerCase().includes(q)) : inScope;
  }, [inScope, search]);

  // Dán mã căn chưa nhận -> tự bỏ chọn các hồ sơ đó
  const applyMissing = () => {
    const codes = new Set(missingText.split(/[\s,;]+/).map(normalizeCode).filter(Boolean));
    const next = new Set(excluded);
    inScope.forEach(a => { if (codes.has(normalizeCode(String(a.unitCode)))) next.add(String(a.id)); });
    setExcluded(next);
  };
  const notFound = useMemo(() => {
    const codes = missingText.split(/[\s,;]+/).map(normalizeCode).filter(Boolean);
    const have = new Set(inScope.map(a => normalizeCode(String(a.unitCode))));
    return codes.filter(c => !have.has(c));
  }, [missingText, inScope]);

  const selectedIds = inScope.filter(a => !excluded.has(String(a.id))).map(a => a.id);
  const toggle = (id: string) => setExcluded(prev => { const n = new Set(prev); n.has(id) ? n.delete(id) : n.add(id); return n; });

  if (!isOpen) return null;
  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-slate-950/60">
      <div className="w-full max-w-3xl max-h-[90vh] flex flex-col bg-white rounded-2xl shadow-2xl border border-slate-200 text-slate-800">
        <div className="flex items-start justify-between p-5 border-b border-slate-200">
          <div>
            <div className="text-base font-black">KT xác nhận đã nhận hồ sơ</div>
            <div className="text-xs text-slate-500 mt-1">Mặc định chọn tất cả hồ sơ đang chờ. Bỏ chọn những hồ sơ <b>chưa nhận được</b> rồi bấm xác nhận một lần.</div>
          </div>
          <button onClick={onClose} className="p-1 rounded-full hover:bg-slate-100"><X size={18} /></button>
        </div>

        <div className="p-5 space-y-3 overflow-y-auto">
          <div className="flex flex-wrap gap-2 items-center">
            <select value={project} onChange={e => { setProject(e.target.value); setExcluded(new Set()); }} className="border border-slate-300 rounded-lg px-2 py-1.5 text-xs">
              <option value="">Tất cả dự án ({pending.length})</option>
              {projects.map(p => <option key={p} value={p}>{p} ({pending.filter(a => a.projectName === p).length})</option>)}
            </select>
            <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Tìm mã căn / khách hàng…" className="border border-slate-300 rounded-lg px-2 py-1.5 text-xs flex-1 min-w-[180px]" />
            <button onClick={() => setExcluded(new Set())} className="text-xs px-2 py-1.5 rounded-lg border border-slate-300 hover:bg-slate-50">Chọn tất cả</button>
            <button onClick={() => setExcluded(new Set(inScope.map(a => String(a.id))))} className="text-xs px-2 py-1.5 rounded-lg border border-slate-300 hover:bg-slate-50">Bỏ chọn tất cả</button>
          </div>

          <div className="rounded-xl border border-sky-200 bg-sky-50 p-3">
            <div className="text-xs font-bold text-sky-800 mb-1">Dán danh sách mã căn CHƯA nhận (mỗi mã một dòng hoặc cách nhau dấu phẩy)</div>
            <div className="flex gap-2">
              <textarea value={missingText} onChange={e => setMissingText(e.target.value)} rows={2} className="flex-1 border border-sky-200 rounded-lg px-2 py-1 text-xs" placeholder="S3A2401, S3B0901, …" />
              <button onClick={applyMissing} className="px-3 rounded-lg bg-sky-600 text-white text-xs font-bold">Bỏ chọn các mã này</button>
            </div>
            {notFound.length > 0 && <div className="text-[11px] text-amber-700 mt-1">Không thấy trong danh sách chờ: {notFound.slice(0, 10).join(', ')}{notFound.length > 10 ? '…' : ''}</div>}
          </div>

          <div className="border border-slate-200 rounded-xl overflow-hidden">
            <div className="max-h-[38vh] overflow-y-auto">
              <table className="w-full text-xs">
                <thead className="bg-slate-50 sticky top-0"><tr><th className="p-2 w-8"></th><th className="p-2 text-left">Mã căn</th><th className="p-2 text-left">Khách hàng</th><th className="p-2 text-left">Dự án</th></tr></thead>
                <tbody>
                  {shown.map(a => {
                    const off = excluded.has(String(a.id));
                    return (
                      <tr key={a.id} className={off ? 'bg-rose-50 text-slate-400 line-through' : ''}>
                        <td className="p-2"><input type="checkbox" checked={!off} onChange={() => toggle(String(a.id))} /></td>
                        <td className="p-2 font-bold">{a.unitCode}</td><td className="p-2">{a.customerName}</td><td className="p-2">{a.projectName}</td>
                      </tr>
                    );
                  })}
                  {shown.length === 0 && <tr><td colSpan={4} className="p-4 text-center text-slate-400">Không có hồ sơ chờ xác nhận.</td></tr>}
                </tbody>
              </table>
            </div>
          </div>
        </div>

        <div className="flex items-center justify-between p-5 border-t border-slate-200">
          <div className="text-xs text-slate-600">Sẽ xác nhận <b>{selectedIds.length}</b> / {inScope.length} hồ sơ · giữ lại chờ: <b>{inScope.length - selectedIds.length}</b></div>
          <div className="flex gap-2">
            <button onClick={onClose} className="px-4 py-2 rounded-lg border border-slate-300 text-xs font-bold">Đóng</button>
            <button
              disabled={busy || selectedIds.length === 0}
              onClick={async () => { setBusy(true); try { await onConfirm(selectedIds); onClose(); } finally { setBusy(false); } }}
              className="px-4 py-2 rounded-lg bg-sky-600 text-white text-xs font-bold flex items-center gap-1.5 disabled:opacity-50"
            ><CheckCircle size={14} /> Xác nhận đã nhận ({selectedIds.length})</button>
          </div>
        </div>
      </div>
    </div>
  );
}