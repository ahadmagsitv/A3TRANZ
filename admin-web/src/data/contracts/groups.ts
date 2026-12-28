import type { ChatMessage, OutgoingAttachment } from "./chat";
import type { Role } from "./auth";

export interface GroupPerson {
  id: string;
  name: string;
  initials: string;
  role: Role;
}

export interface GroupMember extends GroupPerson {
  addedBy: string | null;
  addedAt: string;
}

export interface ChatGroup {
  id: string;
  name: string;
  description: string;
  createdById: string;
  createdAt: string;
  members: GroupMember[];
  unread: number;
  preview: string;
  lastAt: string;
}

export interface GroupDraft {
  name: string;
  description: string;
  memberIds: string[];
}

export interface GroupsRepo {
  list(): Promise<ChatGroup[]>;
  people(): Promise<GroupPerson[]>;
  create(draft: GroupDraft): Promise<ChatGroup>;
  rename(id: string, name: string): Promise<ChatGroup>;
  remove(id: string): Promise<void>;
  addMembers(id: string, userIds: string[]): Promise<ChatGroup>;
  removeMember(id: string, userId: string): Promise<ChatGroup>;
  messages(id: string): Promise<ChatMessage[]>;
  send(id: string, text: string, attachment?: OutgoingAttachment | null): Promise<void>;
  markRead(id: string): Promise<void>;
}
