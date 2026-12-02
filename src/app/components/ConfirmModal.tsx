import React from "react";
import { AlertTriangle, X } from "lucide-react";

interface Props {
  open: boolean;
  titulo: string;
  descricao: string;
  confirmLabel?: string;
  cancelLabel?: string;
  onConfirm: () => void;
  onCancel: () => void;
  danger?: boolean;
}

export function ConfirmModal({ open, titulo, descricao, confirmLabel = "Confirmar", cancelLabel = "Cancelar", onConfirm, onCancel, danger = false }: Props) {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center" style={{ background: "rgba(0,0,0,0.45)" }}
      onClick={onCancel}>
      <div className="bg-white rounded-2xl p-6 w-96 shadow-2xl" onClick={e => e.stopPropagation()}>
        <div className="flex items-start gap-4 mb-5">
          <div className="w-11 h-11 rounded-xl flex items-center justify-center shrink-0"
            style={{ background: danger ? "#FEF2F2" : "#FFFBEB" }}>
            <AlertTriangle size={22} style={{ color: danger ? "#EF4444" : "#F59E0B" }} />
          </div>
          <div className="flex-1">
            <p style={{ fontSize: 15, fontWeight: 700, color: "#1A1F2E", marginBottom: 4 }}>{titulo}</p>
            <p style={{ fontSize: 13, color: "#6B7280", lineHeight: 1.5 }}>{descricao}</p>
          </div>
          <button onClick={onCancel} className="p-1 rounded-lg hover:bg-gray-100 shrink-0">
            <X size={16} style={{ color: "#9CA3AF" }} />
          </button>
        </div>
        <div className="flex gap-3 justify-end">
          <button onClick={onCancel} className="px-4 py-2 rounded-xl text-sm transition-colors"
            style={{ border: "1px solid #E5E7EB", color: "#6B7280" }}>
            {cancelLabel}
          </button>
          <button onClick={() => { onConfirm(); }} className="px-4 py-2 rounded-xl text-sm font-medium text-white transition-colors"
            style={{ background: danger ? "#EF4444" : "#F97316" }}>
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
