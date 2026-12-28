export type ContainerSize = '40HC' | '40STD' | '20STD';

export const CONTAINER_SIZE_LABEL: Record<ContainerSize, string> = {
  '40HC': "40' HC",
  '40STD': "40' std",
  '20STD': "20' std",
};

export interface ContainerEntry {
  containerNo: string;
  size: ContainerSize;
}

export interface CheckedContainer extends ContainerEntry {
  row: number;
  error: string | null;
  warning: string | null;
}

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

const sizeOf = (cell: string): ContainerSize | null => {
  const s = cell.toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (/^40(HC|HQ)$/.test(s)) return '40HC';
  if (/^40(STD|ST|GP|DV)?$/.test(s)) return '40STD';
  if (/^20(STD|ST|GP|DV)?$/.test(s)) return '20STD';
  return null;
};

/** Pasted text: one per line, or separated by commas, semicolons or tabs. */
export function parseContainerPaste(text: string, size: ContainerSize = '40HC'): ContainerEntry[] {
  return text
    .split(/[\n\r,;\t]+/)
    .map(s => s.trim())
    .filter(Boolean)
    .map(containerNo => ({ containerNo, size }));
}

/** CSV: container no. in the first column, size in any later one. A header row is skipped. */
export function parseContainerCsv(text: string): ContainerEntry[] {
  return text
    .replace(/^\uFEFF/, '')
    .split(/\r?\n/)
    .map(line => line.split(/[,;\t]/).map(c => c.trim().replace(/^"|"$/g, '')))
    .filter((cells, i) => cells[0] && !(i === 0 && !/\d/.test(cells[0])))
    .map(cells => ({
      containerNo: cells[0]!,
      size: cells.slice(1).map(sizeOf).find(Boolean) ?? '40HC',
    }));
}

export function checkContainers(
  entries: ContainerEntry[],
  taken: ReadonlySet<string> = new Set(),
): CheckedContainer[] {
  const firstRow = new Map<string, number>();
  return entries.map((e, i) => {
    const row = i + 1;
    const no = normalizeContainerNo(e.containerNo);
    if (!no) {
      return { ...e, row, error: 'Must be 4 letters + 6 digits + check digit', warning: null };
    }
    const seen = firstRow.get(no);
    if (seen === undefined) firstRow.set(no, row);
    const expected = containerCheckDigit(no);
    return {
      ...e,
      containerNo: no,
      row,
      error: seen !== undefined
        ? `Already on row ${seen}`
        : taken.has(no)
          ? 'Already on an open job'
          : null,
      warning: expected === Number(no.at(-1)) ? null : `Check digit should be ${expected}`,
    };
  });
}
