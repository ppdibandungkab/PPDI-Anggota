import React, { useEffect } from 'react';
import { AnggotaFullDetail } from '../types/ppdi';
import { JabatanVerificationView } from './JabatanVerificationView';
import { Maximize2, UserCheck, X } from 'lucide-react';

interface QuickJabatanVerifyModalProps {
  isOpen: boolean;
  onClose: () => void;
  onOpenFullView?: () => void;
  onOpenDetailModal?: (member: AnggotaFullDetail) => void;
  onOpenEditModal?: (member: AnggotaFullDetail) => void;
  onNotify?: (message: string) => void;
}

export const QuickJabatanVerifyModal: React.FC<QuickJabatanVerifyModalProps> = ({
  isOpen,
  onClose,
  onOpenFullView,
  onOpenDetailModal,
  onOpenEditModal,
  onNotify,
}) => {
  useEffect(() => {
    if (!isOpen) return;
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !e.defaultPrevented) {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', handleEsc);
    return () => window.removeEventListener('keydown', handleEsc);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-[#111113]/65 backdrop-blur-xs flex items-center justify-center p-2.5 sm:p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label="Verifikasi Pengisian Jabatan Aktif Per Desa"
    >
      <div className="bg-[#F8F7F4] rounded-2xl shadow-2xl max-w-6xl w-full max-h-[92vh] flex flex-col border border-neutral-200 overflow-hidden">
        {/* Header */}
        <div className="px-5 py-3.5 bg-[#064E3B] text-white flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-amber-400/20 border border-amber-300/40 flex items-center justify-center shrink-0">
              <UserCheck className="w-5 h-5 text-amber-300" />
            </div>
            <div className="min-w-0">
              <h3 className="text-sm font-bold tracking-tight truncate">
                Analisis &amp; Verifikasi Pengisian Jabatan Aktif Per Desa
              </h3>
              <p className="text-[11px] text-emerald-100 mt-0.5 truncate">
                Cek kepatuhan 8 jabatan tunggal (maks. 1 orang/desa) serta jabatan multi-personel (Kadus &amp; Staf)
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {onOpenFullView && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenFullView();
                }}
                className="px-3 py-1.5 rounded-lg bg-white/15 hover:bg-white/25 text-white border border-white/25 text-xs font-semibold transition-colors cursor-pointer flex items-center gap-1.5 whitespace-nowrap shrink-0"
                title="Buka modul Verifikasi Jabatan dalam tampilan layar penuh"
              >
                <Maximize2 className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Layar Penuh</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 text-white/80 hover:text-white hover:bg-white/15 rounded-lg transition-colors cursor-pointer"
              title="Tutup"
              aria-label="Tutup modal verifikasi jabatan"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5">
          <JabatanVerificationView
            isModal={true}
            onOpenDetailModal={onOpenDetailModal}
            onOpenEditModal={onOpenEditModal}
            onNotify={onNotify}
          />
        </div>

        {/* Footer */}
        <div className="px-5 py-3 bg-white border-t border-neutral-200 flex items-center justify-between text-xs text-neutral-500 shrink-0">
          <span>
            Perubahan jabatan atau status aktif langsung tersinkronisasi ke data induk anggota.
          </span>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-1.5 bg-neutral-900 hover:bg-neutral-800 text-white font-semibold rounded-lg text-xs cursor-pointer whitespace-nowrap shrink-0"
          >
            Selesai &amp; Tutup
          </button>
        </div>
      </div>
    </div>
  );
};
