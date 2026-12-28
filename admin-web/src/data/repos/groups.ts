import type { ChatGroup, GroupPerson, GroupsRepo } from "@/data/contracts/groups";
import { api } from "./api";
import { messageBody, toMessage, type ApiMessage } from "./chat";

type One = { group: ChatGroup };
const at = (id: string) => `/groups/${encodeURIComponent(id)}`;

export const groupsRepo: GroupsRepo = {
  list: async () => (await api<{ groups: ChatGroup[] }>("/groups")).groups,
  people: async () => (await api<{ people: GroupPerson[] }>("/groups/people")).people,
  create: async (body) => (await api<One>("/groups", { method: "POST", body })).group,
  rename: async (id, name) => (await api<One>(at(id), { method: "PATCH", body: { name } })).group,
  remove: (id) => api<void>(at(id), { method: "DELETE" }),
  addMembers: async (id, userIds) =>
    (await api<One>(`${at(id)}/members`, { method: "POST", body: { userIds } })).group,
  removeMember: async (id, userId) =>
    (await api<One>(`${at(id)}/members/${encodeURIComponent(userId)}`, { method: "DELETE" })).group,
  messages: async (id) =>
    (await api<{ messages: ApiMessage[] }>(`${at(id)}/messages`)).messages.map(toMessage),
  send: (id, text, attachment) =>
    api<void>(`${at(id)}/messages`, { method: "POST", body: messageBody(text, attachment) }),
  markRead: (id) => api<void>(`${at(id)}/read`, { method: "POST" }),
};
