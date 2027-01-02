import type { Prisma } from "../../generated/prisma/client";
import type { SkinKey } from "./skins";
import type { PhoneSettings } from "./state";

/** What the phone shows. The server fills these in and the screens in components/phone read them. */

/** Whoever is behind an account, wherever they turn up. */
export type Face = { id: string; handle: string; name: string; avatar: string | null; verified: boolean; /** A news desk, not a character. */ desk: boolean; /** False once the character has left the story. */ live: boolean };
export const faceSelect = { id: true, handle: true, handleNorm: true, displayName: true, avatarUrl: true, isVerified: true, closedAt: true, characterId: true, character: { select: { portraitUrl: true } } } satisfies Prisma.PhoneAccountSelect;
type FaceRow = Prisma.PhoneAccountGetPayload<{ select: typeof faceSelect }>;
export const toFace = (a: FaceRow): Face => ({ id: a.id, handle: a.handle, name: a.displayName, avatar: a.character?.portraitUrl ?? a.avatarUrl, verified: a.isVerified, desk: a.characterId === null, live: a.closedAt === null });

/** A clip of our own, or one on YouTube. */
export type Film = { src: string | null; youtube: string | null; seconds: number | null };
/** For a video this is its cover, and `video` what plays when somebody presses it. */
export type Picture = { id: string; src: string; width: number; height: number; focalX: number; focalY: number; blur: string; alt: string; video: Film | null };
export const pictureSelect = { id: true, file: true, width: true, height: true, focalX: true, focalY: true, blur: true, alt: true, clip: true, youtube: true, seconds: true } satisfies Prisma.PulseImageSelect;
export const toPicture = ({ file, clip, youtube, seconds, ...p }: Prisma.PulseImageGetPayload<{ select: typeof pictureSelect }>): Picture => ({ ...p, src: file, video: clip || youtube ? { src: clip, youtube, seconds } : null });

export type Unread = { pulse: number; messages: number };
/** One of your own phones. */
export type Mine = Face & {
  characterId: string | null;
  bio: string;
  isPrivate: boolean;
  handleChanged: boolean;
  settings: PhoneSettings;
  skin: SkinKey;
  accent: string | null;
  wallpaper: Picture | null;
  /** How much energy the character has left in the fight they are in, out of 100. Full when they are not in one. */
  battery: number;
  fighting: boolean;
  team: { name: string; slug: string; color: string } | null;
  unread: Unread;
};

export type Attached = { kind: "thread" | "event" | "comic"; id: string; title: string; about: string; href: string };
export type PollView = { id: string; closesAt: string; closed: boolean; mine: string | null; total: number; /** Without numbers until you have voted, or it is over. */ options: { id: string; label: string; votes: number | null }[] };
export type Standing = { status: "PENDING" | "APPROVED" | "DENIED"; comment: string | null };
export type PostView = Standing & {
  id: string;
  author: Face;
  text: string;
  at: string;
  friends: boolean;
  images: Picture[];
  poll: PollView | null;
  attached: Attached | null;
  /** Where they were when they wrote it. */
  place: { name: string; href: string } | null;
  likes: number;
  liked: boolean;
  comments: number;
  mine: boolean;
};
export type CommentView = Standing & {
  id: string;
  postId: string;
  author: Face;
  text: string;
  image: Picture | null;
  at: string;
  mine: boolean;
  /** The comment it is under, and whom it answers in there when that is somebody else. */
  parentId: string | null;
  answers: Face | null;
  /** Taken away, and only still here because of its answers. */
  gone: boolean;
  /** The first few answers to it, and how many more there are. */
  replies: CommentView[];
  more: number;
};
/** From lib/phone/grounds.ts: what is behind the words, and what they are written in. */
export type StoryLook = { ground: string | null; font: string | null };
export type StatusView = Standing & StoryLook & { id: string; text: string; image: Picture | null; at: string; until: string; friends: boolean; seen: boolean; liked: boolean; /** Only for your own. */ seenBy: { face: Face; liked: boolean }[] | null };
export type StatusReel = { face: Face; mine: boolean; statuses: StatusView[] };

export type ProfileView = {
  face: Face;
  bio: string;
  since: string;
  character: { id: string; name: string } | null;
  team: { name: string; slug: string; color: string } | null;
  counts: { posts: number; followers: number; following: number; mutuals: number };
  mine: boolean;
  following: boolean;
  followsMe: boolean;
  /** You blocked the player behind it, so that they cannot reach you. */
  blocked: boolean;
  /** Only their friends see what they post. */
  closed: boolean;
  hasStatus: boolean;
};

export type NoteType = "LIKE" | "COMMENT" | "REPLY" | "FOLLOW" | "DM" | "STATUS_LIKE" | "POST_APPROVED" | "POST_DENIED" | "MENTION";
export type NoteView = { id: string; type: NoteType; actor: Face | null; text: string | null; /** A message that answers a story. */ story: boolean; href: string; at: string; read: boolean };

export type Reaction = { emoji: string; by: string[] };
export type MessageView = {
  id: string;
  threadId: string;
  senderId: string;
  system: boolean;
  /** Empty once it is deleted: what it said never leaves the server again. */
  text: string;
  image: Picture | null;
  /** It answers a story. `now` is that story, for as long as it is up. */
  story: { now: (StoryLook & { id: string; text: string; image: Picture | null }) | null } | null;
  at: string;
  edits: number;
  deleted: boolean;
  reactions: Reaction[];
};
export type Member = Face & { role: "OWNER" | "MEMBER"; readAt: string | null };
export type ChatView = {
  id: string;
  kind: "DIRECT" | "GROUP";
  name: string | null;
  picture: Picture | null;
  members: Member[];
  /** Anybody who wrote something here and has left since. */
  gone: Face[];
  owner: string | null;
  muted: boolean;
  /** Why nothing can be sent, or null when it can. */
  silent: string | null;
};
export type ChatLine = { id: string; kind: "DIRECT" | "GROUP"; title: string; picture: Picture | null; faces: Face[]; members: number; muted: boolean; unread: number; /** Swiped off the home screen, and nothing new since. */ cleared: boolean; at: string; last: { text: string; mine: boolean } | null };

/** What the live connection tells a phone. `for` are the accounts of this person that it is about. */
export type PhoneEvent = { for: string[] } & (
  | { type: "note"; note: NoteView }
  | { type: "dm:message" | "dm:edit" | "dm:delete" | "dm:react"; threadId: string; message: MessageView; from?: Face; /** You muted this chat. Nobody else is told that. */ quiet?: true }
  | { type: "dm:typing"; threadId: string; from: Face }
  | { type: "dm:read"; threadId: string; accountId: string; at: string }
  | { type: "dm:member_added" | "dm:member_removed" | "dm:member_left" | "dm:ownership_transferred" | "dm:name_changed" | "dm:avatar_changed" | "dm:upgraded_to_group"; threadId: string; message?: MessageView; /** You are not in it any more. */ out?: boolean }
);
/** What makes two phones agree on the day and the hour, whatever language the browser is in. */
export const clock = (at: string | Date) => new Date(at).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
