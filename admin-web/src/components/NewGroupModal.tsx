"use client";
import { useState } from "react";
import { Users } from "lucide-react";
import { Button } from "@/components/Button";
import { Modal } from "@/components/Modal";
import { PeoplePicker } from "@/components/PeoplePicker";
import { Toast } from "@/components/Toast";
import { authStore } from "@/data/repos/auth";
import { message } from "@/data/repos/format";
import { groupsRepo } from "@/data/repos/groups";
import { useStore } from "@/data/repos/useStore";
import type { ChatGroup } from "@/data/contracts/groups";
import { useLoad } from "@/lib/useLoad";

export function NewGroupModal({ onClose, onCreated }: { onClose: () => void; onCreated: (g: ChatGroup) => void }) {
  const me = useStore(authStore);
  const { data: people, error: loadError } = useLoad(groupsRepo.people);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [memberIds, setMemberIds] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const ready = name.trim() !== "" && memberIds.length > 0;

  async function create() {
    setBusy(true);
    setError(null);
    try {
      onCreated(await groupsRepo.create({ name: name.trim(), description: description.trim(), memberIds }));
    } catch (e) {
      setError(message(e));
      setBusy(false);
    }
  }

  return (
    <Modal
      title="New group"
      style={{ width: 600 }}
      onClose={onClose}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>Cancel</Button>
          <Button disabled={!ready || busy} style={ready ? undefined : { opacity: 0.45 }} onClick={create}>
            <Users />
            {busy ? "Creating…" : `Create group · ${memberIds.length + 1} ${memberIds.length ? "people" : "person"}`}
          </Button>
        </>
      }
    >
      {(error ?? loadError) && <div role="alert" style={{ marginBottom: 14 }}><Toast tone="err">{error ?? loadError}</Toast></div>}
      <div className="field">
        <label htmlFor="group-name">Group name</label>
        <input id="group-name" className="input" value={name} maxLength={80} onChange={(e) => setName(e.target.value)} placeholder="e.g. Port runners — Barbours Cut" autoFocus />
      </div>
      <div className="field">
        <label htmlFor="group-desc">Description — optional</label>
        <input id="group-desc" className="input" value={description} maxLength={200} onChange={(e) => setDescription(e.target.value)} placeholder="What this group is for" />
      </div>
      <div className="section-lbl" style={{ margin: "20px 0 10px" }}>Members · you and {memberIds.length} selected</div>
      <PeoplePicker people={(people ?? []).filter((p) => p.id !== me?.id)} value={memberIds} onChange={setMemberIds} />
      <div style={{ marginTop: 16 }}>
        <Toast tone="info"><span>Drivers can read and post. Only office staff add or remove people, rename or delete the group.</span></Toast>
      </div>
    </Modal>
  );
}
