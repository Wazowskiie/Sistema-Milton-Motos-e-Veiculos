import React from "react";

export function SkeletonBox({ w = "100%", h = 16, rounded = 4, className = "" }: { w?: string | number; h?: number; rounded?: number; className?: string }) {
  return (
    <div className={`skeleton-pulse ${className}`}
      style={{ width: w, height: h, borderRadius: rounded, background: "#E5E7EB" }} />
  );
}

export function SkeletonKPI() {
  return (
    <div className="bg-white rounded-xl p-5 flex gap-4 items-start" style={{ boxShadow: "0 1px 3px rgba(0,0,0,0.08)" }}>
      <SkeletonBox w={44} h={44} rounded={10} />
      <div className="flex-1 space-y-2">
        <SkeletonBox w="60%" h={12} />
        <SkeletonBox w="80%" h={22} />
        <SkeletonBox w="50%" h={11} />
      </div>
    </div>
  );
}

export function SkeletonRow() {
  return (
    <tr style={{ borderBottom: "1px solid #F9FAFB" }}>
      {[...Array(6)].map((_, i) => (
        <td key={i} className="px-4 py-3">
          <SkeletonBox w={i === 1 ? "70%" : i === 0 ? 100 : "50%"} h={13} />
        </td>
      ))}
    </tr>
  );
}

export function EmptyState({ icon, titulo, descricao, acao }: { icon: React.ReactNode; titulo: string; descricao: string; acao?: React.ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center py-16 text-center">
      <div className="w-16 h-16 rounded-2xl flex items-center justify-center mb-4" style={{ background: "#F3F4F6" }}>
        <span style={{ color: "#D1D5DB" }}>{icon}</span>
      </div>
      <p style={{ fontSize: 15, fontWeight: 600, color: "#374151", marginBottom: 6 }}>{titulo}</p>
      <p style={{ fontSize: 13, color: "#9CA3AF", maxWidth: 280, lineHeight: 1.5, marginBottom: acao ? 16 : 0 }}>{descricao}</p>
      {acao}
    </div>
  );
}
