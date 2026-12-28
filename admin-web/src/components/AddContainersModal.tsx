"use client";
import { useState } from "react";
import { checkContainers, type ContainerEntry } from "@a3/domain";
import { Plus } from "lucide-react";
import { Button } from "@/components/Button";
import { ContainerInput } from "@/components/ContainerInput";
import { Modal } from "@/components/Modal";
import { Toast } from "@/components/Toast";
import { consignmentsRepo } from "@/data/repos/consignments";
import { message } from "@/data/repos/format";
import { jobsRepo } from "@/data/repos/jobs";
import type { Consignment } from "@/data/contracts/consignments";
import { useLoad } from "@/lib/useLoad";

export function AddContainersModal({ consignment, onClose, onSaved }: { consignment: Consignment; onClose: () => void; onSaved: (c: Consignment) => void }) {
  const { data: jobs } = useLoad(() => jobsRepo.list());
  const [entries, setEntries] = useState<ContainerEntry[]>([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const taken = new Set([
    ...consignment.containers.map((c) => c.containerNo),
    ...(jobs ?? []).filter((j) => j.status !== "done").map((j) => j.containerNo),
  ]);
  const rows = checkContainers(entries, taken);
  const ready = rows.length > 0 && rows.every((r) => !r.error);

  async function save() {
    setSaving(true);
    setError(null);
    try {
      onSaved(await consignmentsRepo.addContainers(consignment.id, rows.map((r) => ({ containerNo: r.containerNo, size: r.size }))));
    } catch (e) {
      setError(message(e));
      setSaving(false);
    }
  }

  return (
    <Modal
      title={`Add containers to ${consignment.id}`}
      onClose={onClose}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>Cancel</Button>
          <Button variant="amber" disabled={!ready || saving} style={ready ? undefined : { opacity: 0.45 }} onClick={save}>
            <Plus />
            {saving ? "Adding…" : `Add ${rows.length || ""} job${rows.length === 1 ? "" : "s"}`}
          </Button>
        </>
      }
    >
      {error && <div role="alert"><Toast tone="err">{error}</Toast></div>}
      <Toast tone="info"><span>New jobs copy this consignment’s route, dates and rates, and start unassigned.</span></Toast>
      <ContainerInput rows={rows} onChange={setEntries} />
    </Modal>
  );
}
