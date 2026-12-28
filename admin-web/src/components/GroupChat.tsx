"use client";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { Check, Pencil, Trash2, UserCog, UserMinus, UserPlus, Users, X } from "lucide-react";
import { Button } from "@/components/Button";
import { ChatBubbles } from "@/components/ChatBubbles";
import { ChatComposer, type DraftAttachment } from "@/components/ChatComposer";
import { PeoplePicker } from "@/components/PeoplePicker";
import { Toast } from "@/components/Toast";
import { authStore } from "@/data/repos/auth";
import { message, shortDay } from "@/data/repos/format";
import { groupsRepo } from "@/data/repos/groups";
import { subscribeLive } from "@/data/repos/live";
import { useStore } from "@/data/repos/useStore";
import type { ChatGroup } from "@/data/contracts/groups";
import { ROLE_LABEL } from "@/lib/rbac";
import { useLoad } from "@/lib/useLoad";

export function GroupChat({ group, onChanged, onDeleted }: { group: ChatGroup; onChanged: () => void; onDeleted: () => void }) {
  const { data: messages, error, reload } = useLoad(() => groupsRepo.messages(group.id), group.id);
  const [text, setText] = useState("");
  const [draft, setDraft] = useState<DraftAttachment | null>(null);
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState<string | null>(null);
  const [showMembers, setShowMembers] = useState(false);
  const office = group.members.filter((m) => m.role !== "driver").length;

  const changed = useRef(onChanged);
  useEffect(() => {
    changed.current = onChanged;
  });

  useEffect(() => {
    if (group.unread) void groupsRepo.markRead(group.id).then(() => changed.current(), () => undefined);
  }, [group.id, group.unread]);

  useEffect(() => subscribeLive((e) => {
    if (e.type === "message" && e.groupId === group.id) reload();
  }), [group.id, reload]);

  async function send(e: FormEvent) {
    e.preventDefault();
    setSending(true);
    setSendError(null);
    try {
      await groupsRepo.send(group.id, text.trim(), draft);
      setText("");
      setDraft(null);
      reload();
      onChanged();
    } catch (err) {
      setSendError(message(err));
    } finally {
      setSending(false);
    }
  }

  return (
    <>
      <div style={{ padding: "12px 24px", borderBottom: "1px solid var(--hairline)", background: "var(--surface)", display: "flex", alignItems: "center", gap: 12 }}>
        <div className="gav"><Users /></div>
        <div>
          <div style={{ font: "700 15px var(--f)", color: "var(--text)" }}>{group.name}</div>
          <div className="t-sub">{group.members.length} members · {office} office, {group.members.length - office} drivers</div>
        </div>
        <div style={{ marginLeft: "auto", display: "flex", alignItems: "center", gap: 12 }}>
          <div className="avstack" aria-hidden="true">
            {group.members.slice(0, 4).map((m) => <span key={m.id}>{m.initials}</span>)}
            {group.members.length > 4 && <span className="more">+{group.members.length - 4}</span>}
          </div>
          <Button variant="secondary" size="sm" onClick={() => setShowMembers(true)}><UserCog />Members</Button>
        </div>
      </div>
      <div style={{ flex: 1, overflowY: "auto", padding: "22px 24px", display: "flex", flexDirection: "column", gap: 14 }}>
        {messages ? <ChatBubbles key={group.id} messages={messages} /> : <div className="t-sub" role={error ? "alert" : undefined}>{error ?? "Loading messages…"}</div>}
      </div>
      {sendError && <div role="alert" style={{ padding: "0 18px 10px" }}><Toast tone="err">{sendError}</Toast></div>}
      <ChatComposer value={text} onChange={setText} onSubmit={send} placeholder={`Message ${group.name}…`} sending={sending} groupId={group.id} attachment={draft} onAttachmentChange={setDraft} />
      {showMembers && <GroupDrawer group={group} onClose={() => setShowMembers(false)} onChanged={() => { onChanged(); reload(); }} onDeleted={onDeleted} />}
    </>
  );
}

function GroupDrawer({ group, onClose, onChanged, onDeleted }: { group: ChatGroup; onClose: () => void; onChanged: () => void; onDeleted: () => void }) {
  const me = useStore(authStore);
  const [mode, setMode] = useState<"view" | "rename" | "add" | "delete">("view");
  const [name, setName] = useState(group.name);
  const [adding, setAdding] = useState<string[]>([]);
  const [removing, setRemoving] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { data: people } = useLoad(groupsRepo.people);
  const outside = (people ?? []).filter((p) => !group.members.some((m) => m.id === p.id));

  async function run(work: () => Promise<unknown>, after: () => void = onChanged) {
    setBusy(true);
    setError(null);
    try {
      await work();
      setMode("view");
      setRemoving(null);
      after();
    } catch (e) {
      setError(message(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="drawer" role="dialog" aria-label="Group details">
      <div className="modal-h">
        <h3>Group details</h3>
        <button type="button" className="x" aria-label="Close" onClick={onClose} style={{ border: 0, background: "none", marginLeft: "auto" }}><X /></button>
      </div>
      <div style={{ flex: 1, overflowY: "auto", padding: "20px 24px" }}>
        {error && <div role="alert" style={{ marginBottom: 14 }}><Toast tone="err">{error}</Toast></div>}
        <div style={{ display: "flex", alignItems: "center", gap: 14, marginBottom: 18 }}>
          <div className="gav" style={{ width: 52, height: 52, borderRadius: 14 }}><Users /></div>
          {mode === "rename" ? (
            <form style={{ flex: 1, display: "flex", gap: 8 }} onSubmit={(e) => { e.preventDefault(); void run(() => groupsRepo.rename(group.id, name.trim())); }}>
              <input className="input" aria-label="Group name" value={name} maxLength={80} pattern=".*\S.*" onChange={(e) => setName(e.target.value)} autoFocus required />
              <Button type="submit" size="sm" disabled={busy}><Check />Save</Button>
            </form>
          ) : (
            <>
              <div style={{ flex: 1 }}>
                <div style={{ font: "800 17px var(--fd)", color: "var(--text)" }}>{group.name}</div>
                <div className="t-sub">{[group.description, `created ${shortDay(group.createdAt)}`].filter(Boolean).join(" · ")}</div>
              </div>
              <Button variant="secondary" size="sm" onClick={() => { setName(group.name); setMode("rename"); }}><Pencil />Rename</Button>
            </>
          )}
        </div>
        {mode === "add" ? (
          <>
            <div className="section-lbl" style={{ marginBottom: 10 }}>Add people</div>
            <PeoplePicker people={outside} value={adding} onChange={setAdding} />
            <div style={{ display: "flex", gap: 8, marginTop: 14 }}>
              <Button variant="secondary" size="sm" onClick={() => setMode("view")}>Cancel</Button>
              <Button size="sm" disabled={busy || !adding.length} style={adding.length ? undefined : { opacity: 0.45 }} onClick={() => run(() => groupsRepo.addMembers(group.id, adding), () => { setAdding([]); onChanged(); })}>
                <UserPlus />
                Add {adding.length || ""}
              </Button>
            </div>
          </>
        ) : (
          <>
            <div style={{ display: "flex", alignItems: "center", marginBottom: 6 }}>
              <div className="section-lbl" style={{ margin: 0 }}>Members · {group.members.length}</div>
              <Button variant="secondary" size="sm" style={{ marginLeft: "auto" }} onClick={() => setMode("add")}><UserPlus />Add people</Button>
            </div>
            {group.members.map((m) => (
              <div className="gmem" key={m.id}>
                <span className="mini-av" style={{ margin: 0, width: 34, height: 34 }}>{m.initials}</span>
                <div className="nm">
                  {m.name}{m.id === me?.id ? " (you)" : ""}
                  <small>{ROLE_LABEL[m.role]}{m.id === group.createdById ? " · created the group" : m.addedBy ? ` · added by ${m.addedBy}` : ""}</small>
                </div>
                {removing === m.id ? (
                  <>
                    <Button variant="ghost" size="sm" onClick={() => setRemoving(null)}>Keep</Button>
                    <Button variant="danger" size="sm" disabled={busy} onClick={() => run(() => groupsRepo.removeMember(group.id, m.id))}>Remove</Button>
                  </>
                ) : (
                  <>
                    <span className={`rolep${m.role === "driver" ? "" : " off"}`}>{m.role === "driver" ? "Driver" : "Office"}</span>
                    {m.id !== group.createdById && m.id !== me?.id && (
                      <button type="button" className="rx" aria-label={`Remove ${m.name} from the group`} onClick={() => setRemoving(m.id)}><UserMinus /></button>
                    )}
                  </>
                )}
              </div>
            ))}
            <div style={{ marginTop: 18 }}>
              <Toast tone="info"><span>A person added later sees the whole history. A person removed loses access to the group straight away.</span></Toast>
            </div>
            <div className="section-lbl" style={{ margin: "24px 0 10px" }}>Who can manage</div>
            <div className="perm"><Check />Any office role adds or removes people, renames or deletes the group</div>
            <div className="perm no"><X />Drivers can’t add people or leave a work group. They can mute it.</div>
          </>
        )}
      </div>
      <div className="modal-f">
        {mode === "delete" ? (
          <>
            <span className="t-sub" style={{ marginRight: "auto", alignSelf: "center" }}>Delete it for everyone?</span>
            <Button variant="secondary" onClick={() => setMode("view")}>Keep group</Button>
            <Button variant="danger" disabled={busy} onClick={() => run(() => groupsRepo.remove(group.id), onDeleted)}><Trash2 />Delete</Button>
          </>
        ) : (
          <>
            <Button variant="secondary" style={{ color: "var(--st-overdue-ink)", borderColor: "rgba(220,38,38,.3)", marginRight: "auto" }} onClick={() => setMode("delete")}><Trash2 />Delete group</Button>
            <Button onClick={onClose}>Done</Button>
          </>
        )}
      </div>
    </div>
  );
}
