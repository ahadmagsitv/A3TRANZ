"use client";
import { useRef, useState } from "react";
import {
  CONTAINER_SIZE_LABEL, parseContainerCsv, parseContainerPaste,
  type CheckedContainer, type ContainerEntry, type ContainerSize,
} from "@a3/domain";
import { AlertTriangle, Plus, Upload, X } from "lucide-react";

const PREVIEW = 6;

export function ContainerInput({
  rows,
  onChange,
}: {
  rows: CheckedContainer[];
  onChange: (next: ContainerEntry[]) => void;
}) {
  const [text, setText] = useState("");
  const [showAll, setShowAll] = useState(false);
  const file = useRef<HTMLInputElement>(null);

  const strip = (r: ContainerEntry): ContainerEntry => ({ containerNo: r.containerNo, size: r.size });
  const add = (more: ContainerEntry[]) => more.length && onChange([...rows.map(strip), ...more]);
  const edit = (row: number, patch: Partial<ContainerEntry>) =>
    onChange(rows.map((r) => ({ ...strip(r), ...(r.row === row ? patch : {}) })));
  const commit = () => {
    add(parseContainerPaste(text));
    setText("");
  };

  const bad = rows.filter((r) => r.error);
  const sorted = [...bad, ...rows.filter((r) => !r.error)];
  const visible = showAll ? sorted : sorted.slice(0, Math.max(PREVIEW, bad.length));

  return (
    <>
      <div className="section-lbl" style={{ margin: "22px 0 10px", display: "flex", alignItems: "center" }}>
        Containers
        {rows.length > 0 && (
          <span className={`spill ${bad.length ? "sp-overdue" : "sp-done"}`} style={{ marginLeft: "auto" }}>
            {rows.length} added · {bad.length ? `${bad.length} to fix` : "all valid"}
          </span>
        )}
      </div>
      <div className="field" style={{ marginBottom: 10 }}>
        <label htmlFor="container-paste">Paste container numbers — one per line, or comma-separated</label>
        <textarea
          id="container-paste"
          className="textarea"
          style={{ minHeight: 62, fontVariantNumeric: "tabular-nums" }}
          placeholder="MSCU-552310-6, MSCU-552347-0, …"
          value={text}
          onChange={(e) => setText(e.target.value)}
          onPaste={(e) => {
            if (text) return;
            e.preventDefault();
            add(parseContainerPaste(e.clipboardData.getData("text")));
          }}
          onBlur={commit}
        />
        <div style={{ display: "flex", gap: 16, marginTop: 8 }}>
          <button type="button" className="linkbtn" style={{ color: "var(--amber-ink)", fontSize: 12 }} onClick={() => file.current?.click()}>
            <Upload style={{ width: 13, height: 13, verticalAlign: -2 }} /> Import CSV
          </button>
          <button
            type="button"
            className="linkbtn"
            style={{ color: "var(--amber-ink)", fontSize: 12 }}
            onClick={() => {
              if (text.trim()) commit();
              else onChange([...rows.map(strip), { containerNo: "", size: "40HC" }]);
            }}
          >
            <Plus style={{ width: 13, height: 13, verticalAlign: -2 }} /> Add one
          </button>
          <input
            ref={file}
            type="file"
            accept=".csv,text/csv"
            hidden
            onChange={async (e) => {
              const f = e.target.files?.[0];
              e.target.value = "";
              if (f) add(parseContainerCsv(await f.text()));
            }}
          />
        </div>
      </div>
      {bad.length > 0 && <div className="t-sub" style={{ marginBottom: 8 }}>Rows that need fixing are shown first.</div>}
      {rows.length > 0 && (
        <div className="card" style={{ boxShadow: "none", marginBottom: 6, overflow: "hidden" }}>
          {visible.map((r) => (
            <div className={`ctrrow${r.error ? " bad" : ""}`} key={r.row}>
              <span className="n">{r.row}</span>
              <input
                className="cn"
                value={r.containerNo}
                placeholder="AAAU-123456-7"
                aria-label={`Container ${r.row}`}
                aria-invalid={Boolean(r.error)}
                onChange={(e) => edit(r.row, { containerNo: e.target.value })}
              />
              {(r.error || r.warning) && (
                <span className={`why${r.error ? "" : " soft"}`}>
                  <AlertTriangle />
                  {r.error ?? r.warning}
                </span>
              )}
              <select
                className="select"
                style={{ width: 118, padding: "6px 12px", fontSize: 13 }}
                aria-label={`Size of container ${r.row}`}
                value={r.size}
                onChange={(e) => edit(r.row, { size: e.target.value as ContainerSize })}
              >
                {Object.entries(CONTAINER_SIZE_LABEL).map(([value, label]) => (
                  <option key={value} value={value}>{label}</option>
                ))}
              </select>
              <button
                type="button"
                className="rm"
                aria-label={`Remove container ${r.row}`}
                onClick={() => onChange(rows.filter((x) => x.row !== r.row).map(strip))}
              >
                <X />
              </button>
            </div>
          ))}
          {sorted.length > visible.length && (
            <div className="ctrrow">
              <span className="n" />
              <button type="button" className="linkbtn" style={{ color: "var(--amber-ink)" }} onClick={() => setShowAll(true)}>
                Show all {rows.length} containers
              </button>
            </div>
          )}
        </div>
      )}
    </>
  );
}
