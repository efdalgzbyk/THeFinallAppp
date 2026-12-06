import React, { useEffect, useState } from 'react';
import { Check, Loader2, Trash2, X } from 'lucide-react';
import { WatchlistGroup } from '../types/finance';

interface WatchlistModalProps {
  open: boolean;
  editingList: WatchlistGroup | null;
  canDelete: boolean;
  onClose: () => void;
  onCreate: (name: string, color: string) => Promise<void>;
  onUpdate: (id: number, name: string, color: string) => Promise<void>;
  onDelete: (id: number) => Promise<void>;
}

const COLOR_SWATCHES = [
  { hex: '#10B981', label: 'Zümrüt' },
  { hex: '#38BDF8', label: 'Gök Mavisi' },
  { hex: '#A78BFA', label: 'Mor' },
  { hex: '#F59E0B', label: 'Amber' },
  { hex: '#F43F5E', label: 'Mercan' },
  { hex: '#14B8A6', label: 'Turkuaz' },
];

export const WatchlistModal: React.FC<WatchlistModalProps> = ({
  open,
  editingList,
  canDelete,
  onClose,
  onCreate,
  onUpdate,
  onDelete,
}) => {
  const [name, setName] = useState('');
  const [color, setColor] = useState('#10B981');
  const [submitting, setSubmitting] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setError(null);
    setConfirmDelete(false);
    if (editingList) {
      setName(editingList.name);
      setColor(editingList.color || '#10B981');
    } else {
      setName('');
      setColor('#10B981');
    }
  }, [open, editingList]);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) {
      setError('Lütfen bir liste adı girin.');
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      if (editingList) {
        await onUpdate(editingList.id, trimmed, color);
      } else {
        await onCreate(trimmed, color);
      }
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'İşlem tamamlanamadı.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async () => {
    if (!editingList) return;
    setSubmitting(true);
    setError(null);
    try {
      await onDelete(editingList.id);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Liste silinemedi.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div
        onClick={onClose}
        className="fixed inset-0 bg-black/65 backdrop-blur-[2px]"
      />
      <div className="relative w-full max-w-md rounded-2xl bg-surface-900 border border-white/[0.09] shadow-2xl shadow-black/70 overflow-hidden z-10">
        <div className="px-5 py-4 border-b border-white/[0.06] flex items-center justify-between">
          <h2 className="text-base font-semibold text-white">
            {editingList ? 'Takip Listesini Düzenle' : 'Yeni Takip Listesi'}
          </h2>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/[0.06]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1.5">
              Liste Adı
            </label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Örn: Temettü Hisseleri, Yapay Zeka, Kısa Vade..."
              maxLength={40}
              autoFocus
              className="w-full bg-surface-850 border border-white/[0.08] focus:border-emerald-500/50 rounded-xl px-3.5 py-2.5 text-sm text-white placeholder:text-slate-500 outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-300 mb-2">
              Renk Etiketi
            </label>
            <div className="flex items-center gap-2.5">
              {COLOR_SWATCHES.map((swatch) => {
                const selected = color.toLowerCase() === swatch.hex.toLowerCase();
                return (
                  <button
                    key={swatch.hex}
                    type="button"
                    onClick={() => setColor(swatch.hex)}
                    title={swatch.label}
                    className={`w-8 h-8 rounded-xl flex items-center justify-center transition-transform ${
                      selected ? 'scale-110 ring-2 ring-white/80 ring-offset-2 ring-offset-surface-900' : 'opacity-75 hover:opacity-100'
                    }`}
                    style={{ backgroundColor: swatch.hex }}
                  >
                    {selected && <Check className="w-4 h-4 text-surface-950 stroke-[3]" />}
                  </button>
                );
              })}
            </div>
          </div>

          {error && (
            <div className="rounded-xl bg-rose-500/10 border border-rose-500/25 px-3 py-2 text-xs text-rose-300">
              {error}
            </div>
          )}

          <div className="pt-2 flex items-center justify-between gap-2">
            <div>
              {editingList && canDelete && (
                confirmDelete ? (
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={handleDelete}
                      disabled={submitting}
                      className="px-3 py-1.5 rounded-lg bg-rose-500/20 hover:bg-rose-500/30 text-rose-300 text-xs font-semibold border border-rose-500/30"
                    >
                      Evet, Sil
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDelete(false)}
                      className="px-2.5 py-1.5 rounded-lg bg-surface-850 text-slate-400 text-xs"
                    >
                      Vazgeç
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmDelete(true)}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs text-rose-400 hover:bg-rose-500/10 transition-colors"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Listeyi Sil</span>
                  </button>
                )
              )}
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="px-3.5 py-2 rounded-xl text-xs font-medium text-slate-300 bg-surface-850 hover:bg-surface-800 border border-white/[0.06]"
              >
                İptal
              </button>
              <button
                type="submit"
                disabled={submitting || !name.trim()}
                className="px-4 py-2 rounded-xl text-xs font-semibold bg-emerald-500 hover:bg-emerald-400 text-surface-950 disabled:opacity-50 inline-flex items-center gap-1.5"
              >
                {submitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>{editingList ? 'Kaydet' : 'Oluştur'}</span>
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};
