import { AssetCategory } from '../types/finance';

export function formatCurrency(value: number, currency: string = 'TRY', decimals?: number): string {
  const abs = Math.abs(value);
  const autoDecimals = decimals !== undefined ? decimals : abs > 0 && abs < 2 ? 4 : 2;
  const formatted = new Intl.NumberFormat('tr-TR', {
    minimumFractionDigits: autoDecimals,
    maximumFractionDigits: autoDecimals,
  }).format(value);

  if (currency === 'USD') return `$${formatted}`;
  if (currency === 'EUR') return `€${formatted}`;
  return `₺${formatted}`;
}

export function formatSignedCurrency(value: number, currency: string = 'TRY', decimals?: number): string {
  const sign = value > 0 ? '+' : value < 0 ? '-' : '';
  return `${sign}${formatCurrency(Math.abs(value), currency, decimals)}`;
}

export function formatPercent(value: number, withSign = true): string {
  const sign = withSign && value > 0 ? '+' : '';
  return `${sign}%${new Intl.NumberFormat('tr-TR', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(value)}`;
}

export function formatQuantity(value: number): string {
  const isInt = Math.abs(value - Math.round(value)) < 1e-6;
  return new Intl.NumberFormat('tr-TR', {
    minimumFractionDigits: 0,
    maximumFractionDigits: isInt ? 0 : 4,
  }).format(value);
}

export function formatTimeShort(iso?: string | null): string {
  if (!iso) return '--:--';
  try {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return '--:--';
    return d.toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' });
  } catch {
    return '--:--';
  }
}

export function formatDateTimeTr(iso?: string | null): string {
  if (!iso) return '';
  try {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return '';
    return d.toLocaleString('tr-TR', {
      day: '2-digit',
      month: 'long',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return '';
  }
}

export function categoryLabel(category: AssetCategory): string {
  switch (category) {
    case 'BIST':
      return 'BIST Hisse';
    case 'US':
      return 'ABD Hisse';
    case 'TEFAS':
      return 'TEFAS Fon';
    case 'CASH_GOLD':
      return 'Altın / Döviz / Nakit';
  }
}

export function categoryBadgeClass(category: AssetCategory): string {
  switch (category) {
    case 'BIST':
      return 'bg-emerald-500/15 text-emerald-300 border-emerald-500/25';
    case 'US':
      return 'bg-sky-500/15 text-sky-300 border-sky-500/25';
    case 'TEFAS':
      return 'bg-violet-500/15 text-violet-300 border-violet-500/25';
    case 'CASH_GOLD':
      return 'bg-amber-500/15 text-amber-300 border-amber-500/25';
  }
}

export function openExternalUrl(url: string): void {
  if (!url) return;
  if (window.electronAPI?.openExternal) {
    window.electronAPI.openExternal(url);
  } else {
    window.open(url, '_blank', 'noopener,noreferrer');
  }
}
