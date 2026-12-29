export type ContainerSize = '40HC' | '40STD' | '20STD';

export const CONTAINER_SIZE_LABEL: Record<ContainerSize, string> = {
  '40HC': "40' HC",
  '40STD': "40' std",
  '20STD': "20' std",
};

/** `mscu5523106` / `MSCU 552310 6` → `MSCU-552310-6`; null when it is not ISO 6346 shaped. */
export function normalizeContainerNo(raw: string): string | null {
  const m = /^([A-Z]{3}[UJZ])(\d{6})(\d)$/.exec(raw.toUpperCase().replace(/[\s.-]/g, ''));
  return m ? `${m[1]}-${m[2]}-${m[3]}` : null;
}

/** ISO 6346 check digit. Letters count 10–38, skipping multiples of 11. */
export function containerCheckDigit(containerNo: string): number {
  const body = containerNo.replace(/-/g, '').slice(0, 10);
  let sum = 0;
  for (let i = 0; i < 10; i++) {
    const c = body.charCodeAt(i);
    const n = c < 65 ? c - 48 : c - 55 + Math.floor((c - 56) / 10);
    sum += n * 2 ** i;
  }
  return (sum % 11) % 10;
}

/**
 * One typed container number. Empty is fine: the number may not be known until pickup.
 * `taken` says where each number is already in use.
 */
export function checkContainerNo(
  raw: string,
  taken: ReadonlyMap<string, string> = new Map(),
): { containerNo: string; error: string | null; warning: string | null } {
  if (!raw.trim()) return { containerNo: '', error: null, warning: null };
  const no = normalizeContainerNo(raw);
  if (!no) return { containerNo: raw, error: 'Must be 4 letters + 6 digits + check digit', warning: null };
  const where = taken.get(no);
  if (where) return { containerNo: no, error: `${no} is already on ${where}`, warning: null };
  const digit = containerCheckDigit(no);
  return { containerNo: no, error: null, warning: no.endsWith(String(digit)) ? null : `Check digit should be ${digit}` };
}
