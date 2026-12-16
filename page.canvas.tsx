import {
  Page,
  Section,
  Text,
  Callout,
  Select,
  Input,
  Button,
  Toggle,
  Table,
  Rows,
  Properties,
  Status,
  Segmented,
  Floating,
  BackToTop,
  TextLink,
  useState,
  useMemo,
  useEffect,
  useRef,
  useGrokTheme,
} from "grok/canvas";
import type { CSSProperties, ReactNode, SegmentedOption } from "grok/canvas";

type Step = "archive" | "health" | "analytics" | "pick" | "review" | "run";
type HomePhase = "choose" | "grabbing" | "waiting" | "ready" | "manual";
type RunPhase = "idle" | "running" | "done";
type Speed = "steady" | "faster" | "fastest";
type Lane = "free" | "fast";
type FastSetup = "idle" | "guide" | "manual" | "ready";
type Order = "oldest" | "newest" | "low";
type PostType = "post" | "reply" | "repost" | "quote";
type TimeMode = "none" | "all" | "older" | "years";
type MediaKind = "photo" | "video" | "animated_gif";
type QAId = "everything" | "oldest" | "era" | "replies" | "reposts" | "best";
type ListView = "all" | "delete" | "keep";
type GroupId = "when" | "kind" | "engage" | "words" | "keep" | "more";
type PageTone = "info" | "warn" | "error" | "ok";
type PageStatus = { tone: PageTone; lead: string; text: string; link?: string };

const START_PHASE: HomePhase = "choose";
const START_RUN: RunPhase = "idle";
const SIGNED_IN_HANDLE: string = "";
// Set per first write by page-steps (12 hex). The placeholder means "no saved picks to restore".
const PAGE_ID: string = "000000000000";
const SHOW_SIGNIN_DETAILS = true;
const SHOW_WHERE_DATA = true;
const SHOW_NEXT_BAR = true;
// 1.2.46: the release this Page is built from; shown quietly at the top and checked by page-verify.
const XPC_VERSION: string = "1.2.51";
const PAGE_STATUS: PageStatus | null = null;
// Staged build flags: the first page ships them as false; they turn true when the Pick screen (step P)
// and the whole Page (step F) land. The setup banner and the landing step read them.
const PICK_BUILT: boolean = true;
const ALL_BUILT: boolean = true;
// The full Page ships in one write, so BUILD_DONE is true. A small strip appears only if a later flag is still false (never an overlay).
const BUILD_DONE: boolean = true;
const BUILD_STARTED_MS: number = 0;
const BUILD_ETA_MIN: number = 10;
// Kept for boot-line compatibility (page-state can still set it). The Page opens at the current step and ignores this for landing; only a tap moves tabs.
const OPEN_STEP: Step | "" = "";
// Archive unpacking: set once when loading starts. The Page counts progress and time left from these; no mid-load edits.
const LOAD_STARTED_MS: number = 0;
const LOAD_ETA_SEC: number = 0;
// When the bot last wrote a real state edit (request confirmed, load start, or load finish). The board shows this; mid-load ticks do not change it.
const LAST_CHECKED_MS: number = 0;
// Archive load progress, kept for compatibility; the Page no longer reads mid-load updates from it.
const LOAD_PROGRESS: { download: number; extract: number; read: number; note: string } | null = null;
const PRICES_CHECKED: string = "2026-12-09";
// Every X account this owner cleans. Each has its own archive, rules and run.
const ACCOUNTS: XpcAccount[] = [];
// 1.2.50: accounts the bot keeps but left off this Page because they would not fit one Page update (no cap on accounts).
const ACCOUNTS_MORE: number = 0;
// 1.2.50: the delete queue across accounts (order, ETA, global cap). null until a second account queues a run.
const ACCOUNT_QUEUE: AccountQueue | null = null;
// 1.2.50: color, avatar and a light summary per account (counts only; full archives stay on the bot's computer).
type XpcAccount = { handle: string; status: string; active: boolean; color?: string; avatar?: string; sum?: AccountSum };
// 1.2.31: rows for the top-right Accounts box. The box showed the signed-in account only while ACCOUNTS was empty
// (fallback), so an "add account" edit saved from that empty list could leave only the pending row. Now the
// signed-in account is listed first whenever ACCOUNTS does not include it. Repeated pending rows (empty handle)
// show once. Keys are stable: the normalized handle (an occurrence suffix for a repeated handle) or "pending".
const accountsBoxRows = (accounts: XpcAccount[], signedIn: string): Array<XpcAccount & { key: string }> => {
  const norm = (h: string) => String(h || "").replace(/^@/, "").toLowerCase();
  const signed = String(signedIn || "").replace(/^@/, "");
  const rows: Array<XpcAccount & { key: string }> = [];
  const seen = new Set<string>();
  const count = new Map<string, number>();
  let pendingSeen = false;
  for (const acc of accounts) {
    const h = norm(acc.handle);
    if (h === "") {
      if (pendingSeen) continue;
      pendingSeen = true;
      rows.push({ ...acc, key: "pending" });
      continue;
    }
    seen.add(h);
    const n = (count.get(h) || 0) + 1;
    count.set(h, n);
    rows.push({ ...acc, key: n === 1 ? `h:${h}` : `h:${h}:${n}` });
  }
  if (signed !== "" && !seen.has(norm(signed))) {
    rows.unshift({ handle: signed, status: "This account", active: true, key: `h:${norm(signed)}` });
  }
  return rows;
};
const PHONE_FORTRESS_URL: string = "https://grok-bot.directory/bots/phone-fortress";
const EMAIL_FORTRESS_URL: string = "https://grok-bot.directory/bots/email-fortress";

// 1.2.40: the Run, After-cleanup kit "Stop spam and protect your phone and email" card. Each pair is [bold label, plain text].
const PHONE_FORTRESS_ITEMS: Array<[string, string]> = [
  ["Phone & carrier hardening", "Step-by-step setup for iPhone and Android call screening, carrier spam tools, and carrier port-out / SIM-swap locks."],
  ["Do Not Call Registry", "Check National Do Not Call status, log proof, and handle state DNC rules."],
  ["Scam & link checks", "Paste or upload any suspicious text, screenshot, link, attachment (PDF, HTML, SVG, .eml), QR code, or paper mail photo for a plain-English verdict without opening it, plus an optional on-demand X DM scam check (off by default, never replies)."],
  ["Spam logging & reverse number lookup", "Log spam calls and texts (including political robocalls and texts), look up who's behind the number via public sources, and track STOP/opt-out revocations."],
  ["7726 & regulator complaints", "Prepare spam-to-7726 forward text and prefill FCC, FTC, FBI IC3, and state AG complaints from logged evidence (stops before Submit)."],
  ["TCPA demand letters & certified mail (US)", "Draft federal and state mini-TCPA demand letters with statutory-damage calculations and print-ready PDFs (drafts only, never auto-sent)."],
  ["Multi-number household", "Protect and log spam across multiple numbers (cell, landline, VoIP, and family)."],
  ["Optional outbound opt-out calls", "Where enabled, places US opt-out or account calls (excluding WA and IL) with an approval card, spoken-name confirmation, and AI disclosure."],
  ["Data-broker & people-search opt-outs", "Free official removal paths and batch rechecks to pull your name and number off people-search sites (plus optional standing opt-outs, off by default)."],
  ["Account & app data-sale scrubs", "Review companies holding your data or apps whose terms sell or share data, and draft Do Not Sell or deletion requests."],
  ["Credit freeze & home-title fraud planning", "Step-by-step credit bureau freezes, temporary thaws/refreezes, and county property/deed recording alerts."],
  ["Data-breach & privacy-update watch", "Free Have I Been Pwned breach watch setup and a quiet watcher for iOS, Android, Windows, and app privacy-policy changes."],
  ["AI voice-clone & elder scam defense", "Family safe-word setup and calm defense against gift-card, crypto ATM, wire, cash-courier, remote-access, recovery, romance, and urgent family/government scams."],
  ["After-click & scam-loss recovery", "Ordered emergency steps (bank/Reg E, chargeback, wire recall, IdentityTheft.gov, FTC/IC3 packets) if someone clicked a link, shared a code, or sent money."],
  ["Paper junk mail opt-outs", "Snap a photo of catalogs, pre-approved offers, or scam letters to stop them."],
  ["Settlement & breach claim matching", "Match open TCPA, spam, breach, and privacy settlements to your carrier or evidence and draft claim fields (never auto-files or promises payouts)."],
  ["Quiet fraud watch, Elder Speak & Caregiver view", "Quiet weekday scam-wave alerts, custom check schedules, optional Elder Speak mode, and view-only digests/high-risk alerts for up to 5 caregivers."],
  ["US + international coverage", "Country-specific registries, privacy rights (GDPR, PIPEDA, LGPD, APPs, and more), and regulator paths across the US, Canada, UK, EU/EEA, Australia, NZ, Japan, Singapore, Brazil, Mexico, and LATAM."],
];
const EMAIL_FORTRESS_ITEMS: Array<[string, string]> = [
  ["Mailbox hardening (major & regional providers)", "Step-by-step spam and privacy setup for Gmail/Workspace (including AI and Connected Content Apps switches), Apple/iCloud Mail (Mail Privacy Protection, Hide My Email), Outlook/Hotmail/Microsoft 365, Yahoo, AOL, Proton Mail, Zoho, GMX/WEB.DE, and regional providers (Orange, Yahoo! Japan, Naver, Fastmail, Tuta, and more)."],
  ["Scam, phishing, link & attachment verdicts", "Paste, upload, or forward any suspicious email, screenshot, link, PDF/HTML/SVG/.eml attachment, QR code, or paper mail photo for an evidence-backed verdict without clicking or opening anything, plus an optional on-demand X DM scam check (off by default)."],
  ["Abused real-brand & callback-phishing detection", "Spots scams sent through real services (PayPal, DocuSign, QuickBooks, Square, Dropbox, Google Forms/Docs/Calendar, Microsoft, Apple, Zelle) and fake \"call 1-8xx to cancel\" renewal emails."],
  ["Protected senders / VIP safelist", "Keep banks, 2FA codes, shipping, pharmacy, government, and family mail safely out of Junk."],
  ["Calendar invite spam cleanup", "Inspect and remove scam calendar invites or subscribed spam calendars without replying, and turn off auto-add."],
  ["New-sender screening & newsletter rollups", "Coach unknown-sender filtering and batch-clean newsletter/promo overload using your mail app's own tools (never auto-deletes)."],
  ["Per-site signup aliases & \"who sold my address\"", "Create per-site aliases or plus-tags before signing up for sites or giveaways, track who leaked or sold your email, and draft Do Not Sell / removal letters."],
  ["Unsubscribe receipts & enforced rechecks", "Log spam/phishing reports and unsubscribes with proof, and recheck after ~10 business days if the sender keeps emailing."],
  ["Phishing takedown drafts", "Draft abuse reports to the impersonated brand, hosting network, and registrar using verified directories/RDAP without visiting the link (approval required)."],
  ["Mailbox takeover check", "On-demand inspection and recovery coaching if an inbox looks compromised."],
  ["Optional automatic checks (off by default)", "Forward suspicious emails to your bot's spam inbox without connecting your mailbox, or turn on label-only Gmail scam scanning (adds a Likely Scam label only — never deletes, moves, or replies)."],
  ["Full privacy, fraud defense & recovery suite", "Also includes data-broker opt-outs, account & app data-sale scrubs, credit freeze & home-title fraud planning, Have I Been Pwned breach watch & privacy-update alerts, AI voice-clone & elder scam defense, after-click/scam-loss recovery + FTC/IC3 packets, paper junk mail opt-outs, settlement & breach claim matching, quiet fraud watch, Elder Speak, view-only caregiver digests, and US + international privacy packs."],
];

type Post = {
  id: string;
  daysAgo: number;
  type: PostType;
  likes: number;
  replies: number;
  text: string;
  summary: string;
  media: boolean;
  gif?: boolean;
  mediaKind?: MediaKind;
  replyTo?: string;
  inReplyToId?: string;
  mentions?: boolean;
  extraMentions?: boolean;
  thread?: string;
  profilePin?: boolean;
  community?: boolean;
  repostOf?: string;
  quoteOf?: string;
  selfReply?: boolean;
  urls?: string[];
  likesUnknown?: boolean;
};

type Rules = {
  timeMode: TimeMode;
  olderDays: number;
  yearFrom: number;
  yearTo: number;
  protectDays: number;
  posts: boolean;
  replies: boolean;
  reposts: boolean;
  quotes: boolean;
  community: boolean;
  mediaPhotos: boolean;
  mediaVideos: boolean;
  mediaGifs: boolean;
  mediaText: boolean;
  postsLikesMax: number;
  repliesLikesMax: number;
  repliesMax: number;
  deleteWords: string[];
  keepWords: string[];
  replyHandles: string[];
  olderDate: string;
  protectDate: string;
  repostOf: string;
  skipMentions: boolean;
  keepThreads: boolean;
  keepProfilePin: boolean;
  keepMedia: boolean;
  selfReplies: boolean;
  deleteSlurs: boolean;
};

type Verdict = { kind: "delete" | "keep" | "none"; reason: string };

const TODAY = new Date();

// Archive fields. A standard tweets.js has no pin flag, no reply_count and no quote fields.
// The bot updates these and the counts below with EditCanvas after the owner's archive loads.
const ARCHIVE_CAPS = {
  hasPinFlag: false,
  hasReplyCount: false,
  hasQuoteFields: false,
};
const ARCHIVE_POST_COUNT = 0;
const ARCHIVE_YEARS: number[] = [];
const PROFILE_POST_COUNT_LABEL: string = "";
const ARCHIVE_SIZE_LABEL: string = "";

function hasVisual(p: Post): boolean {
  return p.media || !!p.gif;
}

function isOwnPost(p: Post): boolean {
  return p.type !== "repost";
}

function effectiveType(p: Post): PostType {
  if (!ARCHIVE_CAPS.hasQuoteFields && p.type === "quote") return "post";
  return p.type;
}

function threadGroupKey(p: Post, byId?: Map<string, Post>): string {
  let cur = p;
  const seen = new Set<string>();
  while (byId && cur.inReplyToId && byId.has(cur.inReplyToId) && !seen.has(cur.id)) {
    seen.add(cur.id);
    cur = byId.get(cur.inReplyToId) as Post;
  }
  if (cur.thread) return `thread:${cur.thread}`;
  if (cur.inReplyToId) return `parent:${cur.inReplyToId}`;
  return `id:${cur.id}`;
}

function yearOf(days: number): number {
  const d = new Date(TODAY.getTime());
  d.setDate(d.getDate() - Math.max(0, days));
  return d.getFullYear();
}

function monthYear(days: number): string {
  if (days < 0) return "no date";
  const d = new Date(TODAY.getTime());
  d.setDate(d.getDate() - days);
  return d.toLocaleDateString("en-US", { month: "short", year: "numeric" });
}

function ageLabel(days: number): string {
  if (days < 0) return "no date";
  if (days >= 365) return `${Math.round(days / 365)}y ago`;
  if (days >= 30) return `${Math.round(days / 30)}mo ago`;
  return `${days}d ago`;
}

function spanLabel(days: number): string {
  if (days >= 365) return `${Math.round(days / 365)} year${days >= 730 ? "s" : ""}`;
  if (days >= 30) return `${Math.round(days / 30)} month${days >= 60 ? "s" : ""}`;
  return `${days} days`;
}

const AGE_DAY_OPTIONS = [30, 90, 180, 365, 730, 1095, 1825, 3650, 5475];

function monthYearFromDays(days: number): string {
  const d = new Date(TODAY.getTime());
  d.setDate(d.getDate() - days);
  return d.toLocaleString("en-US", { month: "short", year: "numeric" });
}

function beforeCutoff(days: number): string {
  return `before ${monthYearFromDays(days)}`;
}

function sinceCutoff(days: number): string {
  return `since ${monthYearFromDays(days)}`;
}

function ownLikesCap(p: Post, r: Rules): number {
  const typ = effectiveType(p);
  if (!isOwnPost(p) || typ === "repost" || p.community) return -1;
  if (typ === "reply") return r.repliesLikesMax;
  return r.postsLikesMax;
}

function daysSinceDate(iso: string): number {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso.trim());
  if (!m) return -1;
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  return Math.floor((TODAY.getTime() - d.getTime()) / 86400000);
}

// 1.2.26: thousands separators for count cells that arrive as digit strings ("1970" -> "1,970").
function numCell(cell: string): string {
  return /^\d+$/.test(cell) ? Number(cell).toLocaleString("en-US") : cell;
}

function isIsoDate(iso: string): boolean {
  return /^(\d{4})-(\d{2})-(\d{2})$/.test(iso.trim());
}

function formatIsoDate(iso: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso.trim());
  if (!m) return iso;
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  return d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
}

function finishDate(d: number): string {
  const t = new Date();
  t.setDate(t.getDate() + d);
  return t.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" });
}

// 1.2.26: the About line is dropped when it only repeats the post's own words (the row already shows the text).
function sameGist(text: string, summary: string): boolean {
  const norm = (x: string) => x.toLowerCase().replace(/…/g, "").replace(/[^\p{L}\p{N}]+/gu, " ").trim();
  const a = norm(text || "");
  const b = norm(summary || "");
  return b === "" || a.startsWith(b) || b.startsWith(a) || a.includes(b);
}

function clampWords(s: string, max: number): string {
  const w = s.split(/\s+/);
  return w.length <= max ? s : `${w.slice(0, max).join(" ")}…`;
}

function downloadText(filename: string, body: string, mime: string) {
  const blob = new Blob([body], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

const SWEAR_STRONG = ["fuck", "shit", "bitch", "asshole", "bastard", "dick", "cunt", "motherfucker", "bullshit", "piss", "crap", "cock", "pussy", "whore", "slut"];
const SWEAR_MILD = ["wtf", "damn", "hell", "goddamn"];
const SWEAR_PRESET = [...SWEAR_STRONG, ...SWEAR_MILD];
const SLUR_WORDS = ["nigger", "nigga", "faggot", "fag", "retard", "tranny", "kike", "spic", "chink", "wetback", "dyke", "coon"];
// 1.2.41: every built-in word (the 15 strong and 4 mild profanity words plus the 12 slurs) the Profanity and slurs toggle covers.
const BUILT_IN_WORDS = [...SWEAR_PRESET, ...SLUR_WORDS];
function builtInWord(w: string): string {
  const l = w.trim().toLowerCase();
  return BUILT_IN_WORDS.includes(l) ? l : "";
}
// 1.2.42: the Risky old posts preset (same list as data/wordlists.json "risky"): work venting, partying, heated or insulting words.
const RISKY_WORDS = ["my boss", "hate my job", "hate my boss", "hate work", "calling in sick", "called in sick", "skipping work", "quit my job", "hungover", "so drunk", "blackout drunk", "got wasted", "getting high", "stoned", "smoking weed", "idiot", "idiots", "moron", "stupid", "shut up", "loser", "screw you", "hate you", "dumbass"];
const RISKY_HEATED = ["idiot", "idiots", "moron", "stupid", "shut up", "loser", "screw you", "hate you", "dumbass"];
function riskyWord(w: string): string {
  const l = w.trim().toLowerCase();
  return RISKY_WORDS.includes(l) ? l : "";
}
// Why a post older than a year may be worth a second look, in plain words (the same checks as risky_reasons in xpc_core.py).
function riskyReasons(p: Post): string[] {
  if (p.type === "repost" || p.daysAgo < 365) return [];
  const out: string[] = [];
  const t = matchText(p);
  if (RISKY_WORDS.some((w) => !RISKY_HEATED.includes(w) && wordHit(t, w))) out.push("work venting or partying");
  if ([...SWEAR_STRONG, ...SLUR_WORDS, ...RISKY_HEATED].some((w) => wordHit(t, w))) out.push("profanity or insults");
  const letters = p.text.replace(/[^A-Za-z]/g, "");
  if (letters.length >= 20 && p.text.trim().split(/\s+/).length >= 4 && letters.replace(/[^A-Z]/g, "").length >= 0.7 * letters.length) out.push("heated ALL-CAPS rant");
  if (/\b[A-Z0-9._%+\-]+@[A-Z0-9.\-]+\.[A-Z]{2,}\b/i.test(p.text) || /(?<!\d)(?:\+1[\s\-.]?)?(?:\(?\d{3}\)?[\s\-.]?)\d{3}[\s\-.]?\d{4}(?!\d)/.test(p.text)) out.push("personal info");
  return out;
}
const ENGAGE_PRESETS = [0, 10, 100, 1000, 10000, 20000];
// Number buttons stop at the archive's highest like count on the owner's own posts (once the bot loads COUNT_INDEX).
function capPresets(list: number[]): number[] {
  const top = COUNT_INDEX.maxLikes;
  if (top < 0) return list;
  const under = list.filter((n) => n < top);
  return under.includes(top) ? under : [...under, top];
}
type LikesTarget = "posts" | "replies";

function lastCheckedLabel(ms: number): string {
  if (ms <= 0) return "";
  const d = new Date(ms);
  return d.toLocaleString(undefined, { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
}

function maskSsn(s: string): string {
  return s.replace(/(?<![\dA-Za-z_])(\d{3})[ \-\u2010-\u2015.]?(\d{2})[ \-\u2010-\u2015.]?(\d{4})(?![\dA-Za-z_])/g, (_m: string, _a: string, _b: string, last4: string) => `***-**-${last4}`);
}

function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

// Shared word matching (same as the bot's find_words; both run data/word-cases.json in selftest): unescaped HTML, NFKC,
// any language, whole words with endings and swaps; emoji, phrases, @names, AT&T and site.com as typed; CJK/Thai/Korean anywhere.
const LEET: Record<string, string> = { "0": "o", "1": "i", "3": "e", "4": "a", "5": "s", "7": "t", "@": "a", "$": "s", "!": "i", "|": "i" };
const WORD_ENDINGS = ["", "s", "es", "ed", "er", "ers", "ing", "in", "y", "ty", "ies", "head", "heads", "face"];
const NAME_LIKE = ["dick", "dyke", "coon", "cock"];
const ENT: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', "#39": "'", apos: "'" };
function unesc(s: string): string { return s.replace(/&(amp|lt|gt|quot|#39|apos);/g, (_m: string, k: string) => ENT[k]); }
const SMALL_CAPS: Record<string, string> = { "ᴀ": "a", "ʙ": "b", "ᴄ": "c", "ᴅ": "d", "ᴇ": "e", "ꜰ": "f", "ɢ": "g", "ʜ": "h", "ɪ": "i", "ᴊ": "j", "ᴋ": "k", "ʟ": "l", "ᴍ": "m", "ɴ": "n", "ᴏ": "o", "ᴘ": "p", "ꞯ": "q", "ʀ": "r", "ꜱ": "s", "ᴛ": "t", "ᴜ": "u", "ᴠ": "v", "ᴡ": "w", "ʏ": "y", "ᴢ": "z" };
function fold(s: string): string {
  if (s.includes("&")) s = unesc(unesc(s));
  return s.normalize("NFKC").replace(/[\u00ad\u200b\u200c\u200e\u200f\u202a-\u202e\u2060\ufeff]/g, "")
    .replace(/[\u0591-\u05c7\u0610-\u061a\u0640\u064b-\u065f\u0670\u06d6-\u06ed]/g, "").replace(/[\u2018\u2019\u02bc]/g, "'")
    .replace(/[\u1d00\u0299\u1d04\u1d05\u1d07\ua730\u0262\u029c\u026a\u1d0a\u1d0b\u029f\u1d0d\u0274\u1d0f\u1d18\ua7af\u0280\ua731\u1d1b\u1d1c\u1d20\u1d21\u028f\u1d22]/g, (c: string) => SMALL_CAPS[c] ?? c);
}
function low(s: string): string { return s.toLowerCase().replace(/ß/g, "ss").replace(/ς/g, "σ").replace(/\u0307/g, ""); }
const W = "\\p{L}\\p{N}\\p{M}_";
const TOK = new RegExp(`#?[${W}@$!|*']+(?:-[${W}@$!|*']+)*`, "gu");
const HAS_W = new RegExp(`[${W}]`, "u");
const NOSPACE = /[\u0e00-\u0eff\u1000-\u109f\u1780-\u17ff\u3040-\u30ff\u3400-\u9fff\uac00-\ud7af\uf900-\ufaff]/u;
const EMOJI_MODS = /[\ufe0e\ufe0f\u{1F3FB}-\u{1F3FF}]/gu;
const EDGE = /^[(\["']+|[)\]"'.,!?;:]+$/g;
function collapseRepeats(s: string): string { return s.replace(/(.)\1+/gu, "$1"); }
function normToken(raw: string): { tok: string; hashtag: boolean; alts: string[] } {
  const hashtag = raw.startsWith("#");
  const t = raw.replace(/^#+/, "").replace(new RegExp(`^[^${W}$@]+|[^${W}*]+$`, "gu"), "");
  const camel = hashtag ? (t.match(/[A-Z][a-z]+|[a-z]+|[A-Z]+(?![a-z])/g) || []).map((c: string) => c.toLowerCase()) : [];
  let plain = low(t).replace(/^'+|'+$/g, "").replace(/'s$/, "");
  const alts: string[] = [...camel];
  if (/[a-z]/.test(plain)) alts.push(plain.split("").map((c: string) => LEET[c] ?? c).join(""));
  if (plain.startsWith("$") && plain.length > 1) alts.push(plain.slice(1));
  if (plain.includes("-")) alts.push(...plain.split("-").filter(Boolean));
  return { tok: plain, hashtag, alts };
}
function wordHit(text0: string, word: string): boolean {
  let w = low(fold(word)).trim();
  if (HAS_W.test(w)) w = w.replace(EDGE, "");
  if (!w) return false;
  const text = fold(text0);
  const lt = low(text);
  if (!HAS_W.test(w)) return lt.replace(EMOJI_MODS, "").includes(w.replace(EMOJI_MODS, ""));
  if (NOSPACE.test(w)) return lt.includes(w);
  if (w.startsWith("@") || /\s/u.test(w) || new RegExp(`[^${W}'#*$\\-]`, "u").test(w))
    return new RegExp(`(?<![${W}@])${escapeRegExp(w)}(?![${W}])`, "u").test(lt);
  const wl = w.replace(/^#/, "");
  const forms = new Set(WORD_ENDINGS.map((e: string) => collapseRepeats(wl + e)));
  const toks = text.match(TOK) || [];
  for (let i = 0; i < toks.length; i++) {
    const raw = toks[i]; const n = normToken(raw);
    if (!n.tok) continue;
    if (w.startsWith("#")) { if (n.hashtag && n.tok === wl) return true; continue; }
    if (NAME_LIKE.includes(wl) && /^[A-Z][a-z]/.test(raw)) {
      const prev = i > 0 ? toks[i - 1] : ""; const next = toks[i + 1] || "";
      if ((i > 0 && /^[A-Z]/.test(prev)) || /^[A-Z]/.test(next)) continue;
    }
    let ok = [n.tok, ...n.alts].some((p: string) => forms.has(collapseRepeats(p)));
    if (!ok && n.tok.includes("*")) { const re = new RegExp(`^${escapeRegExp(n.tok).replace(/\\\*/g, "[a-z]")}$`); ok = WORD_ENDINGS.some((e: string) => re.test(wl + e)); }
    if (!ok && n.hashtag && wl.length >= 4) ok = n.tok.startsWith(wl) || n.tok.endsWith(wl);
    if (ok) return true;
  }
  return false;
}

function yearOptionList(extra: number[]): Array<{ value: string; label: string }> {
  const set = new Set<number>();
  const y0 = 2006;
  for (let y = y0; y <= TODAY.getFullYear(); y++) set.add(y);
  for (const y of extra) if (Number.isFinite(y) && y >= 2006) set.add(y);
  return Array.from(set)
    .sort((a, b) => a - b)
    .map((y) => ({ value: String(y), label: String(y) }));
}

function handleOf(s: string): string {
  return s.replace(/^@/, "").trim().toLowerCase();
}

// 1.2.37: the repost rule can name several accounts. repostOf stays one text, handles split by spaces or commas,
// so an older rule with one handle ("bob" or "@bob") still reads the same.
function repostList(s: string): string[] {
  const out: string[] = [];
  for (const part of (s || "").split(/[\s,]+/)) {
    const h = part.replace(/^@+/, "").trim();
    if (h !== "" && !out.some((x) => handleOf(x) === handleOf(h))) out.push(h);
  }
  return out;
}

// 1.2.37: what was typed in a handle box ("@Name" or "name") as a handle without the @, or "" if it can't be an X handle.
function typedHandle(s: string): string {
  const h = s.trim().replace(/^@+/, "");
  return /^\w{1,15}$/.test(h) ? h : "";
}

// 1.2.37: REPOST_COUNTS / REPLY_COUNTS ("!" or "?", then "count handle handle;...") as rows, most first.
type HandleRow = { handle: string; count: number };
function countRows(s: string): HandleRow[] {
  const out: HandleRow[] = [];
  if (s.length < 2) return out;
  for (const grp of s.slice(1).split(";")) {
    const parts = grp.split(" ");
    const n = Number(parts[0]);
    if (n > 0) for (let i = 1; i < parts.length; i++) if (parts[i] !== "") out.push({ handle: parts[i], count: n });
  }
  return out;
}

function hasTypeFilter(r: Rules): boolean {
  return r.posts || r.replies || r.reposts || (ARCHIVE_CAPS.hasQuoteFields && r.quotes) || r.community;
}

function allContentOn(r: Rules): boolean {
  return r.mediaPhotos && r.mediaVideos && r.mediaGifs && r.mediaText;
}

function allContentOff(r: Rules): boolean {
  return !r.mediaPhotos && !r.mediaVideos && !r.mediaGifs && !r.mediaText;
}

function noContentFilter(r: Rules): boolean {
  return allContentOn(r) || allContentOff(r);
}

function hasMediaFilter(r: Rules): boolean {
  return !noContentFilter(r);
}

function contentMatches(p: Post, r: Rules): boolean {
  if (noContentFilter(r)) return true;
  const kind = p.mediaKind || (p.gif ? "animated_gif" : "");
  if (kind === "photo") return r.mediaPhotos;
  if (kind === "video") return r.mediaVideos;
  if (kind === "animated_gif") return r.mediaGifs;
  return r.mediaText;
}

function contentOnLabels(r: Rules): string[] {
  return [r.mediaPhotos ? "photos" : "", r.mediaVideos ? "videos" : "", r.mediaGifs ? "GIFs" : "", r.mediaText ? "text only" : ""].filter(Boolean);
}

function contentOffLabels(r: Rules): string[] {
  return [!r.mediaPhotos ? "photos" : "", !r.mediaVideos ? "videos" : "", !r.mediaGifs ? "GIFs" : "", !r.mediaText ? "text only" : ""].filter(Boolean);
}

function allTypesOn(): Pick<Rules, "posts" | "replies" | "selfReplies" | "reposts" | "quotes" | "community"> {
  return { posts: true, replies: true, selfReplies: true, reposts: true, quotes: ARCHIVE_CAPS.hasQuoteFields, community: true };
}

function hasDeleteScope(r: Rules): boolean {
  return (
    r.timeMode !== "none" ||
    r.deleteWords.length > 0 ||
    repostList(r.repostOf).length > 0 ||
    r.postsLikesMax >= 0 ||
    r.repliesLikesMax >= 0 ||
    (ARCHIVE_CAPS.hasReplyCount && r.repliesMax >= 0) ||
    r.replyHandles.length > 0 ||
    r.deleteSlurs ||
    hasTypeFilter(r)
  );
}

function hasActiveRules(r: Rules, qa: QAId | "", keptCount: number): boolean {
  if (qa !== "") return true;
  if (keptCount > 0) return true;
  if (hasDeleteScope(r)) return true;
  if (r.keepMedia || r.keepThreads || r.skipMentions || r.keepWords.length > 0) return true;
  if (r.protectDays !== BASE.protectDays || r.protectDate !== "") return true;
  return false;
}

// Finish-date figure for Fast-lane posts and replies only: 47 per 15 min (95% of X's 50) × 96 = 4,512, about 4,500 a day.
const FAST_LANE_PER_DAY = 4512;

function dailyCap(speed: Speed): number {
  if (speed === "faster") return 200;
  if (speed === "fastest") return 350;
  return 100;
}

// 1.2.27: "1 post", "2 posts" (never "1 posts").
function pl(n: number, one: string, many: string): string {
  return `${n.toLocaleString("en-US")} ${n === 1 ? one : many}`;
}

// 1.2.38: "Keep a post by its link" reads one or many links or post ids at once, split by new lines, spaces or commas.
// x.com, twitter.com (and mobile.), i/web/status and bare ids all read; repeats count once; who is the link's @handle
// ("" for a bare id or an i/web link); bad lists the parts that aren't a post link or id.
function parseKeepLinks(text: string): { ids: string[]; who: string[]; bad: string[] } {
  const ids: string[] = [];
  const who: string[] = [];
  const bad: string[] = [];
  for (const raw of text.split(/[\s,]+/)) {
    const t = raw.trim().replace(/^[<("']+|[>)"'.;]+$/g, "");
    if (t === "") continue;
    const m = t.match(/\/status(?:es)?\/(\d{6,20})(?!\d)/) || t.match(/^(\d{6,20})$/);
    if (!m) {
      bad.push(t);
      continue;
    }
    if (ids.includes(m[1])) continue;
    ids.push(m[1]);
    const h = t.match(/(?:x|twitter)\.com\/([A-Za-z0-9_]{1,15})\/status/i);
    who.push(h && h[1].toLowerCase() !== "i" ? h[1] : "");
  }
  return { ids, who, bad };
}

// 1.2.38: the line under "Keep a post by its link" after a paste of several links ("Kept 4 posts." or
// "Kept 3 posts (1 already kept, 1 not recognized).").
function keepLinksNote(added: number, already: number, bad: number, foreign: number, unknown: number): string {
  const parts: string[] = [];
  if (already > 0) parts.push(`${already} already kept`);
  if (bad > 0) parts.push(`${bad} not recognized`);
  if (foreign > 0) parts.push(`${foreign} ${foreign === 1 ? "is someone else's post" : "are other people's posts"}`);
  if (unknown > 0) parts.push(`${unknown} not in your archive yet, checked when you tap Done picking`);
  const tail = parts.length > 0 ? ` (${parts.join(", ")})` : "";
  return added > 0 ? `Kept ${pl(added, "post", "posts")}${tail}.` : `Nothing new kept${tail}.`;
}

// 1.2.38: 'Archive search for "cats" — showing 18 of 18 matches' or 'No posts in your archive matched "cats".'
function archiveFindHeading(f: ArchiveSearch): string {
  if (f.total === 0) return `No posts in your archive matched "${f.query}".`;
  return `Archive search for "${f.query}" — showing ${f.shown.toLocaleString("en-US")} of ${pl(f.total, "match", "matches")}`;
}

function usd(n: number): string {
  return `$${n.toFixed(2)}`;
}

// No sample posts. The bot fills these from the owner's archive. Clear all rules still uses BASE.
const POOL: Post[] = [];
const LOADED_RULES: Rules | null = null;
const LOADED_QA: QAId | "" = "";
const LOADED_KEPT: string[] = [];
const LOADED_LANE: Lane | "" = "";
const LOADED_PACE: Speed | "" = "";
const LOADED_COOLING: boolean | null = null;
const LOADED_SPEND_LIMIT: number | null = null;
// 1.2.35: the delete list the bot froze and checked after Done picking (batch id, count, short id / file / rules fingerprints).
// The Approve code carries it back; the bot accepts it once, only when every value still matches. null = no checked list yet.
const LOADED_BATCH: { id: string; n: number; ids: string; sha: string; rh: string } | null = null;
const LOADED_FAILED: Array<{ id: string; reason: string }> = [];
const LOADED_DELETED = 0;
const LOADED_VERIFIED = 0;
const LOADED_LEFT = 0;
const LOADED_UNCHECKED = 0;
const LOADED_LIKES = 0;
type LoadedTotals = { scanned: number; matched: number; kept: number; noDate: number; fastCount: number; byType: Array<[string, string, string]>; protected?: number };

type StrangerSample = { id: string; text: string };
type StrangerCategory = { count: number; samples: StrangerSample[] };
type StrangerReport = { label: string; scanned: number; flagged: number; flagged_with_political?: number; include_political?: boolean; suggested: string; old_media_days?: number; political?: StrangerCategory; categories: { leak: StrangerCategory; job_hunt: StrangerCategory; fighty: StrangerCategory; old_media: StrangerCategory; giveaway: StrangerCategory; political?: StrangerCategory } };
const LOADED_TOTALS: LoadedTotals | null = null;
const LOADED_PROOF: { recheck: string; final: string; recheckResult?: string; finalResult?: string } | null = null;
const HEALTH_SKIPPED: boolean = false;
// 1.2.44 Health tab extras (read-only), written by page-extras.
const LOADED_SOCIAL: { following: { following: number | null; followers: number | null; checked: number; gone: number | null; suspended: number | null; notFound: number | null; inactive: number | null; activityChecked: number } | null; spam: { checked: number; rows: [string, string, string, string][] } | null; lists: { canTell: boolean; count: number | null; rows: [string, string, string, string][] } | null } | null = null;
const LOADED_FEED: { likes: { n: number; rows: [string, number][]; total: number } | null; own: { n: number; rows: [string, number][] } | null; recency: string; split: { recentN: number; recent: [string, number][]; older: [string, number][] } | null; method?: string; methodLine?: string; themes?: string[]; emerging?: string[]; postLabel?: string; engageLabel?: string; replyAccounts?: string[]; tips?: string } | null = null;
const LOADED_LIKE_YEARS: [string, number][] | null = null;
const HEALTH_CHECKING: { done: number; total: number; step: string } | null = null;
const LOADED_HEALTH: { verdict: string; tone: string; basis: string; mode: string; checks: { t: string; r: string; c: string; d: string; k: string; v: number | null; vl: string }[]; tips: { text: string; src: string; n?: string }[]; note: string; links: string[] } | null = null;
// Whole-archive counts for each quick card and each rule box, written by the bot with LOADED_TOTALS.
const LOADED_CARDS: Partial<Record<QAId, LoadedTotals>> = {};
const LOADED_GROUPS: Partial<Record<GroupId, number[]>> = {};
// Whole-archive count index, written with the counts: rows of [daysAgo bucket (-1 = no date), type 0 post | 1 reply | 2 repost | 3 quote,
// likes, flags (1 community, 2 self-reply, 4 photo, 8 video, 16 GIF, 32 no likes count, 64 pinned profile post), how many]. g = days per bucket (1 = exact). maxLikes = highest like count on the owner's own posts.
// 1.2.41: wordCounts = how many posts in the whole archive (full text, long posts too) hit each built-in profanity or slur word, lowercase word -> count, only words with a count above 0. Absent = the bot has not written it yet (the Page counts its sample).
const COUNT_INDEX: { g: number; maxLikes: number; media: boolean; pin?: boolean; wordCounts?: Record<string, number>; risky?: Record<string, number>; rows: number[][] } = { g: 0, maxLikes: -1, media: false, rows: [] };
// 1.2.27: every post id (11 base-64 chars) and its COUNT_INDEX row (2 chars), written with the counts and split over four
// consts so each edit stays small. "!" first = every post is listed; "?" = only some (the kept ones first).
// 1.2.34: how many reposts the owner made of each account, written with the counts so the repost field can say how many posts the rule picks.
// "!" first = every account is listed; "?" = only the most-reposted ones. Then groups "count handle handle ...", separated by ";", most reposts first.
// Handles only (lowercase), no post text. Empty = not loaded yet.
const REPOST_COUNTS: string = "";
// 1.2.37: the same for the replies/mentions box: how many of the owner's posts reply to or @mention each account (what that
// rule picks), so Search handles finds any account in the archive, not only the ones in the loaded sample. Same format.
const REPLY_COUNTS: string = "";
// 1.2.38: the bot's whole-archive search, asked for in chat (page-search). null shows nothing. items are trimmed and
// SSN-masked; total counts every match in the archive, shown how many came onto the Page; at is when the bot searched.
type ArchiveHit = { id: string; date: string; type: string; text: string; likes: number };
type ArchiveSearch = { query: string; total: number; shown: number; at: number; items: ArchiveHit[] };
const LOADED_SEARCH: ArchiveSearch | null = null;
const ID_INDEX_1: string = "";
const ID_INDEX_2: string = "";
const ID_INDEX_3: string = "";
const ID_INDEX_4: string = "";
const LOADED_BOOKMARKS = -1;
const LOADED_FOLLOWING = -1;
const LOADED_STRANGER: StrangerReport | null = null;

const BASE: Rules = {
  timeMode: "none",
  olderDays: 365,
  olderDate: "",
  yearFrom: 0,
  yearTo: 0,
  protectDays: 0,
  protectDate: "",
  posts: false,
  replies: false,
  reposts: false,
  quotes: false,
  community: false,
  mediaPhotos: false,
  mediaVideos: false,
  mediaGifs: false,
  mediaText: false,
  postsLikesMax: -1,
  repliesLikesMax: -1,
  repliesMax: -1,
  deleteWords: [],
  keepWords: [],
  replyHandles: [],
  repostOf: "",
  skipMentions: false,
  keepThreads: false,
  keepProfilePin: true,
  keepMedia: false,
  selfReplies: false,
  deleteSlurs: false,
};

const QUICK: Array<{ id: QAId; title: string; detail: string; rules: Partial<Rules> }> = [
  { id: "everything", title: "Delete everything", detail: "Every post, reply, quote post and repost, except posts you mark Keep.", rules: { timeMode: "all", protectDays: 0, protectDate: "", ...allTypesOn() } },
  { id: "oldest", title: "Delete my oldest posts (older than 2 years)", detail: "Everything older than 2 years. Newer posts stay.", rules: { timeMode: "older", olderDays: 730, olderDate: "", protectDays: 0, protectDate: "", ...allTypesOn() } },
  { id: "era", title: "Delete a past era", detail: "Choose a year range on this card.", rules: { timeMode: "years", yearFrom: 0, yearTo: 0, protectDays: 0, protectDate: "", ...allTypesOn() } },
  { id: "replies", title: "Delete all my replies", detail: "Your replies on other people's posts. Your own threads stay.", rules: { timeMode: "all", posts: false, replies: true, selfReplies: false, reposts: false, quotes: false, community: false, protectDays: 0, protectDate: "" } },
  { id: "reposts", title: "Undo all reposts", detail: "Removes your reposts only.", rules: { timeMode: "all", posts: false, replies: false, reposts: true, quotes: false, community: false, protectDays: 0, protectDate: "" } },
  { id: "best", title: "Delete posts and replies with 5 likes or fewer", detail: "Sets the Likes rule to 5 for posts and replies. Change the caps under Adjust rules → Likes. Reposts are not affected.", rules: { timeMode: "all", posts: false, replies: false, reposts: false, quotes: false, community: false, postsLikesMax: 5, repliesLikesMax: 5, keepThreads: false, protectDays: 0, protectDate: "" } },
];

function mergeQA(id: QAId, keepWords: string[]): Rules {
  const q = QUICK.find((x) => x.id === id);
  return { ...BASE, ...(q ? q.rules : {}), keepWords };
}

// Text plus the expanded links behind t.co, so youtube.com-style rules work (same as the bot's _match_text).
function matchText(p: Post): string {
  return p.urls && p.urls.length ? [p.text, ...p.urls].join(" ") : p.text;
}

function keepWordHit(p: Post, r: Rules): string {
  const t = matchText(p);
  return r.keepWords.find((w) => wordHit(t, w)) || "";
}

function isSelfReply(p: Post): boolean {
  if (p.selfReply) return true;
  if (p.type !== "reply") return false;
  const me = handleOf(SIGNED_IN_HANDLE);
  return me !== "" && handleOf(p.replyTo || "") === me;
}

function statusUrl(id: string): string {
  const h = handleOf(SIGNED_IN_HANDLE);
  return h ? `https://x.com/${h}/status/${id}` : `https://x.com/i/web/status/${id}`;
}

function scopeParts(p: Post, r: Rules): string[] | null {
  const repostOf = repostList(r.repostOf).map(handleOf);
  if (p.daysAgo < 0) return null;
  if (!hasDeleteScope(r)) return null;
  const parts: string[] = [];
  if (r.timeMode === "all") parts.push("everything");
  if (r.timeMode === "older") {
    const minDays = r.olderDate ? daysSinceDate(r.olderDate) : r.olderDays;
    if (minDays < 0 || p.daysAgo < minDays) return null;
    parts.push(r.olderDate ? `before ${formatIsoDate(r.olderDate)}` : `older than ${spanLabel(r.olderDays)}`);
  }
  if (r.timeMode === "years") {
    const y = yearOf(p.daysAgo);
    if (y < r.yearFrom || y > r.yearTo) return null;
    parts.push(r.yearFrom === r.yearTo ? `from ${r.yearFrom}` : `${r.yearFrom}–${r.yearTo}`);
  }
  const typ = effectiveType(p);
  const kindOn = p.community ? r.community : isSelfReply(p) ? r.selfReplies : typ === "post" ? r.posts : typ === "reply" ? r.replies : typ === "quote" ? r.quotes : r.reposts;
  // A checked Likes type brings its own posts in (own posts, not community; replies to others), even with that Kind off.
  const likesIn = !p.community && isOwnPost(p) && (typ === "reply" ? !isSelfReply(p) && r.repliesLikesMax >= 0 : r.postsLikesMax >= 0);
  if (!kindOn && !likesIn) return null;
  if (!(r.posts && r.replies && r.reposts && r.quotes && r.community)) {
    const t: string[] = [];
    if (r.posts) t.push("posts");
    if (r.replies) t.push("replies");
    if (r.reposts) t.push("reposts");
    if (r.quotes) t.push("quotes");
    if (r.community) t.push("community");
    parts.push(t.join(" + "));
  }
  if (!contentMatches(p, r)) return null;
  if (hasMediaFilter(r)) parts.push(contentOnLabels(r).join(" + ") || "no content types");
  if (repostOf.length > 0) {
    if (p.type !== "repost" || !repostOf.includes(handleOf(p.repostOf || ""))) return null;
    parts.push(`reposts of @${p.repostOf || repostOf[0]}`);
  }
  if (r.replyHandles.length > 0) {
    const hit = r.replyHandles.some((h) => {
      const target = handleOf(h);
      return handleOf(p.replyTo || "") === target || wordHit(p.text, `@${target}`);
    });
    if (!hit) return null;
    parts.push(r.replyHandles.length === 1 ? `replies to or mentions of @${r.replyHandles[0]}` : `replies to or mentions of ${r.replyHandles.length} accounts`);
  }
  const likeCap = ownLikesCap(p, r);
  if (likeCap >= 0) {
    if (p.likesUnknown || p.likes > likeCap) return null; // no likes count in the archive: likes rules leave it out
    const kind = effectiveType(p) === "reply" ? "replies" : "posts";
    parts.push(likeCap === 0 ? `${kind} with zero likes` : `${kind} with ${likeCap} or fewer likes`);
  }
  if (ARCHIVE_CAPS.hasReplyCount && r.repliesMax >= 0) {
    if (p.replies > r.repliesMax) return null;
    parts.push(r.repliesMax === 0 ? "no replies received" : `${r.repliesMax} or fewer replies received`);
  }
  if (r.deleteWords.length > 0 || r.deleteSlurs) {
    const w = r.deleteWords.find((x) => wordHit(matchText(p), x));
    const slur = !w && r.deleteSlurs && SLUR_WORDS.some((x) => wordHit(p.text, x));
    if (!w && !slur) return null;
    parts.push(w ? `contains "${maskSsn(w)}"` : "a slur");
  }
  return parts.length > 1 ? parts.filter((x) => x !== "everything") : parts;
}

function explicitKeep(p: Post, r: Rules): string {
  if (ARCHIVE_CAPS.hasPinFlag && r.keepProfilePin && p.profilePin) return "your pinned profile post";
  if (r.protectDate) {
    if (!isIsoDate(r.protectDate)) return "unreadable keep date (use YYYY-MM-DD); everything kept";
    const d = daysSinceDate(r.protectDate);
    if (d >= 0 && p.daysAgo < d) return `on or after ${formatIsoDate(r.protectDate)}`;
  } else if (r.protectDays > 0 && p.daysAgo < r.protectDays) {
    return `newer than ${spanLabel(r.protectDays)}`;
  }
  const kw = keepWordHit(p, r);
  if (kw) return `keep word "${kw}"`;
  const likeCap = ownLikesCap(p, r);
  if (likeCap >= 0 && p.likes > likeCap) return `${likeCap + 1}+ likes`;
  if (r.keepMedia && hasVisual(p)) return "your photos/art";
  if (r.skipMentions && p.extraMentions) return "mentions someone else";
  return "";
}

function isStrongKeep(p: Post, r: Rules, pins: string[]): boolean {
  return (
    pins.includes(p.id) ||
    (ARCHIVE_CAPS.hasPinFlag && r.keepProfilePin && !!p.profilePin) ||
    keepWordHit(p, r) !== "" ||
    (ownLikesCap(p, r) >= 0 && p.likes > ownLikesCap(p, r)) ||
    (r.keepMedia && hasVisual(p))
  );
}

function deleteReason(p: Post, r: Rules, qaTitle: string): string {
  const w = r.deleteWords.find((x) => wordHit(matchText(p), x));
  if (w) return `Word: ${maskSsn(w)}`;
  if (r.deleteSlurs && SLUR_WORDS.some((x) => wordHit(p.text, x))) return "Word: slur";
  const repliesOnly = r.replies && !r.posts && !r.reposts && !r.quotes && !r.selfReplies;
  if (repliesOnly) return "Reply to others";
  if (r.reposts && !r.posts && !r.replies && !r.quotes) return "Reposts";
  if (r.timeMode === "older") return r.olderDays === 730 ? "Older than 2 years" : `Older than ${r.olderDays} days`;
  if (r.timeMode === "years") return r.yearFrom === r.yearTo ? `From ${r.yearFrom}` : `${r.yearFrom}-${r.yearTo}`;
  if (r.timeMode === "all") return "Delete everything";
  return qaTitle || "Matches";
}

function rulesEqual(a: Rules, b: Rules): boolean {
  const keys = Object.keys(BASE) as Array<keyof Rules>;
  return keys.every((k) => {
    const av = a[k];
    const bv = b[k];
    if (Array.isArray(av) || Array.isArray(bv)) {
      const left = Array.isArray(av) ? av : [];
      const right = Array.isArray(bv) ? bv : [];
      return left.length === right.length && left.every((item, i) => item === right[i]);
    }
    return av === bv;
  });
}

function computeVerdicts(pool: Post[], r: Rules, pins: string[], qaTitle: string): Map<string, Verdict> {
  const keptThreads = new Set<string>();
  const byId = new Map<string, Post>(pool.map((p: Post) => [p.id, p] as [string, Post]));
  if (r.keepThreads) {
    for (const p of pool) {
      if (isStrongKeep(p, r, pins)) keptThreads.add(threadGroupKey(p, byId));
    }
  }
  const out = new Map<string, Verdict>();
  for (const p of pool) {
    if (pins.includes(p.id)) {
      out.set(p.id, { kind: "keep", reason: "Kept by you" });
      continue;
    }
    const parts = scopeParts(p, r);
    if (!parts) {
      out.set(p.id, { kind: "none", reason: "" });
      continue;
    }
    const k = explicitKeep(p, r);
    if (k) {
      out.set(p.id, { kind: "keep", reason: `Keep rule: ${k}` });
      continue;
    }
    if (r.keepThreads && keptThreads.has(threadGroupKey(p, byId))) {
      out.set(p.id, { kind: "keep", reason: "Keep rule: part of a kept thread" });
      continue;
    }
    out.set(p.id, { kind: "delete", reason: deleteReason(p, r, qaTitle) });
  }
  return out;
}

const INDEX_TYPES: PostType[] = ["post", "reply", "repost", "quote"];

// Rules the index can count exactly (no text, thread or reply-target rules). Media rules count too once the index carries media flags (COUNT_INDEX.media).
function indexCountable(r: Rules): boolean {
  return (
    r.deleteWords.length === 0 && r.keepWords.length === 0 && !r.deleteSlurs && r.replyHandles.length === 0 &&
    repostList(r.repostOf).length === 0 && !r.keepThreads && !r.skipMentions && (COUNT_INDEX.media || (!r.keepMedia && noContentFilter(r))) && !(ARCHIVE_CAPS.hasReplyCount && r.repliesMax >= 0) && !(ARCHIVE_CAPS.hasPinFlag && r.keepProfilePin && !COUNT_INDEX.pin)
  );
}

const ID_DIGITS = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz-_";
// Base-64 id back to its decimal post id (no BigInt: base 1e7 limbs).
function idFrom64(s: string): string {
  const limbs = [0];
  for (const ch of s) {
    let carry = ID_DIGITS.indexOf(ch);
    for (let i = 0; i < limbs.length; i++) {
      const v = limbs[i] * 64 + carry;
      limbs[i] = v % 10000000;
      carry = Math.floor(v / 10000000);
    }
    while (carry > 0) {
      limbs.push(carry % 10000000);
      carry = Math.floor(carry / 10000000);
    }
  }
  return String(limbs[limbs.length - 1]) + limbs.slice(0, -1).reverse().map((x) => String(x).padStart(7, "0")).join("");
}

let idIndexMemo: { all: boolean; rows: Map<string, number> } | null = null;
function idIndex(): { all: boolean; rows: Map<string, number> } {
  if (idIndexMemo) return idIndexMemo;
  const s = ID_INDEX_1 + ID_INDEX_2 + ID_INDEX_3 + ID_INDEX_4;
  const rows = new Map<string, number>();
  for (let i = 1; i + 13 <= s.length; i += 13) rows.set(idFrom64(s.slice(i, i + 11)), ID_DIGITS.indexOf(s[i + 11]) * 64 + ID_DIGITS.indexOf(s[i + 12]));
  idIndexMemo = { all: s.charAt(0) === "!" && COUNT_INDEX.rows.length > 0, rows };
  return idIndexMemo;
}

// A kept id as the index sees it: its COUNT_INDEX row (so a Keep moves the whole-archive counts by exactly that post),
// "absent" when the id is not in the archive (the bot ignores it too), or null when the Page can't tell (counts wait for Done picking).
function pinPost(id: string, pool: Post[]): Post | "absent" | null {
  const ix = idIndex();
  const row = ix.rows.get(id);
  if (row !== undefined) {
    const r = indexRows()[row];
    return r ? r[0] : null;
  }
  if (ix.all) return "absent";
  const p = pool.find((x) => x.id === id);
  return p || null;
}

function typeSlot(p: Post): number {
  return p.community ? 4 : Math.max(0, INDEX_TYPES.indexOf(effectiveType(p)));
}

// Live whole-archive totals for the current rules from COUNT_INDEX, so the side box and cards update on every pick.
function indexTotals(r: Rules, pins: string[], pool: Post[]): LoadedTotals | null {
  if (COUNT_INDEX.g <= 0 || COUNT_INDEX.rows.length === 0 || !indexCountable(r)) return null;
  const del = [0, 0, 0, 0, 0];
  const all = [0, 0, 0, 0, 0];
  let scanned = 0;
  let matched = 0;
  let noDate = 0;
  let fast = 0;
  let prot = 0;
  for (const [p, n] of indexRows()) {
    const slot = typeSlot(p);
    scanned += n;
    all[slot] += n;
    if (p.daysAgo < 0) {
      noDate += n;
      continue;
    }
    if (!scopeParts(p, r)) continue;
    if (explicitKeep(p, r) !== "") {
      prot += n;
      continue;
    }
    matched += n;
    del[slot] += n;
    if (effectiveType(p) !== "repost") fast += n;
  }
  for (const id of Array.from(new Set(pins))) {
    // 1.2.27: every kept id is placed by its own COUNT_INDEX row (ID_INDEX), also when it is not in the sample.
    // An id the Page can't place makes the counts wait for Done picking (null), never a guess.
    const p = pinPost(id, pool);
    if (p === null) return null;
    if (p === "absent" || p.daysAgo < 0) continue;
    const inScope = !!scopeParts(p, r);
    if (inScope && explicitKeep(p, r) !== "") continue;
    prot += 1;
    if (!inScope) continue;
    matched -= 1;
    del[typeSlot(p)] -= 1;
    if (effectiveType(p) !== "repost") fast -= 1;
  }
  const labels = ["Posts", "Replies", "Reposts", "Quotes", "Community"];
  const byType = labels.map((l, i): [string, string, string] => (l === "Quotes" && !ARCHIVE_CAPS.hasQuoteFields ? ["Quotes", "n/a", "n/a"] : [l, String(del[i]), String(all[i] - del[i])]));
  return { scanned, matched, kept: scanned - matched, noDate, fastCount: fast, byType, protected: prot };
}

// One Keep / Un-keep changes the loaded counts by exactly that post: start from the bot's own whole-archive totals
// (computed with every kept id) and move only the posts whose kept state differs from LOADED_KEPT. A changed post that is
// not in the sampled POOL can't be placed, so the answer is null (the Page says the counts update after Done picking).
function pinDeltaTotals(base: LoadedTotals, r: Rules, from: string[], to: string[], pool: Post[]): LoadedTotals | null {
  if (!indexCountable(r)) return null;
  const was = new Set(from);
  const now = new Set(to);
  const changed = [...from.filter((id) => !now.has(id)), ...to.filter((id) => !was.has(id))];
  let matched = base.matched;
  let fast = base.fastCount;
  let prot = base.protected;
  const byType = base.byType.map((row): [string, string, string] => [row[0], row[1], row[2]]);
  for (const id of Array.from(new Set(changed))) {
    const p = pinPost(id, pool);
    if (p === null) return null;
    if (p === "absent" || p.daysAgo < 0) continue;
    const inScope = !!scopeParts(p, r);
    if (inScope && explicitKeep(p, r) !== "") continue;
    const sign = was.has(id) ? 1 : -1;
    if (prot !== undefined) prot -= sign;
    if (!inScope) continue;
    matched += sign;
    if (effectiveType(p) !== "repost") fast += sign;
    const row = byType[typeSlot(p)];
    if (row && /^\d+$/.test(row[1]) && /^\d+$/.test(row[2])) byType[typeSlot(p)] = [row[0], String(Number(row[1]) + sign), String(Number(row[2]) - sign)];
  }
  return { ...base, matched, kept: base.scanned - matched, fastCount: fast, byType, protected: prot };
}

// Whole-archive totals for the current picks, or null when they can't be counted live.
function wholeTotalsFor(r: Rules, pins: string[], pool: Post[], qa: QAId | "", qaUnchanged: boolean): LoadedTotals | null {
  if (!LOADED_TOTALS) return null;
  const loaded: LoadedTotals | null = rulesEqual(r, LOADED_RULES || BASE)
    ? LOADED_TOTALS
    : qaUnchanged && qa !== "" && LOADED_CARDS[qa]
      ? { ...LOADED_TOTALS, ...(LOADED_CARDS[qa] as LoadedTotals), scanned: LOADED_TOTALS.scanned }
      : null;
  if (loaded && sameIds(pins, LOADED_KEPT)) return loaded;
  return (loaded ? pinDeltaTotals(loaded, r, LOADED_KEPT, pins, pool) : null) || indexTotals(r, pins, pool);
}

// Rebuilt COUNT_INDEX rows as [post, count], so per-group counts cover the whole archive too.
let indexRowsMemo: [Post, number][] | null = null;
function indexRows(): [Post, number][] {
  if (indexRowsMemo) return indexRowsMemo;
  const half = Math.floor(COUNT_INDEX.g / 2);
  indexRowsMemo = COUNT_INDEX.rows.map((row): [Post, number] => [
    { id: "", daysAgo: row[0] < 0 ? -1 : row[0] * COUNT_INDEX.g + half, type: INDEX_TYPES[row[1]] || "post", likes: row[2], replies: 0, text: "", summary: "", media: (row[3] & 28) !== 0, gif: (row[3] & 16) === 16, mediaKind: (row[3] & 4) === 4 ? "photo" : (row[3] & 8) === 8 ? "video" : (row[3] & 16) === 16 ? "animated_gif" : undefined, community: (row[3] & 1) === 1, selfReply: (row[3] & 2) === 2, likesUnknown: (row[3] & 32) === 32, profilePin: (row[3] & 64) === 64 },
    row[4] || 0,
  ]);
  return indexRowsMemo;
}

// Whole-archive group lines for When, What kind and Likes; text, media and keep lines wait for Done picking.
function indexGroupCounts(r: Rules): Partial<Record<GroupId, number[]>> | null {
  if (COUNT_INDEX.g <= 0 || COUNT_INDEX.rows.length === 0) return null;
  const rows = indexRows().filter(([p]) => p.daysAgo >= 0);
  const sum = (f: (p: Post) => boolean) => rows.reduce((t, [p, n]) => (f(p) ? t + n : t), 0);
  const out: Partial<Record<GroupId, number[]>> = {};
  if (r.timeMode !== "none") {
    const all = { ...BASE, timeMode: r.timeMode, olderDays: r.olderDays, olderDate: r.olderDate, yearFrom: r.yearFrom, yearTo: r.yearTo, posts: true, replies: true, selfReplies: true, reposts: true, quotes: true, community: true };
    out.when = [sum((p) => scopeParts(p, all) !== null)];
  }
  const kinds = { ...BASE, timeMode: "all" as TimeMode, posts: r.posts, replies: r.replies, selfReplies: r.selfReplies, reposts: r.reposts, quotes: r.quotes, community: r.community };
  if (hasDeleteScope(kinds) && (COUNT_INDEX.media || !hasMediaFilter(r)) && repostList(r.repostOf).length === 0 && r.replyHandles.length === 0) out.kind = [sum((p) => scopeParts(p, { ...kinds, mediaPhotos: r.mediaPhotos, mediaVideos: r.mediaVideos, mediaGifs: r.mediaGifs, mediaText: r.mediaText }) !== null)];
  if (r.postsLikesMax >= 0 || r.repliesLikesMax >= 0) {
    out.engage = [
      r.postsLikesMax >= 0 ? sum((p) => scopeParts(p, { ...BASE, postsLikesMax: r.postsLikesMax }) !== null) : -1,
      r.repliesLikesMax >= 0 ? sum((p) => scopeParts(p, { ...BASE, repliesLikesMax: r.repliesLikesMax }) !== null) : -1,
      sum((p) => !!p.selfReply && !p.community),
      sum((p) => !!p.community),
    ];
  }
  return out;
}

function groupCounts(pool: Post[], r: Rules, verdicts: Map<string, Verdict>): Partial<Record<GroupId, number[]>> {
  const out: Partial<Record<GroupId, number[]>> = {};
  const dated = pool.filter((p) => p.daysAgo >= 0);
  if (r.timeMode !== "none") {
    const all = { ...BASE, timeMode: r.timeMode, olderDays: r.olderDays, olderDate: r.olderDate, yearFrom: r.yearFrom, yearTo: r.yearTo, posts: true, replies: true, selfReplies: true, reposts: true, quotes: true, community: true };
    out.when = [dated.filter((p) => scopeParts(p, all) !== null).length];
  }
  const kinds = { ...BASE, timeMode: "all" as TimeMode, posts: r.posts, replies: r.replies, selfReplies: r.selfReplies, reposts: r.reposts, quotes: r.quotes, community: r.community, mediaPhotos: r.mediaPhotos, mediaVideos: r.mediaVideos, mediaGifs: r.mediaGifs, mediaText: r.mediaText, repostOf: r.repostOf, replyHandles: r.replyHandles };
  if (hasDeleteScope(kinds)) out.kind = [dated.filter((p) => scopeParts(p, kinds) !== null).length];
  if (r.postsLikesMax >= 0 || r.repliesLikesMax >= 0) {
    out.engage = [
      r.postsLikesMax >= 0 ? dated.filter((p) => scopeParts(p, { ...BASE, postsLikesMax: r.postsLikesMax }) !== null).length : -1,
      r.repliesLikesMax >= 0 ? dated.filter((p) => scopeParts(p, { ...BASE, repliesLikesMax: r.repliesLikesMax }) !== null).length : -1,
      dated.filter((p) => !!p.selfReply && !p.community).length,
      dated.filter((p) => !!p.community).length,
    ];
  }
  if (r.deleteWords.length > 0 || r.deleteSlurs) {
    out.words = [pool.filter((p) => r.deleteWords.some((w) => wordHit(matchText(p), w)) || (r.deleteSlurs && SLUR_WORDS.some((w) => wordHit(p.text, w)))).length];
  }
  let kept = 0;
  verdicts.forEach((v) => {
    if (v.kind === "keep") kept += 1;
  });
  out.keep = [kept];
  return out;
}

function sameIds(a: string[], b: string[]): boolean {
  return a.length === b.length && a.every((x) => b.includes(x));
}

function toB64(text: string): string {
  const bytes = new TextEncoder().encode(text);
  let bin = "";
  bytes.forEach((b) => {
    bin += String.fromCharCode(b);
  });
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

const STEP_META: Record<Step, { n: number; label: string; heading: string; hint: string }> = ({
  archive: { n: 1, label: "Archive", heading: "Get your archive", hint: "The bot requests the file and loads it for you." },
  health: { n: 2, label: "Health", heading: "Account health", hint: "Read-only signals from outside your account, never a verdict." },
  analytics: { n: 0, label: "Analytics", heading: "Account analytics", hint: "Your reach and what to try next, from X's own numbers. Read-only." },
  pick: { n: 3, label: "Pick", heading: "Pick what goes", hint: "Start with a quick cleanup or set your own rules." },
  review: { n: 4, label: "Review", heading: "Review your cleanup", hint: "Check the totals, pick Free or Fast, download the list, then approve once." },
  run: { n: 5, label: "Run", heading: "Running", hint: "It runs on its own at X's pace. You can close this." },
} as Record<Step, { n: number; label: string; heading: string; hint: string }>);

function formatEngage(n: number): string {
  return n.toLocaleString("en-US");
}

function likesCapLabel(name: string, n: number): string {
  return n < 0 ? `${name} —` : `${name} ≤ ${formatEngage(n)}`;
}

// One switch row for the What kind of post box: the switch keeps its size (flex-shrink 0) and the label stays on one line
// (white-space nowrap), so "Replies", "Reposts", "Community posts" and "Text only" never wrap or push the switch out of the box.
// Secondary ink at 78% and tertiary at 70% of the primary ink (1.2.26: raised from 72% / 60% for captions and table notes) (kit: 60% / 40%), so help text, notes and
// captions meet WCAG AA (4.5:1) on dark and light paper and still read as secondary to body text.
function inkAt(primary: string, alphaHex: string, fallback: string): string {
  return /^#[0-9a-fA-F]{6}$/.test(primary) ? `${primary}${alphaHex}` : fallback;
}
function useXpcTheme() {
  const base = useGrokTheme();
  return { ...base, text: { ...base.text, secondary: inkAt(base.text.primary, "C7", base.text.secondary), tertiary: inkAt(base.text.primary, "B3", base.text.secondary) } };
}

function KindToggle(props: { label: string; value: boolean; onChange: (v: boolean) => void }) {
  const theme = useXpcTheme();
  return (
    <button
      type="button"
      role="switch"
      aria-checked={props.value}
      onClick={() => props.onChange(!props.value)}
      style={{ display: "flex", alignItems: "center", gap: 8, width: "100%", minWidth: 0, padding: "4px 0", margin: 0, background: "transparent", border: 0, cursor: "pointer", textAlign: "left", fontFamily: theme.font.family, fontSize: 14, color: theme.text.primary }}
    >
      <span aria-hidden="true" style={{ flex: "0 0 28px", width: 28, height: 16, borderRadius: 999, background: props.value ? theme.text.warning : theme.fill.secondary, position: "relative", display: "block" }}>
        <span style={{ position: "absolute", top: 2, left: props.value ? 14 : 2, width: 12, height: 12, borderRadius: 999, background: props.value ? theme.text.onPrimary : theme.text.tertiary, display: "block" }} />
      </span>
      <span style={{ flex: "1 1 auto", minWidth: 0, whiteSpace: "nowrap" }}>{props.label}</span>
    </button>
  );
}

// 1.2.37: one line for every picked account: "17 reposts of @name picked to undo." or "24 reposts of 2 accounts picked to undo."
// Says nothing before the archive loads; names accounts with no reposts only when every account is listed ("!").
function repostPickLine(repostOf: string, counts: string): string {
  const picked = repostList(repostOf);
  if (picked.length === 0 || counts === "") return "";
  const byHandle = new Map<string, number>();
  for (const row of countRows(counts)) byHandle.set(row.handle, row.count);
  const complete = counts.charAt(0) === "!";
  let n = 0;
  let unknown = false;
  const found: string[] = [];
  const none: string[] = [];
  for (const typed of picked) {
    const c = byHandle.get(handleOf(typed));
    if (c !== undefined) {
      n += c;
      found.push(typed);
    } else if (complete) none.push(typed);
    else unknown = true;
  }
  const noneLine = none.length === 0 ? "" : `No reposts of ${none.map((h) => `@${h}`).join(", ")} in your archive.`;
  if (unknown || found.length === 0) return noneLine;
  const who = found.length === 1 ? `@${found[0]}` : `${found.length} accounts`;
  return `${pl(n, "repost", "reposts")} of ${who} picked to undo.${noneLine ? ` ${noneLine}` : ""}`;
}

// 1.2.37: Search handles matches over every account given (the whole archive), "@ki" or "ki" alike; names that start with
// the text come first, then the most-used. At most 8.
function handleMatches(choices: HandleRow[], query: string): HandleRow[] {
  const q = handleOf(query);
  if (q === "") return [];
  return choices
    .filter((c) => handleOf(c.handle).includes(q))
    .sort((a, b) => Number(handleOf(b.handle).startsWith(q)) - Number(handleOf(a.handle).startsWith(q)) || b.count - a.count || a.handle.localeCompare(b.handle))
    .slice(0, 8);
}

// 1.2.37: what Enter adds: the exact match, else the typed handle (any valid handle, also one not in the archive), else the top match.
function enterHandle(choices: HandleRow[], query: string): string {
  const matches = handleMatches(choices, query);
  const exact = matches.find((c) => handleOf(c.handle) === handleOf(query));
  const typed = typedHandle(query);
  return exact ? exact.handle : typed !== "" ? typed : matches.length > 0 ? matches[0].handle : "";
}

// 1.2.37: one handle search for both Pick account boxes. Type @name or name; tap a match, or press Enter or tap Add to add
// any handle (also one not in the suggestions). Picked accounts show as removable chips right under the box, so you can
// add one, then another, then another. Quick-pick chips below add or remove the accounts you use most.
function HandleSearch(props: { heading: string; label: string; picked: string[]; choices: HandleRow[]; top: HandleRow[]; topLabel: string; ready: boolean; onChange: (next: string[]) => void }) {
  const theme = useXpcTheme();
  const [query, setQuery] = useState("");
  const q = handleOf(query);
  const typed = typedHandle(query);
  const isPicked = (h: string) => props.picked.some((x) => handleOf(x) === handleOf(h));
  const matches = handleMatches(props.choices, query);
  const exact = matches.find((c) => handleOf(c.handle) === q);
  const add = (h: string) => {
    if (h !== "" && !isPicked(h)) props.onChange([...props.picked, h]);
    setQuery("");
  };
  const remove = (h: string) => props.onChange(props.picked.filter((x) => handleOf(x) !== handleOf(h)));
  const chip = (on: boolean): CSSProperties => ({ borderRadius: 999, padding: "5px 12px", background: on ? theme.fill.accentSubtle : theme.bg.base, border: `${on ? 1.5 : 1}px solid ${on ? theme.border.focus : theme.border.default}`, color: theme.text.primary, fontSize: 13, fontFamily: theme.font.family, cursor: "pointer" });
  const label = (row: HandleRow) => (row.count > 0 ? `@${row.handle} · ${row.count}` : `@${row.handle}`);
  return (
    <div>
      <div style={{ fontSize: 13, color: theme.text.secondary, marginBottom: 8 }}>{props.heading}</div>
      <label style={{ display: "flex", flexDirection: "column", gap: 6 }}>
        <span style={{ fontSize: 13, fontWeight: 600, color: theme.text.primary }}>{props.label}</span>
        <input
          type="text"
          value={query}
          placeholder="Type an @handle"
          autoComplete="off"
          autoCapitalize="none"
          spellCheck={false}
          onChange={(e: { target: { value: string } }) => setQuery(e.target.value)}
          onKeyDown={(e: { key: string; preventDefault: () => void }) => {
            if (e.key !== "Enter") return;
            e.preventDefault();
            add(enterHandle(props.choices, query));
          }}
          style={{ boxSizing: "border-box", width: "100%", padding: "9px 12px", borderRadius: 10, background: theme.bg.base, border: `1px solid ${theme.border.default}`, color: theme.text.primary, fontSize: 14, fontFamily: theme.font.family }}
        />
      </label>
      {q !== "" && (
        <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginTop: 8 }}>
          {matches.map((row) => (
            <button key={`m-${row.handle}`} type="button" aria-pressed={isPicked(row.handle)} onClick={() => add(row.handle)} style={chip(isPicked(row.handle))}>{label(row)}</button>
          ))}
          {typed !== "" && !exact && !isPicked(typed) && (
            <button type="button" onClick={() => add(typed)} style={chip(false)}>{`Add @${typed}`}</button>
          )}
          {typed === "" && matches.length === 0 && <div style={{ fontSize: 12.5, color: theme.text.tertiary, lineHeight: 1.45 }}>A handle is letters, numbers, or _ (up to 15).</div>}
        </div>
      )}
      {props.picked.length > 0 && (
        <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginTop: 8 }}>
          {props.picked.map((h) => (
            <button key={`p-${handleOf(h)}`} type="button" aria-label={`Remove @${h}`} onClick={() => remove(h)} style={chip(true)}>{`@${h} ✕`}</button>
          ))}
        </div>
      )}
      {(props.top.length > 0 || !props.ready) && <div style={{ fontSize: 13, color: theme.text.secondary, margin: "10px 0 8px" }}>{props.topLabel}</div>}
      <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
        {!props.ready && <div style={{ fontSize: 12.5, color: theme.text.tertiary, lineHeight: 1.45 }}>Appears once your archive loads.</div>}
        {props.top.map((row) => {
          const on = isPicked(row.handle);
          return (
            <button key={`t-${row.handle}`} type="button" aria-pressed={on} onClick={() => (on ? remove(row.handle) : add(row.handle))} style={chip(on)}>{label(row)}</button>
          );
        })}
      </div>
    </div>
  );
}

function LikesCapPicker(props: { postsCap: number; repliesCap: number; focus: LikesTarget; restore: { posts: number; replies: number }; onFocus: (t: LikesTarget) => void; onChange: (t: LikesTarget, n: number) => void; presets: number[] }) {
  const theme = useXpcTheme();
  const [touched, setTouched] = useState(false);
  // 1.2.27: remember the cap from before a chip tap, so tapping the same chip again puts it back.
  const [chipPrev, setChipPrev] = useState<{ t: LikesTarget; n: number; prev: number } | null>(null);
  const anyOn = props.postsCap >= 0 || props.repliesCap >= 0;
  const cap = props.focus === "posts" ? props.postsCap : props.repliesCap;
  const off = cap < 0;
  const apply = (n: number) => {
    if (n < 0) {
      props.onChange(props.focus, -1);
      return;
    }
    props.onChange(props.focus, Math.min(1000000, n));
  };
  const bump = (dir: 1 | -1) => {
    if (off) {
      if (dir > 0) apply(0);
      return;
    }
    const next = cap + dir;
    apply(next < 0 ? -1 : next);
  };
  const onTyped = (v: string) => {
    const t = v.replace(/[^\d]/g, "");
    if (t === "") {
      apply(-1);
      return;
    }
    const n = parseInt(t, 10);
    if (Number.isFinite(n)) apply(n);
  };
  const row = (t: LikesTarget, value: number, name: string) => {
    const on = value >= 0;
    // Nothing looks chosen on first open: the focus ring shows only after a tap or once a cap is set.
    const selected = props.focus === t && (touched || anyOn);
    return (
      <div
        key={t}
        role="button"
        tabIndex={0}
        onClick={() => {
          setTouched(true);
          props.onFocus(t);
        }}
        onKeyDown={(e: { key: string }) => {
          if (e.key === "Enter" || e.key === " ") {
            setTouched(true);
            props.onFocus(t);
          }
        }}
        style={{
          display: "flex",
          alignItems: "center",
          gap: 8,
          minWidth: 0,
          width: "100%",
          boxSizing: "border-box",
          padding: "8px 10px",
          borderRadius: 10,
          border: `${selected ? 1.5 : 1}px solid ${selected ? theme.border.focus : theme.border.default}`,
          background: selected ? theme.fill.accentSubtle : theme.bg.base,
          cursor: "pointer",
          fontFamily: theme.font.family,
        }}
      >
        <input
          type="checkbox"
          checked={on}
          aria-label={name}
          onClick={(e: { stopPropagation: () => void }) => e.stopPropagation()}
          onChange={() => {
            props.onFocus(t);
            props.onChange(t, on ? -1 : props.restore[t]);
          }}
        />
        <span style={{ fontSize: 13, fontWeight: 600, color: theme.text.primary, whiteSpace: "nowrap" }}>{likesCapLabel(name, value)}</span>
      </div>
    );
  };
  const chipStyle = (on: boolean) => ({
    background: on ? theme.fill.accentSubtle : theme.bg.base,
    border: `${on ? 1.5 : 1}px solid ${on ? theme.border.focus : theme.border.default}`,
    color: theme.text.primary,
    fontFamily: theme.font.family,
  });
  const stepStyle = {
    background: theme.bg.base,
    border: `1px solid ${theme.border.default}`,
    color: theme.text.primary,
    fontFamily: theme.font.family,
  };
  return (
    <div className="xpc-likes-pick" style={{ display: "flex", flexDirection: "column", gap: 8, minWidth: 0, width: "100%" }}>
      {row("posts", props.postsCap, "Posts")}
      {row("replies", props.repliesCap, "Replies")}
      <div className="xpc-engage-row">
        <button type="button" className="xpc-engage-step" aria-label="Decrease" onClick={() => bump(-1)} style={stepStyle}>
          −
        </button>
        <input
          className="xpc-engage-num"
          type="text"
          inputMode="numeric"
          pattern="[0-9]*"
          aria-label={props.focus === "posts" ? "Posts like cap" : "Replies like cap"}
          value={off ? "" : String(cap)}
          placeholder="—"
          onChange={(e: { target: { value: string } }) => onTyped(e.target.value)}
          style={{ background: theme.bg.base, border: `1px solid ${theme.border.default}`, color: theme.text.primary, fontFamily: theme.font.family }}
        />
        <button type="button" className="xpc-engage-step" aria-label="Increase" onClick={() => bump(1)} style={stepStyle}>
          +
        </button>
      </div>
      <div className="xpc-engage-chips">
        {props.presets.map((n) => {
          const on = !off && cap === n;
          return (
            <button key={n} type="button" aria-pressed={on} onClick={() => { if (on) { const back = chipPrev && chipPrev.t === props.focus && chipPrev.n === n ? chipPrev.prev : -1; setChipPrev(null); apply(back); } else { setChipPrev({ t: props.focus, n, prev: cap }); apply(n); } }} className="xpc-engage-chip" style={chipStyle(on)}>
              {formatEngage(n)}
            </button>
          );
        })}
      </div>
    </div>
  );
}

function HighlightedText(props: { text: string; words: string[]; markStyle: CSSProperties }) {
  const shown = maskSsn(props.text);
  const list = props.words.filter((w) => w.trim()).sort((a, b) => b.length - a.length);
  if (list.length === 0) return <span>{shown}</span>;
  const parts: Array<{ t: string; hit: boolean }> = [];
  const re = new RegExp(`(${list.map((w) => escapeRegExp(w.trim())).join("|")})`, "gi");
  let last = 0;
  let m: RegExpExecArray | null = re.exec(shown);
  while (m) {
    const start = m.index;
    const end = start + m[0].length;
    const before = start === 0 || /[^A-Za-z0-9_]/.test(shown[start - 1] || "");
    const after = end === shown.length || /[^A-Za-z0-9_]/.test(shown[end] || "");
    if (before && after) {
      if (start > last) parts.push({ t: shown.slice(last, start), hit: false });
      parts.push({ t: m[0], hit: true });
      last = end;
    }
    if (m[0].length === 0) break;
    m = re.exec(shown);
  }
  if (last < shown.length) parts.push({ t: shown.slice(last), hit: false });
  if (parts.every((p) => !p.hit)) return <span>{shown}</span>;
  return (
    <span>
      {parts.map((p, i) =>
        p.hit ? (
          <mark key={i} style={props.markStyle}>
            {p.t}
          </mark>
        ) : (
          <span key={i}>{p.t}</span>
        )
      )}
    </span>
  );
}

// 1.2.40: post rows show a clean snippet. t.co short links (mostly image and link cards) are dropped from the text; a post that
// was only a link shows (Photo/video post) or (Link post). Longer snippets start as a short preview with a More / Less toggle.
function snippetParts(raw: string, media: boolean): { full: string; short: string } {
  const SNIPPET_PREVIEW = 130; // characters shown before More
  const SNIPPET_MORE_AT = 140; // a snippet this long or shorter gets no More button
  const text = (raw || "")
    .replace(/\s*https?:\/\/t\.co\/?\S*/gi, " ")
    .replace(/\s*https?:?\/{0,2}(?:t(?:\.(?:co?)?)?)?…$/i, "")
    .replace(/\s+/g, " ")
    .trim();
  const full = text === "" ? (media ? "(Photo/video post)" : "(Link post)") : text;
  if (full.length <= SNIPPET_MORE_AT) return { full, short: full };
  const cut = full.slice(0, SNIPPET_PREVIEW);
  const space = cut.lastIndexOf(" ");
  const base = (space >= 80 ? cut.slice(0, space) : cut).replace(/[\s.,;:!?-]+$/, "");
  return { full, short: base + "…" };
}
function openOnXUrl(id: string): string {
  return /^\d{5,25}$/.test(id) ? `https://x.com/i/web/status/${id}` : "";
}
// 1.2.46: "Mostly replies" shows one fraction: the percent and the "A of B" are the same posts (last 30 days, reposts not counted).
// Older reports stored a percent of replies + posts; the row's own "A of your B" sentence is the source of truth.
function healthRow(c: { t: string; r: string; c: string; d: string; k: string; v: number | null; vl: string }) {
  const m = /^(\d+) of your (\d+) posts (?:and replies )?in the last 30 days were replies/.exec(c.r);
  if (c.t !== "Mostly replies" || !m || Number(m[2]) <= 0) return c;
  const a = Math.min(Number(m[1]), Number(m[2])), b = Number(m[2]);
  return { ...c, v: a / b, vl: Math.round((100 * a) / b) + "% replies · " + a + " of " + b, r: a + " of your " + b + " posts and replies in the last 30 days were replies (reposts not counted)." };
}
// 1.2.46: a proof re-check row. A result means Done; a past date with no result is overdue (it runs at the bot's next check).
function proofCell(date: string, result?: string): string {
  if (result !== undefined && result.trim() !== "") return "Done · " + result;
  const d = new Date();
  const today = d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
  if (/^\d{4}-\d{2}-\d{2}$/.test(date) && date < today) return "Overdue, will run next time the bot checks";
  return "Scheduled";
}
// 1.2.46: a run of 3+ @mentions at the start of a post shows on its own line, cut with an ellipsis.
function leadMentions(text: string): { names: string[]; rest: string } {
  const m = /^((?:@\w{1,15}\s+)+)/.exec(text || "");
  if (!m) return { names: [], rest: text };
  const names = m[1].trim().split(/\s+/);
  return names.length >= 3 ? { names, rest: text.slice(m[1].length) } : { names: [], rest: text };
}
function SnippetText(props: { text: string; media: boolean; linkColor: string; render: (shown: string) => ReactNode }) {
  const [open, setOpen] = useState(false);
  const { full, short } = snippetParts(maskSsn(props.text), props.media);
  const long = short !== full;
  return (
    <>
      {props.render(long && !open ? short : full)}
      {long && (
        <button
          type="button"
          aria-expanded={open}
          aria-label={open ? "Show less of this post" : "Show more of this post"}
          onClick={() => setOpen(!open)}
          style={{ all: "unset", cursor: "pointer", marginLeft: 6, fontSize: 13, fontWeight: 600, color: props.linkColor }}
        >
          {open ? "Less" : "More"}
        </button>
      )}
    </>
  );
}
function OpenOnX(props: { id: string }) {
  const url = openOnXUrl(props.id);
  if (url === "") return null;
  return (
    <>
      {"  ·  "}
      <TextLink href={url}>Open on X ↗</TextLink>
    </>
  );
}

// The canvas frame's Permissions-Policy turns off clipboard-write, so navigator.clipboard rejects or never answers there.
// The selection copy runs first, inside the tap; the async API is only a second try, with a time limit.
// If neither works, the caller selects the visible text so the owner can copy it by hand.
function copyText(text: string, done: (ok: boolean) => void): void {
  let ok = false;
  try {
    const ta = document.createElement("textarea");
    ta.value = text;
    ta.setAttribute("readonly", "");
    ta.style.position = "fixed";
    ta.style.top = "0";
    ta.style.opacity = "0";
    document.body.appendChild(ta);
    ta.focus();
    ta.select();
    ok = document.execCommand("copy");
    document.body.removeChild(ta);
  } catch (e) {
    ok = false;
  }
  if (ok) {
    done(true);
    return;
  }
  let settled = false;
  const finish = (v: boolean) => {
    if (settled) return;
    settled = true;
    done(v);
  };
  window.setTimeout(() => finish(false), 600);
  try {
    if (navigator.clipboard && typeof navigator.clipboard.writeText === "function") {
      navigator.clipboard.writeText(text).then(() => finish(true), () => finish(false));
      return;
    }
  } catch (e) {
    finish(false);
    return;
  }
  finish(false);
}
function selectText(id: string): void {
  try {
    const el = document.getElementById(id);
    const sel = window.getSelection();
    if (!el || !sel) return;
    const range = document.createRange();
    range.selectNodeContents(el);
    sel.removeAllRanges();
    sel.addRange(range);
  } catch (e) {
    return;
  }
}

// 1.2.47: Outside view check (opt-in, off by default). A second X account the owner made reads the account the way other people
// see it. Written by page-outside (counts, short lines and thread links only, never post text). Always "seen from one outside account".
type OutsideCounts = { main: number; show_more: number; spam_fold: number; not_found: number; unavailable: number };
type OutsideData = {
  status: string;
  since?: string;
  stopped?: string;
  ranToday: boolean;
  latest?: { date: string; summary: string; complete: boolean; counts: OutsideCounts; score: number | null; formula: string; rows: [string, string][]; compare: [string, string, string, number][]; differ: number; breakdowns: string[]; checks: string[]; skew: string };
  trend: [string, number | null, number | null][];
  notes: [string, string][];
  delta: string;
  beforeAfter: string;
};
const LOADED_OUTSIDE: OutsideData | null = null;
// 1.2.47: the Health tab's Outside view card: off (what it adds + how to set it up), setting up, ready, results, stopped.
const OUTSIDE_ADDS: string[] = [
  "Reply folding: whether your replies sit in the main list or behind Show more replies or Show probably spam, and where they land in the list.",
  "Search as other people see it: Latest, Top, exact phrases from your posts, a hashtag you used, and People search.",
  "Search suggestions (typeahead): whether your handle comes up while someone types it.",
  "Notices: a temporarily restricted or caution notice on your profile, and sensitive-media warnings on your media posts.",
  "Percentages you can track over time, such as how many of the checked replies were folded, broken down by link, mention, length, age and the size of the account you replied to.",
];
const OUTSIDE_SETUP_STEPS: string[] = [
  "On your phone or computer, open X's own sign-up (x.com/i/flow/signup) and make a new account with a different email from your main one. If X asks for a phone number or a code, that's X's own check.",
  "Give it a plain name. It doesn't need posts, a bio, a photo or a banner.",
  "Don't follow anyone, especially not your main account. X ranks replies higher for people who follow you, so a follow would make your replies look less hidden than they are. Skip X's suggested follows.",
  "Say Set up outside view in chat. A sign-in window opens in a separate browser profile just for this account. Sign in to the new account there and tap Done. Your main account stays signed in and untouched.",
  "That's it. The bot keeps the new account signed in there and uses it only when you ask. Your password is never shown to the bot or saved in chat or files.",
];

function OutsideCard() {
  const theme = useXpcTheme();
  const o = LOADED_OUTSIDE;
  const [open, setOpen] = useState<boolean>(false);
  const st = o ? o.status : "off";
  const L = o && o.latest ? o.latest : null;
  const box: CSSProperties = { borderRadius: 16, border: `1px solid ${theme.border.default}`, background: theme.bg.subtle, padding: 20, display: "flex", flexDirection: "column", gap: 10 };
  const small: CSSProperties = { fontSize: 12.5, color: theme.text.tertiary, lineHeight: 1.45 };
  const body: CSSProperties = { fontSize: 13.5, color: theme.text.secondary, lineHeight: 1.5 };
  const h2: CSSProperties = { fontSize: 14.5, fontWeight: 650, color: theme.text.primary, marginTop: 6 };
  const chip: [string, string, string] = st === "ready" ? [theme.text.success, theme.fill.successSubtle, "Ready"] : st === "setting_up" ? [theme.text.warning, theme.fill.warningSubtle, "Setting up"] : st === "stopped" ? [theme.text.danger, theme.fill.dangerSubtle, "Stopped"] : [theme.text.tertiary, theme.fill.secondary, "Off"];
  const n = L ? L.counts.main + L.counts.show_more + L.counts.spam_fold + L.counts.not_found : 0;
  const seg: [string, number, string][] = L ? [["Main list", L.counts.main, theme.text.success], ["Show more replies", L.counts.show_more, theme.text.warning], ["Show probably spam", L.counts.spam_fold, theme.text.danger], ["Not found", L.counts.not_found, theme.text.tertiary]] : [];
  const showSetup = st === "off" || st === "setting_up" || open;
  return (
    <div id="outside-view" style={box}>
      <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
        <span style={{ fontSize: 16, fontWeight: 650, color: theme.text.primary }}>Outside view check (optional)</span>
        <span className="xpc-hchip" style={{ color: chip[0], background: chip[1] }}>{chip[2]}</span>
      </div>
      <div style={body}>When you're signed in as yourself, X always shows you your own replies, so nothing ever looks hidden to you. A separate account you make gives a better, though still not definitive, read on whether your replies or search results are being hidden from other people.</div>
      {st === "stopped" && <div role="status" style={{ ...body, color: theme.text.danger }}>{"Stopped: " + (o && o.stopped ? o.stopped : "the checker account needs you") + ". Nothing else was touched. Check the checker account on X yourself, then say Resume outside view."}</div>}
      {st === "setting_up" && <div style={body}>Waiting for the checker account to sign in, in its own browser window. Tap Done there once it's signed in.</div>}
      {st === "ready" && !L && <div style={body}>{"Ready" + (o && o.since ? " since " + o.since : "") + ". Say "}<strong>Run outside view</strong>{" in chat, ideally right after a health check. It takes about 15 to 25 minutes. One run a day."}</div>}
      {st === "ready" && L && <div style={body}>{o && o.ranToday ? "Ran today. One run a day, so the next one can run tomorrow." : "Say "}{o && o.ranToday ? null : <strong>Run outside view</strong>}{o && o.ranToday ? null : " in chat to run it again. One run a day."}</div>}
      {L && (
        <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
          <div style={{ fontSize: 14, fontWeight: 600, color: theme.text.primary, lineHeight: 1.45 }}>{L.summary}</div>
          <div style={small}>{"Last run " + L.date + (L.complete ? "" : " · stopped early, so these are partial results")}</div>
          {L.score !== null && (
            <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
              <div style={{ display: "flex", alignItems: "baseline", gap: 8, flexWrap: "wrap" }}>
                <span style={{ fontSize: 26, fontWeight: 700, color: theme.text.primary, fontVariantNumeric: "tabular-nums" }}>{L.score}</span>
                <span style={{ fontSize: 13.5, color: theme.text.secondary }}>Outside visibility score (0 to 100). A measure, not a verdict.</span>
              </div>
              <div style={small}>{L.formula}</div>
            </div>
          )}
          {n > 0 && (
            <div className="xpc-hbar" style={{ display: "flex", background: theme.fill.secondary }}>
              {seg.filter((s) => s[1] > 0).map((s) => <div key={s[0]} title={s[0]} style={{ width: (100 * s[1]) / n + "%", background: s[2], borderRadius: 0 }} />)}
            </div>
          )}
          {n > 0 && (
            <div style={{ display: "flex", gap: 12, flexWrap: "wrap", fontSize: 12.5, color: theme.text.secondary }}>
              {seg.map((s) => <span key={s[0]}><span style={{ display: "inline-block", width: 8, height: 8, borderRadius: 4, background: s[2], marginRight: 4 }} />{s[0] + " " + s[1]}</span>)}
            </div>
          )}
          {L.compare.length > 0 && (
            <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
              <div style={h2}>Your view vs outside view</div>
              <div style={{ display: "grid", gridTemplateColumns: "minmax(0, 1.4fr) minmax(0, 1fr) minmax(0, 1fr) auto", gap: "4px 10px", fontSize: 13, color: theme.text.secondary, overflowWrap: "anywhere" }}>
                <span style={{ fontWeight: 600, color: theme.text.primary }}>Check</span>
                <span style={{ fontWeight: 600, color: theme.text.primary }}>Your view</span>
                <span style={{ fontWeight: 600, color: theme.text.primary }}>Outside view</span>
                <span style={{ fontWeight: 600, color: theme.text.primary }}>Differs</span>
                {L.compare.map((r) => [
                  <span key={r[0] + "-c"}>{r[0]}</span>,
                  <span key={r[0] + "-y"}>{r[1]}</span>,
                  <span key={r[0] + "-o"}>{r[2]}</span>,
                  <span key={r[0] + "-d"} style={{ textAlign: "right", fontVariantNumeric: "tabular-nums", fontWeight: r[3] > 0 ? 650 : 400, color: r[3] > 0 ? theme.text.warning : theme.text.tertiary }}>{String(r[3])}</span>,
                ])}
              </div>
              <div style={small}>{L.differ + (L.differ === 1 ? " item differs" : " items differ") + " between the two views. From your own account X shows you your own posts and replies, so your view counts them as shown."}</div>
            </div>
          )}
          {L.checks.length > 0 && (
            <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
              <div style={h2}>Search and profile, seen from outside</div>
              {L.checks.map((c) => <div key={c} style={body}>{c}</div>)}
            </div>
          )}
          {L.breakdowns.length > 0 && (
            <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
              <div style={h2}>Which replies get folded</div>
              {L.breakdowns.map((c) => <div key={c} style={body}>{c}</div>)}
              <div style={small}>Folded means behind Show more replies or Show probably spam. Only groups with at least 5 checked replies show.</div>
            </div>
          )}
          {L.rows.length > 0 && (
            <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
              <div style={h2}>Replies checked</div>
              {L.rows.map((r, i) => <div key={i} style={body}>{r[1] !== "" ? <TextLink href={r[1]}>{r[0] + " ↗"}</TextLink> : r[0]}</div>)}
            </div>
          )}
          {L.skew !== "" && <div style={{ ...body, color: theme.text.warning }}>{"Heads up: " + L.skew + "."}</div>}
        </div>
      )}
      {o && o.trend.length > 0 && (
        <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
          <div style={h2}>Trend</div>
          <div style={{ display: "flex", alignItems: "flex-end", gap: 6, height: 96, overflowX: "auto" }}>
            {o.trend.map((p, i) => {
              const v = p[1] !== null ? p[1] : p[2];
              const marks = o.notes.filter((x) => x[0] <= p[0] && (i === 0 || x[0] > o.trend[i - 1][0]));
              return (
                <div key={p[0] + "-" + i} style={{ display: "flex", alignItems: "flex-end", gap: 6, height: "100%" }}>
                  {marks.map((m) => <div key={m[0] + m[1]} title={m[0] + ": " + m[1]} style={{ width: 2, height: "100%", background: theme.text.warning }} />)}
                  <div style={{ display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "flex-end", height: "100%", width: 36 }}>
                    <span style={{ fontSize: 11, color: theme.text.secondary }}>{v === null ? "–" : String(v)}</span>
                    <div style={{ width: 22, height: Math.max(2, Math.round(((v === null ? 0 : v) / 100) * 60)), background: theme.text.success, borderRadius: 3 }} />
                    <span style={{ fontSize: 10.5, color: theme.text.tertiary }}>{p[0].slice(5)}</span>
                  </div>
                </div>
              );
            })}
          </div>
          {o.notes.length > 0 && <div style={small}>{"Your notes: " + o.notes.map((x) => x[0] + " " + x[1]).join(" · ") + ". A thin line in the chart marks each note."}</div>}
          {o.delta !== "" && <div style={body}>{o.delta}</div>}
          {o.beforeAfter !== "" && <div style={body}><strong>Before vs after: </strong>{o.beforeAfter}</div>}
          <div style={small}>To mark a date, say for example: Note outside view 2026-12-10 X algorithm change.</div>
        </div>
      )}
      {showSetup && (
        <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
          <div style={h2}>What a second account adds</div>
          <div style={body}>From your own account you can't see the things below, because X shows you your own posts as normal. A second account can, which gives a more accurate picture of your account's health, plus percentages you can track:</div>
          {OUTSIDE_ADDS.map((t) => <div key={t} style={{ ...body, paddingLeft: 12 }}>{"• " + t}</div>)}
          <div style={h2}>How to set it up (you do this once)</div>
          {OUTSIDE_SETUP_STEPS.map((t, i) => <div key={i} style={body}>{i + 1 + ". " + t}</div>)}
          <div style={small}>The bot never makes X accounts for you: X's rules don't allow accounts made by automation, and it could put your main account at risk. X lets people keep more than one account as long as they aren't used to spam, boost each other or get around its rules; this one only reads.</div>
          {st === "off" && <div style={body}>When you're ready, say <strong>Set up outside view</strong> in chat. You can turn it off any time with Turn off outside view.</div>}
        </div>
      )}
      {!showSetup && <div><Button label="What a second account adds and how setup works" variant="quiet" onClick={() => setOpen(true)} /></div>}
      <div style={small}>Seen from one outside account, not a verdict. A new, empty account can see more folding than a typical person would. Read-only: the checker only opens pages, scrolls and expands folds. It never follows, likes, reposts, posts, messages or edits anything, and your main account's session is never touched. One run a day, only when you ask.</div>
    </div>
  );
}

// 1.2.48: Account analytics (its own tab). Written by page-analytics from X's own numbers (dashboard read read-only, or an
// export), the archive and the outside view. Counts, short lines and post ids only, never post text.
type AnGuess = { signal: string; guess: string; evidence: string; disprove: string; next: string };
type AnPost = { d: string; h: number; f: string; v: number; x: number; pct: number | null; win: boolean | null; guess: AnGuess | null; guard: string; early: number | null; id: string };
type AnCardT = { k: string; label: string; value: string; delta: number | null; unit: string; good: number; grade: string; take: string; src: string; inp: string };
type AnRow = { k: string; name: string; a: string; b: string; chg: string; rng: string; n: string; grade: string; src: string; dir: number; why: string; inA: string; inB: string };
type AnPill = {
  o: number; id: string; label: string; A: string; B: string; soFar: boolean; event: string; from: string; split: string; to: string; nA: number; nB: number; nAall: number; nBall: number; early: boolean; pooled: boolean;
  head: string; summary: string; cards: AnCardT[]; badge: string | null; rows: AnRow[]; movers: [string, string, string][]; comm: string[]; step: string; gaps: string[];
  tries: [string, string, string][]; fmt: [string, number | null, number, number | null, number, boolean][]; top: AnPost[]; low: AnPost[];
};
type AnalyticsData = {
  v: number; read: string; handle: string; size: string; def: string; sparks: Record<string, (number | null)[]>; coverage: string; missing: string[]; pills: AnPill[];
  weeks: [string, number | null, number | null, number][]; marks: [string, string][];
  heat: { src: string; title: string; cells: number[] } | null; flow: [string, number, number][]; funnel: [number, number, number, number] | null;
  aud: { followers?: number | null; verified_followers?: number | null; active_followers?: number | null; nonfollower_pct?: number | null } | null;
  video: { views?: number | null; watch_hours?: number | null; completion_pct?: number | null; retention_pct?: number | null; avg_watch_s?: number | null } | null;
  alert: { state: string; text: string }; tryit: { change: string; state: string; line: string; grade: string; start: string; end: string }[]; cleanups: [string, string, number][];
  creator: { name: string; url: string; rows: [string, string, boolean | null][]; cost: string }[]; cold: { text: string; cite: string; url: string } | null;
  rank: [string, string, string]; dupes: { a: string; b: string; why: string; date: string }[]; dedup: [string, string, string]; vnote: string; facts_date: string;
  limits: { lines: [string, string, string][]; uth: string; cite: [string, string]; outside: boolean; note: string };
  settings: { reading: string; schedule: string; api: boolean }; sources: string[];
};
const LOADED_ANALYTICS: AnalyticsData | null = null;
const LOADED_AN_MORE1: AnPill[] = [];
const LOADED_AN_MORE2: AnPill[] = [];
const LOADED_AN_MORE3: AnPill[] = [];
const LOADED_AN_MORE4: AnPill[] = [];
const LOADED_AN_MORE5: AnPill[] = [];
// 1.2.48: the Analytics tab. Sub-tabs (persist in the window memo), each about one screen; colorblind-safe cues (arrows, dots, words).
type AnSub = "summary" | "payout" | "reach" | "posts" | "audience" | "video" | "experiments" | "goals" | "feed" | "settings";
const AN_SUBS: [AnSub, string][] = [["summary", "Summary"], ["payout", "Payout"], ["reach", "Reach"], ["posts", "Posts"], ["audience", "Audience"], ["video", "Video"], ["experiments", "Experiments"], ["goals", "Goals"], ["feed", "My feed"], ["settings", "Settings"]];
const AN_DOTS: Record<string, string> = { "Clear": "●●●", "Likely": "●●○", "Early sign": "●○○", "No clear change": "○○○", "Not ready": "…", "Not available": "–" };

function anStyles(theme: ReturnType<typeof useXpcTheme>) {
  return {
    box: { borderRadius: 14, border: "1px solid " + theme.border.default, background: theme.bg.subtle, padding: 16, display: "flex", flexDirection: "column", gap: 8, minWidth: 0 } as CSSProperties,
    body: { fontSize: 13.5, color: theme.text.secondary, lineHeight: 1.5 } as CSSProperties,
    small: { fontSize: 12.5, color: theme.text.tertiary, lineHeight: 1.45 } as CSSProperties,
    h: { fontSize: 15, fontWeight: 650, color: theme.text.primary } as CSSProperties,
    grid: { display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(132px, 1fr))", gap: 10 } as CSSProperties,
  };
}

function AnGrade(props: { g: string }) {
  const theme = useXpcTheme();
  const c = props.g === "Clear" || props.g === "Likely" ? [theme.text.primary, theme.fill.accentSubtle] : [theme.text.tertiary, theme.fill.secondary];
  return <span className="xpc-hchip" title={props.g} style={{ color: c[0], background: c[1] }}>{(AN_DOTS[props.g] || "") + " " + props.g}</span>;
}

function AnDelta(props: { v: number | null; unit: string; good: number }) {
  const theme = useXpcTheme();
  if (props.v === null || props.v === undefined) return <span style={{ color: theme.text.tertiary }}>—</span>;
  const col = props.good > 0 ? theme.text.success : props.good < 0 ? theme.text.danger : theme.text.secondary;
  const arrow = props.v > 0 ? "▲ " : props.v < 0 ? "▼ " : "";
  return <span style={{ color: col, fontWeight: 600 }}>{arrow + Math.abs(props.v).toFixed(1) + (props.unit === "pts" ? " pts" : "%")}</span>;
}

function AnSpark(props: { pts: (number | null)[]; w?: number; h?: number }) {
  const theme = useXpcTheme();
  const w = props.w || 120, h = props.h || 28;
  const vals = props.pts.filter((x): x is number => x !== null);
  if (vals.length < 2) return null;
  const lo = Math.min(...vals), hi = Math.max(...vals), sp = hi - lo || 1;
  let d = "";
  props.pts.forEach((v, i) => {
    if (v === null) return;
    const x = (i / Math.max(1, props.pts.length - 1)) * w, y = h - 2 - ((v - lo) / sp) * (h - 4);
    d += (d === "" ? "M" : "L") + x.toFixed(1) + " " + y.toFixed(1);
  });
  return <svg width={w} height={h} role="img" aria-label="12-week trend"><path d={d} fill="none" stroke={theme.text.accent} strokeWidth={1.6} /></svg>;
}

function AnEmpty(props: { title: string; text: string; how?: string }) {
  const theme = useXpcTheme();
  const s = anStyles(theme);
  return (
    <div style={s.box}>
      <div style={s.h}>{props.title}</div>
      <div style={s.body}>{props.text}</div>
      {props.how && <div style={s.small}>{props.how}</div>}
    </div>
  );
}

const AN_GET = "Say Read my X analytics in chat. The bot opens your X analytics read-only (up to a year) in its signed-in browser. Or download an export at x.com/i/account_analytics (Content: up to 3 months at a time) and send it in chat.";

function AnPills(props: { a: AnalyticsData; sel: string; onSel: (id: string) => void }) {
  const theme = useXpcTheme();
  return (
    <div role="tablist" aria-label="Compare periods" style={{ display: "flex", flexWrap: "nowrap", overflowX: "auto", gap: 6, paddingBottom: 2 }}>
      {props.a.pills.map((p) => {
        const on = p.id === props.sel;
        return (
          <button key={p.id} type="button" role="tab" aria-selected={on} onClick={() => props.onSel(p.id)}
            style={{ flex: "0 0 auto", whiteSpace: "nowrap", borderRadius: 999, padding: "5px 11px", fontSize: 12.5, fontFamily: theme.font.family, cursor: "pointer", border: "1px solid " + (on ? theme.border.focus : theme.border.default), background: on ? theme.fill.primary : "transparent", color: on ? theme.text.onPrimary : theme.text.secondary, fontWeight: on ? 650 : 500 }}>
            {p.label + (p.soFar ? " (so far)" : "")}
          </button>
        );
      })}
    </div>
  );
}

function AnKpi(props: { c: AnCardT; spark: (number | null)[] }) {
  const theme = useXpcTheme();
  const s = anStyles(theme);
  const [open, setOpen] = useState<boolean>(false);
  const c = props.c;
  return (
    <button type="button" onClick={() => setOpen(!open)} aria-expanded={open} style={{ ...s.box, padding: 12, gap: 4, textAlign: "left", cursor: "pointer", fontFamily: theme.font.family }}>
      <div style={{ fontSize: 12.5, color: theme.text.secondary }}>{c.label}</div>
      <div style={{ display: "flex", alignItems: "baseline", gap: 8, flexWrap: "wrap" }}>
        <span style={{ fontSize: 20, fontWeight: 700, color: theme.text.primary }}>{c.value}</span>
        <AnDelta v={c.delta} unit={c.unit} good={c.good} />
      </div>
      <AnSpark pts={props.spark} />
      <AnGrade g={c.grade} />
      <div style={s.small}>{open ? (c.inp !== "" ? "Inputs: " + c.inp + ". " : "") + "Source: " + c.src + "." : c.take}</div>
    </button>
  );
}

function AnSummary(props: { a: AnalyticsData; p: AnPill; sel: string; onSel: (id: string) => void }) {
  const theme = useXpcTheme();
  const s = anStyles(theme);
  const p = props.p;
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
      <div style={s.small}>{props.a.coverage + (props.a.missing.length ? " Missing: " + props.a.missing.join(", ") + "." : "")}</div>
      <AnPills a={props.a} sel={props.sel} onSel={props.onSel} />
      <div style={s.box}>
        <div style={s.h}>{p.head}</div>
        <div style={s.body}>{p.summary}</div>
        <div style={s.small}>{p.A + " vs " + p.B + " · " + p.nAall + " vs " + p.nBall + " posts with views" + (p.nB < p.nBall && !p.early ? " (" + (p.nBall - p.nB) + " under a week old wait to be compared)" : "") + (p.early ? " · includes posts 2 to 6 days old (early)" : "") + (p.badge ? " · engagement rate: " + p.badge.toLowerCase() : "")}</div>
      </div>
      {p.cards.length > 0 && <div style={s.grid}>{p.cards.map((c) => <AnKpi key={c.k} c={c} spark={props.a.sparks[c.k] || []} />)}</div>}
      {p.movers.length > 0 && (
        <div style={s.box}>
          <div style={s.h}>Biggest movers</div>
          {p.movers.slice(0, 5).map((m) => <div key={m[0]} style={{ ...s.body, display: "flex", justifyContent: "space-between", gap: 8 }}><span>{m[0]}</span><span>{m[1] + " · " + m[2]}</span></div>)}
        </div>
      )}
      {p.tries.length > 0 && (
        <div style={{ ...s.box, background: theme.fill.accentSubtle }}>
          <div style={s.h}>{"Try next: " + p.tries[0][0]}</div>
          <div style={s.body}>{p.tries[0][1]}</div>
          <AnGrade g={p.tries[0][2]} />
        </div>
      )}
      {p.gaps.length > 0 && <div style={s.small}>{"Gaps: " + p.gaps.join("; ") + "."}</div>}
    </div>
  );
}

function AnWeeks(props: { a: AnalyticsData }) {
  const theme = useXpcTheme();
  const wk = props.a.weeks;
  const w = 560, h = 150;
  const vals = wk.flatMap((r) => [r[1], r[2]]).filter((x): x is number => x !== null);
  if (wk.length < 3 || vals.length < 3) return null;
  const hi = Math.max(...vals) || 1;
  const X = (i: number) => 8 + (i / Math.max(1, wk.length - 1)) * (w - 16);
  const Y = (v: number) => h - 18 - (v / hi) * (h - 30);
  let usual = "";
  wk.forEach((r, i) => { if (r[2] !== null) usual += (usual === "" ? "M" : "L") + X(i).toFixed(1) + " " + Y(r[2]).toFixed(1); });
  const first = wk[0][0], last = wk[wk.length - 1][0];
  const marks = props.a.marks.filter((m) => m[0] >= first && m[0] <= last);
  const idx = (d: string) => { let k = 0; wk.forEach((r, i) => { if (r[0] <= d) k = i; }); return k; };
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
    <svg viewBox={"0 0 " + w + " " + h} width="100%" role="img" aria-label="Typical views per post by week, with your usual">
      {marks.map((m, i) => <g key={i}><line x1={X(idx(m[0]))} x2={X(idx(m[0]))} y1={14} y2={h - 18} stroke={theme.text.tertiary} strokeDasharray="3 3" /><circle cx={X(idx(m[0]))} cy={8} r={6} fill={theme.fill.secondary} /><text x={X(idx(m[0]))} y={11} fontSize={9} textAnchor="middle" fill={theme.text.secondary}>{i + 1}</text></g>)}
      {wk.map((r, i) => r[1] === null ? null : <rect key={r[0]} x={X(i) - 5} y={Y(r[1])} width={10} height={h - 18 - Y(r[1])} rx={2} fill={theme.text.accent} opacity={0.75} />)}
      {usual !== "" && <path d={usual} fill="none" stroke={theme.text.primary} strokeWidth={1.4} strokeDasharray="5 3" />}
      <text x={8} y={h - 4} fontSize={10} fill={theme.text.tertiary}>{first}</text>
      <text x={w - 8} y={h - 4} fontSize={10} fill={theme.text.tertiary} textAnchor="end">{last}</text>
    </svg>
    {marks.length > 0 && <div style={{ fontSize: 12, color: theme.text.tertiary, lineHeight: 1.45 }}>{marks.map((m, i) => (i + 1) + " " + m[0].slice(5).replace("-", "/") + ": " + m[1]).join(" · ")}</div>}
    </div>
  );
}

function AnReach(props: { a: AnalyticsData; p: AnPill; sel: string; onSel: (id: string) => void; toHealth: () => void }) {
  const theme = useXpcTheme();
  const s = anStyles(theme);
  const [row, setRow] = useState<string>("");
  const [all, setAll] = useState<boolean>(false);
  const a = props.a, p = props.p;
  const fl = a.flow;
  const fmax = Math.max(1, ...fl.map((r) => Math.max(r[1], r[2])));
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
      <AnPills a={a} sel={props.sel} onSel={props.onSel} />
      <div style={s.box}>
        <div style={s.h}>Typical views per post, by week</div>
        {a.weeks.length >= 3 ? <AnWeeks a={a} /> : <div style={s.body}>The weekly chart needs 3 weeks of posts with views. {AN_GET}</div>}
        <div style={s.small}>Bars: typical views per post that week. Dashed line: your usual (the 8 weeks before). Dotted lines: X updates and cleanups.</div>
      </div>
      <div style={s.box}>
        <div style={s.h}>{"Volume vs rate: " + p.label}</div>
        {p.comm.length === 0 && <div style={s.body}>No change to split for this period yet.</div>}
        {p.comm.slice(0, 3).map((t, i) => <div key={i} style={s.body}>{t}</div>)}
        {p.nAall > 0 && p.nBall > 0 && <div style={s.small}>{"Posts: " + p.nAall + " → " + p.nBall + ". Views per post (typical): " + ((p.rows.find((r) => r.k === "views") || { a: "–", b: "–" }).a) + " → " + ((p.rows.find((r) => r.k === "views") || { a: "–", b: "–" }).b) + "."}</div>}
        {p.step !== "" && <div style={s.small}>{"A one-step change around " + p.step + "."}</div>}
      </div>
      <div style={s.box}>
        <button type="button" onClick={() => setAll(!all)} aria-expanded={all} style={{ ...s.h, textAlign: "left", background: "transparent", border: 0, padding: 0, cursor: "pointer", fontFamily: theme.font.family }}>{(all ? "▾ " : "▸ ") + "All numbers for this period (" + p.rows.length + ")"}</button>
        {!all && <div style={s.small}>Each number shows how it was worked out when you tap it.</div>}
        {all && p.rows.map((r) => (
          <button key={r.k} type="button" onClick={() => setRow(row === r.k ? "" : r.k)} aria-expanded={row === r.k} style={{ textAlign: "left", background: "transparent", border: 0, borderTop: "1px solid " + theme.border.default, padding: "6px 0", cursor: "pointer", fontFamily: theme.font.family }}>
            <div style={{ display: "flex", justifyContent: "space-between", gap: 8, flexWrap: "wrap", fontSize: 13.5, color: theme.text.primary }}>
              <span>{r.name}</span><span>{r.a + " → " + r.b + " (" + r.chg + ") "}<AnGrade g={r.grade} /></span>
            </div>
            {row === r.k && <div style={s.small}>{(r.why !== "" ? r.why + " " : "") + "Earlier: " + r.inA + ". Later: " + r.inB + ". 95% range " + r.rng + ". Source: " + r.src + "."}</div>}
          </button>
        ))}
      </div>
      <div style={s.box}>
        <div style={s.h}>Follows vs unfollows, by week</div>
        {fl.length ? fl.map((r) => (
          <div key={r[0]} style={{ display: "grid", gridTemplateColumns: "56px 1fr 1fr", gap: 6, alignItems: "center", fontSize: 12 }}>
            <span style={{ color: theme.text.tertiary }}>{r[0]}</span>
            <div title={"Follows " + r[1]} style={{ height: 8, borderRadius: 4, width: (100 * r[1] / fmax) + "%", background: theme.text.success }} />
            <div title={"Unfollows " + r[2]} style={{ height: 8, borderRadius: 4, width: (100 * r[2] / fmax) + "%", background: theme.text.danger, backgroundImage: "repeating-linear-gradient(45deg, transparent 0 3px, rgba(255,255,255,.45) 3px 5px)" }} />
          </div>
        )) : <div style={s.body}>Follows and unfollows come from X analytics daily totals. {AN_GET}</div>}
        {fl.length > 0 && <div style={s.small}>Solid: follows. Striped: unfollows.</div>}
      </div>
      <button type="button" onClick={props.toHealth} style={{ alignSelf: "flex-start", background: "transparent", border: 0, padding: 0, cursor: "pointer", color: theme.text.accent, fontSize: 13.5, fontFamily: theme.font.family }}>Reach dropped suddenly? Check possible limits in Health →</button>
    </div>
  );
}

function AnPostRow(props: { o: AnPost; handle: string }) {
  const theme = useXpcTheme();
  const s = anStyles(theme);
  const [open, setOpen] = useState<boolean>(false);
  const o = props.o, g = o.guess;
  const url = props.handle !== "" ? "https://x.com/" + props.handle + "/status/" + o.id : "https://x.com/i/status/" + o.id;
  const badge = o.pct === null ? "" : o.pct >= 80 ? "Top " + Math.max(1, 100 - o.pct) + "%" : o.pct < 20 ? "Bottom " + Math.max(1, o.pct + 1) + "%" : "";
  return (
    <div style={{ borderTop: "1px solid " + theme.border.default, padding: "8px 0", display: "flex", flexDirection: "column", gap: 4 }}>
      <div style={{ display: "flex", justifyContent: "space-between", gap: 8, flexWrap: "wrap", fontSize: 13.5, color: theme.text.primary }}>
        <span>{o.f + " · " + o.d + " · " + o.v.toLocaleString("en-US") + " views (" + o.x.toFixed(1) + "× your usual)"}</span>
        <span style={{ display: "flex", gap: 6 }}>{badge !== "" && <span className="xpc-hchip" style={{ color: theme.text.primary, background: theme.fill.secondary }}>{badge}</span>}<TextLink href={url}>Open ↗</TextLink></span>
      </div>
      {o.guard !== "" && <div style={s.small}>{o.guard}</div>}
      {g && (
        <button type="button" onClick={() => setOpen(!open)} aria-expanded={open} style={{ textAlign: "left", background: "transparent", border: 0, padding: 0, cursor: "pointer", fontFamily: theme.font.family }}>
          <div style={s.body}>{g.guess + (open ? "" : " Details ▾")}</div>
          {open && <div style={{ ...s.small, display: "flex", flexDirection: "column", gap: 2 }}>
            <span>{"Signal: " + g.signal}</span><span>{"Evidence: " + g.evidence}</span><span>{"What would disprove it: " + g.disprove}</span><span>{"Next test: " + g.next}</span>
          </div>}
        </button>
      )}
    </div>
  );
}

function AnPosts(props: { a: AnalyticsData; p: AnPill; sel: string; onSel: (id: string) => void }) {
  const theme = useXpcTheme();
  const s = anStyles(theme);
  const [more, setMore] = useState<boolean>(false);
  const [how, setHow] = useState<boolean>(false);
  const a = props.a, p = props.p;
  if (!p.top.length && !p.fmt.length) return <div style={{ display: "flex", flexDirection: "column", gap: 12 }}><AnPills a={a} sel={props.sel} onSel={props.onSel} /><AnEmpty title="No posts with views in this period" text={"Pick another period above, or add views for it. " + AN_GET} /></div>;
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
      <AnPills a={a} sel={props.sel} onSel={props.onSel} />
      <div style={s.box}>
        <div style={s.h}>Your top posts</div>
        <div style={s.small}>Badges compare with all your posts we have views for. A guess is only a guess; the next test checks it.</div>
        {p.top.map((o) => <AnPostRow key={o.id} o={o} handle={a.handle} />)}
        {more && p.low.length > 0 && <div style={{ ...s.h, marginTop: 6 }}>Your weakest posts</div>}
        {more && p.low.map((o) => <AnPostRow key={o.id} o={o} handle={a.handle} />)}
        {p.low.length > 0 && <button type="button" onClick={() => setMore(!more)} style={{ alignSelf: "flex-start", background: "transparent", border: 0, padding: 0, cursor: "pointer", color: theme.text.accent, fontSize: 13, fontFamily: theme.font.family }}>{more ? "Hide weakest posts" : "Show weakest posts"}</button>}
      </div>
      <div style={s.box}>
        <div style={s.h}>Formats, × your usual views</div>
        {p.fmt.length ? p.fmt.map((f) => (
          <div key={f[0]} style={{ display: "flex", justifyContent: "space-between", gap: 8, fontSize: 13.5, color: theme.text.primary, borderTop: "1px solid " + theme.border.default, padding: "5px 0" }}>
            <span>{f[0]}{f[5] && <span className="xpc-hchip" style={{ marginLeft: 6, color: theme.text.warning, background: theme.fill.warningSubtle }}>↘ Fading</span>}</span>
            <span style={{ color: theme.text.secondary }}>{(f[1] === null ? "–" : f[1].toFixed(1) + "×") + " (" + f[2] + ") → " + (f[3] === null ? "–" : f[3].toFixed(1) + "×") + " (" + f[4] + ")"}</span>
          </div>
        )) : <div style={s.body}>No posts with views in this period.</div>}
        <div style={s.small}>Earlier → later period, posts in brackets. Few posts are pulled toward 1.0×. Fading: its lead over your usual shrank each of the last 3 months.</div>
      </div>
      {a.dupes.length > 0 && (
        <div style={{ ...s.box, background: theme.fill.warningSubtle }}>
          <div style={s.h}>Your posts may compete with each other</div>
          <div style={s.body}>{a.dupes.length + " pair" + (a.dupes.length !== 1 ? "s" : "") + " of your posts " + a.dupes[0].why + " within 3 days (latest " + a.dupes[a.dupes.length - 1].date + "). " + a.dedup[2]}</div>
          <div style={s.small}>{"Source: " + a.dedup[0]}</div>
        </div>
      )}
      <div style={s.box}>
        <button type="button" onClick={() => setHow(!how)} aria-expanded={how} style={{ ...s.h, textAlign: "left", background: "transparent", border: 0, padding: 0, cursor: "pointer", fontFamily: theme.font.family }}>{(how ? "▾ " : "▸ ") + (a.cold ? "Your first 2 hours, and how X ranks posts" : "How X ranks posts")}</button>
        {how && a.cold && <div style={s.body}>{a.cold.text}</div>}
        {how && a.cold && <div style={s.small}><TextLink href={a.cold.url}>{"Source: " + a.cold.cite + " ↗"}</TextLink></div>}
        {how && <div style={s.body}>{a.rank[0] + " (X's published code as of " + a.facts_date + ")"}</div>}
        {how && <div style={s.small}><TextLink href={a.rank[2]}>{"Source: " + a.rank[1] + " ↗"}</TextLink></div>}
      </div>
    </div>
  );
}

const AN_DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

function AnAudience(props: { a: AnalyticsData; p: AnPill }) {
  const theme = useXpcTheme();
  const s = anStyles(theme);
  const a = props.a, ht = a.heat, au = a.aud, fu = a.funnel;
  if (!ht && !au && !fu) return <AnEmpty title="No audience numbers yet" text="Best times, followers vs non-followers and the follow funnel come from your X analytics (Audience tab) and your posts' views." how={AN_GET} />;
  const best = ht ? ht.cells.map((v, i) => [v, i]).sort((x, y) => y[0] - x[0]).slice(0, 3).map((x) => AN_DAYS[Math.floor(x[1] / 24)] + " " + ((x[1] % 24) % 12 || 12) + (x[1] % 24 < 12 ? " AM" : " PM")) : [];
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
      <div style={s.box}>
        <div style={s.h}>Best times</div>
        {ht ? (
          <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
            <div style={s.small}>{ht.title + ". Darker = more. Times in your time zone."}</div>
            <div style={{ overflowX: "auto" }}>
              <div style={{ display: "grid", gridTemplateColumns: "34px repeat(24, minmax(9px, 1fr))", gap: 2, minWidth: 300 }}>
                {AN_DAYS.map((d, wd) => [<span key={d} style={{ fontSize: 10.5, color: theme.text.tertiary }}>{d}</span>, ...Array.from({ length: 24 }, (_, hh) => {
                  const v = ht.cells[wd * 24 + hh];
                  return <div key={d + hh} title={d + " " + hh + ":00 · " + v + "/9"} style={{ height: 12, borderRadius: 2, background: theme.text.accent, opacity: 0.08 + v * 0.1 }} />;
                })])}
              </div>
            </div>
            <div style={s.body}>{"Busiest: " + best.join(", ") + "."}</div>
          </div>
        ) : <div style={s.body}>Needs X analytics' Audience tab, or 20 posts with engagement numbers. {AN_GET}</div>}
      </div>
      <div style={s.box}>
        <div style={s.h}>Followers vs non-followers</div>
        {au && au.nonfollower_pct !== null && au.nonfollower_pct !== undefined ? (
          <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
            <div style={{ display: "flex", height: 12, borderRadius: 6, overflow: "hidden" }}>
              <div style={{ width: (100 - au.nonfollower_pct) + "%", background: theme.text.accent }} />
              <div style={{ width: au.nonfollower_pct + "%", background: theme.fill.secondary }} />
            </div>
            <div style={s.body}>{"Followers " + (100 - au.nonfollower_pct).toFixed(1) + "% · non-followers " + au.nonfollower_pct.toFixed(1) + "% of impressions (X analytics)."}</div>
          </div>
        ) : <div style={s.body}>Not available yet: X shows this split in its Audience tab. Say Read my X analytics.</div>}
        {au && typeof au.followers === "number" && <div style={s.small}>{au.followers.toLocaleString("en-US") + " followers" + (typeof au.verified_followers === "number" ? ", " + au.verified_followers.toLocaleString("en-US") + " verified" : "") + "."}</div>}
      </div>
      <div style={s.box}>
        <div style={s.h}>Follow funnel (this period)</div>
        {fu ? (
          <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
            {([["Views", fu[0]], ["Profile visits", fu[1]], ["Follows", fu[2]]] as [string, number][]).map((r, i) => (
              <div key={r[0]} style={{ display: "grid", gridTemplateColumns: "100px 1fr 80px", gap: 8, alignItems: "center", fontSize: 13 }}>
                <span style={{ color: theme.text.secondary }}>{r[0]}</span>
                <div style={{ height: 10, borderRadius: 5, background: theme.text.accent, width: Math.max(2, 100 * Math.pow(r[1] / Math.max(1, fu[0]), 0.35)) + "%", opacity: 1 - i * 0.25 }} />
                <span style={{ color: theme.text.primary, textAlign: "right" }}>{r[1].toLocaleString("en-US")}</span>
              </div>
            ))}
            <div style={s.small}>{(fu[1] ? (100 * fu[2] / fu[1]).toFixed(1) + "% of profile visits became follows" : "No profile visits") + ", over " + fu[3] + " posts (bars on a compressed scale)."}</div>
          </div>
        ) : <div style={s.body}>Needs profile visits and follows per post (X analytics Content export or dashboard read).</div>}
      </div>
    </div>
  );
}

function AnVideo(props: { a: AnalyticsData }) {
  const theme = useXpcTheme();
  const s = anStyles(theme);
  const v = props.a.video;
  if (!v) return <AnEmpty title="No video numbers yet" text="When you post video, X analytics' Video tab shows views, watch time, completion and retention. The bot reads it with the rest (read-only)." how="Say Read my X analytics in chat." />;
  const items: [string, string][] = [["Video views", v.views == null ? "not available" : Math.round(v.views).toLocaleString("en-US")], ["Watch time", v.watch_hours == null ? "not available" : v.watch_hours.toFixed(1) + " hours"],
    ["Completion rate", v.completion_pct == null ? "not available" : v.completion_pct.toFixed(1) + "%"], ["Retention", v.retention_pct == null ? "not available" : v.retention_pct.toFixed(1) + "%"], ["Average watch", v.avg_watch_s == null ? "not available" : v.avg_watch_s.toFixed(1) + " s"]];
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
      <div style={s.grid}>{items.map((r) => <div key={r[0]} style={{ ...s.box, padding: 12, gap: 2 }}><span style={{ fontSize: 12.5, color: theme.text.secondary }}>{r[0]}</span><span style={{ fontSize: 19, fontWeight: 700, color: theme.text.primary }}>{r[1]}</span></div>)}</div>
      <div style={s.small}>{"From X analytics' Video tab. " + props.a.vnote}</div>
    </div>
  );
}

function AnExperiments(props: { a: AnalyticsData }) {
  const theme = useXpcTheme();
  const s = anStyles(theme);
  const a = props.a;
  const cp = a.pills.filter((p) => p.id.charAt(0) === "c");
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
      <div style={s.box}>
        <div style={s.h}>2-week tests</div>
        {a.tryit.length ? a.tryit.map((t, i) => (
          <div key={i} style={{ borderTop: "1px solid " + theme.border.default, padding: "6px 0", display: "flex", flexDirection: "column", gap: 3 }}>
            <div style={{ display: "flex", justifyContent: "space-between", gap: 8, flexWrap: "wrap", fontSize: 13.5, color: theme.text.primary }}><span>{t.change}</span><span>{t.start + "–" + t.end + " · " + (t.state === "running" ? "running" : "done") + " "}<AnGrade g={t.grade} /></span></div>
            <div style={s.small}>{t.line}</div>
          </div>
        )) : <div style={s.body}>No test running. Pick one change (for example the link in a reply, or posting at your busiest time) and say Start a 2-week test: [the change]. The bot compares those posts with your 8 weeks before, and only calls it when the lead holds in both weekly checks.</div>}
      </div>
      <div style={s.box}>
        <div style={s.h}>Cleanup impact</div>
        {cp.length ? cp.map((p) => {
          const v = p.rows.find((r) => r.k === "views");
          const e = p.rows.find((r) => r.k === "er");
          return (
            <div key={p.id} style={{ borderTop: "1px solid " + theme.border.default, padding: "6px 0", display: "flex", flexDirection: "column", gap: 3 }}>
              <div style={{ fontSize: 13.5, color: theme.text.primary }}>{p.label + (p.event ? " · " + p.event : "")}</div>
              {v && <div style={s.body}>{"Views per post " + v.a + " → " + v.b + " (" + v.chg + ") "}<AnGrade g={v.grade} /></div>}
              {e && <div style={s.body}>{"Engagement rate " + e.a + " → " + e.b + " (" + e.chg + ") "}<AnGrade g={e.grade} /></div>}
              <div style={s.small}>Lines up with the cleanup in time; other things changed too.</div>
            </div>
          );
        }) : <div style={s.body}>{a.cleanups.length ? "A cleanup needs 2 days of posts before and after it inside the numbers we have. It shows here once there are." : "After a cleanup of 10 or more posts, this compares the 4 weeks before and after it."}</div>}
      </div>
    </div>
  );
}

function AnSettings(props: { a: AnalyticsData | null }) {
  const theme = useXpcTheme();
  const s = anStyles(theme);
  const a = props.a;
  const st = a ? a.settings : { reading: "ask", schedule: "", api: false };
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
      <div style={s.box}>
        <div style={s.h}>Data sources</div>
        <div style={s.body}>{a ? a.coverage : "Nothing read yet."}</div>
        <div style={s.small}>{"In order: " + (a ? a.sources.join(", ") : "X analytics (read-only, up to 1 year), X analytics export, Archive, Outside view") + ". X's own numbers come first. Missing inputs show as not available, never 0."}</div>
        {a && a.read !== "" && <div style={s.small}>{"Last read " + a.read + "."}</div>}
      </div>
      <div style={s.box}>
        <div style={s.h}>When the bot reads</div>
        <div style={s.body}>{st.reading === "schedule" ? "On a schedule you turned on: " + st.schedule + ". Say Turn off analytics schedule to stop." : "Only when you ask (say Read my X analytics). Say Turn on analytics schedule to pick a day and time; nothing is set up until you say yes."}</div>
        {a && <div style={s.small}>{"Reach-drop alert: " + a.alert.text}</div>}
      </div>
      <div style={s.box}>
        <div style={s.h}>Paid X API backup (optional)</div>
        <div style={s.body}>{st.api ? "On. It uses your own X developer key, stops at your spending limit, and fills gaps only. Say Turn off analytics API to stop." : "Off. It can fill gaps with your own X developer key (the Fast lane key). X bills your developer account per read; the bot shows the cost first and it stops at your limit. Say Analytics API cost to see it."}</div>
      </div>
      <div style={s.box}>
        <div style={s.h}>Creator programs</div>
        {a && a.creator.length ? a.creator.map((c) => (
          <div key={c.name} style={{ display: "flex", flexDirection: "column", gap: 3, borderTop: "1px solid " + theme.border.default, padding: "6px 0" }}>
            <TextLink href={c.url}>{c.name + " ↗"}</TextLink>
            {c.rows.map((r) => <div key={r[0]} style={s.small}>{(r[2] === true ? "✓ " : r[2] === false ? "○ " : "? ") + r[0] + ": " + r[1]}</div>)}
            <div style={s.small}>{c.cost}</div>
          </div>
        )) : <div style={s.body}>X's creator programs (revenue sharing and subscriptions) need hundreds of verified followers and millions of impressions. The bot shows your progress here when you're close.</div>}
        <TextLink href="https://help.x.com/en/using-x/original-content-rewards">X's creator programs help ↗</TextLink>
      </div>
    </div>
  );
}

const AN_EMPTY: Record<string, [string, string, string]> = {
  summary: ["No summary yet", "The summary needs views for your posts from X analytics: what changed, how sure we are, and one thing to try.", "Read-only: the bot never posts, likes or changes anything while reading. Off until you ask; you can add a schedule in Settings."],
  reach: ["No reach numbers yet", "Reach needs X analytics daily totals or per-post views (3+ weeks for the weekly chart) and follows vs unfollows.", "After a read, X updates and cleanups show as markers here."],
  posts: ["No posts to rank yet", "Posts needs views per post (X analytics Content export or a dashboard read) to show your top posts, formats and why one may have worked.", "Uses your own history only."],
  audience: ["No audience numbers yet", "Audience needs X analytics' Audience tab: when your followers are active, followers vs non-followers, and the follow funnel.", "The bot reads that tab when you say Read my X analytics."],
  video: ["No video numbers yet", "Video needs X analytics' Video tab (views, watch time, completion). It fills in only if you post video.", "Nothing to do if you don't post video."],
  experiments: ["No tests yet", "Experiments needs a first analytics read; then say Start a 2-week test: [the change] in chat. A test is called only after its lead holds for 2 checks in a row.", "Cleanup impact also shows here after a cleanup of 10+ posts."],
};

function AnalyticsTab(props: { xv?: boolean; toHealth: () => void; onGoalUse: (items: GoalItem[], d: string, k: string[]) => void; goalCode: (items: GoalItem[], d: string, k: string[]) => string }) {
  const theme = useXpcTheme();
  const a0 = LOADED_ANALYTICS;
  const a: AnalyticsData | null = a0 ? { ...a0, pills: [...a0.pills, ...LOADED_AN_MORE1, ...LOADED_AN_MORE2, ...LOADED_AN_MORE3, ...LOADED_AN_MORE4, ...LOADED_AN_MORE5].sort((x, y) => x.o - y.o) } : null;
  const [sub, setSubS] = useState<AnSub>(((): AnSub => { const m = memoGet("xpc-an-sub"); return (AN_SUBS.some((x) => x[0] === m) ? m : "summary") as AnSub; })());
  const [sel, setSelS] = useState<string>(memoGet("xpc-an-pill") || (a ? a.def : "28d"));
  const setSub = (v: AnSub) => { memoSet("xpc-an-sub", v); setSubS(v); };
  const setSel = (v: string) => { memoSet("xpc-an-pill", v); setSelS(v); };
  const p = a ? a.pills.find((x) => x.id === sel) || a.pills[0] : null;
  const bodyFor = (sub: AnSub): ReactNode => {
    if (sub === "payout") return <GuardPayout />;
    if (sub === "settings") return <AnSettings a={a} />;
    if (sub === "goals") return <AnGoals onUse={props.onGoalUse} codeFor={props.goalCode} />;
    if (sub === "feed") return <AnFeed />;
    if (!a || !p) {
      const e = AN_EMPTY[sub] || AN_EMPTY.summary;
      return <AnEmpty title={e[0]} text={e[1] + " " + AN_GET} how={e[2]} />;
    }
    if (sub === "reach") return <><AnReach a={a} p={p} sel={p.id} onSel={setSel} toHealth={props.toHealth} /><GuardReach /></>;
    if (sub === "posts") return <AnPosts a={a} p={p} sel={p.id} onSel={setSel} />;
    if (sub === "audience") return <AnAudience a={a} p={p} />;
    if (sub === "video") return <AnVideo a={a} />;
    if (sub === "experiments") return <AnExperiments a={a} />;
    return <AnSummary a={a} p={p} sel={p.id} onSel={setSel} />;
  };
  const body = sub === "reach" && (!a || !p) ? <>{bodyFor(sub)}<GuardReach /></> : bodyFor(sub);
  // 1.2.51 reading view: every sub-tab stacked as its own section (the chips in the reading bar jump between them)
  if (props.xv) return (
    <div id="analytics" style={{ display: "flex", flexDirection: "column", gap: 28 }}>
      {AN_SUBS.filter((x) => x[0] !== "settings").map(([id, label]) => <div key={id} data-xsec={label} style={{ display: "flex", flexDirection: "column", gap: 12 }}><h3 style={{ margin: 0, fontSize: 20, color: theme.text.primary }}>{label}</h3>{id === "reach" && (!a || !p) ? <>{bodyFor(id)}<GuardReach /></> : bodyFor(id)}</div>)}
    </div>
  );
  return (
    <div id="analytics" style={{ display: "flex", flexDirection: "column", gap: 12 }}>
      <div role="tablist" aria-label="Analytics sections" style={{ display: "flex", gap: 4, overflowX: "auto", borderBottom: "1px solid " + theme.border.default, paddingBottom: 2 }}>
        {AN_SUBS.map(([id, label]) => {
          const on = id === sub;
          return (
            <button key={id} type="button" role="tab" aria-selected={on} onClick={() => setSub(id)}
              style={{ flex: "0 0 auto", background: "transparent", border: 0, borderBottom: "2px solid " + (on ? theme.border.focus : "transparent"), padding: "7px 10px", cursor: "pointer", fontFamily: theme.font.family, fontSize: 13.5, fontWeight: on ? 650 : 500, color: on ? theme.text.primary : theme.text.secondary }}>
              {label}
            </button>
          );
        })}
      </div>
      {body}
      {sub === "summary" && <button type="button" onClick={() => setSub("goals")} style={{ alignSelf: "flex-start", background: "transparent", border: 0, padding: 0, cursor: "pointer", color: theme.text.accent, fontSize: 13.5, fontFamily: theme.font.family }}>Suggest rules from your numbers and goal: Goals →</button>}
    </div>
  );
}

// Health keeps restrictions and possible limits; one cross-link to Analytics.
function AnLimits(props: { toAnalytics: () => void }) {
  const theme = useXpcTheme();
  const s = anStyles(theme);
  const L = LOADED_ANALYTICS ? LOADED_ANALYTICS.limits : null;
  return (
    <div id="possible-limits" style={s.box}>
      <div style={s.h}>Possible limits</div>
      {L && L.lines.length ? L.lines.map((r) => <div key={r[0]} style={s.body}><strong>{r[0]}</strong>{" "}<AnGrade g={r[1]} />{" " + r[2]}</div>)
        : <div style={s.body}>{L ? "Nothing in your numbers or the outside view points to limits right now." : "Shows here after the bot reads your X analytics or runs the Outside view check."}</div>}
      <div style={s.small}>{L ? L.note : "Possible limits, not a verdict."}</div>
      {L && <div style={s.small}><TextLink href={L.uth}>X's Under the Hood report ↗</TextLink>{" · "}<TextLink href={L.cite[1]}>{"Source: " + L.cite[0] + " ↗"}</TextLink></div>}
      <button type="button" onClick={props.toAnalytics} style={{ alignSelf: "flex-start", background: "transparent", border: 0, padding: 0, cursor: "pointer", color: theme.text.accent, fontSize: 13.5, fontFamily: theme.font.family }}>Reach, top posts and what to try: Analytics →</button>
    </div>
  );
}
// 1.2.49: goals carry into Pick and Review. Suggestions come only from real causes (possible limits, posts competing with each
// other, the owner's goal). Rules are AND, so one delete suggestion is one cleanup; keep suggestions add up. Nothing deletes here.
type GoalItem = { id: string; goal: string; cause: string; kind: string; title: string; why: string; patch: Partial<Rules>; pins: string[]; n: number };
type GoalData = { v: number; set: string; goals: { id: string; text: string }[]; items: GoalItem[]; none: string; auto: { d: string; k: string[] } };
const LOADED_GOAL: GoalData | null = null;
type FeedGroup = { k: string; name: string; n: number; share: number; ex: [string, string, string, string][]; liked: number; likedIds: string[]; follows: string[]; top: string[]; replied: number; interests: string[]; mute: string[]; protected?: boolean };
type MyFeedData = { junkShare: number; before: { date: string; was: number; now: number; rows: [string, number, number][] } | null; protect: string[]; v: number; read: string; src: string; n: number; topics: FeedGroup[]; junk: FeedGroup[]; interests: [string, boolean][]; muted: string[]; note: string; labeled: boolean };
const LOADED_MYFEED: MyFeedData | null = null;
const GOAL_DISCLAIMER = "Your choice. It changes what's on your profile; deleting old or low-like posts isn't shown to lift reach.";
const GOAL_KEEP_FIELDS: Array<keyof Rules> = ["keepWords", "protectDays", "protectDate", "keepProfilePin", "keepThreads", "keepMedia", "skipMentions"];
const GOAL_CAUSE: Record<string, string> = { goal: "Your goal", limits: "Possible limits", self: "Competing with itself", form: "From this form" };
const GOAL_OLDER: Array<[number, string]> = [[0, "Any age"], [90, "Older than 3 months"], [180, "Older than 6 months"], [365, "Older than 1 year"], [730, "Older than 2 years"], [1095, "Older than 3 years"], [1825, "Older than 5 years"]];
const GOAL_LIKES: Array<[number, string]> = [[-1, "Any likes"], [0, "0 likes"], [1, "1 or fewer likes"], [2, "2 or fewer likes"], [5, "5 or fewer likes"], [10, "10 or fewer likes"], [25, "25 or fewer likes"]];
type GoalForm = { toward: string; away: string; older: number; likes: number; types: string[] };

function goalWords(s: string): string[] {
  const out: string[] = [];
  s.split(/[,;\n]+/).forEach((x) => {
    const w = x.replace(/[^\p{L}\p{N}_#@$'\- ]/gu, " ").replace(/\s+/g, " ").replace(/^[ \-']+|[ \-']+$/g, "").toLowerCase().slice(0, 40).trim();
    if (w && /[\p{L}\p{N}_]/u.test(w) && !out.includes(w)) out.push(w);
  });
  return out.slice(0, 12);
}

function spanWords(d: number): string {
  if (d % 365 === 0) return pl(d / 365, "year", "years");
  if (d % 30 === 0) return pl(d / 30, "month", "months");
  return pl(d, "day", "days");
}

function goalTypePatch(types: string[]): Partial<Rules> {
  return { posts: types.includes("posts"), replies: types.includes("replies"), reposts: types.includes("reposts"), quotes: types.includes("quotes") };
}

// Same items as the bot's goal_items, for the form on this Page (ids f1k / f1w / f1o; counts come after Done picking).
function formItems(f: GoalForm): GoalItem[] {
  const out: GoalItem[] = [];
  const toward = goalWords(f.toward);
  const away = goalWords(f.away).filter((w) => !toward.includes(w));
  const od = f.older > 0 ? f.older : 0;
  if (toward.length) out.push({ id: "f1k", goal: "f1", cause: "form", kind: "keep", title: "Keep posts about " + toward.slice(0, 4).join(", "), why: "Posts with these words stay out of every cleanup.", patch: { keepWords: toward }, pins: [], n: -1 });
  if (away.length) out.push({ id: "f1w", goal: "f1", cause: "form", kind: "delete", title: "Delete posts with " + away.slice(0, 4).join(", ") + (od ? " older than " + spanWords(od) : ""), why: GOAL_DISCLAIMER, patch: { timeMode: od ? "older" : "all", olderDays: od || 365, deleteWords: away, ...goalTypePatch(f.types.length ? f.types : ["posts", "replies", "quotes"]) }, pins: [], n: -1 });
  if (od || f.likes >= 0) {
    const ty = f.types.length ? f.types : ["posts", "replies"];
    const p: Partial<Rules> = { timeMode: od ? "older" : "all", olderDays: od || 365, ...goalTypePatch(ty) };
    if (f.likes >= 0) { p.postsLikesMax = ty.includes("posts") || ty.includes("quotes") ? f.likes : -1; p.repliesLikesMax = ty.includes("replies") ? f.likes : -1; }
    out.push({ id: "f1o", goal: "f1", cause: "form", kind: "delete", title: "Delete " + ty.join(" and ") + (od ? " older than " + spanWords(od) : "") + (f.likes >= 0 ? " with " + f.likes + " or fewer likes" : ""), why: GOAL_DISCLAIMER, patch: p, pins: [], n: -1 });
  }
  return out;
}

function goalPhrase(f: GoalForm): string {
  const parts: string[] = [];
  const t = goalWords(f.toward);
  const a = goalWords(f.away).filter((w) => !t.includes(w));
  if (t.length) parts.push("toward " + t.join(", "));
  if (a.length) parts.push("away from " + a.join(", "));
  if (f.older > 0) parts.push("older than " + spanWords(f.older));
  if (f.likes >= 0) parts.push(f.likes + " or fewer likes");
  if (f.types.length) parts.push(f.types.join(", "));
  return parts.length ? "Set my goal: " + parts.join("; ") : "";
}

// Same as the bot's goal_apply: a delete item replaces the cleanup scope (keep settings stay); keep items add keep words.
function goalApply(cur: Rules, items: GoalItem[], d: string, k: string[], pins: string[]): { rules: Rules; pins: string[] } {
  const by = new Map<string, GoalItem>(items.map((i) => [i.id, i] as [string, GoalItem]));
  let out: Rules = { ...cur };
  const di = d ? by.get(d) : undefined;
  if (di && di.kind === "delete") {
    const keep: Record<string, unknown> = {};
    GOAL_KEEP_FIELDS.forEach((f) => { keep[f] = cur[f]; });
    out = { ...BASE, ...(keep as Partial<Rules>), ...di.patch };
  }
  const kw = [...out.keepWords];
  const pn = [...pins];
  k.forEach((id) => { const it = by.get(id); if (it && it.kind === "keep") (it.patch.keepWords || []).forEach((w) => { if (!kw.includes(w)) kw.push(w); }); });
  [d, ...k].forEach((id) => { const it = by.get(id); if (it) it.pins.forEach((x) => { if (!pn.includes(x)) pn.push(x); }); });
  return { rules: { ...out, keepWords: kw }, pins: pn };
}

function goalFollowed(it: GoalItem, r: Rules, pins: string[]): boolean {
  if (it.kind === "keep") return (it.patch.keepWords || []).every((w) => r.keepWords.includes(w));
  if (it.kind !== "delete") return false;
  return (Object.keys(it.patch) as Array<keyof Rules>).every((key) => JSON.stringify(r[key]) === JSON.stringify(it.patch[key])) && it.pins.every((x) => pins.includes(x));
}

function goalStart(): { rules: Rules; pins: string[]; ids: string[] } {
  const g = LOADED_GOAL;
  if (LOADED_RULES !== null || LOADED_QA !== "" || !g || (!g.auto.d && !g.auto.k.length)) return { rules: LOADED_RULES || BASE, pins: LOADED_KEPT, ids: [] };
  const a = goalApply(BASE, g.items, g.auto.d, g.auto.k, LOADED_KEPT);
  return { ...a, ids: [g.auto.d, ...g.auto.k].filter(Boolean) };
}

function GoalChip(props: { cause: string }) {
  const theme = useXpcTheme();
  return <span style={{ fontSize: 11.5, fontWeight: 650, borderRadius: 999, padding: "1px 8px", border: "1px solid " + theme.border.default, color: theme.text.secondary, whiteSpace: "nowrap" }}>{GOAL_CAUSE[props.cause] || props.cause}</span>;
}

function CopyBox(props: { id: string; text: string; label: string }) {
  const theme = useXpcTheme();
  const [st, setSt] = useState<"" | "ok" | "manual">("");
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
      <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
        <Button label={st === "ok" ? "Copied" : props.label} variant="quiet" disabled={!props.text} onClick={() => copyText(props.text, (ok: boolean) => { setSt(ok ? "ok" : "manual"); if (!ok) selectText(props.id); })} />
        {st === "manual" && <span style={{ fontSize: 12.5, color: theme.text.secondary }}>Copy didn't work here: the text below is selected, copy it by hand.</span>}
      </div>
      {props.text !== "" && <div id={props.id} style={{ fontFamily: "ui-monospace, Menlo, monospace", fontSize: 12, lineHeight: 1.4, padding: "8px 10px", borderRadius: 8, background: theme.fill.secondary, color: theme.text.primary, overflowWrap: "anywhere", userSelect: "all" }}>{props.text}</div>}
    </div>
  );
}
// 1.2.51 guard: payout readiness, before/after reach, copycats (clones and content thieves), reply-spam preview. All read-only
// here: actions (reply cleanup, follower removal) still go through their own preview and one Approve in chat.
type GuardSeg = [string, number];
type GuardThief = { h: string; pct: number; lvl: string; first: string; u: string; mu: string; mt: string; tt: string; hm: GuardSeg[]; ht: GuardSeg[]; c: number; lk?: number; w: string; lang: string; img: number | null; ih?: string; ev: string };
type GuardForm = { h: string; n: number; f: [string, string][] };
type GuardData = {
  v: string;
  payout?: { line: string; plan: string; asOf: string; rows: [string, string, number | null, number | null][]; counts: [string, number][]; causes: [string, string, string, string, string, string][]; more: number; checks: [string, string][]; checked: number };
  reach?: { ready: boolean; wait: string; run: { start: string; end: string; n: number } | null; before: [string, string] | null; after: [string, string] | null; rows: [string, string, string, string, string, number, number][]; also: [string, string][]; window: number };
  clones?: { checked: number; asOf: string; rows: [string, string, string, string, string][]; forms?: GuardForm[] };
  thieves?: { checked: number; posts: number; asOf: string; excluded: number; thieves: number; accounts: number; repeat: [string, number, number][]; rows: GuardThief[]; forms?: GuardForm[] };
  shield?: { checked: number; hide: number; mute: number; block: number; asOf: string; rows: [string, number, string, string, string, string][] };
  links?: { copyright: GuardLink; impersonation: GuardLink; lastVerified: string; verifiedHow?: string };
};
type GuardLink = { url: string; status: string; line: string };
const LOADED_GUARD: GuardData | null = null;
const G_LIKELY = "Likely cause, not a verdict";
const G_COVERAGE = "Covers only public posts X search can see. Protected accounts, deleted posts and posts X search leaves out aren't covered, and X search can't search by image.";
const G_SUBMIT = "You press Submit yourself. X's copyright form is a sworn legal statement (you sign it with your name, and X shares your complaint, including your contact details, with the account you report). The bot fills nothing in for you and never submits it.";
const G_IMP_NOTE = "X asks you to verify with a government ID through Persona (Government ID Verification) and to confirm your email with a code. You do those yourself, check the form, and press Submit. The bot never does the ID check, never fills your details and never submits.";
const G_FORMS = { orc: "https://help.x.com/en/using-x/original-content-rewards", standards: "https://help.x.com/en/rules-and-policies/content-monetization-standards" };

function GChip(props: { text: string; tone?: "ok" | "warn" | "muted" | "accent" }) {
  const theme = useXpcTheme();
  const c = props.tone === "ok" ? [theme.text.success, theme.fill.successSubtle] : props.tone === "warn" ? [theme.text.warning, theme.fill.warningSubtle] : props.tone === "accent" ? [theme.text.primary, theme.fill.accentSubtle] : [theme.text.tertiary, theme.fill.secondary];
  return <span className="xpc-hchip" style={{ color: c[0], background: c[1] }}>{props.text}</span>;
}

function GBar(props: { v: number | null; label: string }) {
  const theme = useXpcTheme();
  const v = props.v === null ? 0 : Math.max(0, Math.min(1, props.v));
  return (
    <div role="progressbar" aria-label={props.label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={props.v === null ? undefined : Math.round(v * 100)} style={{ height: 8, borderRadius: 4, background: theme.fill.secondary, overflow: "hidden" }}>
      <div style={{ width: (v * 100).toFixed(1) + "%", height: "100%", background: v >= 1 ? theme.text.success : theme.text.accent }} />
    </div>
  );
}

function GMarked(props: { segs: GuardSeg[] }) {
  const theme = useXpcTheme();
  return <>{props.segs.map((s, i) => s[1] ? <mark key={i} style={{ background: theme.fill.warningSubtle, color: theme.text.primary, borderRadius: 3, padding: "0 1px" }}>{s[0]}</mark> : <span key={i}>{s[0]}</span>)}</>;
}

// One phrase in chat runs the whole check (phrases, X searches, scoring, this card). A Page can't send chat messages itself,
// so the button copies that one line; the owner pastes it and types nothing else.
function GCheckCopies(props: { handle: string }) {
  const theme = useXpcTheme();
  const line = "Check for copies @" + (props.handle.replace(/^@/, "") || "me");
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
      <CopyBox id="g-check-line" text={line} label="Check for copies" />
      <div style={{ fontSize: 12.5, color: theme.text.tertiary, lineHeight: 1.45 }}>{"Paste it into this chat. The bot does the rest for this account, using about 20 X reads."}</div>
    </div>
  );
}

function GuardCopycats(props: { handle: string; narrow: boolean }) {
  const theme = useXpcTheme();
  const s = anStyles(theme);
  const g = LOADED_GUARD;
  const [open, setOpen] = useState<string>("");
  const [form, setForm] = useState<string>("");
  const [cform, setCform] = useState<string>("");
  const [showOther, setShowOther] = useState<boolean>(false);
  const cl = g && g.clones ? g.clones : null;
  const th = g && g.thieves ? g.thieves : null;
  const counted = th ? th.rows.filter((r) => r.c === 1) : [];
  const look = th ? th.rows.filter((r) => r.c !== 1 && r.lk === 1) : [];
  const other = th ? th.rows.filter((r) => r.c !== 1 && r.lk !== 1) : [];
  const rep = th ? th.repeat.map((x) => x[0]) : [];
  const order = [...counted].sort((a, b) => (rep.indexOf(b.h) >= 0 ? 1 : 0) - (rep.indexOf(a.h) >= 0 ? 1 : 0) || b.pct - a.pct);
  const card = (r: GuardThief, k: string) => {
    const first = r.first === "you" ? "Yours came first" : r.first === "them" ? "Theirs is older" : "Date unknown";
    const f = th && th.forms ? th.forms.find((x) => x.h === r.h) : undefined;
    return (
      <div key={k} className="g-copy" style={{ borderTop: "1px solid " + theme.border.default, paddingTop: 10, display: "flex", flexDirection: "column", gap: 8 }}>
        <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
          <TextLink href={r.u}>{"@" + (r.h || "unknown") + " ↗"}</TextLink>
          <GChip text={String(r.pct) + "% match"} tone={r.c === 1 ? "warn" : "muted"} />
          <GChip text={r.lvl} tone="muted" />
          {r.lang !== "" && <GChip text={"translated (" + r.lang + ")"} tone="muted" />}
          {r.ih && <GChip text={r.ih} tone="warn" />}
          <GChip text={first} tone={r.first === "you" ? "ok" : "muted"} />
          {rep.indexOf(r.h) >= 0 && <GChip text="Copied you more than once" tone="warn" />}
        </div>
        <div style={{ display: "grid", gridTemplateColumns: props.narrow ? "minmax(0,1fr)" : "minmax(0,1fr) minmax(0,1fr)", gap: 10 }}>
          <div style={{ ...s.box, padding: 10, gap: 4 }}>
            <div style={s.small}>{"Yours · " + r.mt}{" · "}<TextLink href={r.mu}>open ↗</TextLink></div>
            <div style={{ fontSize: 14, lineHeight: 1.5, color: theme.text.primary, overflowWrap: "anywhere" }}><GMarked segs={r.hm} /></div>
          </div>
          <div style={{ ...s.box, padding: 10, gap: 4 }}>
            <div style={s.small}>{"Theirs · " + r.tt}{" · "}<TextLink href={r.u}>open ↗</TextLink></div>
            <div style={{ fontSize: 14, lineHeight: 1.5, color: theme.text.primary, overflowWrap: "anywhere" }}><GMarked segs={r.ht} /></div>
          </div>
        </div>
        {r.c !== 1 && r.w !== "" && <div style={s.small}>{"Not counted: " + r.w + "."}</div>}
        {r.c === 1 && (
          <div style={{ display: "flex", gap: 14, flexWrap: "wrap", alignItems: "center" }}>
            <Button label={open === k ? "Hide evidence" : "Evidence"} variant="quiet" onClick={() => setOpen(open === k ? "" : k)} />
            {f && <Button label={form === f.h ? "Hide report prep" : "Prepare report"} variant="quiet" onClick={() => setForm(form === f.h ? "" : f.h)} />}
          </div>
        )}
        {open === k && <CopyBox id={"g-ev-" + k} text={r.ev} label="Copy evidence" />}
      </div>
    );
  };
  const fm = th && th.forms ? th.forms.find((x) => x.h === form) : undefined;
  const links = g && g.links ? g.links : null;
  const cpL: GuardLink = links ? links.copyright : { url: "", status: "unchecked", line: "Form link not checked yet" };
  const impL: GuardLink = links ? links.impersonation : { url: "", status: "unchecked", line: "Form link not checked yet" };
  return (
    <div id="guard-copycats" data-xsec="Copycats" style={s.box}>
      <div style={s.h}>Copycats</div>
      <div style={s.body}>Accounts posing as you, and posts copying yours without credit. Review only: nothing is reported, blocked or muted for you.</div>
      <GCheckCopies handle={props.handle} />
      <div style={s.small}>{G_COVERAGE}</div>
      <div style={{ fontSize: 14, fontWeight: 650, color: theme.text.primary, marginTop: 6 }}>Clone accounts</div>
      {cl ? (cl.rows.length ? cl.rows.map((r) => (
        <div key={r[0]} style={{ display: "flex", flexDirection: "column", gap: 2 }}>
          <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}><TextLink href={r[4]}>{"@" + r[0] + " ↗"}</TextLink><span style={s.body}>{r[1]}</span><GChip text={r[2]} tone={r[2] === "Strong" ? "warn" : "muted"} /></div>
          <div style={s.small}>{r[3]}</div>
        </div>
      )) : <div style={s.body}>{"No lookalike accounts in " + String(cl.checked) + " checked" + (cl.asOf ? " (" + cl.asOf + ")" : "") + "."}</div>) : <div style={s.body}>Not checked yet.</div>}
      {cl && cl.rows.length > 0 && <div style={s.small}>Same name alone isn't enough to list someone. If one is really posing as you, report it with {impL.url ? <TextLink href={impL.url}>X's impersonation form ↗</TextLink> : "X's impersonation form (the bot checks the link first and sends it in chat)"}. {impL.line}</div>}
      {cl && cl.rows.length > 0 && cl.forms && cl.forms.length > 0 && (
        <div id="g-clone-report" style={{ display: "flex", flexDirection: "column", gap: 6 }}>
          <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
            {cl.forms.map((f) => <Button key={f.h} label={(cform === f.h ? "Hide report prep: @" : "Prepare report: @") + f.h} variant="quiet" onClick={() => setCform(cform === f.h ? "" : f.h)} />)}
          </div>
          {(() => { const cf = cl.forms!.find((x) => x.h === cform); return cf ? (
            <div id="g-clone-answers" style={{ ...s.box, gap: 6 }}>
              <div style={s.h}>{"Report prep: @" + cf.h}</div>
              <div style={{ fontSize: 13.5, fontWeight: 650, color: theme.text.warning, lineHeight: 1.45 }}>{G_IMP_NOTE}</div>
              {cf.f.map((x) => <div key={x[0]} style={{ display: "flex", flexDirection: "column", gap: 2 }}><div style={s.small}>{x[0]}</div><div style={{ fontSize: 13.5, color: theme.text.primary, whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>{x[1]}</div></div>)}
              <CopyBox id="g-clone-text" text={cf.f.map((x) => x[0] + ":\n" + x[1]).join("\n\n")} label="Copy all answers" />
              {impL.url && <TextLink href={impL.url}>{"Open X's impersonation form ↗"}</TextLink>}
            </div>
          ) : null; })()}
        </div>
      )}
      <div style={{ fontSize: 14, fontWeight: 650, color: theme.text.primary, marginTop: 6 }}>Content thieves</div>
      {th ? (
        <>
          <div style={s.body}>{th.thieves > 0 ? String(th.thieves) + " uncredited cop" + (th.thieves === 1 ? "y" : "ies") + " of " + String(th.posts) + " checked post" + (th.posts === 1 ? "" : "s") + ", from " + String(th.accounts) + " account" + (th.accounts === 1 ? "" : "s") + "." : "No uncredited copies in " + String(th.checked) + " search results for " + String(th.posts) + " post" + (th.posts === 1 ? "" : "s") + "."}{th.asOf ? " Checked " + th.asOf + "." : ""}</div>
          {th.repeat.length > 0 && <div style={s.body}><strong>Copied you more than once: </strong>{th.repeat.map((x) => "@" + x[0] + " (" + String(x[1]) + ")").join(", ")}</div>}
          {order.map((r, i) => card(r, "c" + i))}
          {fm && (
            <div id="g-report" style={{ ...s.box, gap: 6 }}>
              <div style={s.h}>{"Report prep: @" + fm.h + " (" + String(fm.n) + " cop" + (fm.n === 1 ? "y" : "ies") + ")"}</div>
              <div style={{ fontSize: 13.5, fontWeight: 650, color: theme.text.warning, lineHeight: 1.45 }}>{G_SUBMIT}</div>
              {fm.f.map((x) => <div key={x[0]} style={{ display: "flex", flexDirection: "column", gap: 2 }}><div style={s.small}>{x[0]}</div><div style={{ fontSize: 13.5, color: theme.text.primary, whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>{x[1]}</div></div>)}
              <CopyBox id="g-report-text" text={fm.f.map((x) => x[0] + ":\n" + x[1]).join("\n\n")} label="Copy all answers" />
              {cpL.url ? <TextLink href={cpL.url}>{"Open X's copyright form ↗"}</TextLink> : <span style={s.small}>The form link isn't confirmed yet. Say <strong>Prepare report</strong> in chat and the bot checks it first.</span>}
              <div style={s.small}>{cpL.line}</div>
            </div>
          )}
          {look.length > 0 && (
            <div id="g-look" style={{ display: "flex", flexDirection: "column", gap: 6, marginTop: 6 }}>
              <div style={{ fontSize: 14, fontWeight: 650, color: theme.text.primary }}>{"Worth a look (" + String(look.length) + ")"}</div>
              <div style={s.small}>Not counted as copies: these repeat your whole post word for word with their own words added, on a line many accounts use, so it may be a saying or meme. Shown so nothing is hidden.</div>
              {look.map((r, i) => card(r, "l" + i))}
            </div>
          )}
          {other.length > 0 && <Button label={showOther ? "Hide not counted" : "Show " + String(other.length) + " not counted"} variant="quiet" onClick={() => setShowOther(!showOther)} />}
          {showOther && other.map((r, i) => card(r, "o" + i))}
        </>
      ) : <div style={s.body}>Not checked yet.</div>}
      <div style={s.small}>Options, off unless you ask: say <strong>also check photos</strong> (compares photos on copies the search found, including mirrored, cropped or filtered ones) or <strong>also check translations</strong> (the bot shows the extra X reads first).</div>
    </div>
  );
}

function GuardShield() {
  const theme = useXpcTheme();
  const s = anStyles(theme);
  const sh = LOADED_GUARD && LOADED_GUARD.shield ? LOADED_GUARD.shield : null;
  return (
    <div id="guard-shield" data-xsec="Reply spam" style={s.box}>
      <div style={s.h}>Reply spam</div>
      {sh ? (
        <>
          <div style={s.body}>{String(sh.hide + sh.mute + sh.block) + " of " + String(sh.checked) + " replies look like spam: hide " + String(sh.hide) + ", mute " + String(sh.mute) + ", block " + String(sh.block) + "."}{sh.asOf ? " Checked " + sh.asOf + "." : ""}</div>
          {sh.rows.map((r) => <div key={r[4]} style={s.small}><TextLink href={r[4]}>{"@" + r[0] + " ↗"}</TextLink>{" · " + r[3] + " · " + r[2]}</div>)}
          <div style={s.small}>Nothing happens on its own. To act on this list, say <strong>Approve reply cleanup</strong> in chat. Accounts you follow and your own replies are always kept.</div>
        </>
      ) : <div style={s.body}>Not checked yet. Say <strong>Check my replies for spam</strong> in chat. It only shows a preview.</div>}
    </div>
  );
}

function GuardPayout() {
  const theme = useXpcTheme();
  const s = anStyles(theme);
  const p = LOADED_GUARD && LOADED_GUARD.payout ? LOADED_GUARD.payout : null;
  if (!p) return <AnEmpty title="Payout readiness" text="Shows your progress toward X's creator payout requirements and older posts that might hold you back. Say Check my payout readiness in chat. Read-only." how="" />;
  return (
    <div id="g-payout" data-xsec="Payout" style={{ display: "flex", flexDirection: "column", gap: 12 }}>
      <div style={s.box}>
        <div style={s.h}>{p.line}</div>
        {p.rows.map((r) => (
          <div key={r[0]} style={{ display: "flex", flexDirection: "column", gap: 4 }}>
            <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}><strong style={{ fontSize: 14, color: theme.text.primary }}>{r[0]}</strong>{r[2] === 1 ? <GChip text="Met" tone="ok" /> : r[2] === 0 ? <GChip text="Not yet" tone="warn" /> : <GChip text="Not shown to the bot" tone="muted" />}</div>
            <GBar v={r[3]} label={r[0]} />
            <div style={s.small}>{r[1]}</div>
          </div>
        ))}
        <div style={s.small}>X decides who qualifies, in Creator Studio, Original Content Rewards. <TextLink href={G_FORMS.orc}>X's requirements ↗</TextLink>{p.asOf ? " · As of " + p.asOf : ""}</div>
      </div>
      <div style={s.box}>
        <div style={s.h}>Older posts that might hold you back</div>
        <div style={s.small}>{"Each is a " + G_LIKELY.toLowerCase() + ". " + String(p.checked) + " posts checked."}</div>
        {p.counts.length > 0 && <div style={s.body}>{p.counts.map((c) => c[0] + " " + String(c[1])).join(" · ")}</div>}
        {p.causes.map((c) => (
          <div key={c[0] + c[2]} style={{ borderTop: "1px solid " + theme.border.default, paddingTop: 8, display: "flex", flexDirection: "column", gap: 3 }}>
            <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}><GChip text={c[2]} tone="warn" /><GChip text={G_LIKELY} tone="muted" /><span style={s.small}>{c[1]}</span></div>
            <div style={{ fontSize: 13.5, color: theme.text.primary, overflowWrap: "anywhere" }}>{c[4]}</div>
            <div style={s.small}>{c[3]}{" "}<TextLink href={c[5]}>Why ↗</TextLink>{" · "}<TextLink href={"https://x.com/i/web/status/" + c[0]}>Open post ↗</TextLink></div>
          </div>
        ))}
        {p.more > 0 && <div style={s.small}>{"And " + String(p.more) + " more in your notes file."}</div>}
        {p.checks.map((c) => <div key={c[0]} style={s.small}><strong>{c[0] + ": "}</strong>{c[1]}</div>)}
        <div style={s.small}>To clean any of these up, pick them in Pick as usual. Nothing is deleted from here. <TextLink href={G_FORMS.standards}>X's monetization standards ↗</TextLink></div>
      </div>
    </div>
  );
}

function GuardReach() {
  const theme = useXpcTheme();
  const s = anStyles(theme);
  const r = LOADED_GUARD && LOADED_GUARD.reach ? LOADED_GUARD.reach : null;
  return (
    <div id="g-reach" data-xsec="Before and after" style={s.box}>
      <div style={s.h}>Before and after: your own result</div>
      {r && r.ready && r.before && r.after ? (
        <>
          <div style={s.small}>{"Your " + String(r.window) + " days before your cleanup (" + r.before[0] + " to " + r.before[1] + ") against the " + String(r.window) + " days after (" + r.after[0] + " to " + r.after[1] + ")."}</div>
          <table style={{ borderCollapse: "collapse", fontSize: 13.5, color: theme.text.primary }}>
            <thead><tr>{["", "Before", "After", "Change", ""].map((h, i) => <th key={i} style={{ textAlign: i ? "right" : "left", padding: "4px 8px", color: theme.text.tertiary, fontWeight: 600 }}>{h}</th>)}</tr></thead>
            <tbody>{r.rows.map((x) => <tr key={x[0]}><td style={{ padding: "4px 8px" }}>{x[0]}</td><td style={{ padding: "4px 8px", textAlign: "right" }}>{x[1]}</td><td style={{ padding: "4px 8px", textAlign: "right" }}>{x[2]}</td><td style={{ padding: "4px 8px", textAlign: "right" }}>{x[3]}</td><td style={{ padding: "4px 8px", textAlign: "right" }}>{x[4]}</td></tr>)}</tbody>
          </table>
          {r.also.length > 0 && <div style={s.small}>{"Also in this window: X changed " + r.also.map((x) => x[1] + " (" + x[0] + ")").join(", ") + ", so the cleanup isn't the only cause."}</div>}
        </>
      ) : <div style={s.body}>{r && r.wait ? r.wait : "Shows after a cleanup, once there's a week of numbers on each side."}</div>}
      <div style={s.small}>Your own result from your own numbers. Not a promise: other accounts get different results, and what you post matters more.</div>
    </div>
  );
}

function AnGoals(props: { onUse: (items: GoalItem[], d: string, k: string[]) => void; codeFor: (items: GoalItem[], d: string, k: string[]) => string }) {
  const theme = useXpcTheme();
  const s = anStyles(theme);
  const g = LOADED_GOAL;
  const [form, setFormS] = useState<GoalForm>(((): GoalForm => { try { const m = memoGet("xpc-goal-form-" + PAGE_ID + "-" + (handleOf(SIGNED_IN_HANDLE) || "owner")); if (m) return { toward: "", away: "", older: 0, likes: -1, types: [], ...(JSON.parse(m) as Partial<GoalForm>) }; } catch (e) { /* fresh form */ } return { toward: "", away: "", older: 0, likes: -1, types: [] }; })());
  const setForm = (f: GoalForm) => { memoSet("xpc-goal-form-" + PAGE_ID + "-" + (handleOf(SIGNED_IN_HANDLE) || "owner"), JSON.stringify(f)); setFormS(f); };
  const items: GoalItem[] = [...(g ? g.items : []), ...formItems(form)];
  const [d, setD] = useState<string>(g ? g.auto.d : "");
  const [k, setK] = useState<string[]>(g ? g.auto.k : []);
  const dOk = items.some((i) => i.id === d && i.kind === "delete") ? d : "";
  const kOk = k.filter((id) => items.some((i) => i.id === id && i.kind === "keep"));
  const chosen = items.filter((i) => i.id === dOk || kOk.includes(i.id));
  const code = chosen.length ? props.codeFor(items, dOk, kOk) : "";
  const say = chosen.length ? "Use my goal in Pick and Review: " + chosen.map((i) => i.title).join("; ") + ". " + code : "";
  const phrase = goalPhrase(form);
  const inp: CSSProperties = { boxSizing: "border-box", width: "100%", padding: "8px 10px", borderRadius: 10, background: theme.bg.base, border: "1px solid " + theme.border.default, color: theme.text.primary, fontSize: 14, fontFamily: theme.font.family };
  const lab: CSSProperties = { display: "flex", flexDirection: "column", gap: 4, fontSize: 13, fontWeight: 600, color: theme.text.primary };
  const typeBtn = (t: string) => {
    const on = form.types.includes(t);
    return <button key={t} type="button" aria-pressed={on} onClick={() => setForm({ ...form, types: on ? form.types.filter((x) => x !== t) : [...form.types, t] })} style={{ borderRadius: 999, padding: "4px 10px", fontSize: 12.5, cursor: "pointer", fontFamily: theme.font.family, border: "1px solid " + (on ? theme.border.focus : theme.border.default), background: on ? theme.fill.primary : "transparent", color: on ? theme.text.onPrimary : theme.text.secondary }}>{t}</button>;
  };
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
      <div style={s.box}>
        <div style={s.h}>Your goals</div>
        {g && g.goals.length ? g.goals.map((x) => <div key={x.id} style={s.body}>{x.text}</div>) : <div style={s.body}>No goal saved yet. Fill in the form below and use it right away, or copy it to chat so the bot saves it.</div>}
        <div style={s.small}>A goal is where you want your account to go. It pre-fills Pick and shows in Review; you still see the preview and tap Approve.</div>
      </div>
      <div style={s.box}>
        <div style={s.h}>Set a goal</div>
        <label style={lab}>Move toward (kept)<input type="text" value={form.toward} placeholder="for example: ai, startups" onChange={(e: { target: { value: string } }) => setForm({ ...form, toward: e.target.value.slice(0, 400) })} style={inp} /></label>
        <label style={lab}>Move away from (picked to delete)<input type="text" value={form.away} placeholder="for example: crypto, politics" onChange={(e: { target: { value: string } }) => setForm({ ...form, away: e.target.value.slice(0, 400) })} style={inp} /></label>
        <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
          <label style={{ ...lab, flex: "1 1 160px" }}>Age<select value={String(form.older)} onChange={(e: { target: { value: string } }) => setForm({ ...form, older: Number(e.target.value) || 0 })} style={inp}>{GOAL_OLDER.map(([v, t]) => <option key={v} value={String(v)}>{t}</option>)}</select></label>
          <label style={{ ...lab, flex: "1 1 160px" }}>Likes<select value={String(form.likes)} onChange={(e: { target: { value: string } }) => { const v = Number(e.target.value); setForm({ ...form, likes: Number.isFinite(v) ? v : -1 }); }} style={inp}>{GOAL_LIKES.map(([v, t]) => <option key={v} value={String(v)}>{t}</option>)}</select></label>
        </div>
        <div role="group" aria-label="Kinds" style={{ display: "flex", gap: 6, flexWrap: "wrap", alignItems: "center" }}><span style={s.small}>Kinds:</span>{["posts", "replies", "reposts", "quotes"].map(typeBtn)}</div>
        <CopyBox id="goal-phrase" text={phrase} label="Copy goal to chat" />
        <div style={s.small}>{GOAL_DISCLAIMER}</div>
      </div>
      <div style={s.box} id="suggest-rules">
        <div style={s.h}>Suggest rules</div>
        {items.length === 0 && <div style={s.body}>{g && g.none ? g.none : "Nothing to suggest yet. Suggestions come from possible limits, posts that compete with each other, or your goal; say Read my X analytics, or set a goal above."}</div>}
        {items.filter((i) => i.kind === "delete").length > 0 && <div style={s.small}>Pick one cleanup (rules all apply together, so run one, then the next):</div>}
        {items.map((i) => {
          const on = i.kind === "delete" ? dOk === i.id : kOk.includes(i.id);
          const ctl = i.kind === "delete"
            ? <input type="radio" name="goal-delete" checked={on} aria-label={i.title} onChange={() => setD(i.id)} onClick={() => { if (on) setD(""); }} style={{ marginTop: 3 }} />
            : i.kind === "keep" ? <input type="checkbox" checked={on} aria-label={i.title} onChange={() => setK(on ? k.filter((x) => x !== i.id) : [...k, i.id])} style={{ marginTop: 3 }} /> : <span aria-hidden="true" style={{ width: 13 }} />;
          return (
            <label key={i.id} style={{ display: "flex", gap: 8, alignItems: "flex-start", borderTop: "1px solid " + theme.border.default, padding: "7px 0", cursor: i.kind === "info" ? "default" : "pointer" }}>
              {ctl}
              <span style={{ display: "flex", flexDirection: "column", gap: 2, minWidth: 0 }}>
                <span style={{ display: "flex", gap: 6, alignItems: "center", flexWrap: "wrap", fontSize: 13.5, color: theme.text.primary }}><span>{i.title}</span><GoalChip cause={i.cause} />{i.kind !== "info" && <span style={s.small}>{i.n >= 0 ? pl(i.n, "post", "posts") : "count after Done picking"}</span>}</span>
                <span style={s.small}>{i.why}</span>
              </span>
            </label>
          );
        })}
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: 4 }}>
          <Button label="Use in Pick" variant="primary" disabled={!chosen.length} onClick={() => props.onUse(items, dOk, kOk)} />
        </div>
        <CopyBox id="goal-copy" text={say} label="Copy to chat" />
        <div style={s.small}>Suggestions only pre-fill Pick. Nothing is deleted until you see the preview in Review and tap Approve.</div>
      </div>
    </div>
  );
}

function GoalPickBanner(props: { items: GoalItem[]; ids: string[]; rules: Rules; pins: string[]; onUndo: () => void; toGoals: () => void }) {
  const theme = useXpcTheme();
  const used = props.items.filter((i) => props.ids.includes(i.id));
  if (!used.length) return null;
  const live = used.filter((i) => goalFollowed(i, props.rules, props.pins));
  return (
    <div id="goal-banner" style={{ border: "1px solid " + theme.border.default, borderRadius: 14, padding: 14, display: "flex", flexDirection: "column", gap: 6 }}>
      <div style={{ fontSize: 14, fontWeight: 650, color: theme.text.primary }}>{live.length ? "Pre-filled from your goal" : "You changed the goal picks"}</div>
      <div style={{ fontSize: 13.5, color: theme.text.secondary, lineHeight: 1.45 }}>{(live.length ? live : used).map((i) => i.title).join(" · ")}{live.length ? ". Change anything below; Review shows what the goal changes." : ". Review shows which goal items are still in your picks."}</div>
      <div style={{ display: "flex", gap: 14, flexWrap: "wrap" }}>
        <button type="button" onClick={props.onUndo} style={{ background: "transparent", border: 0, padding: 0, cursor: "pointer", color: theme.text.accent, fontSize: 13.5, fontFamily: theme.font.family }}>Undo goal picks</button>
        <button type="button" onClick={props.toGoals} style={{ background: "transparent", border: 0, padding: 0, cursor: "pointer", color: theme.text.accent, fontSize: 13.5, fontFamily: theme.font.family }}>Goals →</button>
      </div>
    </div>
  );
}

function GoalReviewCard(props: { items: GoalItem[]; ids: string[]; rules: Rules; pins: string[]; toGoals: () => void }) {
  const theme = useXpcTheme();
  const show = props.items.filter((i) => i.kind !== "info" && (props.ids.includes(i.id) || i.cause === "goal"));
  if (!show.length) return null;
  return (
    <div id="rev-goal">
      <div style={{ fontSize: 15, fontWeight: 650, color: theme.text.primary, marginBottom: 4 }}>Your goal</div>
      {show.map((i) => {
        const on = goalFollowed(i, props.rules, props.pins);
        return <div key={i.id} style={{ fontSize: 13.5, lineHeight: 1.5, color: on ? theme.text.primary : theme.text.secondary }}>{(on ? "✓ In these picks: " : "○ Not in these picks: ") + i.title + (i.kind === "delete" && on && i.n >= 0 ? " (about " + i.n.toLocaleString("en-US") + " posts before your other keep rules)" : "")}</div>;
      })}
      <div style={{ fontSize: 13, color: theme.text.secondary, lineHeight: 1.45, marginTop: 4 }}>{"Done picking sends these goal items with your picks, so the bot's preview names them. " + GOAL_DISCLAIMER}</div>
      <button type="button" onClick={props.toGoals} style={{ background: "transparent", border: 0, padding: 0, marginTop: 4, cursor: "pointer", color: theme.text.accent, fontSize: 13.5, fontFamily: theme.font.family }}>Change the goal →</button>
    </div>
  );
}

// 1.2.49 My feed: what the For You sample is made of, by share. Read-only; every cleanup action is opt-in with its own Approve.
type FeedChoice = "more" | "keep" | "less";
const FEED_ACT: Array<[string, string]> = [["unlike", "Unlike the posts that fed it"], ["unfollow", "Unfollow the accounts behind it"], ["interests", "Uncheck matching X Interests (and check them for More)"], ["mute", "Add muted words"]];

const FEED_PACKS: Array<[string, string]> = [["crypto", "Crypto shilling"], ["bait", "Engagement bait"], ["politics", "Political overload"]];
function feedCode(more: string[], less: string[], rm: string[], acts: Record<string, boolean>, packs: string[], dur: string): string {
  return "XPCF1." + toB64(JSON.stringify({ v: 1, more, less, rm, a: acts, packs, dur }));
}

function AnFeed() {
  const theme = useXpcTheme();
  const s = anStyles(theme);
  const f = LOADED_MYFEED;
  const [ch, setCh] = useState<Record<string, FeedChoice>>({});
  const [rm, setRm] = useState<string[]>([]);
  const [acts, setActs] = useState<Record<string, boolean>>({});
  const [open, setOpen] = useState<string[]>([]);
  const [packs, setPacks] = useState<string[]>([]);
  const [dur, setDur] = useState<string>("forever");
  if (!f || !f.n) return <AnEmpty title="My feed isn't read yet" text="Say Read my feed in chat. The bot reads your X Interests list and scrolls your For You feed read-only (about 200 posts), then groups what it saw here by topic and junk." how="Nothing is liked, followed, muted or changed while reading. Every cleanup here is opt-in and has its own Approve." />;
  const groups = [...f.topics, ...f.junk];
  const more = Object.keys(ch).filter((x) => ch[x] === "more");
  const less = Object.keys(ch).filter((x) => ch[x] === "less");
  const cut = groups.filter((g) => less.includes(g.k) || rm.includes(g.k));
  const nLike = cut.reduce((a, g) => a + g.liked, 0);
  const nFol = new Set(cut.flatMap((g) => g.follows)).size;
  const nInt = new Set(cut.flatMap((g) => g.interests)).size;
  const nMute = new Set(cut.flatMap((g) => g.mute).filter((w) => !f.muted.includes(w))).size;
  const nRep = cut.filter((g) => g.k.charAt(0) === "t").reduce((a, g) => a + g.mute.length, 0);
  const counts: Record<string, string> = { unlike: pl(nLike, "like", "likes") + " in the sample", unfollow: pl(nFol, "account", "accounts"), interests: pl(nInt, "interest", "interests"), mute: pl(nMute, "word", "words") };
  const anyPick = more.length + less.length + rm.length + packs.length > 0;
  const on = (a: string) => acts[a] === true;
  const doing = FEED_ACT.filter(([a]) => on(a)).map(([a]) => a + " (" + counts[a] + ")");
  const nameOf = (k: string) => (groups.find((g) => g.k === k) || { name: k }).name;
  const say = anyPick ? "Tune my feed: " + [more.length ? "more " + more.map(nameOf).join(", ") : "", less.length || rm.length ? "less " + [...less, ...rm].map(nameOf).join(", ") : ""].filter(Boolean).join("; ") + ". " + (doing.length || on("replies") || packs.length ? "Do: " + [...doing, ...(packs.length ? ["mute packs " + packs.map((p) => (FEED_PACKS.find((x) => x[0] === p) || ["", p])[1]).join(", ") + (dur === "30d" ? " for 30 days" : " forever")] : []), ...(on("replies") ? ["delete my replies about it (Pick, Review, Approve)"] : [])].join(", ") + ". Each step needs its own Approve. " : "No actions picked, just note it. ") + feedCode(more, less, rm, acts, packs, dur) : "";
  const exList = (g: FeedGroup) => g.ex.map((x) => <div key={x[2]} style={{ ...s.small, borderLeft: "2px solid " + theme.border.default, paddingLeft: 8 }}>{(x[0] ? "@" + x[0] + ": " : "") + x[1]}{x[3] ? <span style={{ color: theme.text.tertiary }}>{" · " + x[3]}</span> : null}</div>);
  const bar = (g: FeedGroup) => <span aria-hidden="true" style={{ display: "block", height: 6, borderRadius: 3, background: theme.fill.secondary, overflow: "hidden" }}><span style={{ display: "block", height: 6, width: Math.max(2, Math.min(100, g.share)) + "%", background: theme.text.accent }} /></span>;
  const pill = (sel: boolean): CSSProperties => ({ borderRadius: 999, padding: "3px 10px", fontSize: 12.5, cursor: "pointer", fontFamily: theme.font.family, border: "1px solid " + (sel ? theme.border.focus : theme.border.default), background: sel ? theme.fill.primary : "transparent", color: sel ? theme.text.onPrimary : theme.text.secondary });
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
      <div style={s.box}>
        <div style={s.h}>What your For You feed is made of</div>
        <div style={s.body}>{f.n.toLocaleString("en-US") + " posts " + (f.src === "foryou" ? "read from For You" : "(" + f.src + ")") + (f.read ? " on " + f.read : "") + ". Pick More or Less per topic, and Remove for junk."}</div>
        <div style={s.small}>{f.note}</div>
        {f.before && <div style={s.body}>{"Did it work? Junk was " + f.before.was + "% of the sample on " + f.before.date + ", now " + f.before.now + "%."}</div>}
      </div>
      <div style={s.box}>
        <div style={s.h}>Topics</div>
        {f.topics.map((g) => {
          const c = ch[g.k] || "keep";
          const ex = open.includes(g.k);
          return (
            <div key={g.k} style={{ borderTop: "1px solid " + theme.border.default, padding: "7px 0", display: "flex", flexDirection: "column", gap: 4 }}>
              <div style={{ display: "flex", justifyContent: "space-between", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
                <span style={{ fontSize: 13.5, color: theme.text.primary }}>{g.name + " · " + g.share + "%"}</span>
                {g.protected ? <span style={s.small}>Protected: a feed cleanup never removes these</span> : <span role="group" aria-label={"More or less " + g.name} style={{ display: "flex", gap: 4 }}>
                  {(["more", "keep", "less"] as FeedChoice[]).map((v) => <button key={v} type="button" aria-pressed={c === v} onClick={() => setCh({ ...ch, [g.k]: v })} style={pill(c === v)}>{v === "more" ? "More" : v === "keep" ? "Same" : "Less"}</button>)}
                </span>}
              </div>
              {bar(g)}
              <div style={s.small}>{pl(g.n, "post", "posts") + (g.liked ? " · you liked " + g.liked : "") + (g.follows.length ? " · " + pl(g.follows.length, "account you follow", "accounts you follow") : "") + (g.interests.length ? " · Interests: " + g.interests.join(", ") : "")}</div>
              {g.ex.length > 0 && <button type="button" aria-expanded={ex} onClick={() => setOpen(ex ? open.filter((x) => x !== g.k) : [...open, g.k])} style={{ alignSelf: "flex-start", background: "transparent", border: 0, padding: 0, cursor: "pointer", color: theme.text.accent, fontSize: 12.5, fontFamily: theme.font.family }}>{ex ? "Hide examples" : "Show examples"}</button>}
              {ex && exList(g)}
            </div>
          );
        })}
        {!f.topics.length && <div style={s.body}>No topics in this sample.</div>}
        {!f.labeled && <div style={s.small}>Sorted by keywords; say Sort my feed topics for a closer sort.</div>}
      </div>
      <div style={s.box}>
        <div style={s.h}>Junk</div>
        {f.junk.length ? f.junk.map((g) => {
          const r = rm.includes(g.k);
          return (
            <div key={g.k} style={{ borderTop: "1px solid " + theme.border.default, padding: "7px 0", display: "flex", flexDirection: "column", gap: 4 }}>
              <div style={s.small}>Examples first:</div>
              {exList(g)}
              <div style={{ display: "flex", justifyContent: "space-between", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
                <span style={{ fontSize: 13.5, color: theme.text.primary }}>{"These look like: " + g.name + " · " + g.share + "% (" + pl(g.n, "post", "posts") + ")"}</span>
                <button type="button" aria-pressed={r} onClick={() => setRm(r ? rm.filter((x) => x !== g.k) : [...rm, g.k])} style={pill(r)}>{r ? "Remove ✓" : "Remove"}</button>
              </div>
              {bar(g)}
            </div>
          );
        }) : <div style={s.body}>No junk found in this sample.</div>}
        <div style={s.small}>Labels are a best guess from the examples shown. Nothing is called machine-made without at least 3 examples.</div>
      </div>
      <div style={s.box}>
        <div style={s.h}>Cleanup actions (each opt-in, each with its own Approve)</div>
        {FEED_ACT.map(([a, t]) => (
          <label key={a} style={{ display: "flex", gap: 8, alignItems: "flex-start", fontSize: 13.5, color: theme.text.primary, cursor: "pointer" }}>
            <input type="checkbox" checked={on(a)} onChange={() => setActs({ ...acts, [a]: !on(a) })} style={{ marginTop: 3 }} />
            <span>{t}<span style={s.small}>{anyPick ? " · " + counts[a] : ""}</span></span>
          </label>
        ))}
        <label style={{ display: "flex", gap: 8, alignItems: "flex-start", fontSize: 13.5, color: theme.text.primary, cursor: "pointer", borderTop: "1px solid " + theme.border.default, paddingTop: 7 }}>
          <input type="checkbox" checked={on("replies")} onChange={() => setActs({ ...acts, replies: !on("replies") })} style={{ marginTop: 3 }} />
          <span>Also delete my replies about the Less topics (separate opt-in; goes through Pick, the Review preview and Approve)<span style={s.small}>{anyPick ? " · " + pl(nRep, "word", "words") + " to match" : ""}</span></span>
        </label>
        <div role="group" aria-label="Muted-word packs" style={{ display: "flex", gap: 6, flexWrap: "wrap", alignItems: "center", borderTop: "1px solid " + theme.border.default, paddingTop: 7 }}>
          <span style={s.small}>Muted-word packs:</span>
          {FEED_PACKS.map(([id, t]) => { const sel = packs.includes(id); return <button key={id} type="button" aria-pressed={sel} onClick={() => setPacks(sel ? packs.filter((x) => x !== id) : [...packs, id])} style={pill(sel)}>{t}</button>; })}
          <select aria-label="Mute for" value={dur} onChange={(e: { target: { value: string } }) => setDur(e.target.value === "30d" ? "30d" : "forever")} style={{ fontSize: 12.5, borderRadius: 8, padding: "3px 6px", background: theme.bg.base, color: theme.text.primary, border: "1px solid " + theme.border.default, fontFamily: theme.font.family }}><option value="forever">Forever</option><option value="30d">30 days</option></select>
        </div>
        <div style={s.small}>Every unlike, unfollow and mute that runs goes in an undo log, so you can say Undo my last feed cleanup.</div>
        {f.interests.length > 0 && <div style={s.small}>{"Your X Interests (checked): " + f.interests.filter((i) => i[1]).map((i) => i[0]).slice(0, 12).join(", ") + (f.muted.length ? " · " + pl(f.muted.length, "muted word", "muted words") : "")}</div>}
        <CopyBox id="feed-copy" text={say} label="Copy to chat" />
        <div style={s.small}>{anyPick ? "Paste it in chat. The bot shows each step and waits for its own Approve; nothing runs on its own." : "Pick More, Less or Remove above to build the chat text."}</div>
      </div>
    </div>
  );
}

// 1.2.49 Projected outcome: recomputed from the counts this Page shows on every rule, Keep or goal change (same as the bot's project).
const PROJ_CAUSES: Array<[string, string]> = [["limits", "Possible limits"], ["self", "Competing with itself"], ["goal", "Your goal"]];
const PROJ_NOTE = "Estimates of what changes on your account: posts deleted or kept, which suggestions your picks cover, and the finish date. Not a reach or impressions forecast.";
type ProjSnap = { del: number; keep: number; prot: number; days: number; cover: Record<string, [number, number]> };
function projSnap(del: number, keep: number, prot: number, days: number, items: GoalItem[], r: Rules, pins: string[]): ProjSnap {
  const cover: Record<string, [number, number]> = {};
  PROJ_CAUSES.forEach(([c]) => {
    const its = items.filter((i) => i.cause === c && (i.kind === "delete" || i.kind === "keep"));
    if (its.length) cover[c] = [its.filter((i) => goalFollowed(i, r, pins)).length, its.length];
  });
  return { del, keep, prot, days, cover };
}
function projDelta(a: ProjSnap | null, b: ProjSnap): string[] {
  if (!a) return [];
  const out: string[] = [];
  const sg = (n: number) => (n > 0 ? "+" : "\u2212") + Math.abs(n).toLocaleString("en-US");
  const nums: Array<["del" | "keep" | "prot", string]> = [["del", "Delete"], ["keep", "Keep"], ["prot", "Protected"]];
  nums.forEach(([k, label]) => { if (a[k] >= 0 && b[k] >= 0 && a[k] !== b[k]) out.push(label + " " + sg(b[k] - a[k])); });
  if (a.days !== b.days) out.push("finish " + (b.days > a.days ? pl(b.days - a.days, "day", "days") + " later" : pl(a.days - b.days, "day", "days") + " sooner"));
  PROJ_CAUSES.forEach(([c, label]) => {
    const x = a.cover[c];
    const y = b.cover[c];
    if (x && y && x[0] !== y[0]) out.push(label + ": " + (y[0] > x[0] ? pl(y[0] - x[0], "more suggestion", "more suggestions") + " covered" : pl(x[0] - y[0], "suggestion", "suggestions") + " no longer covered"));
  });
  return out;
}
function ProjectedPanel(props: { id: string; snap: ProjSnap; delta: string[]; fmt: (n: number) => string; finish: string; exact: boolean }) {
  const theme = useXpcTheme();
  const s = props.snap;
  const num = (n: number) => (n < 0 ? "—" : props.fmt(n));
  return (
    <div id={props.id} style={{ borderRadius: 12, padding: "12px 16px", background: theme.fill.secondary, display: "flex", flexDirection: "column", gap: 6, fontSize: 14, lineHeight: 1.5 }}>
      <div style={{ fontWeight: 600 }}>Projected outcome <span style={{ fontWeight: 400, color: theme.text.secondary }}>(estimate)</span></div>
      <div>Delete {num(s.del)} · Keep {num(s.keep)} · Protected {num(s.prot)} · {s.del < 0 ? "Finish date after Done picking" : s.days === 0 ? "Nothing to delete" : "Finish " + props.finish + " (" + pl(s.days, "day", "days") + ")"}</div>
      {PROJ_CAUSES.filter(([c]) => s.cover[c]).map(([c, label]) => (
        <div key={c} style={{ color: theme.text.secondary }}>{label}: {s.cover[c][0]} of {pl(s.cover[c][1], "suggestion", "suggestions")} in your picks</div>
      ))}
      <div aria-live="polite" style={{ color: props.delta.length ? theme.text.primary : theme.text.secondary }}>{props.delta.length ? "Since your last change: " + props.delta.join(", ") : "No change since your last edit."}</div>
      {!props.exact && <div style={{ color: theme.text.secondary }}>Some counts update after Done picking.</div>}
      <div style={{ fontSize: 12, color: theme.text.secondary }}>{PROJ_NOTE}</div>
    </div>
  );
}

// 1.2.49 integration fix: undoing a goal puts back the cleanup scope from before it, but keeps every keep edit and Keep pick made since.
function goalUndoApply(prev: { rules: Rules; pins: string[] }, cur: Rules, curPins: string[], items: GoalItem[], ids: string[]): { rules: Rules; pins: string[] } {
  const used = items.filter((i) => ids.includes(i.id));
  const gw = new Set<string>();
  const gp = new Set<string>();
  used.forEach((i) => {
    (i.patch.keepWords || []).forEach((w) => { if (!prev.rules.keepWords.includes(w)) gw.add(w); });
    i.pins.forEach((x) => { if (!prev.pins.includes(x)) gp.add(x); });
  });
  const keep: Record<string, unknown> = {};
  GOAL_KEEP_FIELDS.forEach((f) => { keep[f] = cur[f]; });
  const out: Rules = { ...BASE, ...prev.rules, ...(keep as Partial<Rules>) };
  return { rules: { ...out, keepWords: cur.keepWords.filter((w) => !gw.has(w)) }, pins: curPins.filter((x) => !gp.has(x)) };
}

// 1.2.50 accounts: a pill per X account (switches instantly from light summaries on this Page; full archives stay on the
// bot's computer in each account's own folder), one account's summary view, the delete queue and the "For @handle" banner.
type AccountSum = { posts?: number; del?: number; keep?: number; posts30?: number; health?: { n: number; top: string[]; line: string }; rules?: string; goals?: string[]; expiry?: string; run?: string; eta?: string; guard?: { clones?: number; thieves?: number; payout?: string } };
type QueueItem = { handle: string; status: string; remaining: number; finish: string; color?: string };
type AccountQueue = { items: QueueItem[]; cap: number; used: number; paused: string; gap: number; line: string; more?: number };
const PARALLEL_NOTICE = "Can't run deletes on two accounts at the same time; it raises the chance X locks your accounts for automation under its own rules.";
const ACCT_PALETTE = ["#1D9BF0", "#E0245E", "#17BF63", "#FFAD1F", "#794BC4", "#F45D22", "#0B7A75", "#8D6E63", "#1F3A93", "#9ACD32", "#FF69B4", "#90A4AE"];
const acctNorm = (h: string): string => String(h || "").replace(/^@/, "").toLowerCase();
const acctAt = (h: string): string => "@" + String(h || "").replace(/^@/, "");
const acctColor = (acc: XpcAccount | undefined, i: number): string => (acc && acc.color && /^#[0-9a-fA-F]{6}$/.test(acc.color) ? acc.color : ACCT_PALETTE[Math.abs(i) % ACCT_PALETTE.length]);
const acctAvatar = (acc: XpcAccount): string => (acc.avatar && /^[A-Za-z0-9?]{1,2}$/.test(acc.avatar) ? acc.avatar : (String(acc.handle || "").replace(/[^A-Za-z0-9]/g, "").slice(0, 2) || "?").toUpperCase());
const acctShortDate = (iso: string): string => {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso || ""));
  if (!m) return "";
  return ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"][Number(m[2]) - 1] + " " + String(Number(m[3]));
};
// Pills keep every listed account (no cap), the signed-in one first when it is missing, and skip the pending "add account" row.
const acctPillRows = (accounts: XpcAccount[], signedIn: string): Array<XpcAccount & { key: string }> => accountsBoxRows(accounts, signedIn).filter((a) => String(a.handle || "") !== "");
const acctQueueCode = (order: string[], removed: string[]): string => {
  const raw = JSON.stringify({ o: order, r: removed });
  let b = "";
  try { b = btoa(raw.replace(/[^\x20-\x7e]/g, "")); } catch (e) { b = ""; }
  return b ? "XPCQ1." + b.replace(/=+$/, "") : "";
};

// Initials stay readable: dark text on light colors, white on dark ones.
const acctInk = (hex: string): string => {
  const m = /^#([0-9a-fA-F]{2})([0-9a-fA-F]{2})([0-9a-fA-F]{2})$/.exec(hex);
  if (!m) return "#FFFFFF";
  const lin = (v: string) => { const x = parseInt(v, 16) / 255; return x <= 0.03928 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4); };
  const L = 0.2126 * lin(m[1]) + 0.7152 * lin(m[2]) + 0.0722 * lin(m[3]);
  return L > 0.36 ? "#0B1F33" : "#FFFFFF";
};

function AcctAvatar(props: { acc: XpcAccount; color: string; size: number }) {
  return (
    <span aria-hidden="true" style={{ flex: "0 0 auto", width: props.size, height: props.size, borderRadius: 999, background: props.color, color: acctInk(props.color), display: "inline-flex", alignItems: "center", justifyContent: "center", fontSize: Math.round(props.size * 0.42), fontWeight: 700, letterSpacing: 0.2 }}>{acctAvatar(props.acc)}</span>
  );
}

function AccountPills(props: { rows: Array<XpcAccount & { key: string }>; viewing: string; loaded: string; onView: (h: string) => void; narrow: boolean; more: number }) {
  const theme = useXpcTheme();
  return (
    <div id="acct-pills" role="group" aria-label={"Your X accounts (" + String(props.rows.length) + ")"} style={{ display: "flex", flexWrap: props.narrow ? "nowrap" : "wrap", overflowX: props.narrow ? "auto" : "visible", gap: 8, margin: "0 0 14px", padding: "2px 2px 6px", scrollSnapType: props.narrow ? "x proximity" : undefined }}>
      {props.rows.map((acc, i) => {
        const h = acctNorm(acc.handle);
        const on = props.viewing === h || (props.viewing === "" && h === props.loaded);
        const color = acctColor(acc, i);
        const run = acc.sum && acc.sum.run ? acc.sum.run : "";
        return (
          <button
            key={acc.key}
            type="button"
            aria-pressed={on}
            data-handle={h}
            onClick={() => props.onView(h)}
            title={acctAt(acc.handle) + (h === props.loaded ? " (loaded here)" : "")}
            style={{ flex: "0 0 auto", scrollSnapAlign: "start", display: "inline-flex", alignItems: "center", gap: 8, minHeight: 40, padding: "4px 12px 4px 4px", borderRadius: 999, cursor: "pointer", fontFamily: theme.font.family, fontSize: 14, fontWeight: on ? 700 : 500, color: theme.text.primary, background: on ? theme.fill.secondary : "transparent", border: "2px solid " + (on ? color : theme.border.default), maxWidth: 240 }}
          >
            <AcctAvatar acc={acc} color={color} size={30} />
            <span style={{ whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{acctAt(acc.handle)}</span>
            {run !== "" && <span style={{ fontSize: 11.5, fontWeight: 600, color: run === "running" ? theme.text.warning : theme.text.secondary, whiteSpace: "nowrap" }}>{run === "running" ? "Deleting" : "Queued"}</span>}
          </button>
        );
      })}
      {props.more > 0 && (
        <span id="acct-more" title="Ask the bot to show one of them, e.g. show @handle" style={{ flex: "0 0 auto", display: "inline-flex", alignItems: "center", minHeight: 40, padding: "4px 12px", borderRadius: 999, border: "1px dashed " + theme.border.default, fontSize: 13.5, color: theme.text.secondary, whiteSpace: "nowrap" }}>{"+" + props.more.toLocaleString("en-US") + " more on the bot's computer"}</span>
      )}
    </div>
  );
}

function ForHandle(props: { id: string; handle: string; color: string; what: string }) {
  const theme = useXpcTheme();
  if (String(props.handle || "") === "") return null;
  return (
    <div id={props.id} className="xpc-forhandle" style={{ display: "flex", alignItems: "center", gap: 10, padding: "10px 12px", borderRadius: 12, border: "2px solid " + props.color, background: theme.bg.subtle }}>
      <span aria-hidden="true" style={{ width: 14, height: 14, borderRadius: 999, background: props.color, flex: "0 0 auto" }} />
      <div style={{ display: "flex", flexDirection: "column", gap: 2, minWidth: 0 }}>
        <div style={{ fontSize: 17, fontWeight: 750, color: theme.text.primary, overflowWrap: "anywhere" }}>{"For " + acctAt(props.handle)}</div>
        <div style={{ fontSize: 13, color: theme.text.secondary, lineHeight: 1.4 }}>{props.what}</div>
      </div>
    </div>
  );
}

function QueueBox(props: { queue: AccountQueue; colorOf: (h: string) => string }) {
  const theme = useXpcTheme();
  const q = props.queue;
  const startQueued = q.items.filter((x) => x.status === "queued").map((x) => x.handle);
  const [order, setOrder] = useState<string[]>(startQueued);
  const [removed, setRemoved] = useState<string[]>([]);
  const byH = new Map(q.items.map((x) => [acctNorm(x.handle), x] as [string, QueueItem]));
  const runningItems = q.items.filter((x) => x.status === "running");
  const changed = removed.length > 0 || order.join(",") !== startQueued.join(",");
  const move = (h: string, d: number) => {
    const i = order.indexOf(h);
    const j = i + d;
    if (i < 0 || j < 0 || j >= order.length) return;
    const o = order.slice();
    o[i] = o[j];
    o[j] = h;
    setOrder(o);
  };
  const row = (it: QueueItem, idx: number, movable: boolean) => (
    <div key={"q-" + acctNorm(it.handle)} className="xpc-qrow" style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap", padding: "8px 0", borderTop: idx === 0 ? "none" : "1px solid " + theme.border.default }}>
      <span aria-hidden="true" style={{ width: 12, height: 12, borderRadius: 999, background: props.colorOf(it.handle), flex: "0 0 auto" }} />
      <span style={{ fontWeight: 650, color: theme.text.primary, minWidth: 0, overflowWrap: "anywhere" }}>{String(idx + 1) + ". " + acctAt(it.handle)}</span>
      <span style={{ fontSize: 13, color: it.status === "running" ? theme.text.warning : theme.text.secondary }}>{(it.status === "running" ? "Deleting now" : "Waiting") + " · " + it.remaining.toLocaleString("en-US") + " left" + (it.finish ? " · about " + acctShortDate(it.finish) : "")}</span>
      {movable && (
        <span style={{ display: "inline-flex", gap: 4, marginLeft: "auto" }}>
          <Button label="Up" variant="quiet" disabled={order.indexOf(it.handle) <= 0} onClick={() => move(it.handle, -1)} />
          <Button label="Down" variant="quiet" disabled={order.indexOf(it.handle) >= order.length - 1} onClick={() => move(it.handle, 1)} />
          <Button label="Remove" variant="quiet" onClick={() => { setRemoved(removed.concat([it.handle])); setOrder(order.filter((x) => x !== it.handle)); }} />
        </span>
      )}
    </div>
  );
  const shown: Array<[QueueItem, boolean]> = [...runningItems.map((x) => [x, false] as [QueueItem, boolean]), ...order.map((h) => byH.get(acctNorm(h))).filter((x): x is QueueItem => !!x).map((x) => [x, true] as [QueueItem, boolean])];
  const code = changed ? acctQueueCode(order, removed) : "";
  return (
    <div id="acct-queue" style={{ display: "flex", flexDirection: "column", gap: 8, padding: 16, borderRadius: 12, border: "1px solid " + theme.border.default }}>
      <div style={{ fontSize: 16, fontWeight: 700, color: theme.text.primary }}>Delete queue</div>
      <div style={{ fontSize: 13, color: theme.text.secondary, lineHeight: 1.45 }}>{"Deletes run on one account at a time. " + PARALLEL_NOTICE}</div>
      {q.paused !== "" && <div role="alert" style={{ fontSize: 14, fontWeight: 600, color: theme.text.warning, lineHeight: 1.45 }}>{q.paused}</div>}
      {shown.length === 0 ? <div style={{ fontSize: 14, color: theme.text.secondary }}>Nothing is queued.</div> : <div>{shown.map(([it, mv], i) => row(it, i, mv))}</div>}
      {removed.length > 0 && <div style={{ fontSize: 13, color: theme.text.secondary }}>{"Taking out: " + removed.map(acctAt).join(", ") + ". Their approved lists are kept."}</div>}
      <div style={{ fontSize: 13, color: theme.text.secondary }}>{String(q.used) + " of " + String(q.cap) + " actions used today across all accounts. Each account also keeps its own pace limit. " + String(q.gap) + "-minute gap between accounts."}</div>
      {q.line !== "" && <div style={{ fontSize: 13, color: theme.text.primary, lineHeight: 1.45 }}>{q.line}</div>}
      <div style={{ fontSize: 12.5, color: theme.text.tertiary }}>Finish dates are estimates; X can slow a run down.</div>
      {code !== "" && (
        <>
          <div style={{ fontSize: 13, color: theme.text.secondary }}>To save the new order, copy this into the chat:</div>
          <CopyBox id="acct-queue-code" text={"Apply my queue: " + code} label="Copy queue change" />
        </>
      )}
      {(q.more || 0) > 0 && <div id="acct-queue-more" style={{ fontSize: 13, color: theme.text.secondary }}>{"+" + String(q.more) + " more waiting after these; the bot keeps the full order."}</div>}
    </div>
  );
}

function AccountView(props: { acc: XpcAccount; color: string; queue: AccountQueue | null; colorOf: (h: string) => string }) {
  const theme = useXpcTheme();
  const s: AccountSum = props.acc.sum || {};
  const n = (v: number | undefined) => (typeof v === "number" && v >= 0 ? v.toLocaleString("en-US") : "—");
  const h = props.acc.handle;
  const box = (label: string, value: string) => (
    <div style={{ display: "flex", flexDirection: "column", gap: 2, padding: "10px 12px", borderRadius: 10, border: "1px solid " + theme.border.default, minWidth: 92 }}>
      <span style={{ fontSize: 20, fontWeight: 700, color: theme.text.primary }}>{value}</span>
      <span style={{ fontSize: 12.5, color: theme.text.secondary }}>{label}</span>
    </div>
  );
  const line = (label: string, text: string) => (
    <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
      <span style={{ fontSize: 12, textTransform: "uppercase", letterSpacing: 0.04, color: theme.text.tertiary }}>{label}</span>
      <span style={{ fontSize: 14, color: theme.text.primary, lineHeight: 1.45, overflowWrap: "anywhere" }}>{text}</span>
    </div>
  );
  const health = s.health ? (s.health.n < 0 ? "Not checked yet." : s.health.n === 0 ? "No signals to review." : pl(s.health.n, "signal", "signals") + " to review." + (s.health.line ? " " + s.health.line : "")) : "Not checked yet.";
  const run = s.run === "running" ? "Deleting now" + (s.eta ? " · done about " + acctShortDate(s.eta) : "") : s.run === "queued" ? "Queued" + (s.eta ? " · about " + acctShortDate(s.eta) : "") : "Not running";
  const queued = props.queue && props.queue.items.some((x) => acctNorm(x.handle) === acctNorm(h));
  const light = !props.acc.sum || typeof props.acc.sum.posts !== "number";
  return (
    <section id="acct-view" data-handle={acctNorm(h)} aria-label={"Account " + acctAt(h)} style={{ display: "flex", flexDirection: "column", gap: 18, margin: "0 0 24px" }}>
      <div style={{ display: "flex", alignItems: "center", gap: 14, flexWrap: "wrap" }}>
        <AcctAvatar acc={props.acc} color={props.color} size={48} />
        <div style={{ display: "flex", flexDirection: "column", gap: 2, minWidth: 0 }}>
          <div style={{ fontSize: 26, fontWeight: 800, color: theme.text.primary, overflowWrap: "anywhere" }}>{acctAt(h)}</div>
          <div style={{ fontSize: 13.5, color: theme.text.secondary }}>{light ? "Its full archive stays on the bot's computer. Nothing here changes anything." : "Counts from this account's own archive on the bot's computer. Nothing here changes anything."}</div>
        </div>
      </div>
      {light ? (
        <div id="acct-view-light" style={{ fontSize: 14, color: theme.text.secondary, lineHeight: 1.45 }}>{"With this many accounts, this one's numbers stay on the bot's computer so the Page stays quick. Copy 'show " + acctAt(h) + "' into the chat to load them here."}</div>
      ) : (
        <>
          <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
            {box("Posts in archive", n(s.posts))}
            {box("Delete (its rules)", n(s.del))}
            {box("Keep", n(s.keep))}
            {box("Posts, last 30 days", n(s.posts30))}
          </div>
          {line("Account health", health)}
          {line("Rules", s.rules ? s.rules : "No rules picked yet.")}
          {line("Goals", s.goals && s.goals.length ? s.goals.join(" · ") : "No goals set.")}
          {s.guard && line("Copycats and payout", [s.guard.clones !== undefined ? pl(s.guard.clones, "clone account", "clone accounts") : "", s.guard.thieves !== undefined ? pl(s.guard.thieves, "copied post", "copied posts") : "", s.guard.payout || ""].filter((x) => x !== "").join(" · ") || "Not checked yet.")}
          {line("Archive", s.expiry ? s.expiry : "Archive is current.")}
        </>
      )}
      {line("Deletes", run)}
      {props.queue && queued && <QueueBox queue={props.queue} colorOf={props.colorOf} />}
      <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
        <div style={{ fontSize: 13.5, color: theme.text.secondary }}>{"To pick, review or approve for " + acctAt(h) + " on this Page, copy this into the chat:"}</div>
        <CopyBox id={"acct-switch-" + acctNorm(h)} text={"switch to " + acctAt(h)} label="Copy" />
      </div>
      <div style={{ fontSize: 12.5, color: theme.text.tertiary, lineHeight: 1.45 }}>{"To remove " + acctAt(h) + " from this computer, type \"remove account " + acctAt(h) + "\" in the chat (asks you to confirm). Your first account stays; you can remove the others."}</div>
    </section>
  );
}

// Remount-safe memory: a window-level map (the sandboxed frame has no storage). It survives in-frame remounts only.
function memoMap(): Record<string, string> {
  const w = window as unknown as { __xpcMemo?: Record<string, string> };
  if (!w.__xpcMemo) w.__xpcMemo = {};
  return w.__xpcMemo;
}
function memoGet(key: string): string {
  const v = memoMap()[key];
  return typeof v === "string" ? v : "";
}
function memoSet(key: string, value: string): void {
  memoMap()[key] = value;
}

export default function App() {
  const theme = useXpcTheme();
  const pool = POOL;

  // 1.2.26: the Page opens at the owner's current step for a return: Run once a run started, else Review once picks are
  // loaded. 1.2.43: everything else is a new start and opens on Archive (tab 1; the Sign in tab is gone, sign-in happens
  // in the chat), even when the archive is ready (never on Pick). OPEN_STEP and the window memo are not used for landing; after
  // landing only a tap moves tabs.
  const stepAllowed = (id: Step): boolean => {
    if (id === "archive" || id === "health" || id === "analytics") return true;
    if (id === "pick") return PICK_BUILT && START_PHASE === "ready";
    if (id === "review") return ALL_BUILT && START_PHASE === "ready";
    // 1.2.38: Run opens as a read-only preview once the archive is in (with Pick and Review); landing on it still needs a run.
    if (id === "run") return START_RUN !== "idle" || (ALL_BUILT && START_PHASE === "ready");
    return false;
  };
  const landingStep = (): Step => {
    if (START_RUN !== "idle") return "run";
    if (stepAllowed("review") && (LOADED_QA !== "" || LOADED_RULES !== null || LOADED_KEPT.length > 0)) return "review";
    return "archive";
  };
  const [step, setStep] = useState<Step>(landingStep);
  const [phase, setPhase] = useState<HomePhase>(START_PHASE);
  const [runPhase, setRunPhase] = useState<RunPhase>(START_RUN);
  const goal0 = useMemo(() => goalStart(), []);
  const [rules, setRules] = useState<Rules>(goal0.rules);
  const [activeQA, setActiveQA] = useState<QAId | "">(LOADED_QA);
  const [openGroups, setOpenGroups] = useState<GroupId[]>([]);
  const [pins, setPins] = useState<string[]>(goal0.pins);
  // 1.2.49: goal items pre-filled into Pick (LOADED_GOAL's auto pick or Use in Pick); shown in Pick and Review, sent with Done picking.
  const [goalIds, setGoalIds] = useState<string[]>(goal0.ids);
  const [goalItems, setGoalItems] = useState<GoalItem[]>(LOADED_GOAL ? LOADED_GOAL.items : []);
  const [goalPrev, setGoalPrev] = useState<{ rules: Rules; pins: string[] } | null>(goal0.ids.length ? { rules: LOADED_RULES || BASE, pins: LOADED_KEPT } : null);
  const [search, setSearch] = useState("");
  const [listShown, setListShown] = useState(20);
  const [listView, setListView] = useState<ListView>("all");
  const [order, setOrder] = useState<Order>("oldest");
  const [speed, setSpeed] = useState<Speed>(LOADED_PACE || "steady");
  const [lane, setLane] = useState<Lane>(LOADED_LANE || "free");
  const [fastSetup, setFastSetup] = useState<FastSetup>("idle");
  const [keepDraft, setKeepDraft] = useState("");
  const [deleteDraft, setDeleteDraft] = useState("");
  const [pinDraft, setPinDraft] = useState("");
  const [pinNote, setPinNote] = useState("");
  const [archiveFindHidden, setArchiveFindHidden] = useState("");
  const preCardRules = useRef<Rules | null>(null);
  const [keepFind, setKeepFind] = useState("");
  const [ignoredWords, setIgnoredWords] = useState<string[]>([]);
  // 1.2.41: words the owner typed under "Add your own words or hashtags", so each one shows as a chip right below the box, built-in or not.
  const [typedDeleteWords, setTypedDeleteWords] = useState<string[]>([]);
  const [riskyTime, setRiskyTime] = useState(false);
  // 1.2.46: Risky old posts is flag-only. This view switch shows the flagged posts; it never changes the rules.
  const [riskyFlagRaw, setRiskyFlag] = useState(false);
  const [wipeConfirm, setWipeConfirm] = useState("");
  const [showFoundSwears, setShowFoundSwears] = useState(false);
  const [exportFmt, setExportFmt] = useState("csv");
  const [exportNote, setExportNote] = useState("");
  const [coolOn, setCoolOn] = useState(LOADED_COOLING === true);
  const [politicalOn, setPoliticalOn] = useState(false);
  const [likesOn, setLikesOn] = useState(false);
  const [likesBm, setLikesBm] = useState(false); // 1.2.51: bookmark before unlike (off by default; its own Approve)
  // Sign-in "Yes, send error reports". Off unless the owner turns it on. goStep only changes the step.
  // A page-pool or page-state EditCanvas remounts this component and drops useState. The window memo
  // (same map as picks) keeps the choice across that remount. Only a saved "1" comes back on. It is not
  // in the picks stamp: a loaded-rules edit voids that stamp, which would throw the choice away.
  const reportsKey = `xpc-reports-${PAGE_ID}`;
  const [errorReports, setErrorReports] = useState(() => PAGE_ID !== "000000000000" && memoGet(reportsKey) === "1");
  const [spendLimit, setSpendLimit] = useState(LOADED_SPEND_LIMIT !== null && LOADED_SPEND_LIMIT >= 0 ? String(LOADED_SPEND_LIMIT) : "");
  const [likesFocus, setLikesFocus] = useState<LikesTarget>("posts");
  const [likesLast, setLikesLast] = useState({ posts: 5, replies: 5 });
  const [protectCustom, setProtectCustom] = useState(false);
  const [olderCustom, setOlderCustom] = useState(false);
  const [timeKindsAuto, setTimeKindsAuto] = useState(false);
  const [showFailed, setShowFailed] = useState(true);
  const [recentOnly, setRecentOnly] = useState(false);
  const [fortressOpen, setFortressOpen] = useState<{ phone: boolean; email: boolean }>({ phone: false, email: false });
  const [fortressMore, setFortressMore] = useState<{ phone: boolean; email: boolean }>({ phone: false, email: false });
  const [narrow, setNarrow] = useState(false);
  const [buildNow, setBuildNow] = useState(() => Date.now());
  const initialLoad = (() => {
    const active = START_PHASE !== "ready" && LOAD_STARTED_MS > 0;
    const elapsed = active ? Math.max(0, Date.now() - LOAD_STARTED_MS) : 0;
    const total = Math.max(0, LOAD_ETA_SEC) * 1000;
    const pct = START_PHASE === "ready" ? 100 : active && total > 0 ? Math.min(95, (elapsed / total) * 100) : 0;
    return { pct, remain: Math.max(0, total - elapsed) };
  })();
  const [loadPctHold, setLoadPctHold] = useState(initialLoad.pct);
  const [loadRemainHold, setLoadRemainHold] = useState(initialLoad.remain);
  useEffect(() => {
    if (BUILD_DONE && !(LOAD_STARTED_MS > 0 && START_PHASE !== "ready")) return;
    const id = window.setInterval(() => setBuildNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);
  useEffect(() => {
    const active = phase !== "ready" && LOAD_STARTED_MS > 0;
    const elapsed = active ? Math.max(0, buildNow - LOAD_STARTED_MS) : 0;
    const total = Math.max(0, LOAD_ETA_SEC) * 1000;
    const raw = phase === "ready" ? 100 : active && total > 0 ? Math.min(95, (elapsed / total) * 100) : 0;
    const remain = Math.max(0, total - elapsed);
    setLoadPctHold((prev) => Math.max(prev, raw));
    if (active) setLoadRemainHold((prev) => Math.min(prev, remain));
  }, [buildNow, phase]);
  const [barHidden, setBarHidden] = useState(false);
  const [activeRail, setActiveRail] = useState("");
  const [archTab, setArchTab] = useState("data");
  const [teaserOpen, setTeaserOpen] = useState(false);
  const [bookmarksOn, setBookmarksOn] = useState(false);
  const [unfollowOn, setUnfollowOn] = useState(false);
  const [handoff, setHandoff] = useState<"" | "picks" | "approve" | "export">("");
  const [approveAsk, setApproveAsk] = useState(false);
  const sentPicks = useRef<{ rules: Rules; qa: QAId | ""; pins: string[] } | null>(null);
  const [atEnd, setAtEnd] = useState(false);
  const [copyState, setCopyState] = useState<Record<string, "ok" | "manual">>({});

  useEffect(() => {
    const check = () => setNarrow(window.innerWidth < 1100);
    check();
    window.addEventListener("resize", check);
    return () => window.removeEventListener("resize", check);
  }, []);

  useEffect(() => {
    if (!narrow || step === "review") {
      setBarHidden(false);
      return;
    }
    let lastY = window.scrollY;
    let stopTimer: ReturnType<typeof window.setTimeout> | undefined;
    const onScroll = () => {
      const y = window.scrollY;
      if (y > lastY + 2 && y > 24) setBarHidden(true);
      else if (y < lastY - 2) setBarHidden(false);
      lastY = y;
      if (stopTimer !== undefined) window.clearTimeout(stopTimer);
      stopTimer = window.setTimeout(() => setBarHidden(false), 450);
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", onScroll);
      if (stopTimer !== undefined) window.clearTimeout(stopTimer);
    };
  }, [narrow, step]);

  // Saved picks belong to this one Page: a new Page (new PAGE_ID) starts with nothing selected.
  const storeKey = `xpc-picks-${PAGE_ID}-${handleOf(SIGNED_IN_HANDLE) || "owner"}`;
  // Only bot-loaded picks void the saved copy; new counts or posts arriving must not wipe picks made while the archive loads.
  const storeStamp = JSON.stringify([LOADED_RULES, LOADED_QA, LOADED_KEPT, LOADED_GOAL ? LOADED_GOAL.auto : null]);
  useEffect(() => {
    try {
      if (PAGE_ID === "000000000000") return;
      const raw = memoGet(storeKey);
      if (raw === "") return;
      const saved = JSON.parse(raw) as { stamp: string; rules: Rules; qa: QAId | ""; pins: string[]; sent?: { rules: Rules; qa: QAId | ""; pins: string[] } };
      // 1.2.35: a bot write-back of exactly the picks this Page sent keeps changes made since; anything else loads the bot's picks.
      const sentLoaded = !!saved.sent && rulesEqual({ ...BASE, ...saved.sent.rules }, LOADED_RULES || BASE) && saved.sent.qa === LOADED_QA && sameIds(saved.sent.pins, LOADED_KEPT);
      if (saved.stamp !== storeStamp && !sentLoaded) return;
      sentPicks.current = saved.sent || null;
      setRules({ ...BASE, ...saved.rules });
      setActiveQA(saved.qa);
      setPins(saved.pins);
    } catch (e) {
      return;
    }
  }, []);
  useEffect(() => {
    if (PAGE_ID !== "000000000000") memoSet(storeKey, JSON.stringify({ stamp: storeStamp, rules, qa: activeQA, pins, sent: sentPicks.current }));
  }, [rules, activeQA, pins]);
  useEffect(() => {
    if (PAGE_ID === "000000000000") return;
    memoSet(reportsKey, errorReports ? "1" : "0");
  }, [errorReports, reportsKey]);

  const archiveReady = phase === "ready";
  const upd = (patch: Partial<Rules>) => setRules({ ...rules, ...patch });
  // The Likes rule only sets its own cap. It never turns a Kind on, so unchecking it can't leave a Kind behind.
  const setLikesCap = (t: LikesTarget, n: number) => {
    if (n >= 0) setLikesLast((prev) => ({ ...prev, [t]: n }));
    if (t === "posts") upd({ postsLikesMax: n });
    else upd({ repliesLikesMax: n });
  };

  useEffect(() => {
    setLikesLast((prev) => ({
      posts: rules.postsLikesMax >= 0 ? rules.postsLikesMax : prev.posts,
      replies: rules.repliesLikesMax >= 0 ? rules.repliesLikesMax : prev.replies,
    }));
  }, [rules.postsLikesMax, rules.repliesLikesMax]);

  const toggleSlurPreset = (on: boolean) => {
    const drop = new Set(SWEAR_PRESET);
    // 1.2.41: a built-in word the owner typed themselves stays on when the toggle goes off, and none is added twice (any letter case).
    const typedLower = new Set(typedDeleteWords.map((w) => w.toLowerCase()));
    if (!on) {
      upd({ deleteSlurs: false, deleteWords: rules.deleteWords.filter((w) => !drop.has(w) || typedLower.has(w.toLowerCase())) });
      return;
    }
    const next = [...rules.deleteWords];
    for (const w of SWEAR_PRESET) if (!next.some((x) => x.toLowerCase() === w)) next.push(w);
    upd({ deleteSlurs: true, deleteWords: next });
  };

  // 1.2.46: riskyOn is the separate opt-in "Also put flagged posts on the delete list" (off by default).
  // 1.2.42: Risky old posts. On adds the preset words (never twice) and, only when no time is set, Older than 1 year; off takes out the
  // preset words the owner did not type (and that time, if this toggle set it).
  const riskyOn = RISKY_WORDS.every((w) => rules.deleteWords.some((x) => x.toLowerCase() === w));
  const toggleRiskyPreset = (on: boolean) => {
    const typedLower = new Set(typedDeleteWords.map((w) => w.toLowerCase()));
    if (!on) {
      const back = riskyTime && rules.timeMode === "older" && rules.olderDays === 365 && !rules.olderDate;
      upd({ deleteWords: rules.deleteWords.filter((w) => riskyWord(w) === "" || typedLower.has(w.toLowerCase()) || (rules.deleteSlurs && builtInWord(w) !== "")), ...(back ? { timeMode: "none" as TimeMode } : {}) });
      setRiskyTime(false);
      return;
    }
    const next = [...rules.deleteWords];
    for (const w of RISKY_WORDS) if (!next.some((x) => x.toLowerCase() === w)) next.push(w);
    const setTime = rules.timeMode === "none";
    upd({ deleteWords: next, ...(setTime ? { timeMode: "older" as TimeMode, olderDays: 365, olderDate: "" } : {}) });
    setRiskyTime(setTime);
  };
  const riskyFlag = riskyFlagRaw || riskyOn;
  const toggleRiskyFlag = (on: boolean) => {
    setRiskyFlag(on);
    if (!on && riskyOn) toggleRiskyPreset(false);
  };

  const datedDays = pool.filter((p) => p.daysAgo >= 0).map((p) => p.daysAgo);
  const oldestYear = ARCHIVE_YEARS.length === 2 ? ARCHIVE_YEARS[0] : datedDays.length > 0 ? yearOf(Math.max(...datedDays)) : TODAY.getFullYear();
  // Era pickers span your first post's year to your most recent post's year (the current year until the archive loads).
  const newestYear = ARCHIVE_YEARS.length === 2 ? ARCHIVE_YEARS[1] : TODAY.getFullYear();
  const eraTo = Math.min(oldestYear+1, newestYear);
  const eraYears = Array.from({ length: Math.max(1, newestYear - oldestYear + 1) }, (_, i) => ({ value: String(oldestYear + i), label: String(oldestYear + i) }));
  const rulesForCard = (id: QAId): Rules => {
    const next = mergeQA(id, rules.keepWords);
    if (id === "era") {
      next.yearFrom = oldestYear;
      next.yearTo = eraTo;
    }
    return next;
  };
  const qaUnchanged = activeQA !== "" && rulesEqual(rules, rulesForCard(activeQA));
  const qaTitle = qaUnchanged ? QUICK.find((q) => q.id === activeQA)?.title || "" : "";

  const verdicts = useMemo(() => computeVerdicts(pool, rules, pins, qaTitle), [pool, rules, pins, qaTitle]);

  const qaCounts = useMemo(() => {
    const m: Record<string, number> = {};
    for (const q of QUICK) {
      const cardRules = activeQA === q.id ? rules : rulesForCard(q.id);
      const v = computeVerdicts(pool, cardRules, pins, q.title);
      let n = 0;
      v.forEach((x) => {
        if (x.kind === "delete") n += 1;
      });
      const live = LOADED_TOTALS ? indexTotals(cardRules, pins, pool) : null;
      // 1.2.27: the bot's card count only while it still describes this card (unedited, no keep words), moved by any Keep
      // changes since; otherwise -1, shown as — until Done picking. Never a stale number.
      const loadedCard = LOADED_TOTALS && (activeQA !== q.id || qaUnchanged) && cardRules.keepWords.length === 0 ? LOADED_CARDS[q.id] : undefined;
      const whole = live || (loadedCard ? (sameIds(pins, LOADED_KEPT) ? loadedCard : pinDeltaTotals(loadedCard, cardRules, LOADED_KEPT, pins, pool)) : null);
      m[q.id] = whole ? whole.matched : LOADED_TOTALS ? -1 : n;
    }
    return m;
  }, [pool, rules, activeQA, pins, qaUnchanged]);

  const sortPosts = (list: Post[]): Post[] =>
    [...list].sort((a, b) => {
      if (order === "newest") return a.daysAgo - b.daysAgo;
      if (order === "low") return a.likes - b.likes || b.daysAgo - a.daysAgo;
      return b.daysAgo - a.daysAgo;
    });

  const doomed = useMemo(() => sortPosts(pool.filter((p) => verdicts.get(p.id)?.kind === "delete")), [pool, verdicts, order]);
  const noDateInPool = pool.filter((p) => p.daysAgo < 0).length;
  // One shared count for the cards, the right box, the Your posts tabs, Totals and Summary.
  // Whole archive: LOADED_TOTALS (the rules the bot loaded) or LOADED_CARDS (an unedited quick card).
  // After other edits on a sample Page, counts wait for Done picking, when the bot recounts the archive.
  const pinsAsLoaded = sameIds(pins, LOADED_KEPT);
  const wholeTotals: LoadedTotals | null = wholeTotalsFor(rules, pins, pool, activeQA, qaUnchanged);
  const countsExact = !LOADED_TOTALS || wholeTotals !== null;
  // 1.2.27 (owner's rule): never show stale numbers that contradict the selection. When a rule can't be counted live
  // (a text, thread or mention rule), the counts show — with "counts update after Done picking" until the bot recounts.
  const shownTotals: LoadedTotals | null = wholeTotals;
  const countsStale = false;
  const scanned = LOADED_TOTALS ? LOADED_TOTALS.scanned : pool.length;
  const matched = shownTotals ? shownTotals.matched : doomed.length;
  const kept = shownTotals ? shownTotals.kept : scanned - matched;
  const noDateCount = shownTotals ? shownTotals.noDate : noDateInPool;
  const keptByRule = pool.filter((p) => verdicts.get(p.id)?.kind === "keep").length;
  const fastCount = shownTotals ? shownTotals.fastCount : doomed.filter((p: Post) => effectiveType(p) !== "repost").length;
  // Counting: the archive is loaded but the bot hasn't put the whole-archive counts on the Page yet.
  // Unpacking: the archive has arrived and the bot is reading it. Progress is counted in the Page from LOAD_STARTED_MS (no mid-load edits).
  const unpacking = phase !== "ready" && LOAD_STARTED_MS > 0;
  const counting = (phase === "ready" && !LOADED_TOTALS && pool.length === 0) || unpacking;
  const postsPending = phase === "ready" && !(LOADED_TOTALS && LOADED_TOTALS.scanned > 0);
  const countsApprox = COUNT_INDEX.g > 1 && shownTotals !== null && shownTotals !== LOADED_TOTALS;
  const fmt = (n: number) => (counting ? "…" : countsExact ? `${countsApprox ? "~" : ""}${n.toLocaleString("en-US")}` : "—");
  // 1.2.27: Review's protected count is the whole archive's (kept by you + kept by a rule), not the sample's.
  const protectedCount = shownTotals ? (shownTotals.protected !== undefined ? shownTotals.protected : -1) : LOADED_TOTALS ? -1 : keptByRule;
  const groupsFromIndex = !(countsExact && wholeTotals === LOADED_TOTALS && LOADED_TOTALS) && !!LOADED_TOTALS;
  const groupNums = countsExact && wholeTotals === LOADED_TOTALS && LOADED_TOTALS ? LOADED_GROUPS : !LOADED_TOTALS ? groupCounts(pool, rules, verdicts) : indexGroupCounts(rules);
  const fastReposts = Math.max(0, matched - fastCount);
  // Signed in, sign-in info statuses would repeat the green line (the setup card covers progress): hide them.
  // Warnings such as "X needs you to sign in again" still show.
  // Step 1 has ONE sign-in element (the line below the setup card), so info statuses never show there; sign-in info
  // statuses ("Sign in to X…", "Waiting for X sign-in", "Signed in…") are hidden on every step. Warnings still show.
  const staleWait = !!PAGE_STATUS && PAGE_STATUS.tone === "info" && ((step === "archive" && SIGNED_IN_HANDLE === "") || /^(Sign in to X|Waiting for X sign-in|Signed in\b)/.test(PAGE_STATUS.lead));
  // Any sign-in warning shows as the neutral "Waiting to sign in" (the Page can't tell a stale one from a new one),
  // and the Archive tab shows the same line until a handle is stamped. The Page never says "sign in again".
  const signInWarn = !!PAGE_STATUS && PAGE_STATUS.tone !== "info" && PAGE_STATUS.tone !== "ok" && /sign[\s-]?in/i.test(`${PAGE_STATUS.lead} ${PAGE_STATUS.text}`);
  const waitSignIn = signInWarn || (step === "archive" && SIGNED_IN_HANDLE === "");
  // Setup banner: what the bot is still filling in, in order. Gone once every item is done.
  const setupItems: Array<{ label: string; done: boolean }> = [
    { label: "Building your Pick screen…", done: PICK_BUILT },
    ...(phase === "ready" ? [{ label: "Counting your posts…", done: !counting }] : []),
    { label: "Adding Review and Run…", done: ALL_BUILT },
    ...(phase === "ready" ? [{ label: "Loading your posts…", done: !postsPending && !counting }] : []),
  ];
  const daily = lane === "fast" ? FAST_LANE_PER_DAY : dailyCap(speed);
  const days = matched === 0 ? 0 : (lane === "fast" ? Math.max(Math.ceil(fastCount / FAST_LANE_PER_DAY), Math.ceil(fastReposts / dailyCap(speed))) : Math.ceil(matched / daily)) + (coolOn ? 1 : 0);
  const fastCost = fastCount * 0.01;
  // 1.2.27: Stop at $ is dollars and cents, 0 to 100,000. Anything else is refused with a message (never zeroed or dropped),
  // and Approve stays off on the Fast lane until it's valid.
  const stopText = spendLimit.trim();
  const stopValid = spendLimit === "" || (/^\d+(\.\d{1,2})?$/.test(stopText) && Number(stopText) <= 100000);
  const limitUsd = spendLimit === "" ? Math.ceil(fastCost) : stopValid ? Math.round(Number(stopText) * 100) / 100 : -1;
  const stopBlocks = lane === "fast" && !stopValid;
  const failedCount = LOADED_FAILED.length;
  const deletedSoFar = LOADED_DELETED;
  const verifiedGone = LOADED_VERIFIED;
  const leftCount = LOADED_LEFT;
  const uncheckedCount = LOADED_UNCHECKED;
  const spentSoFar = deletedSoFar * 0.01;
  const likesTotal = LOADED_LIKES;
  const likesDays = days + Math.ceil((likesOn && likesBm ? 2 : 1) * likesTotal / dailyCap(speed)); // 1.2.51: bookmark-first adds one action per like
  const bookmarksTotal = LOADED_BOOKMARKS;
  const bookmarkDays = (likesOn ? likesDays : days) + Math.ceil(Math.max(0, bookmarksTotal) / dailyCap(speed));
  const followingTotal = LOADED_FOLLOWING;
  const unfollowDays = (bookmarksOn ? bookmarkDays : likesOn ? likesDays : days) + Math.ceil(Math.max(0, followingTotal) / dailyCap(speed));
  const rulesActive = hasActiveRules(rules, activeQA, pins.length);
  // 1.2.50 accounts: pills switch the view instantly from each account's summary; the loaded account keeps the full Page.
  const acctRows = acctPillRows(ACCOUNTS, SIGNED_IN_HANDLE);
  const loadedH = acctNorm(SIGNED_IN_HANDLE);
  const [viewing, setViewing] = useState<string>("");
  const viewAcc = viewing !== "" && viewing !== loadedH ? acctRows.find((x) => acctNorm(x.handle) === viewing) : undefined;
  const viewOther = viewAcc !== undefined;
  // 1.2.51 reading view (Expand) for Health, Analytics and Review: the same content, full width, bigger text, one section at a
  // time if wanted. Nothing remounts, so picks and the Review checks stay as they are; Approve stays in the normal view only.
  const [xv, setXv] = useState(false);
  const [xsecs, setXsecs] = useState<string[]>([]);
  const [xsel, setXsel] = useState("");
  const xvBack = useRef<{ y: number; el: HTMLElement | null }>({ y: 0, el: null });
  const xvClose = useRef<HTMLButtonElement | null>(null);
  const xvOk = step === "health" || step === "analytics" || step === "review";
  const openXv = () => { xvBack.current = { y: window.scrollY, el: document.activeElement as HTMLElement | null }; setXsel(""); setXv(true); };
  const closeXv = () => {
    setXv(false);
    const b = xvBack.current;
    setTimeout(() => {
      window.scrollTo(0, b.y);
      const back = b.el && b.el !== document.body && b.el.isConnected ? b.el : (Array.from(document.querySelectorAll(".xpc-xv-hide button")) as HTMLElement[]).find((e) => e.offsetParent !== null) || null;
      if (back && back.focus) back.focus({ preventScroll: true });
    }, 0);
  };
  useEffect(() => {
    if (!xv) return;
    const key = (e: KeyboardEvent) => { if (e.key === "Escape") closeXv(); };
    document.addEventListener("keydown", key);
    const ov = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    setTimeout(() => { if (xvClose.current) xvClose.current.focus(); }, 0);
    return () => { document.removeEventListener("keydown", key); document.body.style.overflow = ov; };
  }, [xv]);
  useEffect(() => { if (xv && !xvOk) setXv(false); }, [step]);
  useEffect(() => {
    if (!xv) { setXsecs([]); return; }
    const t = setTimeout(() => {
      const box = document.querySelector(".xpc-xv");
      const out: string[] = [];
      if (box) box.querySelectorAll("[data-xsec]").forEach((el) => { const l = el.getAttribute("data-xsec") || ""; if (l && !(el.parentElement && el.parentElement.closest("[data-xsec]")) && out.indexOf(l) < 0) out.push(l); });
      setXsecs(out);
      setXsel((v) => (out.indexOf(v) >= 0 ? v : ""));
    }, 0);
    return () => clearTimeout(t);
  }, [xv, step, viewing]);
  const acctColorOf = (h: string): string => { const i = acctRows.findIndex((x) => acctNorm(x.handle) === acctNorm(h)); return acctColor(i >= 0 ? acctRows[i] : undefined, i >= 0 ? i : 0); };
  const loadedColor = acctColorOf(SIGNED_IN_HANDLE);
  // 1.2.49 Projected outcome (estimates): recomputed on every rule, Keep or goal change; "since your last change" compares with the snap before the latest edit.
  const projItems = useMemo(() => [...(LOADED_GOAL ? LOADED_GOAL.items : []), ...goalItems.filter((i) => !(LOADED_GOAL && LOADED_GOAL.items.some((j) => j.id === i.id)))], [goalItems]);
  const projNow = useMemo(() => projSnap(counting || !countsExact ? -1 : matched, counting || !countsExact ? -1 : kept, counting ? -1 : protectedCount, days, projItems, rules, pins), [counting, countsExact, matched, kept, protectedCount, days, projItems, rules, pins]);
  const projKey = JSON.stringify(projNow);
  // "Since your last change" compares with the settled snap from just before the latest edit, so an edit that changes nothing says so (never an older change).
  const projEdit = JSON.stringify([rules, pins, projItems.map((i) => i.id)]);
  const projLast = useRef(projKey);
  const [projBase, setProjBase] = useState<{ edit: string; base: string }>({ edit: projEdit, base: projKey });
  useEffect(() => {
    if (projEdit !== projBase.edit) setProjBase({ edit: projEdit, base: projLast.current });
  }, [projEdit]);
  // Runs after the edit effect above, so the base is always the snap from the render before the edit (unknown counts stay "—", never stale).
  useEffect(() => {
    projLast.current = projKey;
  }, [projKey]);
  const projDeltaNow = useMemo(() => (projBase.edit === projEdit ? projDelta(JSON.parse(projBase.base) as ProjSnap, projNow) : []), [projBase, projEdit, projKey]);
  const projEl = (id: string) => (phase === "ready" ? <ProjectedPanel id={id} snap={projNow} delta={projDeltaNow} fmt={fmt} finish={finishDate(days)} exact={countsExact && !counting} /> : null);

  // 1.2.41: a built-in word's count is the whole-archive count the bot wrote (COUNT_INDEX.wordCounts, full text, long posts too);
  // any other word, or a Page the bot has not written that count to yet, counts the loaded sample.
  const wordCount = (word: string, textOf: (p: Post) => string): number => {
    const b = builtInWord(word) || riskyWord(word);
    if (b && COUNT_INDEX.g > 0 && COUNT_INDEX.wordCounts) return COUNT_INDEX.wordCounts[b] || 0;
    return pool.filter((p) => wordHit(textOf(p), word)).length;
  };
  const foundWordRows = useMemo(() => {
    const lookFor = Array.from(new Set([...rules.deleteWords, ...ignoredWords]));
    return lookFor
      .map((word) => ({
        word,
        count: wordCount(word, matchText),
        checked: rules.deleteWords.includes(word),
      }))
      .filter((row) => row.count > 0)
      .sort((a, b) => b.count - a.count || a.word.localeCompare(b.word));
  }, [pool, rules.deleteWords, ignoredWords]);
  // 1.2.41: every word the owner typed under "Add your own words or hashtags" shows as a removable chip right below the box, even a
  // built-in word with no matches (so it never looks refused), plus any saved non-built-in word. A word already shown as a found-word
  // chip above is left out, so no word appears twice (any letter case).
  const customDeleteWords = (() => {
    const seen = new Set(foundWordRows.map((row) => row.word.toLowerCase()));
    const out: string[] = [];
    const live = (w: string) => rules.deleteWords.some((x) => x.toLowerCase() === w.toLowerCase());
    for (const w of [...typedDeleteWords.filter(live), ...rules.deleteWords.filter((w) => builtInWord(w) === "" && !(riskyOn && riskyWord(w) !== ""))]) {
      if (seen.has(w.toLowerCase())) continue;
      seen.add(w.toLowerCase());
      out.push(w);
    }
    return out;
  })();
  const removeDeleteWord = (w: string) => {
    const l = w.toLowerCase();
    setTypedDeleteWords(typedDeleteWords.filter((x) => x.toLowerCase() !== l));
    // A built-in word the Profanity and slurs toggle still covers stays on; the chip only goes away. Every other word comes out of the rules.
    if (rules.deleteSlurs && builtInWord(w) !== "") return;
    upd({ deleteWords: rules.deleteWords.filter((x) => x.toLowerCase() !== l) });
  };

  // 1.2.37: Search handles looks through every account in the archive (REPLY_COUNTS / REPOST_COUNTS, written with the
  // counts), plus any in the loaded sample, so a match is never limited to the quick-pick chips.
  const replyChoices = useMemo(() => {
    const m = new Map<string, HandleRow>();
    for (const row of countRows(REPLY_COUNTS)) m.set(handleOf(row.handle), row);
    for (const p of pool) {
      if (p.type !== "reply" || !p.replyTo) continue;
      const have = m.get(handleOf(p.replyTo));
      m.set(handleOf(p.replyTo), { handle: p.replyTo, count: have ? have.count : 0 });
    }
    return Array.from(m.values());
  }, [pool]);

  const repostChoices = useMemo(() => {
    const m = new Map<string, HandleRow>();
    for (const row of countRows(REPOST_COUNTS)) m.set(handleOf(row.handle), row);
    for (const p of pool) {
      if (p.type !== "repost" || !p.repostOf) continue;
      const have = m.get(handleOf(p.repostOf));
      m.set(handleOf(p.repostOf), { handle: p.repostOf, count: have ? have.count : 0 });
    }
    return Array.from(m.values());
  }, [pool]);

  const repostLine = useMemo(() => repostPickLine(rules.repostOf, REPOST_COUNTS), [rules.repostOf]);

  const topReplied = useMemo(() => {
    const rows = countRows(REPLY_COUNTS);
    if (rows.length > 0) return rows.slice(0, 8);
    const m = new Map<string, number>();
    for (const p of pool) if (p.type === "reply" && p.replyTo) m.set(p.replyTo, (m.get(p.replyTo) || 0) + 1);
    return Array.from(m.entries())
      .map(([handle, count]) => ({ handle, count }))
      .sort((a, b) => b.count - a.count || a.handle.localeCompare(b.handle))
      .slice(0, 8);
  }, [pool]);

  const topReposted = useMemo(() => countRows(REPOST_COUNTS).slice(0, 6), []);

  const goalLive = goalIds.filter((id) => { const it = goalItems.find((i) => i.id === id); return !!it && goalFollowed(it, rules, pins); });
  const handoffCode = (kind: "picks" | "approve" | "export"): string => {
    const diff: Record<string, unknown> = {};
    (Object.keys(BASE) as Array<keyof Rules>).forEach((k) => {
      if (JSON.stringify(rules[k]) !== JSON.stringify(BASE[k])) diff[k] = rules[k];
    });
    const body = { v: 1, h: handleOf(SIGNED_IN_HANDLE), q: qaUnchanged ? activeQA : "", r: diff, k: pins, l: lane, p: speed, c: coolOn, s: lane === "fast" && limitUsd >= 0 ? limitUsd : undefined, lk: likesOn, lb: likesOn && likesBm ? true : undefined, bm: bookmarksOn, uf: unfollowOn, er: errorReports, a: kind === "approve" ? matched : 0, n: countsExact ? matched : -1, x: kind === "export" ? 1 : 0, b: kind === "approve" && LOADED_BATCH ? LOADED_BATCH : undefined, g: goalLive.length ? goalLive : undefined };
    return `XPC1.${toB64(JSON.stringify(body))}`;
  };
  const goalUse = (items: GoalItem[], d: string, k: string[]) => {
    const a = goalApply(rules, items, d, k, pins);
    setGoalPrev({ rules, pins });
    setRules(a.rules);
    setPins(a.pins);
    setActiveQA("");
    setGoalItems(items);
    setGoalIds([d, ...k].filter(Boolean));
    goStep("pick");
  };
  const goalCodeFor = (items: GoalItem[], d: string, k: string[]): string => {
    const a = goalApply(rules, items, d, k, pins);
    const diff: Record<string, unknown> = {};
    (Object.keys(BASE) as Array<keyof Rules>).forEach((key) => {
      if (JSON.stringify(a.rules[key]) !== JSON.stringify(BASE[key])) diff[key] = a.rules[key];
    });
    return "XPC1." + toB64(JSON.stringify({ v: 1, h: handleOf(SIGNED_IN_HANDLE), q: "", r: diff, k: a.pins, l: lane, p: speed, c: coolOn, s: lane === "fast" && limitUsd >= 0 ? limitUsd : undefined, lk: likesOn, lb: likesOn && likesBm ? true : undefined, bm: bookmarksOn, uf: unfollowOn, er: errorReports, a: 0, n: -1, x: 0, g: [d, ...k].filter(Boolean) }));
  };
  const goalUndo = () => {
    const u = goalUndoApply(goalPrev || { rules: BASE, pins: LOADED_KEPT }, rules, pins, goalItems, goalIds);
    setRules(u.rules);
    setPins(u.pins);
    setGoalIds([]);
    setGoalPrev(null);
  };
  const toGoals = () => {
    memoSet("xpc-an-sub", "goals");
    goStep("analytics");
  };
  // 1.2.35: remember what Done picking sent, so a bot write-back of those same picks keeps later changes (see the memo restore).
  const markSent = () => {
    sentPicks.current = { rules, qa: qaUnchanged ? activeQA : "", pins };
    if (PAGE_ID !== "000000000000") memoSet(storeKey, JSON.stringify({ stamp: storeStamp, rules, qa: activeQA, pins, sent: sentPicks.current }));
  };
  // 1.2.35: picks differ from the ones the bot loaded (and froze). Approve stays off until Done picking is tapped again.
  const picksLoaded = LOADED_RULES !== null || LOADED_QA !== "" || LOADED_KEPT.length > 0;
  const picksChanged = picksLoaded && !(rulesEqual(rules, LOADED_RULES || BASE) && (activeQA === LOADED_QA || (qaUnchanged ? activeQA : "") === LOADED_QA) && sameIds(pins, LOADED_KEPT));
  const batchReady = LOADED_BATCH !== null && !picksChanged && countsExact && LOADED_BATCH.n === matched;
  // 1.2.46: once a run started or finished, Review says so; Approve comes back only with a fresh, saved and checked list.
  const ranAlready = runPhase !== "idle" && !batchReady;
  // One copy pattern for every Copy button: try the clipboard; if the frame blocks it, select the shown text instead.
  const doCopy = (id: string, text: string) =>
    copyText(text, (ok: boolean) => {
      setCopyState((m) => ({ ...m, [id]: ok ? "ok" : "manual" }));
      if (!ok) selectText(id);
    });
  const copyLabel = (id: string, idle: string) => (copyState[id] === "ok" ? "Copied" : copyState[id] === "manual" ? "Selected: press copy" : idle);
  const copyHint = (id: string) =>
    copyState[id] === "manual" ? <div style={{ fontSize: 12.5, color: theme.text.tertiary, lineHeight: 1.45 }}>Copying is blocked here, so the text is selected. Press Ctrl+C or Cmd+C, or long-press and Copy.</div> : null;
  const phraseBox = (id: string, text: string) => (
    <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 8 }}>
      <span id={id} style={{ fontFamily: theme.font.mono, fontSize: 13, padding: "4px 10px", borderRadius: 8, border: `1px solid ${theme.border.default}`, background: theme.bg.base, color: theme.text.primary, userSelect: "all" }}>{text}</span>
      <Button label={copyLabel(id, "Copy")} onClick={() => doCopy(id, text)} />
    </div>
  );
  const setCopied = (v: boolean) => {
    if (!v) setCopyState((m) => {
      const n = { ...m };
      delete n["xpc-code"];
      return n;
    });
  };
  const copied = copyState["xpc-code"] === "ok";

  // 1.2.41: "Found in your posts" counts every built-in word (profanity and slurs), over the whole archive once the bot has written
  // the counts (COUNT_INDEX.wordCounts), else over the loaded sample.
  const swearFound = useMemo(
    () =>
      BUILT_IN_WORDS.map((word) => ({ word, count: wordCount(word, SLUR_WORDS.includes(word) ? (p: Post) => p.text : matchText) }))
        .filter((row) => row.count > 0)
        .sort((a, b) => b.count - a.count || a.word.localeCompare(b.word)),
    [pool]
  );
  // 1.2.42: up to 8 flagged old posts from the loaded sample, each with its plain reasons, for review (Keep or Open on X).
  const riskyRows = useMemo(() => pool.map((p) => ({ p, why: riskyReasons(p) })).filter((x) => x.why.length > 0).slice(0, 8), [pool]);
  const riskyIdx = COUNT_INDEX.g > 0 ? COUNT_INDEX.risky : undefined;
  // Slurs found while Profanity and slurs is on show as plain pills (the toggle covers them, so they have no remove button).
  const foundSlurRows = rules.deleteSlurs
    ? swearFound.filter((row) => SLUR_WORDS.includes(row.word) && !foundWordRows.some((r2) => r2.word.toLowerCase() === row.word))
    : [];

  const threadExtraKept = pool.filter((p) => verdicts.get(p.id)?.reason === "Keep rule: part of a kept thread").length;

  const isFullWipe = archiveReady && matched > 0 && (activeQA === "everything" || matched >= 10000 || matched / Math.max(1, scanned) > 0.5);
  const wipePhrase = `DELETE ${matched.toLocaleString("en-US")} POSTS`;
  const wipeMatch = /^DELETE ([\d, ]+) POSTS?$/.exec(wipeConfirm.trim().toUpperCase().replace(/\s+/g, " "));
  const wipeOk = !!wipeMatch && Number(wipeMatch[1].replace(/[, ]/g, "")) === matched;
  useEffect(() => {
    setWipeConfirm("");
  }, [matched]);

  const applyQuick = (id: QAId) => {
    setProtectCustom(false);
    setOlderCustom(false);
    setTimeKindsAuto(false);
    if (activeQA === id) {
      // 1.2.27: tapping the card off brings back the rules from before the card was tapped (not an empty BASE).
      setActiveQA("");
      setRules({ ...(preCardRules.current || BASE), keepWords: rules.keepWords });
      preCardRules.current = null;
      return;
    }
    if (activeQA === "") preCardRules.current = rules;
    // 1.2.27: the tap applies exactly the rules the card counted (the bot's card_rules), e.g. Past era = oldest year + 1.
    const next = rulesForCard(id);
    setActiveQA(id);
    setRules(next);
    if (id === "everything") setOrder("newest");
    setListView("all");
  };

  const toggleGroup = (g: GroupId) => setOpenGroups(openGroups.includes(g) ? openGroups.filter((x) => x !== g) : [...openGroups, g]);
  const togglePin = (id: string) => setPins(pins.includes(id) ? pins.filter((x) => x !== id) : [...pins, id]);

  const toggleFoundWord = (word: string) => {
    if (rules.deleteWords.includes(word)) {
      upd({ deleteWords: rules.deleteWords.filter((x) => x !== word) });
      setTypedDeleteWords(typedDeleteWords.filter((x) => x.toLowerCase() !== word.toLowerCase()));
      if (!ignoredWords.includes(word)) setIgnoredWords([...ignoredWords, word]);
    } else {
      setIgnoredWords(ignoredWords.filter((x) => x !== word));
      if (!rules.deleteWords.includes(word)) upd({ deleteWords: [...rules.deleteWords, word] });
    }
  };

  const addWord = (kind: "keep" | "delete") => {
    const raw = (kind === "keep" ? keepDraft : deleteDraft).trim();
    if (!raw) return;
    const list = kind === "keep" ? rules.keepWords : rules.deleteWords;
    // 1.2.41: a delete word already in the rules (any letter case) is never added twice.
    const have = kind === "keep" ? list.includes(raw) : list.some((x) => x.toLowerCase() === raw.toLowerCase());
    if (!have) upd(kind === "keep" ? { keepWords: [...list, raw] } : { deleteWords: [...list, raw] });
    if (kind === "keep") setKeepDraft("");
    else {
      if (!typedDeleteWords.some((x) => x.toLowerCase() === raw.toLowerCase())) setTypedDeleteWords([...typedDeleteWords, raw]);
      setDeleteDraft("");
      setIgnoredWords(ignoredWords.filter((w) => w !== raw));
    }
  };
  const addPinByLink = () => {
    // 1.2.27: a link the Page can't read says so; an id that isn't in the archive is kept but flagged (it may be newer).
    // 1.2.38: one paste can hold many links or ids; one Keep adds every new one. A single link reads exactly as before.
    const t = pinDraft.trim();
    const got = parseKeepLinks(t);
    if (got.ids.length === 0) {
      setPinNote(t === "" ? "Paste a post link first, like https://x.com/you/status/1234567890123456789." : got.bad.length > 1 ? "Couldn't read any post links there. Paste full links, like https://x.com/you/status/1234567890123456789, one per line." : "Couldn't read a post link there. Paste the full link, like https://x.com/you/status/1234567890123456789.");
      return;
    }
    const mineOf = (who: string) => SIGNED_IN_HANDLE === "" || who === "" || handleOf(who) === handleOf(SIGNED_IN_HANDLE);
    const knownOf = (id: string) => pool.some((p) => p.id === id) || idIndex().rows.has(id);
    const fresh = got.ids.filter((id) => !pins.includes(id));
    if (got.ids.length === 1 && got.bad.length === 0) {
      const id = got.ids[0];
      const who = got.who[0];
      if (pins.includes(id)) setPinNote("That post is already kept.");
      else setPinNote(!mineOf(who) ? `Kept, but that link is to @${who}'s post, not yours, so it was never going to be deleted.` : idIndex().all && !knownOf(id) ? "Kept, but that post isn't in your archive (it may be newer than your archive). The bot checks it when you tap Done picking." : "Kept.");
    } else {
      const foreign = got.ids.filter((id, i) => !pins.includes(id) && !mineOf(got.who[i])).length;
      const unknown = idIndex().all ? got.ids.filter((id, i) => !pins.includes(id) && mineOf(got.who[i]) && !knownOf(id)).length : 0;
      setPinNote(keepLinksNote(fresh.length, got.ids.length - fresh.length, got.bad.length, foreign, unknown));
    }
    if (fresh.length > 0) setPins([...pins, ...fresh]);
    setPinDraft("");
  };

  const scrollPageTop = () => {
    const zero = (el: { scrollTop: number } | null) => {
      if (el) el.scrollTop = 0;
    };
    window.scrollTo({ top: 0, left: 0, behavior: "auto" });
    zero(document.scrollingElement);
    zero(document.documentElement);
    zero(document.body);
    const wrap = document.querySelector(".xpc-wrap");
    if (wrap instanceof HTMLElement) {
      let n: HTMLElement | null = wrap;
      while (n) {
        n.scrollTop = 0;
        n = n.parentElement;
      }
    }
  };

  const scrollToId = (id: string) => {
    const el = document.getElementById(id);
    if (el) el.scrollIntoView({ behavior: "smooth", block: "start" });
  };


  const goStep = (id: Step) => {
    // Archive and Account health are always open. Pick unlocks only after the archive has loaded; Review and Run keep their later gates.
    if (id === "archive" || id === "health" || id === "analytics") setStep(id);
    else if (id === "pick" && PICK_BUILT && archiveReady) setStep(id);
    else if (id === "review" && ALL_BUILT && archiveReady) setStep(id);
    else if (id === "run" && (runPhase !== "idle" || (ALL_BUILT && archiveReady))) setStep(id);
  };

  // 1.2.38: a new whole-archive search from chat opens Pick at its results (once per search; a run in progress is never left).
  useEffect(() => {
    if (!LOADED_SEARCH || START_RUN !== "idle" || !(PICK_BUILT && archiveReady) || PAGE_ID === "000000000000") return;
    const seenKey = `xpc-search-seen-${PAGE_ID}`;
    const stamp = `${LOADED_SEARCH.at}|${LOADED_SEARCH.query}|${LOADED_SEARCH.total}`;
    if (memoGet(seenKey) === stamp) return;
    memoSet(seenKey, stamp);
    setStep("pick");
    setOpenGroups((g: GroupId[]) => (g.includes("keep") ? g : [...g, "keep"]));
    const t = window.setTimeout(() => scrollToId("pick-archive-search"), 260);
    return () => window.clearTimeout(t);
  }, []);

  useEffect(() => {
    let cancelled = false;
    const run = () => {
      if (!cancelled) scrollPageTop();
    };
    run();
    const raf = window.requestAnimationFrame(() => {
      run();
      window.requestAnimationFrame(run);
    });
    const t = window.setTimeout(run, 80);
    return () => {
      cancelled = true;
      window.cancelAnimationFrame(raf);
      window.clearTimeout(t);
    };
  }, [step]);

  const doExport = () => {
    const rows = doomed.map((p) => ({
      id: p.id,
      status_url: statusUrl(p.id),
      posted: monthYear(p.daysAgo),
      type: p.community ? `community ${p.type}` : p.type,
      likes: p.likes,
      replies: p.replies,
      reply_to: maskSsn(p.replyTo || ""),
      matched_rule: maskSsn(verdicts.get(p.id)?.reason || ""),
      about: maskSsn(p.summary),
      text: maskSsn(p.text),
    }));
    if (exportFmt === "json") {
      downloadText("xpc-delete-list.json", JSON.stringify({ scanned, kept, to_delete: matched, posts: rows }, null, 2), "application/json");
      setExportNote(`Downloaded JSON with ${matched} posts.`);
    } else {
      const q = (s: string) => `"${s.replace(/"/g, '""')}"`;
      const header = "id,status_url,posted,type,likes,replies,reply_to,matched_rule,about,text";
      const safe = (s: string) => (/^[=+\-@\t\r]/.test(s) ? `'${s}` : s);
      const lines = rows.map((r) => [`"=""${r.id}"""`, r.status_url, r.posted, r.type, r.likes, r.replies, r.reply_to, q(safe(r.matched_rule)), q(safe(r.about)), q(safe(r.text))].join(","));
      downloadText("xpc-delete-list.csv", [header, ...lines].join("\n"), "text/csv");
      setExportNote(`Downloaded CSV with ${matched} posts.`);
    }
  };

  // Guided order (the user taps every move; no auto-advance): 1 stays the opening tab; 2 after sign-in; 3 Pick only after the archive has loaded; 4 Review once the full page is in; 5 Run later.
  const reviewOpen = archiveReady && ALL_BUILT;
  // One Next: Archive button (side panel on wide screens, bottom bar on phones). It lights up after sign-in. Pick stays locked until the archive is in.
    const primary = ((): { label: string; action: () => void; disabled?: boolean } | null => {
    if (step === "archive") return SIGNED_IN_HANDLE !== "" ? { label: "Next: Account health →", action: () => goStep("health") } : null;
    if (step === "health") {
      if (!archiveReady || !PICK_BUILT) return null;
      return { label: "Next: Pick your rules →", action: () => goStep("pick") };
    }
    if (step === "analytics") return null;
    if (step === "pick") return reviewOpen ? { label: "Next: Review →", action: () => goStep("review") } : null;
    if (step === "review") return null;
    if (failedCount > 0) return { label: "Open failure tray", action: () => scrollToId("run-tray") };
    return null;
  })();

  const signedIn = SIGNED_IN_HANDLE !== "";
  const runPreview = step === "run" && runPhase === "idle";
  const heading = step === "run" && runPhase === "done" ? "Done" : runPreview ? "Run (preview)" : STEP_META[step].heading;
  const hint = step === "run" && runPhase === "done" ? "Here is what was verified, plus optional cleanup on Google and Wayback." : runPreview ? "What you'll see once a cleanup runs. Nothing here deletes anything." : step === "archive" && archiveReady ? "Your archive is loaded." : step === "archive" && unpacking ? "Your archive is here. The bot is loading it now." : STEP_META[step].hint;

  const xvBar = (
    <div className="xpc-xv-bar" role="toolbar" aria-label="Reading view">
      <style>{".xpc-xv{position:fixed;inset:0;z-index:60;overflow:auto;background:" + theme.bg.base + ";padding:0 28px 64px;zoom:1.18;grid-column:1/-1}.xpc-xv-bar{position:sticky;top:0;z-index:3;background:" + theme.bg.base + ";padding:12px 0 10px;margin:0 0 18px;border-bottom:1px solid " + theme.border.default + ";display:flex;flex-direction:column;gap:8px}.xpc-xv-only{display:none}.xpc-xv .xpc-xv-only{display:block}.xpc-xv #rev-approve,.xpc-xv .xpc-xv-hide{display:none!important}.xpc-xv #acct-pills{margin:0}@media (max-width:700px){.xpc-xv{zoom:1.12;padding:0 14px 48px}}" + (xsel ? '.xpc-xv [data-xsec]:not([data-xsec] [data-xsec]):not([data-xsec="' + xsel.replace(/"/g, "") + '"]){display:none!important}' : "")}</style>
      <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
        <div style={{ fontSize: 15, fontWeight: 650, color: theme.text.primary, flex: 1, minWidth: 0 }}>{"Reading view · " + (viewOther ? "Account" : STEP_META[step].label) + " · @" + ((viewAcc ? viewAcc.handle : SIGNED_IN_HANDLE).replace(/^@/, "") || "you")}</div>
        <button ref={xvClose} type="button" onClick={closeXv} aria-label="Close reading view" style={{ border: "1px solid " + theme.border.default, background: theme.bg.subtle, color: theme.text.primary, borderRadius: 8, padding: "6px 12px", fontSize: 14, fontWeight: 600, fontFamily: theme.font.family, cursor: "pointer" }}>Close</button>
      </div>
      {xsecs.length > 1 && (
        <div role="group" aria-label="Sections" style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
          {["", ...xsecs].map((l) => <button key={l || "all"} type="button" aria-pressed={xsel === l} onClick={() => setXsel(l)} style={{ border: "1px solid " + (xsel === l ? theme.border.focus : theme.border.default), background: xsel === l ? theme.fill.accentSubtle : "transparent", color: theme.text.primary, borderRadius: 999, padding: "4px 10px", fontSize: 13, fontFamily: theme.font.family, cursor: "pointer" }}>{l || "All"}</button>)}
        </div>
      )}
      {acctRows.length >= 2 && <AccountPills rows={acctRows} more={ACCOUNTS_MORE} viewing={viewing} loaded={loadedH} narrow={narrow} onView={(h: string) => setViewing(h === loadedH ? "" : h)} />}
    </div>
  );
  const railItems: Array<[string, string]> =
    step === "archive" || step === "health" || step === "analytics"
      ? []
      : step === "pick"
        ? [["pick-quick", "Quick cleanup"], ["pick-rules", "Adjust rules"], ["pick-posts", "Your posts"]]
        : step === "review"
          ? [["rev-totals", "Totals"], ["rev-pace", "How it runs"], ["rev-sample", "Summary"], ["rev-export", "Export and cooling-off"], ["rev-more", "More options"]]
          : runPhase === "done"
            ? [["run-progress", "Result"], ["run-proof", "Proof pass"], ["run-kit", "After-cleanup kit"], ["run-tray", "Failure tray"], ["run-more", "Maintenance"]]
            : runPhase === "idle"
            ? [["run-progress", "Preview"], ["run-proof", "Proof pass"], ["run-kit", "After-cleanup kit"], ["run-tray", "Failure tray"], ["run-more", "Maintenance"]]
            : [["run-progress", "Progress"], ["run-tray", "Failure tray"], ["run-more", "Maintenance"]];

  useEffect(() => {
    const ids = railItems.map(([id]) => id);
    setActiveRail(ids[0] || "");
    const scrollerOf = (el: HTMLElement | null): HTMLElement | null => {
      let n = el?.parentElement ?? null;
      while (n) {
        const style = window.getComputedStyle(n);
        const overflowY = style.overflowY;
        if ((overflowY === "auto" || overflowY === "scroll" || overflowY === "overlay") && n.scrollHeight > n.clientHeight + 4) return n;
        n = n.parentElement;
      }
      return null;
    };
    const update = () => {
      const els: Array<{ id: string; top: number }> = [];
      for (const id of ids) {
        const node = document.getElementById(id);
        if (node) els.push({ id, top: node.getBoundingClientRect().top });
      }
      if (els.length === 0) return;
      const firstNode = document.getElementById(ids[0] || "");
      const box = scrollerOf(firstNode);
      let remain = 0;
      let viewH = window.innerHeight;
      let canScroll = false;
      if (box) {
        viewH = box.clientHeight;
        remain = box.scrollHeight - box.scrollTop - box.clientHeight;
        canScroll = box.scrollHeight - box.clientHeight > 16;
      } else {
        const root = document.scrollingElement || document.documentElement;
        const scrollMax = Math.max(0, root.scrollHeight - window.innerHeight);
        remain = scrollMax - (window.scrollY || root.scrollTop || 0);
        canScroll = scrollMax > 16;
      }
      if (canScroll && remain <= 48) {
        setActiveRail(els[els.length - 1].id);
        return;
      }
      let probe = 140;
      if (canScroll && remain < viewH * 0.55) {
        probe = Math.max(140, viewH - remain - 40);
      }
      let current = els[0].id;
      for (const item of els) {
        if (item.top <= probe) current = item.id;
      }
      setActiveRail(current);
    };
    const box = scrollerOf(document.getElementById(ids[0] || ""));
    const opts: AddEventListenerOptions = { passive: true, capture: true };
    window.addEventListener("scroll", update, opts);
    document.addEventListener("scroll", update, opts);
    window.addEventListener("resize", update);
    if (box) box.addEventListener("scroll", update, opts);
    const raf = window.requestAnimationFrame(update);
    return () => {
      window.cancelAnimationFrame(raf);
      window.removeEventListener("scroll", update, opts);
      document.removeEventListener("scroll", update, opts);
      window.removeEventListener("resize", update);
      if (box) box.removeEventListener("scroll", update, opts);
    };
  }, [step, runPhase]);

  const hTone = (k: string): [string, string] => k === "green" ? [theme.text.success, theme.fill.successSubtle] : k === "yellow" ? [theme.text.warning, theme.fill.warningSubtle] : k === "red" ? [theme.text.danger, theme.fill.dangerSubtle] : [theme.text.tertiary, theme.fill.secondary];
  const hRows = (rows: [string, number][], col: string, unit = "") => {
    const mx = Math.max(1, ...rows.map((r) => r[1]));
    return rows.map(([l, n]) => (
      <div key={l} style={{ display: "grid", gridTemplateColumns: "minmax(90px, 140px) 1fr auto", gap: 8, alignItems: "center", fontSize: 13, color: theme.text.secondary }}>
        <span>{l}</span>
        <div className="xpc-hbar" style={{ background: theme.fill.secondary }}><div style={{ width: Math.round((100 * n) / mx) + "%", background: col }} /></div>
        <span style={{ fontVariantNumeric: "tabular-nums" }}>{n.toLocaleString("en-US") + unit}</span>
      </div>
    ));
  };
  // 1.2.46 pie colors by size (the two largest types got pale tones); 1.2.50: each type has its own fixed medium-to-strong
  // color, the same in both pies and the legend whatever the slice sizes. No pale tones, no bright yellow, no neon green.
  // Colorblind-checked (normal, protan, deutan, tritan) and at least 3:1 against white and the dark Page background.
  const PIE_BY_TYPE: Record<string, string> = { Posts: "#0072B2", Replies: "#D55E00", Reposts: "#009E73", Quotes: "#B5548E", Community: "#8C6D1F" };
  const PIE_FALLBACK = ["#0072B2", "#D55E00", "#009E73", "#B5548E", "#8C6D1F"];
  const pieColors = (labels: string[]) => labels.map((l, k) => PIE_BY_TYPE[l] || PIE_FALLBACK[k % PIE_FALLBACK.length]);
  // Every slice above zero gets at least 8 degrees, with a thin gap between slices, so 4 of 1,970 is still visible.
  const pie = (vals: number[], cols: string[] = PIE_FALLBACK) => {
    const t = vals.reduce((x, y) => x + y, 0);
    if (t <= 0) return theme.fill.secondary;
    const live = vals.filter((v) => v > 0).length;
    const MIN = live > 1 ? 8 : 0;
    const raw = vals.map((v) => (360 * v) / t);
    const nSmall = raw.filter((a) => a > 0 && a < MIN).length;
    const bigSum = raw.filter((a) => a >= MIN).reduce((x, y) => x + y, 0) || 1;
    const room = 360 - MIN * nSmall;
    const ang = raw.map((a) => (a <= 0 ? 0 : a < MIN ? MIN : (a * room) / bigSum));
    const gap = live > 1 ? 1.2 : 0;
    let acc = 0;
    const stops: string[] = [];
    ang.forEach((a, k) => {
      if (a <= 0) return;
      const a0 = acc;
      acc += a;
      stops.push(cols[k] + " " + a0 + "deg " + Math.max(a0, acc - gap) + "deg");
      if (gap > 0) stops.push(theme.bg.elevated + " " + Math.max(a0, acc - gap) + "deg " + acc + "deg");
    });
    return "conic-gradient(" + stops.join(", ") + ")";
  };
  const panel: CSSProperties = {
    borderRadius: 16,
    border: `1px solid ${theme.border.default}`,
    background: theme.bg.subtle,
    padding: 24,
  };
  const subhead: CSSProperties = { fontSize: 17, fontWeight: 650, margin: "0 0 4px", color: theme.text.primary };
  const subhint: CSSProperties = { fontSize: 13, color: theme.text.tertiary, margin: "0 0 14px", lineHeight: 1.45 };
  const fortressDrop = (key: "phone" | "email", name: string, brief: string, items: Array<[string, string]>) => {
    const url = key === "phone" ? PHONE_FORTRESS_URL : EMAIL_FORTRESS_URL;
    const open = fortressOpen[key];
    const more = fortressMore[key];
    const link = <TextLink href={url}>{`Get ${name}`}</TextLink>;
    return (
      <div style={{ borderTop: `1px solid ${theme.border.subtle}`, paddingTop: 10 }}>
        <button type="button" aria-expanded={open} onClick={() => setFortressOpen((s) => ({ ...s, [key]: !s[key] }))} style={{ all: "unset", cursor: "pointer", fontSize: 15, fontWeight: 650, color: theme.text.accent, lineHeight: 1.45 }}>
          {`${open ? "▾" : "▸"} ${name}`}
        </button>
        {open && (
          <div style={{ marginTop: 8, display: "flex", flexDirection: "column", gap: 8, alignItems: "flex-start" }}>
            <div style={{ fontSize: 14, color: theme.text.secondary, lineHeight: 1.5 }}>{brief}</div>
            <div>{link}</div>
            <button type="button" aria-expanded={more} onClick={() => setFortressMore((s) => ({ ...s, [key]: !s[key] }))} style={{ all: "unset", cursor: "pointer", fontSize: 13, fontWeight: 600, color: theme.text.accent, lineHeight: 1.45 }}>
              {more ? "Less info" : "More info"}
            </button>
            {more && (
              <div style={{ width: "100%" }}>
                <ul style={{ margin: 0, paddingLeft: 18, fontSize: 13, color: theme.text.secondary, lineHeight: 1.5 }}>
                  {items.map(([label, text]) => (
                    <li key={label} style={{ marginBottom: 6 }}>
                      <span style={{ fontWeight: 650, color: theme.text.primary }}>{label + ": "}</span>
                      {text}
                    </li>
                  ))}
                </ul>
                <div style={{ marginTop: 8 }}>{link}</div>
              </div>
            )}
          </div>
        )}
      </div>
    );
  };
  const tapLine = (sentence: string) => (
    <div style={{ fontSize: 14, color: theme.text.secondary, lineHeight: 1.5, marginTop: 10 }}>{sentence}</div>
  );
  const xDownloadLink = (
    <div style={{ fontSize: 13, color: theme.text.secondary, marginTop: 10, lineHeight: 1.45 }}>
      Or request it yourself on <TextLink href="https://x.com/settings/download_your_data">X's Download your data page</TextLink> (opens in your own browser).
    </div>
  );
  const recentOnlyOffer = (
    <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
      <div style={{ fontSize: 14, color: theme.text.secondary, lineHeight: 1.5 }}>Optional, while you wait for the archive: start with your recent posts only (about the last 3,200). This is not your full history, and it still needs a preview and one Approve.</div>
      <div>
        {tapLine("Start with recent posts only with the tap card in the chat.")}
      </div>
    </div>
  );
  const dataGoesItems = [
          { label: "Sign-in", value: "To fetch your archive and later delete posts, you sign in to X once, yourself, in the bot's own browser. The bot never sees your password, and you can sign out of X anytime." },
          { label: "Your archive", value: "A copy is stored on the bot's computer so it can build your list and carry out the deletes you approve. Media files in the ZIP (the photos and videos themselves) are not imported. Posts that include photos or videos can still be in your cleanup list, and those photos and videos are deleted with the post." },
          { label: "Sharing", value: "None of your data or information is sold, or shared with third parties or anyone else. The only thing the bot sends to its publisher is the optional anonymous error report below." },
          { label: "Reports", value: (
            <>
              <div>Optional, and off until you say yes. At your first cleanup (or the next one, if you already use X Post Cleaner and haven't been asked), before anything is deleted, you choose whether X Post Cleaner may send its publisher a short anonymous report when a run stops, plus a brief note when one finishes: the version, mode and speed, why it stopped, rounded counts and run time, and only the day it arrives (no time). Never your handle, posts, links or keys. The toggle under this note starts off. Turn it on to say yes, send error reports. Leaving it off does not turn off a yes you already gave. Say "show my error reports" to see exactly what was sent, "start error reports" to turn them on in chat, or "stop error reports" to turn them off.</div>
              <div style={{ marginTop: 8 }}>
                <Toggle label="Yes, send error reports" value={errorReports} onChange={setErrorReports} />
                <div style={{ fontSize: 13, color: theme.text.tertiary, lineHeight: 1.45, marginTop: 4 }}>Off by default. Turn it on to send anonymous error reports.</div>
              </div>
            </>
          ) },
          { label: "Deletes", value: "Deletes happen only after you approve your cleanup list." },
          { label: "After the run", value: "Taking posts off X does not take them off the rest of the internet. After the run, we offer to delete the archive copy from the bot's computer, and we can help with leftover copies on Google and the Wayback Machine." },
  ];
  const whatToExpect = (
    <>
      <div style={subhead}>What to expect</div>
      <ul style={{ margin: 0, paddingLeft: 18, fontSize: 14, color: theme.text.secondary, lineHeight: 1.55 }}>
        {archiveReady ? (
          <li style={{ marginBottom: 6 }}>{`Your archive is loaded, so there's nothing left to wait for here.${ARCHIVE_SIZE_LABEL !== "" ? ` It was ${ARCHIVE_SIZE_LABEL}.` : ""}`}</li>
        ) : unpacking ? (
          <li style={{ marginBottom: 6 }}>{`The bot is loading your archive now. The progress bar above shows how much time is left.${ARCHIVE_SIZE_LABEL !== "" ? ` Yours is ${ARCHIVE_SIZE_LABEL}.` : ""}`}</li>
        ) : (
          <>
            <li style={{ marginBottom: 6 }}>X usually takes a few hours to a couple of days to get your archive ready.</li>
            <li style={{ marginBottom: 6 }}>{`When the bot starts loading your archive, a progress bar here shows how much time is left.${ARCHIVE_SIZE_LABEL !== "" ? ` Yours is ${ARCHIVE_SIZE_LABEL}.` : ""}`}</li>
          </>
        )}
        <li style={{ marginBottom: 6 }}>Likes and bookmarks: optional cleanup, off until you turn it on. They run in the slower browser lane, not the Fast API lane.</li>
        <li style={{ marginBottom: 6 }}>Rolling auto-delete: optional. You can keep only the last 30, 90, or 365 days. Off until you turn it on.</li>
        <li style={{ marginBottom: 6 }}>Proof pass: after approved deletes, we check now, in 2 days, and in 7 days that they are gone.</li>
        <li style={{ marginBottom: 6 }}>After-cleanup kit: optional help with Google Remove Outdated Content and a Wayback request. We prepare the list and the draft; you sign in to Google and you hit Send. No outcome is guaranteed.</li>
      </ul>
    </>
  );
  const progressBar = (label: string, pct: number) => (
    <div key={label}>
      <div style={{ display: "flex", justifyContent: "space-between", fontSize: 13, color: theme.text.secondary, marginBottom: 4 }}>
        <span>{label}</span>
        <span>{pct >= 100 ? "Done" : pct < 0 ? "Waiting" : `${Math.round(pct)}%`}</span>
      </div>
      <div style={{ height: 8, borderRadius: 999, background: theme.fill.secondary, overflow: "hidden" }}>
        <div style={{ width: `${Math.max(0, Math.min(100, pct))}%`, height: "100%", background: pct >= 100 ? theme.text.success : theme.text.accent }} />
      </div>
    </div>
  );
  const codePanel = (lead: string, code: string, why: string = "You don't need to leave this Page. The bot reads the code, recounts your whole archive, and saves your picks.") => (
    <div id="xpc-code-box" role="status" style={{ ...panel, padding: 18, display: "flex", flexDirection: "column", gap: 10, border: `1.5px solid ${theme.border.focus}`, background: theme.fill.accentSubtle }}>
      <style>{`
        @keyframes xpc-pulse { 0%, 100% { opacity: 0.55; } 50% { opacity: 1; } }
        .xpc-setup-step { animation: xpc-pulse 1.6s ease-in-out infinite; }
        @media (prefers-reduced-motion: reduce) { .xpc-setup-step { animation: none; } }
        @keyframes xpc-nudge { 0%, 100% { transform: translateY(0); opacity: 0.65; } 50% { transform: translateY(6px); opacity: 1; } }
        .xpc-down { animation: xpc-nudge 1.4s ease-in-out infinite; }
        @media (prefers-reduced-motion: reduce) { .xpc-down { animation: none; } }
      `}</style>
      <div style={{ fontSize: 16, fontWeight: 650, color: theme.text.primary }}>Copy this and paste it in the chat box below</div>
      <div style={{ fontSize: 13, color: theme.text.secondary, lineHeight: 1.5 }}>{`${lead} ${why}`}</div>
      <div style={{ fontFamily: "ui-monospace, monospace", fontSize: 12, wordBreak: "break-all", padding: 10, borderRadius: 8, background: theme.bg.base, border: `1px solid ${theme.border.default}`, color: theme.text.primary, userSelect: "all" }} id="xpc-code">{code}</div>
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
        <Button label={copyLabel("xpc-code", "Copy")} variant="primary" onClick={() => doCopy("xpc-code", code)} />
        <Button label="Close" variant="quiet" onClick={() => { setHandoff(""); setCopied(false); }} />
      </div>
      {copyHint("xpc-code")}
      {atEnd && (
      <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 2, marginTop: 4, color: theme.text.accent }}>
        <span style={{ fontSize: 13, fontWeight: 600, color: theme.text.primary }}>{copied ? "Copied. Now paste it in the chat box." : "Copy this and paste it in the chat box"}</span>
        <svg className="xpc-down" width="18" height="28" viewBox="0 0 18 28" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
          <path d="M9 2 V25" />
          <path d="M3 19 L9 25 L15 19" />
        </svg>
      </div>
      )}
    </div>
  );
  // The arrow stays hidden until the owner reaches the end of the step (sentinel in view).
  useEffect(() => {
    setAtEnd(false);
    if (handoff === "") return;
    const el = document.getElementById("xpc-step-end");
    if (!el) return;
    if (typeof IntersectionObserver !== "undefined") {
      const io = new IntersectionObserver((entries) => {
        if (entries.some((e) => e.isIntersecting)) setAtEnd(true);
      });
      io.observe(el);
      return () => io.disconnect();
    }
    const check = () => {
      if (el.getBoundingClientRect().top <= window.innerHeight) setAtEnd(true);
    };
    check();
    const opts: AddEventListenerOptions = { passive: true, capture: true };
    window.addEventListener("scroll", check, opts);
    return () => window.removeEventListener("scroll", check, opts);
  }, [handoff, step]);
  const paceSafetyNote = (
    <ul style={{ margin: 0, paddingLeft: 18, fontSize: 14, color: theme.text.secondary, lineHeight: 1.45 }}>
      <li style={{ marginBottom: 6 }}>Soft stops (rate limits, cooldowns) restart on their own, with nothing deleted twice. If that happens twice in one day, the run continues the next day one pace slower.</li>
      <li style={{ marginBottom: 6 }}>But every limit or warning adds to X's record of your account. Repeated ones can turn into temporary locks, phone or ID checks, or a suspension.</li>
      <li style={{ marginBottom: 6 }}>A lock or verification check needs you to step in. We'll tell you right away, and the run resumes after you clear it. A suspension can't be undone by us.</li>
      <li style={{ marginBottom: 6 }}>That's why steady is usually faster overall than fast with stops.</li>
      <li>Pace options: Steady 100/day (default), Faster 200/day, Fastest ~350/day (higher chance of limits and checks).</li>
    </ul>
  );
  const markStyle: CSSProperties = {
    background: theme.fill.accentSubtle,
    color: theme.text.primary,
    borderRadius: 3,
    padding: "0 2px",
    fontWeight: 650,
  };

  const chip = (label: string, onRemove: () => void, key?: string) => (
    <button
      key={key || label}
      type="button"
      onClick={onRemove}
      title="Remove"
      style={{ borderRadius: 999, padding: "5px 12px", background: "#1F2A37", border: "1px solid #1F2A37", color: "#FFFFFF", fontSize: 13, fontFamily: theme.font.family, cursor: "pointer" }}
    >
      {label} ×
    </button>
  );

  const timeSummary =
    rules.timeMode === "none"
      ? "No time range picked"
      : rules.timeMode === "all"
        ? "From the beginning"
        : rules.timeMode === "older"
          ? rules.olderDate
            ? `Before ${formatIsoDate(rules.olderDate)}`
            : `Older than ${spanLabel(rules.olderDays)}`
          : `${rules.yearFrom}–${rules.yearTo}`;
  const typeList = [rules.posts ? "Posts" : "", rules.replies ? "Replies" : "", rules.reposts ? "Reposts" : "", ARCHIVE_CAPS.hasQuoteFields && rules.quotes ? "Quotes" : "", rules.community ? "Community" : ""].filter(Boolean);
  const allTypesCount = ARCHIVE_CAPS.hasQuoteFields ? 5 : 4;
  const groupSummary: Record<GroupId, string> = {
    when: `${timeSummary}${rules.protectDate ? ` · never touch on or after ${formatIsoDate(rules.protectDate)}` : rules.protectDays > 0 ? ` · never the last ${spanLabel(rules.protectDays)}` : ""}`,
    kind: `${typeList.length === allTypesCount ? "All types" : typeList.join(", ") || "No types"}${hasMediaFilter(rules) ? ` · ${contentOnLabels(rules).join(", ") || "no content types"}` : ""}${repostList(rules.repostOf).length === 1 ? ` · undo my reposts of @${repostList(rules.repostOf)[0]}` : repostList(rules.repostOf).length > 1 ? ` · undo my reposts of ${repostList(rules.repostOf).length} accounts` : ""}`,
    engage:
      [rules.postsLikesMax >= 0 ? (rules.postsLikesMax === 0 ? "posts with zero likes" : `posts with at most ${pl(rules.postsLikesMax, "like", "likes")}`) : "", rules.repliesLikesMax >= 0 ? (rules.repliesLikesMax === 0 ? "replies with zero likes" : `replies with at most ${pl(rules.repliesLikesMax, "like", "likes")}`) : "", rules.replyHandles.length === 1 ? `replies to or mentions of @${rules.replyHandles[0]}` : rules.replyHandles.length > 1 ? `replies to or mentions of ${rules.replyHandles.length} accounts` : ""].filter(Boolean).join(" · ") || "No likes rule",
    words:
      [rules.deleteWords.length ? `${rules.deleteWords.length} delete word${rules.deleteWords.length > 1 ? "s" : ""}` : "", rules.keepWords.length ? `${rules.keepWords.length} keep word${rules.keepWords.length > 1 ? "s" : ""}` : ""].filter(Boolean).join(" · ") || "None set",
    keep: `${pins.length} picked by you${ARCHIVE_CAPS.hasPinFlag && rules.keepProfilePin ? " · profile post" : ""}${rules.keepThreads ? (threadExtraKept ? ` · whole threads on (${threadExtraKept} extra)` : " · whole threads on") : ""}${rules.keepMedia ? " · photos/art on" : ""}`,
    more: [ARCHIVE_CAPS.hasReplyCount && rules.repliesMax >= 0 ? (rules.repliesMax === 0 ? "no replies received" : `${rules.repliesMax} or fewer replies received`) : "", rules.skipMentions ? "skip extra @mentions" : ""].filter(Boolean).join(" · ") || (!ARCHIVE_CAPS.hasReplyCount ? "Replies received not available from this archive" : "None set"),
  };

  const listViewOptions: SegmentedOption<ListView>[] = [
    // 1.2.27: a count that isn't live shows a dash (as in the summary box), never a missing or stale number.
    { value: "all", label: counting ? "All —" : "All", count: counting ? undefined : scanned },
    { value: "delete", label: countsExact && !counting ? "Will delete" : "Will delete —", count: countsExact && !counting ? matched : undefined },
    { value: "keep", label: countsExact && !counting ? "Staying" : "Staying —", count: countsExact && !counting ? kept : undefined },
  ];
  const groupLine = (id: GroupId): string => {
    if (counting) return id === "more" ? "" : "Counting…";
    if (phase !== "ready") return id === "more" ? "" : "Count after archive loads";
    if (!groupNums) return id === "more" ? "" : "Count updates after Done picking";
    const n = groupNums[id];
    if (!n) return groupsFromIndex && ((id === "words" && (rules.deleteWords.length > 0 || rules.deleteSlurs)) || (id === "kind" && hasDeleteScope({ ...BASE, timeMode: "all", posts: rules.posts, replies: rules.replies, selfReplies: rules.selfReplies, reposts: rules.reposts, quotes: rules.quotes, community: rules.community }))) ? "Count updates after Done picking" : "";
    if (id === "engage") {
      const parts = [n[0] >= 0 ? pl(n[0], "post", "posts") : "", n[1] >= 0 ? pl(n[1], "reply", "replies") : ""].filter(Boolean);
      const one = parts.length === 1 && (n[0] >= 0 ? n[0] : n[1]) === 1;
      const extra = [n[1] >= 0 && (n[2] || 0) > 0 ? `${pl(n[2], "reply to you isn't", "replies to you aren't")} in this count` : "", (n[0] >= 0 || n[1] >= 0) && (n[3] || 0) > 0 ? `${pl(n[3], "community post isn't", "community posts aren't")} in this count` : ""].filter(Boolean);
      return [...(parts.length ? [`${parts.join(" · ")} ${one ? "matches" : "match"} this rule alone`] : []), ...extra].join(" · ");
    }
    if (id === "keep") return `${pl(n[0], "post", "posts")} kept`;
    return `${pl(n[0], "post", "posts")} ${n[0] === 1 ? "matches" : "match"} this rule alone`;
  };
  // 1.2.26: why the replies card is smaller than Review's Replies row (replies to yourself stay with your threads).
  const repliesAllRow = LOADED_TOTALS ? LOADED_TOTALS.byType.find((row) => row[0] === "Replies") : undefined;
  const repliesAll = repliesAllRow && /^\d+$/.test(repliesAllRow[1]) && /^\d+$/.test(repliesAllRow[2]) ? Number(repliesAllRow[1]) + Number(repliesAllRow[2]) : -1;
  const repliesLeftOut = repliesAll >= 0 && qaCounts.replies !== undefined ? repliesAll - qaCounts.replies : 0;
  const repliesLeftOutNote = repliesLeftOut > 0 ? ` · ${repliesLeftOut.toLocaleString("en-US")} ${repliesLeftOut === 1 ? "reply" : "replies"} to yourself${pins.length ? " or marked Keep" : ""} ${repliesLeftOut === 1 ? "isn't" : "aren't"} counted` : "";
  const deletingKinds = [rules.posts ? "posts" : "", rules.replies ? "replies" : "", rules.reposts ? "reposts" : "", ARCHIVE_CAPS.hasQuoteFields && rules.quotes ? "quote posts" : "", rules.community ? "community posts" : ""].filter(Boolean);
  const keepingKinds = [!rules.posts ? "posts" : "", !rules.replies ? "replies" : "", !rules.reposts ? "reposts" : "", ARCHIVE_CAPS.hasQuoteFields && !rules.quotes ? "quote posts" : "", !rules.community ? "community posts" : ""].filter(Boolean);
  const deletingLine = noContentFilter(rules) ? deletingKinds : [...deletingKinds, ...contentOnLabels(rules)];
  const keepingLine = noContentFilter(rules) ? keepingKinds : [...keepingKinds, ...contentOffLabels(rules)];

  const packed: Partial<Record<GroupId, ReturnType<typeof Text>>> = {};
  const groupBox = (id: GroupId, title: string, body: ReturnType<typeof Text>) => {
    const open = openGroups.includes(id);
    packed[id] = (
      <div key={id} id={`rules-${id}`} style={{ borderRadius: 14, border: `1px solid ${theme.border.default}`, background: theme.bg.subtle }}>
        <button
          type="button"
          onClick={() => toggleGroup(id)}
          aria-expanded={open}
          style={{ display: "flex", width: "100%", alignItems: "center", gap: 12, padding: "14px 18px", background: "transparent", border: 0, cursor: "pointer", textAlign: "left", fontFamily: theme.font.family, color: theme.text.primary }}
        >
          <span style={{ fontSize: 13, color: theme.text.tertiary, width: 12 }}>{open ? "▾" : "▸"}</span>
          <span style={{ flex: 1, minWidth: 0 }}>
            <span style={{ display: "block", fontSize: 15, fontWeight: 600 }}>{title}</span>
            {archiveReady && groupLine(id) !== "" && <span style={{ display: "block", fontSize: 13, fontWeight: 600, color: theme.text.accent, marginTop: 2 }}>{groupLine(id)}</span>}
            <span style={{ display: "block", fontSize: 13, color: theme.text.secondary, marginTop: 2, whiteSpace: "normal", overflowWrap: "anywhere" }}>{groupSummary[id]}</span>
          </span>
        </button>
        {open && <div style={{ padding: "4px 16px 18px 34px", display: "flex", flexDirection: "column", gap: 14, minWidth: 0 }}>{body}</div>}
      </div>
    );
    return null;
  };

  const renderRow = (p: Post, i: number) => {
    const v = verdicts.get(p.id) || { kind: "none", reason: "" };
    const pinned = pins.includes(p.id);
    const shownType = effectiveType(p);
    const typeLabel = p.community ? `community ${shownType}` : shownType === "quote" ? (p.quoteOf ? `quote of @${p.quoteOf}` : "quote") : shownType;
    const mediaLabel = p.gif && !p.media ? "GIF" : p.gif ? "photo/video/GIF" : p.media ? "photo/video" : "";
    const meta = [`${ageLabel(p.daysAgo)} (${monthYear(p.daysAgo)})`, typeLabel, p.replyTo ? `to @${p.replyTo}` : "", p.repostOf ? `of @${p.repostOf}` : "", mediaLabel, pl(p.likes, "like", "likes"), ARCHIVE_CAPS.hasReplyCount ? pl(p.replies, "reply", "replies") : "", ARCHIVE_CAPS.hasPinFlag && p.profilePin ? "pinned on profile" : ""].filter(Boolean).join("  ·  ");
    const foundHere = rules.deleteWords.filter((w) => wordHit(matchText(p), w));
    const lead = leadMentions(p.text);
    const metaParts = meta.split("  ·  ");
    return (
      <div key={p.id} className="xpc-row" style={{ borderTop: i === 0 ? "none" : `1px solid ${theme.border.subtle}`, background: pinned ? theme.fill.successSubtle : "transparent" }}>
        <button
          type="button"
          className="xpc-keep"
          aria-pressed={pinned}
          onClick={() => togglePin(p.id)}
          title={pinned ? "Kept posts are never deleted. Click to undo." : "Keep this post so it is never deleted"}
          style={
            pinned
              ? { background: theme.text.success, color: theme.text.onColor, border: `1.5px solid ${theme.text.success}` }
              : { background: theme.fill.successSubtle, color: theme.text.successDeep, border: `1.5px solid ${theme.text.success}` }
          }
        >
          <span aria-hidden="true">{pinned ? "✓" : ""}</span>
          <span>{pinned ? "Kept" : "Keep"}</span>
        </button>
        <div style={{ minWidth: 0, overflowWrap: "anywhere" }}>
          {lead.names.length > 0 && (
            <div className="xpc-mentions" title={lead.names.join(" ")} style={{ color: theme.text.secondary }}>{lead.names.length > 3 ? lead.names.slice(0, 3).join(" ") + " +" + (lead.names.length - 3) + " more" : lead.names.join(" ")}</div>
          )}
          <div className="xpc-text" style={{ color: theme.text.primary }}>
            <SnippetText text={lead.rest} media={Boolean(p.media || p.gif)} linkColor={theme.text.accent} render={(shown) => <HighlightedText text={shown} words={foundHere} markStyle={markStyle} />} />
          </div>
          {foundHere.length > 0 && (
            <div style={{ fontSize: 12.5, color: theme.text.secondary, marginTop: 4, lineHeight: 1.4 }}>{`Found in this post: ${foundHere.map((w) => maskSsn(w)).join(", ")}`}</div>
          )}
          {!sameGist(p.text, p.summary) && (
            <div className="xpc-about" style={{ color: theme.text.secondary }}>
              <span style={{ color: theme.text.tertiary }}>About: </span>
              {clampWords(maskSsn(p.summary), 18)}
            </div>
          )}
          <div style={{ fontSize: 12.5, color: theme.text.tertiary, marginTop: 6, lineHeight: 1.45 }}>
            {metaParts.map((m, k) => <span key={k} style={{ whiteSpace: "nowrap" }}>{(k > 0 ? "  ·  " : "") + m}</span>)}
            <OpenOnX id={p.id} />
          </div>
        </div>
        <div className="xpc-verdict">
          {v.kind === "delete" && (
            <>
              <Status tone="warning">Will delete</Status>
              <div style={{ fontSize: 12.5, color: theme.text.secondary, marginTop: 6, lineHeight: 1.4 }}>{v.reason}</div>
            </>
          )}
          {v.kind === "keep" && (
            <>
              <Status tone="success">Kept</Status>
              <div style={{ fontSize: 12.5, color: theme.text.secondary, marginTop: 6, lineHeight: 1.4 }}>{v.reason}</div>
            </>
          )}
        </div>
      </div>
    );
  };

  const visiblePosts = sortPosts(
    pool.filter((p) => {
      if (search && !`${p.text} ${p.summary}`.toLowerCase().includes(search.toLowerCase())) return false;
      const k = verdicts.get(p.id)?.kind || "none";
      if (listView === "delete") return k === "delete";
      if (listView === "keep") return k !== "delete";
      return true;
    })
  );

  const keepFindHits = useMemo(() => {
    const q = keepFind.trim().toLowerCase();
    if (!q) return [] as Post[];
    return pool.filter((p) => `${p.text} ${p.summary} ${p.id}`.toLowerCase().includes(q)).slice(0, 8);
  }, [keepFind, pool]);
  // 1.2.38: the chat's whole-archive search (LOADED_SEARCH) shows on Pick until Clear; Keep all adds the shown matches.
  const archiveFindStamp = LOADED_SEARCH ? `${LOADED_SEARCH.at}|${LOADED_SEARCH.query}|${LOADED_SEARCH.total}` : "";
  const archiveFind = LOADED_SEARCH && archiveFindHidden !== archiveFindStamp ? LOADED_SEARCH : null;
  const archiveFindNew = archiveFind ? archiveFind.items.map((h) => h.id).filter((id, i, all) => !pins.includes(id) && all.indexOf(id) === i) : [];

  const numBox = (value: string, label: string, color: string) => (
    <div key={label} style={{ minWidth: 0 }}>
      <div style={{ fontSize: 26, fontWeight: 650, letterSpacing: "-0.02em", color }}>{value}</div>
      <div style={{ fontSize: 13, color: theme.text.secondary, marginTop: 2 }}>{label}</div>
    </div>
  );

  const countsReady = archiveReady && step !== "archive" && step !== "health";
  const finishLine =
    step === "run" && runPhase !== "idle"
      ? `Done by ${finishDate(Math.max(1, days - 1))}`
      : !countsExact
        ? "Counts and finish date update after you tap Done picking"
        : matched === 0
        ? "Continue to Review to check your list"
        : `Done by ${finishDate(days)} · ${lane === "fast" ? "about 4,500" : daily.toLocaleString("en-US")} a day${coolOn ? " · includes the 1-day cooling-off" : ""}`;
  // 1.2.27: only a number is a profile post count (an older Page could carry a handle here).
  const profileCount = /^\d{1,3}(,\d{3})*$|^\d+$/.test(PROFILE_POST_COUNT_LABEL.trim()) ? Number(PROFILE_POST_COUNT_LABEL.replace(/,/g, "")).toLocaleString("en-US") : "";
  const archiveVsProfileLine = recentOnly
    ? "Recent only · not your full history. This list is only about the last 3,200 posts X can show now."
    : `${ARCHIVE_POST_COUNT.toLocaleString("en-US")} in your archive${profileCount !== "" ? ` · ${profileCount} on your profile` : ""}.`;
  const profileCounterNote = !recentOnly && profileCount !== "" ? "Your profile number is X's lifetime counter. It includes deleted and older posts that aren't in your archive, so it's usually higher. Nothing failed to load." : "";
  const archiveVsProfileNote = recentOnly
    ? "Your official archive is still the way to clean your full history."
    : "";
  const shortCounts = !archiveReady
    ? "Counts appear once your archive loads"
    : step === "run" && runPhase !== "idle"
      ? runPhase === "done"
        ? `Verified gone: ${verifiedGone} · Still live: ${failedCount} · Left: ${leftCount} · Couldn't check: ${uncheckedCount}`
        : `${deletedSoFar} deleted · ${leftCount} left · ${failedCount} failed`
      : `${fmt(scanned)} scanned · ${fmt(kept)} keep · ${fmt(matched)} delete`;

  const totalsRows: Array<[string, string, string]> = LOADED_TOTALS
    ? shownTotals
      ? [...shownTotals.byType, ["Total", String(matched), String(kept)]]
      : [["Total", "—", "—"]]
    : (
    [
      ["Posts", (p: Post) => !p.community && effectiveType(p) === "post"],
      ["Replies", (p: Post) => !p.community && effectiveType(p) === "reply"],
      ["Reposts", (p: Post) => effectiveType(p) === "repost"],
      ["Quotes", (p: Post) => !p.community && effectiveType(p) === "quote"],
      ["Community", (p: Post) => !!p.community],
    ] as Array<[string, (p: Post) => boolean]>
  ).map(([label, f]) => {
    if (label === "Quotes" && !ARCHIVE_CAPS.hasQuoteFields) {
      return [label, "n/a", "n/a"] as [string, string, string];
    }
    const all = pool.filter(f);
    const del = all.filter((p) => verdicts.get(p.id)?.kind === "delete").length;
    return [label, String(del), String(all.length - del)] as [string, string, string];
  });
  if (!LOADED_TOTALS) totalsRows.push(["Total", String(matched), String(kept)]);

  const buildElapsed = BUILD_STARTED_MS > 0 ? Math.max(0, buildNow - BUILD_STARTED_MS) : 0;
  const buildTotalMs = BUILD_ETA_MIN * 60 * 1000;
  const buildRemainMs = buildTotalMs - buildElapsed;
  const buildLeftMin = Math.max(0, Math.ceil(buildRemainMs / 60000));
  const buildEtaPassed = !BUILD_DONE && BUILD_STARTED_MS > 0 && buildRemainMs <= 0;
  const loadActive = !archiveReady && LOAD_STARTED_MS > 0;
  const loadElapsed = loadActive ? Math.max(0, buildNow - LOAD_STARTED_MS) : 0;
  const loadTotalMs = Math.max(0, LOAD_ETA_SEC) * 1000;
  const loadPctRaw = archiveReady ? 100 : loadActive && loadTotalMs > 0 ? Math.min(95, (loadElapsed / loadTotalMs) * 100) : 0;
  const loadRemainMs = loadActive ? loadRemainHold : Math.max(0, loadTotalMs - loadElapsed);
  const loadPct = archiveReady ? 100 : Math.max(loadPctHold, loadPctRaw);
  const loadEtaPassed = loadActive && loadTotalMs > 0 && loadRemainMs <= 0;
  const loadLeftMin = Math.max(0, Math.ceil(loadRemainMs / 60000));
  const loadLeftHours = Math.max(0, Math.ceil(loadRemainMs / 3600000));
  const loadLeftLabel = loadEtaPassed ? "Almost there" : loadLeftMin >= 90 ? `About ${loadLeftHours} hours left` : `About ${loadLeftMin} min left`;
  const lastCheckedText = lastCheckedLabel(LAST_CHECKED_MS);
  const privacyLine = "Post content never leaves this computer. Nothing is deleted without your Approve.";
  // 1.2.46: an ok status ("Updated to 1.2.46.") shows in the top card. An "Updated to" line for another release is stale and stays hidden.
  const okUpdated = !!PAGE_STATUS && PAGE_STATUS.tone === "ok" && /^Updated to /.test(PAGE_STATUS.lead);
  const updatedLine = PAGE_STATUS && PAGE_STATUS.tone === "ok" && (!okUpdated || PAGE_STATUS.lead.replace(/^Updated to |\.$/g, "") === XPC_VERSION) ? [PAGE_STATUS.lead, PAGE_STATUS.text].filter((x) => x !== "").join(" ") : "";
  const statusLine = SIGNED_IN_HANDLE === ""
    ? "Status: not signed in yet."
    : `Signed in as @${SIGNED_IN_HANDLE.replace(/^@/, "")}`;
  const waitingLine = SIGNED_IN_HANDLE === ""
    ? "Waiting on you: sign in to X in the window in the chat."
    : !archiveReady
      ? "Nothing is waiting on you."
      : runPhase === "running"
        ? "Nothing is waiting on you. You can close this."
        : runPhase === "done"
          ? "Waiting on you: you can review what was verified."
          : step === "review" || (reviewOpen && step !== "pick" && step !== "archive")
            ? "Waiting on you: review the list and approve once."
            : PICK_BUILT
              ? "Waiting on you: pick what goes, then review and approve."
              : "Nothing is waiting on you.";

  return (
    <Page
      title="X Post Cleaner"
      width="full"
      summary="Free. No card. Nothing to cancel. Get your archive, check account health, pick what goes, approve once."
      palette={["#6EC1FF", "#4AA3E0", "#B8DFFF"]}
    >
      {theme.kind === "light" && <style>{`[data-canvas-page-title] { -webkit-text-stroke: 1.4px #0b1f33; paint-order: stroke fill; text-shadow: none; }`}</style>}
      <style>{`
        .xpc-wrap { max-width: 1440px; margin: 0 auto; padding: 4px 12px 96px; box-sizing: border-box; }
        .xpc-wrap [hidden] { display: none !important; }
        .xpc-stepper { display: flex; align-items: center; gap: 6px; margin: 0 0 20px; }
        .xpc-step { display: flex; align-items: center; gap: 8px; min-width: 0; background: none; border: 0; padding: 6px 4px; cursor: pointer; text-align: left; font: inherit; color: inherit; }
        .xpc-step[disabled] { cursor: default; opacity: 0.45; }
        .xpc-num { width: 26px; height: 26px; border-radius: 999px; display: inline-flex; align-items: center; justify-content: center; font-size: 13px; font-weight: 600; flex-shrink: 0; }
        .xpc-step-label { font-size: 14px; font-weight: 600; white-space: nowrap; }
        .xpc-hchip { border-radius: 999px; padding: 2px 8px; font-size: 11.5px; font-weight: 600; white-space: nowrap; }
        .xpc-hbadge { align-self: flex-start; border-radius: 999px; padding: 8px 18px; font-size: 18px; font-weight: 700; }
        .xpc-hbar { height: 8px; border-radius: 4px; overflow: hidden; }
        .xpc-hbar > div { height: 100%; border-radius: 4px; }
        .xpc-shell { display: grid; grid-template-columns: 200px minmax(0, 1fr) 280px; gap: 32px; align-items: start; }
        .xpc-rail, .xpc-summary { position: sticky; top: 24px; }
        .xpc-rail { grid-column: 1; }
        .xpc-shell > main { grid-column: 2; }
        .xpc-summary { grid-column: 3; }
        .xpc-shell:not(:has(> .xpc-summary)) { grid-template-columns: minmax(0, 1fr); }
        .xpc-shell:not(:has(> .xpc-summary)) > main { grid-column: 1; }
        h1 { color: #8BE9FF !important; text-shadow: 0 0 6px rgba(110, 193, 255, 0.95), 0 0 18px rgba(74, 163, 224, 0.55), 0 0 36px rgba(110, 193, 255, 0.35); }
        @media (max-width: 1100px) {
          .xpc-shell { grid-template-columns: minmax(0, 1fr); }
          .xpc-shell > main { grid-column: 1; }
          .xpc-rail, .xpc-summary { display: none; }
        }
        @media (max-width: 760px) {
          .xpc-step-label { font-size: 12px; }
          .xpc-wrap { padding: 0 0 112px; }
        }
        @media (max-width: 520px) {
          .xpc-step-label { display: none; }
          .xpc-step[aria-current] .xpc-step-label { display: inline; }
          .xpc-stepper > div:has(.xpc-step[aria-current]) { flex: 0 0 auto !important; }
        }
      `}</style>

      <div className={narrow && primary && step !== "review" ? "xpc-wrap xpc-wrap-pickbar" : "xpc-wrap"} style={{ fontFamily: theme.font.family, color: theme.text.primary }}>
        {acctRows.length >= 2 && <AccountPills rows={acctRows} more={ACCOUNTS_MORE} viewing={viewing} loaded={loadedH} narrow={narrow} onView={(h: string) => setViewing(h === loadedH ? "" : h)} />}
        {viewAcc && (
          <div className={xv ? "xpc-xv" : undefined} aria-label={xv ? "Reading view" : undefined}>
            {xv && xvBar}
            <div className="xpc-xv-hide" style={{ margin: "0 0 8px" }}><Button label="Expand" variant="quiet" onClick={openXv} /></div>
            <AccountView acc={viewAcc} color={acctColorOf(viewAcc.handle)} queue={ACCOUNT_QUEUE} colorOf={acctColorOf} />
          </div>
        )}
        <div id="xpc-top-status" role="status" hidden={viewOther} style={{ margin: "0 0 16px", padding: "12px 14px", borderRadius: 12, border: `1px solid ${theme.border.default}`, background: theme.bg.subtle, display: "flex", flexDirection: "column", gap: 4 }}>
          <div style={{ fontSize: 14, fontWeight: 650, color: SIGNED_IN_HANDLE !== "" ? theme.text.success : theme.text.primary }}>{statusLine}</div>
          <div style={{ fontSize: 14, color: theme.text.secondary }}>{waitingLine}</div>
          {updatedLine !== "" && <div style={{ fontSize: 13.5, fontWeight: 600, color: theme.text.success }}>{updatedLine}</div>}
          {!BUILD_DONE && (
            <div style={{ fontSize: 13, color: theme.text.secondary, lineHeight: 1.45 }}>{buildEtaPassed ? "Finishing the last parts of your page. Archive and Account health are ready to read now." : `Still building the later steps (about ${buildLeftMin} min left). Archive and Account health are ready to read now.`}</div>
          )}
          <div style={{ fontSize: 13, color: theme.text.tertiary, lineHeight: 1.45 }}>{privacyLine}</div>
          <div className="xpc-version" style={{ fontSize: 12, color: theme.text.tertiary }}>{"Version " + XPC_VERSION}</div>
        </div>
        <div className="xpc-stepper" role="navigation" aria-label="Cleanup steps" hidden={viewOther}>
          {(["archive", "health", "analytics", "pick", "review", "run"] as Step[]).map((id, i) => {
            const meta = STEP_META[id];
            const active = step === id;
            const locked = (id === "pick" && !(PICK_BUILT && archiveReady)) || (id === "review" && !(ALL_BUILT && archiveReady)) || (id === "run" && runPhase === "idle" && !(ALL_BUILT && archiveReady));
            const muted = id === "health" && HEALTH_SKIPPED && !LOADED_HEALTH;
            const label = id === "run" && runPhase === "done" ? "Done" : id === "archive" && loadActive && !archiveReady ? "Archive · loading" : meta.label;
            return (
              <div key={id} style={{ display: "flex", alignItems: "center", gap: 6, flex: i < 5 ? 1 : "0 0 auto", minWidth: 0 }}>
                <button type="button" className="xpc-step" disabled={locked} onClick={() => goStep(id)} aria-current={active ? "step" : undefined}>
                  <span className="xpc-num" style={{ background: active && !muted ? theme.fill.primary : theme.fill.secondary, color: muted ? theme.text.tertiary : active ? theme.text.onPrimary : theme.text.secondary, opacity: muted ? 0.6 : 1 }}>{meta.n > 0 ? meta.n : <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true"><rect x="1" y="6" width="2.4" height="5" fill="currentColor" /><rect x="4.8" y="3" width="2.4" height="8" fill="currentColor" /><rect x="8.6" y="1" width="2.4" height="10" fill="currentColor" /></svg>}</span>
                  <span className="xpc-step-label" style={{ color: muted ? theme.text.tertiary : active ? theme.text.primary : theme.text.secondary, opacity: muted ? 0.6 : 1 }}>{label}</span>
                  {muted && <span className="xpc-hchip" style={{ color: theme.text.tertiary, background: theme.fill.secondary }}>Skipped</span>}
                </button>
                {i < 5 && <div style={{ flex: 1, height: 1, background: theme.border.default, minWidth: 12 }} />}
              </div>
            );
          })}
        </div>
        <div className="xpc-shell" hidden={viewOther}>
          <aside className="xpc-rail" aria-label="Sections on this step" style={railItems.length ? undefined : { visibility: "hidden" }}>
            <div style={{ fontSize: 12, color: theme.text.tertiary, marginBottom: 10, letterSpacing: 0.04, textTransform: "uppercase" }}>On this step</div>
            {railItems.map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => { setActiveRail(id); scrollToId(id); }}
                style={{ display: "block", width: "100%", textAlign: "left", background: "transparent", border: 0, borderLeft: `2px solid ${activeRail === id ? theme.border.focus : theme.border.default}`, padding: "8px 12px", cursor: "pointer", fontFamily: theme.font.family, fontSize: 14, fontWeight: activeRail === id ? 650 : 400, color: activeRail === id ? theme.text.accent : theme.text.secondary }}
              >
                {label}
              </button>
            ))}
          </aside>

          <main style={{ minWidth: 0 }} className={xv && !viewOther ? "xpc-xv" : undefined} aria-label={xv && !viewOther ? "Reading view" : undefined}>
            {xv && !viewOther && xvBar}
            {step !== "archive" && setupItems.some((x) => !x.done) && (
              <div role="status" aria-live="polite" className="xpc-setup" style={{ margin: "0 0 16px", padding: "12px 14px", borderRadius: 10, border: `1px solid ${theme.border.default}`, background: theme.bg.subtle, fontSize: 13.5, lineHeight: 1.45, color: theme.text.secondary }}>
                <div style={{ fontWeight: 650, color: theme.text.primary }}>Setting things up. This takes a few minutes the first time.</div>
                <div>{PICK_BUILT ? (archiveReady ? "You can start picking rules now." : "You can look around while your archive loads.") : "Pick opens in a moment."}</div>
                <div style={{ display: "flex", alignItems: "center", gap: 10, marginTop: 8 }}>
                  <div style={{ flex: 1, height: 4, borderRadius: 2, background: theme.border.default, overflow: "hidden" }}>
                    <div style={{ width: `${Math.round((100 * setupItems.filter((x) => x.done).length) / setupItems.length)}%`, height: "100%", background: theme.text.accent, transition: "width .4s" }} />
                  </div>
                  <span className="xpc-setup-step" style={{ fontSize: 12.5, whiteSpace: "nowrap" }}>{(setupItems.find((x) => !x.done) || setupItems[0]).label}</span>
                </div>
              </div>
            )}
            {unpacking && step !== "archive" && (
              <div role="status" aria-live="polite" style={{ margin: "0 0 16px", padding: "12px 14px", borderRadius: 10, border: `1px solid ${theme.border.default}`, background: theme.fill.accentSubtle, fontSize: 13.5, lineHeight: 1.45, color: theme.text.secondary }}>
                <div style={{ fontWeight: 650, color: theme.text.primary }}>Still loading your archive.</div>
                <div>{loadLeftLabel}. Counts and previews fill in automatically when it is done.</div>
              </div>
            )}
            {waitSignIn && (
              <div role="status" style={{ margin: "0 0 16px", padding: "10px 14px", borderRadius: 10, border: `1px solid ${theme.border.default}`, background: theme.bg.subtle, fontSize: 13.5, lineHeight: 1.45, color: theme.text.secondary }}>
                <div style={{ fontWeight: 650, color: theme.text.warning }}>Waiting to sign in</div>
              </div>
            )}
            {PAGE_STATUS && !staleWait && !signInWarn && PAGE_STATUS.tone !== "ok" && (PAGE_STATUS.lead !== "" || PAGE_STATUS.text !== "") && (
              <div role="status" style={{ margin: "0 0 16px", padding: "10px 14px", borderRadius: 10, border: `1px solid ${theme.border.default}`, background: theme.bg.subtle, fontSize: 13.5, lineHeight: 1.45, color: theme.text.secondary }}>
                {PAGE_STATUS.lead !== "" && <div style={{ fontWeight: 650, color: PAGE_STATUS.tone === "info" ? theme.text.accent : theme.text.warning }}>{PAGE_STATUS.lead}</div>}
                {PAGE_STATUS.text}
                {PAGE_STATUS.link === "https://console.x.com" && <div><TextLink href="https://console.x.com">Open the X developer console</TextLink></div>}
              </div>
            )}
            <div style={{ marginBottom: heading === "" ? 0 : 22 }}>
              {heading !== "" && <h2 style={{ margin: 0, fontSize: theme.font.heading2.fontSize, lineHeight: theme.font.heading2.lineHeight, fontFamily: theme.font.family, color: theme.text.primary, fontWeight: 650 }}>{heading}</h2>}
              {hint !== "" && <p style={{ margin: "6px 0 0", fontSize: 15, lineHeight: 1.5, color: theme.text.secondary }}>{hint}</p>}
              {xvOk && <div className="xpc-xv-hide" style={{ marginTop: 8 }}><Button label="Expand" variant="quiet" onClick={openXv} /></div>}
              {step === "review" && (
                <button
                  type="button"
                  onClick={() => scrollToId("rev-approve")}
                  className="xpc-xv-hide"
                  style={{ marginTop: 8, background: "none", border: 0, padding: 0, color: theme.text.accent, fontSize: 13, fontWeight: 600, fontFamily: theme.font.family, cursor: "pointer", textDecoration: "underline" }}
                >
                  Jump to Approve
                </button>
              )}
            </div>

            {step === "archive" && (
              <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
                {!archiveReady && (
                  <div id="arc-count-note" style={{ fontSize: 14, color: theme.text.secondary, lineHeight: 1.55 }}>The number on your X profile is a lifetime total and includes posts deleted over the years. Your archive only holds the posts that still exist, so your review count may be lower.</div>
                )}
                <div id="arc-get" style={{ display: "flex", flexDirection: "column", gap: 16 }}>
                  {phase === "choose" && (
                    <>
                      <div style={{ ...panel, background: theme.fill.accentSubtle, padding: "28px 28px" }}>
                        <Rows
                          rows={[
                            { title: "1. Request", detail: "The bot taps Download your data on X, in its own signed-in browser." },
                            { title: "2. Wait", detail: "X emails a link. You can stay on this step and read what happens next." },
                            { title: "3. Load", detail: "The bot downloads the file and loads it here. You never handle the ZIP." },
                          ]}
                        />
                        <div style={{ marginTop: 18 }}>
                          {xDownloadLink}
                        </div>
                      </div>
                      {tapLine("Tap Drop your archive in chat if you already have the file.")}
                      {recentOnlyOffer}
                    </>
                  )}
                  {(phase === "grabbing" || phase === "waiting" || loadActive) && (
                    <div id="arc-board" style={{ ...panel, padding: 18, display: "flex", flexDirection: "column", gap: 10 }}>
                      <div style={{ fontSize: 16, fontWeight: 650, color: theme.text.primary }}>{loadActive ? "Pulling your archive, this may take a while" : "Waiting for your archive"}</div>
                      <div style={{ fontSize: 14, color: theme.text.secondary, lineHeight: 1.45 }}>{loadActive ? "Status: loading your archive." : "Status: waiting for your archive from X."}</div>
                      {loadActive && (
                        <div role="progressbar" aria-label="Loading your archive" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(loadPct)}>
                          <div style={{ height: 8, borderRadius: 999, background: theme.fill.secondary, overflow: "hidden" }}>
                            <div style={{ width: `${Math.max(0, Math.min(100, loadPct))}%`, height: "100%", background: theme.text.accent }} />
                          </div>
                          <div style={{ fontSize: 14, color: theme.text.secondary, marginTop: 8 }}>{loadLeftLabel}</div>
                        </div>
                      )}
                      {!loadActive && <div style={{ fontSize: 14, color: theme.text.secondary }}>The bot will pull it in automatically.</div>}
                      {lastCheckedText !== "" && <div style={{ fontSize: 13, color: theme.text.tertiary }}>Last checked: {lastCheckedText}</div>}
                    </div>
                  )}
                  {phase === "manual" && (
                    <>
                      {tapLine("Tap Drop your archive in chat. The bot reads the ZIP on its computer.")}
                      <div>
                        <Button label="Let the bot fetch it instead" variant="quiet" onClick={() => setPhase("choose")} />
                      </div>
                    </>
                  )}
                  {phase === "ready" && (
                    <>
                      {recentOnly ? (
                        <Callout tone="info" lead="Recent only · not your full history">
                          Your recent posts (about the last 3,200 X can show). Older posts are not in this list. Your official archive is still the way to clean your full history.
                        </Callout>
                      ) : (
                        <div role="status" style={{ alignSelf: "stretch", padding: "10px 14px", borderRadius: 10, background: theme.fill.successSubtle, color: theme.text.success, fontSize: 14, fontWeight: 650, display: "flex", flexDirection: "column", gap: 8 }}>
                          <span>Archive loaded · 100%</span>
                          <div role="progressbar" aria-label="Archive loaded" aria-valuemin={0} aria-valuemax={100} aria-valuenow={100} style={{ height: 8, borderRadius: 999, background: theme.fill.secondary, overflow: "hidden" }}>
                            <div style={{ width: "100%", height: "100%", background: theme.text.success }} />
                          </div>
                        </div>
                      )}
                      {recentOnly && (
                        <div>
                          {tapLine("Wait for the full archive with the tap card in the chat.")}
                        </div>
                      )}
                    </>
                  )}
                </div>

                <div id="arc-about">
                  <div style={subhead}>What this does</div>
                  <div style={{ fontSize: 14, color: theme.text.secondary, lineHeight: 1.55 }}>X Post Cleaner helps you delete old or unwanted X posts. You sign in to X once, yourself, in the window in the chat; that's what lets the bot request your archive here and later delete only what you approve. Then you pick what goes, review the list, and approve once. It runs at X's pace.</div>
                  <div id="arc-features" style={{ fontSize: 14, color: theme.text.secondary, lineHeight: 1.55, marginTop: 10 }}>
                    Once your archive is in, you can also:
                    <ul style={{ margin: "6px 0 0", paddingLeft: 18 }}>
                      <li style={{ marginBottom: 6 }}>Unlike posts and clear bookmarks</li>
                      <li style={{ marginBottom: 6 }}>Turn on an optional rolling auto-delete</li>
                      <li style={{ marginBottom: 6 }}>Check that deletes really stuck</li>
                      <li style={{ marginBottom: 6 }}>Get help asking Google and the Wayback Machine to remove leftover copies</li>
                      <li style={{ marginBottom: 6 }}>See posts that may be worth a second look</li>
                      <li style={{ marginBottom: 6 }}>Read a short guide to your Grok and X privacy settings</li>
                    </ul>
                  </div>
                  <div id="arc-fortress" style={{ fontSize: 13, color: theme.text.tertiary, lineHeight: 1.5, marginTop: 10 }}>
                    Want to stop spam and protect your phone and email? Spam Fortress is a free pair of privacy and anti-scam bots from the same creator: <TextLink href={PHONE_FORTRESS_URL}>Phone Fortress</TextLink> (spam calls, texts and phone scams) and <TextLink href={EMAIL_FORTRESS_URL}>Email Fortress</TextLink> (phishing, junk email and your inbox).
                  </div>
                </div>
                {SHOW_WHERE_DATA && (
                  <div id="arc-data" style={{ display: "flex", flexDirection: "column", gap: 14 }}>
                    <div>{whatToExpect}</div>
                  </div>
                )}
                <div id="arc-where">
                  <div style={subhead}>Where your data goes</div>
                  <Properties items={dataGoesItems} />
                </div>
              </div>
            )}

            {step === "health" && (
              <div id="health" style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                  <div data-xsec="Health checks" style={{ display: "contents" }}>
                  {LOADED_HEALTH ? (
                    <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                      <div className="xpc-hbadge" style={{ color: hTone(LOADED_HEALTH.tone)[0], background: hTone(LOADED_HEALTH.tone)[1] }}>{LOADED_HEALTH.verdict}</div>
                      {LOADED_HEALTH.basis !== "" && <div style={{ fontSize: 13, color: theme.text.tertiary, lineHeight: 1.45, whiteSpace: "pre-line" }}>{LOADED_HEALTH.basis}</div>}
                      <div style={{ fontSize: 12.5, color: theme.text.tertiary, lineHeight: 1.45 }}>These numbers cover your recent activity on X, as each line says. Review's totals cover your whole archive, where Posts means original posts only.</div>
                      {LOADED_HEALTH.checks.map(healthRow).map((c) => (
                        <div key={c.t} style={{ display: "flex", flexDirection: "column", gap: 4 }}>
                          <div style={{ display: "flex", justifyContent: "space-between", gap: 8, fontSize: 14, color: theme.text.primary }}>
                            <span style={{ fontWeight: 600 }}>{c.t}</span>
                            <span style={{ color: hTone(c.k)[0], fontWeight: 600, whiteSpace: "nowrap" }}>{c.vl}</span>
                          </div>
                          {c.v !== null && <div className="xpc-hbar" style={{ background: theme.fill.secondary }}><div style={{ width: `${Math.round(c.v * 100)}%`, background: hTone(c.k)[0] }} /></div>}
                          <div style={{ fontSize: 13, color: theme.text.secondary, lineHeight: 1.45 }}>{`${c.r} · ${c.c} · ${c.d}`}</div>
                        </div>
                      ))}
                      {LOADED_HEALTH.tips.map((t) => (
                        <div key={t.text} style={{ borderRadius: 10, background: theme.fill.warningSubtle, padding: "10px 12px", fontSize: 14, color: theme.text.primary, lineHeight: 1.45 }}>
                          {t.text} <TextLink href={t.src}>Source ↗</TextLink>
                          {t.n && <div style={{ fontSize: 13, fontWeight: 600, color: theme.text.primary }}>{t.n}</div>}
                          <div style={{ fontSize: 12.5, color: theme.text.secondary }}>A suggestion for your rules, not a fix: deleting posts isn't shown to change reach.</div>
                        </div>
                      ))}
                      {LOADED_SOCIAL && LOADED_SOCIAL.following && (
                        <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                          <div style={{ fontSize: 15, fontWeight: 650, color: theme.text.primary }}>Following checkup</div>
                          {hRows([["Suspended", LOADED_SOCIAL.following.suspended], ["Not found", LOADED_SOCIAL.following.notFound], ["No post in 12+ months", LOADED_SOCIAL.following.inactive]].filter((r) => r[1] !== null) as [string, number][], theme.text.warning)}
                          {LOADED_SOCIAL.following.suspended === null && LOADED_SOCIAL.following.inactive === null && <div style={{ fontSize: 13, color: theme.text.secondary, lineHeight: 1.45 }}>Can't tell: no activity or archive comparison data for the accounts you follow.</div>}
                          {LOADED_SOCIAL.following.suspended === null && LOADED_SOCIAL.following.inactive !== null && <div style={{ fontSize: 13, color: theme.text.secondary, lineHeight: 1.45 }}>Suspended or not found: can't tell (no full following list to compare with your archive).</div>}
                          {LOADED_SOCIAL.following.suspended !== null && LOADED_SOCIAL.following.inactive === null && <div style={{ fontSize: 13, color: theme.text.secondary, lineHeight: 1.45 }}>No post in 12+ months: can't tell (no activity data).</div>}
                          {LOADED_SOCIAL.following.following !== null && LOADED_SOCIAL.following.followers !== null && hRows([["Following", LOADED_SOCIAL.following.following], ["Followers", LOADED_SOCIAL.following.followers]], theme.text.secondary)}
                          <div style={{ fontSize: 12.5, color: theme.text.tertiary }}>{"Read-only · n=" + LOADED_SOCIAL.following.checked + " accounts checked. Unfollowing stays in the opt-in unfollow lane with its own Approve."}</div>
                        </div>
                      )}
                      {LOADED_SOCIAL && LOADED_SOCIAL.spam && (
                        <div style={{ display: "flex", flexDirection: "column", gap: 4, fontSize: 13, color: theme.text.secondary }}>
                          <div style={{ fontSize: 15, fontWeight: 650, color: theme.text.primary }}>{"Followers that look like spam · " + LOADED_SOCIAL.spam.rows.length + " of n=" + LOADED_SOCIAL.spam.checked}</div>
                          {LOADED_SOCIAL.spam.rows.map((r) => <div key={r[3]}><TextLink href={r[3]}>{"@" + r[0] + " ↗"}</TextLink>{" · " + r[1] + " confidence · " + r[2]}</div>)}
                          <div style={{ fontSize: 12.5, color: theme.text.tertiary }}>Signals, not proof. Nothing is removed.</div>
                        </div>
                      )}
                      {LOADED_SOCIAL && LOADED_SOCIAL.lists && (
                        <div style={{ fontSize: 13, color: theme.text.secondary, lineHeight: 1.45 }}>
                          <div style={{ fontSize: 15, fontWeight: 650, color: theme.text.primary }}>Lists you're on</div>
                          {!LOADED_SOCIAL.lists.canTell ? "Can't tell: no read-only tool here lists the lists you were added to." : LOADED_SOCIAL.lists.rows.map((r) => <div key={r[0] + r[1]}>{r[3] ? <TextLink href={r[3]}>{r[0] + " ↗"}</TextLink> : r[0]}{" · @" + r[1] + (r[2] ? " · " + r[2] : "")}</div>)}
                          <div style={{ fontSize: 12.5, color: theme.text.tertiary }}>X doesn't let you remove yourself from someone else's list; blocking the owner does, and a block also removes any follow between you. Nothing is blocked for you.</div>
                        </div>
                      )}
                      {LOADED_FEED && (LOADED_FEED.likes || LOADED_FEED.own) && (
                        <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                          <div style={{ fontSize: 15, fontWeight: 650, color: theme.text.primary }}>{LOADED_FEED.method === "reading" ? "Feed lean · topic sort" : "Feed lean · rough topic sort"}</div>
                          {LOADED_FEED.likes && <div style={{ fontSize: 13, color: theme.text.secondary }}>{LOADED_FEED.engageLabel || "Your likes · n=" + LOADED_FEED.likes.n.toLocaleString("en-US")}</div>}
                          {LOADED_FEED.likes && hRows(LOADED_FEED.likes.rows, theme.text.success)}
                          {LOADED_FEED.split ? <div style={{ fontSize: 13, color: theme.text.secondary }}>{"Newest " + LOADED_FEED.split.recentN + ": " + LOADED_FEED.split.recent.map((r) => r[0] + " " + r[1]).join(", ") + " · Older: " + LOADED_FEED.split.older.map((r) => r[0] + " " + r[1]).join(", ")}</div> : LOADED_FEED.likes && <div style={{ fontSize: 13, color: theme.text.tertiary }}>{LOADED_FEED.recency}</div>}
                          {LOADED_FEED.own && <div style={{ fontSize: 13, color: theme.text.secondary }}>{LOADED_FEED.postLabel || "Your own posts and replies · n=" + LOADED_FEED.own.n}</div>}
                          {LOADED_FEED.own && hRows(LOADED_FEED.own.rows, theme.text.secondary)}
                          <div style={{ fontSize: 12.5, color: theme.text.tertiary, lineHeight: 1.45 }}>For You reads your recent engagement history (x-algorithm: Phoenix, user action sequence). Say "preview likes about" a topic to see them; unliking only runs in the likes lane with its own Approve. No promise your feed changes; X's "Not interested" and muted words act faster. {(LOADED_FEED.methodLine || "Rough keyword sort.") + " No X reads." + (LOADED_FEED.themes && LOADED_FEED.themes.length ? " Top themes: " + LOADED_FEED.themes.join("; ") + "." : "") + (LOADED_FEED.emerging && LOADED_FEED.emerging.length ? " " + LOADED_FEED.emerging.join(" ") : "") + (LOADED_FEED.replyAccounts && LOADED_FEED.replyAccounts.length ? " " + LOADED_FEED.replyAccounts.join(" ") : "") + (LOADED_FEED.tips ? " " + LOADED_FEED.tips : "")}</div>
                        </div>
                      )}
                      <div style={{ fontSize: 13, color: theme.text.tertiary, lineHeight: 1.45 }}>{LOADED_HEALTH.note}</div>
                      {LOADED_HEALTH.links.length > 0 && (
                        <div style={{ fontSize: 13, color: theme.text.secondary, lineHeight: 1.45 }}>
                          Optional friend check: ask someone who doesn't follow you to open these and see if your reply is in the main list or under Show more.
                          {LOADED_HEALTH.links.map((u, i) => <div key={u}><TextLink href={u}>{`Reply ${i + 1} ↗`}</TextLink></div>)}
                        </div>
                      )}
                    </div>
                  ) : HEALTH_CHECKING ? (
                    <div role="status" aria-live="polite" style={{ ...panel, padding: 16, display: "flex", flexDirection: "column", gap: 4 }}>
                      <div style={{ fontSize: 16, fontWeight: 650, color: theme.text.primary }}>Checking…</div>
                      <div style={{ fontSize: 14, color: theme.text.secondary, lineHeight: 1.45 }}>{`${HEALTH_CHECKING.step !== "" ? HEALTH_CHECKING.step + ". " : ""}${HEALTH_CHECKING.done} of about ${HEALTH_CHECKING.total} X reads done. Read-only; you can keep using the Page.`}</div>
                    </div>
                  ) : HEALTH_SKIPPED ? (
                    <div style={{ ...panel, padding: 16, display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap", color: theme.text.tertiary, fontSize: 15 }}>
                      <span className="xpc-hchip" style={{ color: theme.text.tertiary, background: theme.fill.secondary }}>Skipped</span>
                      <span>You skipped this. Say <strong>Run health check</strong> in chat.</span>
                    </div>
                  ) : (
                    <div style={{ fontSize: 14, color: theme.text.secondary, lineHeight: 1.5 }}>Not checked yet. Say <strong>Run health check</strong> in chat. It's read-only and never deletes anything.</div>
                  )}
                  </div>
                  <div data-xsec="Outside view" style={{ display: "contents" }}><OutsideCard /></div>
                  <div data-xsec="Possible limits" style={{ display: "contents" }}><AnLimits toAnalytics={() => goStep("analytics")} /></div>
                  <GuardCopycats handle={SIGNED_IN_HANDLE} narrow={narrow} />
                  <GuardShield />
                  {projEl("proj-health")}
              </div>
            )}

            {step === "analytics" && (
              <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
                {projEl("proj-analytics")}
                <AnalyticsTab xv={xv} toHealth={() => goStep("health")} onGoalUse={goalUse} goalCode={goalCodeFor} />
              </div>
            )}

            {step === "pick" && (
              <div style={{ display: "flex", flexDirection: "column", gap: 32 }}>
                <style>{`
                  .xpc-quick { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); grid-auto-rows: auto; gap: 12px; align-items: stretch; }
                  .xpc-quick > div { min-width: 0; overflow-wrap: anywhere; box-sizing: border-box; }
                  .xpc-era { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; margin-top: 4px; }
                  .xpc-mentions { font-size: 13.5px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; margin-bottom: 2px; }
                  .xpc-groups { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px; align-items: start; }
                  .xpc-groups-col { display: flex; flex-direction: column; gap: 12px; min-width: 0; }
                  .xpc-likes-pair { display: grid; grid-template-columns: 1fr 1fr; gap: 16px; align-items: start; }
                  .xpc-likes-pick { min-width: 0; width: 100%; box-sizing: border-box; }
                  .xpc-list { border-radius: 16px; overflow: hidden; }
                  .xpc-row { display: grid; grid-template-columns: auto minmax(0, 1fr) auto; gap: 16px; align-items: start; padding: 16px 20px; }
                  .xpc-keep { display: inline-flex; align-items: center; gap: 6px; border-radius: 999px; padding: 6px 12px; font-size: 13px; font-weight: 600; cursor: pointer; white-space: nowrap; font-family: inherit; }
                  .xpc-text { font-size: 15px; line-height: 1.45; overflow-wrap: anywhere; }
                  .xpc-about { font-size: 13.5px; margin-top: 4px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
                  .xpc-verdict { text-align: right; max-width: 220px; }
                  .xpc-engage { display: flex; flex-direction: column; gap: 8px; }
                  .xpc-engage-row { display: flex; align-items: stretch; gap: 8px; }
                  .xpc-engage-step, .xpc-engage-chip { min-height: 36px; border-radius: 10px; cursor: pointer; font-size: 13px; font-weight: 600; }
                  .xpc-engage-step { min-width: 36px; padding: 0; flex: 0 0 36px; font-size: 16px; line-height: 1; }
                  .xpc-engage-num { flex: 1 1 96px; min-width: 72px; min-height: 36px; border-radius: 10px; font-size: 15px; font-weight: 600; text-align: center; padding: 0 8px; box-sizing: border-box; }
                  .xpc-engage-chips { display: flex; flex-wrap: wrap; gap: 8px; }
                  .xpc-engage-chip { padding: 0 12px; }
                  .xpc-engage-step:disabled, .xpc-engage-chip:disabled, .xpc-engage-num:disabled { cursor: not-allowed; }
                  .xpc-kinds-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(max(168px, calc(50% - 10px)), 100%), 1fr)); gap: 4px 20px; align-items: start; }
                  .xpc-kinds-grid > div { min-width: 0; }
                  .xpc-kinds-row { grid-column: 1 / -1; }
                  @media (max-width: 1280px) { .xpc-quick { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
                  @media (max-width: 760px) {
                    .xpc-quick, .xpc-groups, .xpc-likes-pair { grid-template-columns: minmax(0, 1fr); }
                    .xpc-row { grid-template-columns: auto minmax(0, 1fr); }
                    .xpc-verdict { grid-column: 2; text-align: left; max-width: none; }
                  }
                `}</style>
                {!archiveReady && (
                  <div style={{ ...panel, padding: 16, display: "flex", flexWrap: "wrap", alignItems: "center", gap: 12, justifyContent: "space-between" }}>
                    <span style={{ fontSize: 14, color: theme.text.secondary }}>Set your rules now. Once your X archive is loaded, your real posts and counts will show up here.</span>
                  </div>
                )}
                <GoalPickBanner items={goalItems} ids={goalIds} rules={rules} pins={pins} onUndo={goalUndo} toGoals={toGoals} />
                {projEl("proj-pick")}

                <div id="pick-quick">
                  <div style={subhead}>Quick cleanup</div>
                  <div style={subhint}>Tap a card to use it. Tap it again to turn it off.</div>
                  <div className="xpc-quick">
                    {QUICK.map((q) => {
                      const on = activeQA === q.id;
                      const edited = on && !qaUnchanged;
                      const setEraYear = (from: number, to: number) => {
                        setActiveQA("era");
                        setRules({ ...mergeQA("era", rules.keepWords), yearFrom: Math.min(from, to), yearTo: Math.max(from, to) });
                      };
                      return (
                        <div
                          key={q.id}
                          style={{
                            textAlign: "left",
                            borderRadius: 14,
                            border: `${on ? 2 : 1}px solid ${on ? theme.border.focus : theme.border.default}`,
                            background: on ? theme.fill.accentSubtle : theme.bg.subtle,
                            padding: on ? "15px 17px" : "16px 18px",
                            fontFamily: theme.font.family,
                            color: theme.text.primary,
                            display: "flex",
                            flexDirection: "column",
                            gap: 6,
                            minHeight: 118,
                          }}
                        >
                          <button
                            type="button"
                            aria-pressed={on}
                            onClick={() => applyQuick(q.id)}
                            style={{ all: "unset", cursor: "pointer", display: "flex", flexDirection: "column", gap: 6, flex: 1 }}
                          >
                            <span style={{ fontSize: 15, fontWeight: 650 }}>{q.title}</span>
                            <span style={{ fontSize: 13, color: theme.text.secondary, lineHeight: 1.45, flex: 1 }}>{q.detail}</span>
                            <span style={{ fontSize: 13, fontWeight: 600, color: on ? theme.text.accent : theme.text.tertiary }}>
                              {archiveReady ? (counting ? "Counting…" : q.id === "best" && on && groupNums && groupNums.engage && groupNums.engage[0] >= 0 && groupNums.engage[1] >= 0 ? `${pl(groupNums.engage[0], "post", "posts")} · ${pl(groupNums.engage[1], "reply", "replies")} match` : `${qaCounts[q.id] < 0 ? "— posts match · counts update after Done picking" : `${pl(qaCounts[q.id], "post", "posts")} ${qaCounts[q.id] === 1 ? "matches" : "match"}`}${q.id === "replies" ? repliesLeftOutNote : ""}`) : unpacking ? "Counting…" : "Count after archive loads"}
                              {on ? (edited ? " · selected, edited" : " · selected") : ""}
                            </span>
                          </button>
                          {q.id === "era" && (
                            <div
                              onClick={(e: { stopPropagation: () => void }) => e.stopPropagation()}
                              className="xpc-era"
                            >
                              <Select
                                label="From"
                                value={String(on ? rules.yearFrom : oldestYear)}
                                onChange={(v: string) => setEraYear(Number(v), on ? rules.yearTo : eraTo)}
                                options={eraYears}
                              />
                              <Select
                                label="To"
                                value={String(on ? rules.yearTo : eraTo)}
                                onChange={(v: string) => setEraYear(on ? rules.yearFrom : oldestYear, Number(v))}
                                options={eraYears}
                              />
                              {on && <div style={{ fontSize: 12.5, color: theme.text.tertiary, lineHeight: 1.45, gridColumn: "1 / -1" }}>The years run from your first post to your most recent post, so years with no posts before or after that don't show.</div>}
                            </div>
                          )}

                        </div>
                      );
                    })}
                  </div>
                  <div style={{ fontSize: 14, color: theme.text.secondary, marginTop: 12, lineHeight: 1.5 }}>
                    Want to save specific posts? Find them in{" "}
                    <button
                      type="button"
                      onClick={() => scrollToId("pick-posts")}
                      style={{ background: "none", border: 0, padding: 0, color: theme.text.accent, fontSize: 14, fontWeight: 600, fontFamily: theme.font.family, cursor: "pointer", textDecoration: "underline" }}
                    >
                      Your posts
                    </button>
                    {" "}below and tap the green Keep button. The Always keep rule box has a "Find posts to keep" search with Keep buttons too.
                  </div>
                </div>

                <div id="pick-rules">
                  <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", gap: 12, flexWrap: "wrap" }}>
                    <div style={subhead}>Adjust rules</div>
                    {(activeQA !== "" || !rulesEqual(rules, { ...BASE, keepWords: rules.keepWords })) && (
                      <Button
                        label="Clear all rules"
                        variant="quiet"
                        onClick={() => {
                          setActiveQA("");
                          preCardRules.current = null;
                          setIgnoredWords([]);
                          setLikesLast({ posts: 5, replies: 5 });
                          setLikesFocus("posts");
                          setProtectCustom(false);
                          setOlderCustom(false);
                          setTimeKindsAuto(false);
                          setRules({ ...BASE, keepWords: rules.keepWords });
                        }}
                      />
                    )}
                  </div>
                  {archiveReady && <div style={subhint}>Each box shows how many posts match that one rule on its own. Your final count on Review combines all your rules and subtracts anything you kept, so it's usually smaller.</div>}
                  <div style={subhint}>Optional. Fine-tune a quick cleanup or build your own. If a post matches both a keep rule and a delete rule, it stays.</div>
                  <div className="xpc-groups">
                    {groupBox(
                      "when",
                      "When it was posted",
                      <>
                        <Select
                          label="Time range"
                          value={rules.timeMode as string}
                          onChange={(v: string) => {
                            const mode = v as TimeMode;
                            const noScope = !hasTypeFilter(rules) && !rules.selfReplies && rules.postsLikesMax < 0 && rules.repliesLikesMax < 0 && repostList(rules.repostOf).length === 0 && rules.replyHandles.length === 0;
                            const kindsAuto = mode !== "none" && noScope ? allTypesOn() : {};
                            const kindsBack = mode === "none" && timeKindsAuto && rulesEqual({ ...rules, ...allTypesOn() }, rules) ? { posts: false, replies: false, selfReplies: false, reposts: false, quotes: false, community: false } : {};
                            setTimeKindsAuto(mode !== "none" && (noScope || timeKindsAuto));
                            if (mode === "years" && (rules.yearFrom === 0 || rules.yearTo === 0)) upd({ timeMode: "years", yearFrom: oldestYear, yearTo: eraTo, ...kindsAuto });
                            else upd({ timeMode: mode, ...kindsAuto, ...kindsBack });
                          }}
                          options={[
                            { value: "none", label: "Not set" },
                            { value: "all", label: "From the beginning" },
                            { value: "older", label: "Older than…" },
                            { value: "years", label: "Between years…" },
                          ]}
                        />
                        {rules.timeMode === "older" && (
                          <>
                            <Select
                              label="Older than"
                              value={olderCustom || rules.olderDate ? "custom" : String(rules.olderDays)}
                              onChange={(v: string) => {
                                setOlderCustom(v === "custom");
                                if (v === "custom") upd({ olderDate: rules.olderDate || "" });
                                else upd({ olderDays: Number(v), olderDate: "" });
                              }}
                              options={[
                                ...AGE_DAY_OPTIONS.map((d) => ({ value: String(d), label: `${spanLabel(d)} (${beforeCutoff(d)})` })),
                                { value: "custom", label: "Custom date" },
                              ]}
                            />
                            {(olderCustom || rules.olderDate !== "") && <Input label="Custom date" value={rules.olderDate} onChange={(v: string) => upd({ olderDate: v.trim() })} placeholder="YYYY-MM-DD" />}
                          </>
                        )}
                        {rules.timeMode === "years" && (
                          <div style={{ display: "flex", gap: 12, flexWrap: "wrap" }}>
                            <Select label="From" value={String(rules.yearFrom)} onChange={(v: string) => upd({ yearFrom: Math.min(Number(v), rules.yearTo) })} options={eraYears} />
                            <Select label="To" value={String(rules.yearTo)} onChange={(v: string) => upd({ yearTo: Math.max(Number(v), rules.yearFrom) })} options={eraYears} />
                          </div>
                        )}
                        <Select
                          label="Never touch the last"
                          value={protectCustom || rules.protectDate ? "custom" : String(rules.protectDays)}
                          onChange={(v: string) => {
                            setProtectCustom(v === "custom");
                            if (v === "custom") upd({ protectDate: rules.protectDate || "", protectDays: 0 });
                            else upd({ protectDays: Number(v), protectDate: "" });
                          }}
                          options={[
                            { value: "0", label: "Off" },
                            ...AGE_DAY_OPTIONS.map((d) => ({ value: String(d), label: `${spanLabel(d)} (${sinceCutoff(d)})` })),
                            { value: "custom", label: "Custom date" },
                          ]}
                        />
                        {(protectCustom || rules.protectDate !== "") && <Input label="Custom date" value={rules.protectDate} onChange={(v: string) => upd({ protectDate: v.trim(), protectDays: 0 })} placeholder="YYYY-MM-DD" />}
                      </>
                    )}
                    {groupBox(
                      "kind",
                      "What kind of post",
                      <>
                        <div style={{ fontSize: 13.5, color: theme.text.primary, lineHeight: 1.45 }}>Turned on means these can be deleted. Turn a type off to keep it.</div>
                        <div style={{ fontSize: 12.5, color: theme.text.secondary, marginTop: -6, lineHeight: 1.45 }}>{`Deleting: ${deletingLine.join(", ") || "nothing yet"} · Keeping: ${keepingLine.join(", ") || "none"}`}</div>
                        <div className="xpc-kinds-grid">
                          <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                            <div style={{ fontSize: 13, fontWeight: 600, color: theme.text.primary }}>Kind</div>
                            <KindToggle label="Posts" value={rules.posts} onChange={(v: boolean) => upd({ posts: v })} />
                            <KindToggle label="Replies" value={rules.replies} onChange={(v: boolean) => upd({ replies: v })} />
                            <KindToggle label="Reposts" value={rules.reposts} onChange={(v: boolean) => upd({ reposts: v })} />
                            {ARCHIVE_CAPS.hasQuoteFields && <KindToggle label="Quote posts" value={rules.quotes} onChange={(v: boolean) => upd({ quotes: v })} />}
                            <KindToggle label="Community posts" value={rules.community} onChange={(v: boolean) => upd({ community: v })} />
                          </div>
                          <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                            <div style={{ fontSize: 13, fontWeight: 600, color: theme.text.primary }}>Content</div>
                            <KindToggle label="Photos" value={rules.mediaPhotos} onChange={(v: boolean) => upd({ mediaPhotos: v })} />
                            <KindToggle label="Videos" value={rules.mediaVideos} onChange={(v: boolean) => upd({ mediaVideos: v })} />
                            <KindToggle label="GIFs" value={rules.mediaGifs} onChange={(v: boolean) => upd({ mediaGifs: v })} />
                            <KindToggle label="Text only" value={rules.mediaText} onChange={(v: boolean) => upd({ mediaText: v })} />
                            <div style={{ fontSize: 12.5, color: theme.text.tertiary, lineHeight: 1.45 }}>Leave all four off to include every kind of content. Turn one or more on to delete only those.</div>
                          </div>
                        </div>
                        {!ARCHIVE_CAPS.hasQuoteFields && <div style={{ fontSize: 12.5, color: theme.text.tertiary, lineHeight: 1.45 }}>Your archive doesn't mark which posts are quotes, so any quotes are handled by your other rules like regular posts.</div>}
                        <div style={{ fontSize: 12.5, color: theme.text.tertiary, marginTop: -6, lineHeight: 1.45 }}>Community posts means posts made inside X Communities (groups), not Community Notes.</div>
                        <div>
                          <HandleSearch
                            heading="Your replies to, or posts that mention, these accounts"
                            label="Search handles"
                            picked={rules.replyHandles}
                            choices={replyChoices}
                            top={topReplied}
                            topLabel="Accounts you reply to or mention most"
                            ready={archiveReady}
                            onChange={(next: string[]) => upd({ replyHandles: next, ...(next.length > 0 ? { replies: true, posts: true } : {}) })}
                          />
                          <div style={{ fontSize: 12.5, color: theme.text.tertiary, marginTop: 8, lineHeight: 1.45 }}>Picks your own replies to these accounts and your posts that @mention them. Their posts and accounts aren't affected.</div>
                        </div>
                        <div>
                          <HandleSearch
                            heading="Undo your reposts of these accounts"
                            label="Search handles"
                            picked={repostList(rules.repostOf)}
                            choices={repostChoices}
                            top={topReposted}
                            topLabel="Accounts you repost most"
                            ready={archiveReady}
                            onChange={(next: string[]) => upd({ repostOf: next.join(" "), ...(next.length > 0 ? { reposts: true } : {}) })}
                          />
                          {repostLine !== "" && <div role="status" style={{ fontSize: 12.5, color: theme.text.tertiary, marginTop: 8, lineHeight: 1.45 }}>{repostLine}</div>}
                          <div style={{ fontSize: 12.5, color: theme.text.tertiary, marginTop: 6, lineHeight: 1.45 }}>Undoing a repost only removes your repost. The original author's post stays public.</div>
                        </div>
                      </>
                    )}
                    {groupBox(
                      "engage",
                      "Likes",
                      <>
                        <LikesCapPicker
                          postsCap={rules.postsLikesMax}
                          repliesCap={rules.repliesLikesMax}
                          focus={likesFocus}
                          restore={likesLast}
                          onFocus={setLikesFocus}
                          onChange={setLikesCap}
                          presets={capPresets(ENGAGE_PRESETS)}
                        />
                        <div style={{ fontSize: 13, color: theme.text.secondary, lineHeight: 1.45, marginTop: 8 }}>{`Select Posts or Replies, then set the number. The Posts option only counts your own original posts. Reposts are skipped because their likes belong to the original author, and community posts are under What kind of post. The Replies option only counts replies to other people, so your own threads (replies to your own posts) stay. Type a number, use + or −, or tap one of the number buttons below. The ${COUNT_INDEX.maxLikes > 0 ? formatEngage(COUNT_INDEX.maxLikes) : "last"} button is the most likes any of your own posts has, so it's the highest you can set.`}</div>
                      </>
                    )}
                    {groupBox(
                      "words",
                      "Profanity, slurs and people",
                      <>
                        <div>
                          <div style={{ display: "inline-block", borderRadius: 999, padding: "6px 14px", background: theme.fill.accentSubtle, border: `1.5px solid ${theme.border.focus}`, color: theme.text.primary, fontSize: 13, fontWeight: 600, marginBottom: 10 }}>
                            {archiveReady ? `Found in your posts: ${swearFound.length}` : "Found in your posts: after your archive loads"}
                          </div>
                          <Toggle label="Profanity and slurs" value={rules.deleteSlurs} onChange={toggleSlurPreset} />
                          <div style={{ fontSize: 12.5, color: theme.text.secondary, lineHeight: 1.45, marginBottom: 10 }}>Also catches word endings and disguised spellings. Only the ones found in your posts are shown below.</div>
                          <div id="pick-risky" style={{ borderRadius: 12, border: `1px solid ${theme.border.default}`, background: theme.bg.subtle, padding: "10px 14px", marginBottom: 12 }}>
                            <Toggle label="Risky old posts" value={riskyFlag} onChange={toggleRiskyFlag} />
                            <div style={{ fontSize: 12.5, color: theme.text.secondary, lineHeight: 1.45 }}>Finds posts older than 1 year that could come back to bite you if someone likes or quotes them. It looks for:</div>
                            <ul style={{ margin: "6px 0", paddingLeft: 20, fontSize: 12.5, color: theme.text.secondary, lineHeight: 1.5 }}>
                              <li>Work or job venting and partying, like "my boss", "hate my job", "called in sick", "hungover", "so drunk"</li>
                              <li>Profanity or insults, like "idiot", "stupid", "shut up", plus the profanity list above</li>
                              <li>Heated ALL-CAPS rants (most of a post in capital letters)</li>
                              <li>Personal info like a phone number or email address you posted by accident</li>
                            </ul>
                            <div style={{ fontSize: 12.5, color: theme.text.secondary, lineHeight: 1.45 }}>Turning it on only flags these posts below for you to look at. It doesn't add anything to your delete list. If a post matches a keep rule or you tap Keep, it stays.</div>
                            {riskyFlag && (
                              <div style={{ marginTop: 8 }}>
                                <Toggle label="Also put flagged posts on the delete list" value={riskyOn} onChange={toggleRiskyPreset} />
                                <div style={{ fontSize: 12.5, color: theme.text.secondary, lineHeight: 1.45 }}>Off by default. On adds the work, partying and insult words to your delete words and, if you haven't set a time, sets When it was posted to Older than 1 year. Pick Posts or Replies under What kind of post too. ALL-CAPS rants and personal info stay flag-only; they're deleted only if another rule you picked covers them. Nothing is deleted without your Approve.</div>
                              </div>
                            )}
                            {archiveReady && riskyIdx && (
                              <div style={{ fontSize: 12.5, color: theme.text.primary, lineHeight: 1.45, marginTop: 6 }}>{`Whole archive: ${pl(riskyIdx.total || 0, "post", "posts")} older than 1 year flagged. ${riskyIdx.work || 0} work or partying · ${riskyIdx.insult || 0} profanity or insults · ${riskyIdx.caps || 0} ALL-CAPS · ${riskyIdx.personal || 0} personal info. A post can have more than one reason.`}</div>
                            )}
                            {archiveReady && riskyFlag && riskyRows.length > 0 && (
                              <div style={{ marginTop: 6 }}>
                                {riskyRows.map(({ p, why }, i) => {
                                  const pinned = pins.includes(p.id);
                                  return (
                                    <div key={"risky-" + p.id} style={{ display: "flex", gap: 10, alignItems: "flex-start", padding: "8px 0", borderTop: i === 0 ? "none" : `1px solid ${theme.border.subtle}` }}>
                                      <button type="button" className="xpc-keep" aria-pressed={pinned} onClick={() => togglePin(p.id)} style={pinned ? { background: theme.text.success, color: theme.text.onColor, border: `1.5px solid ${theme.text.success}` } : { background: theme.fill.successSubtle, color: theme.text.successDeep, border: `1.5px solid ${theme.text.success}` }}>
                                        <span>{pinned ? "Kept" : "Keep"}</span>
                                      </button>
                                      <div style={{ flex: "1 1 0", minWidth: 0 }}>
                                        <div style={{ fontSize: 14, lineHeight: 1.4, color: theme.text.primary, overflowWrap: "anywhere" }}>
                                          <SnippetText text={p.text} media={Boolean(p.media || p.gif)} linkColor={theme.text.accent} render={(shown) => <span>{shown}</span>} />
                                        </div>
                                        <div style={{ fontSize: 12.5, color: theme.text.tertiary, marginTop: 4 }}>
                                          {`Flagged: ${why.join(", ")} · ${ageLabel(p.daysAgo)}`}
                                          <OpenOnX id={p.id} />
                                        </div>
                                      </div>
                                    </div>
                                  );
                                })}
                              </div>
                            )}
                          </div>
                          {archiveReady && (foundWordRows.length > 0 || foundSlurRows.length > 0) && (
                            <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginBottom: 10 }}>
                              {foundSlurRows.map((row) => (
                                <span key={"slur-" + row.word} title="Covered by Profanity and slurs" style={{ borderRadius: 999, padding: "5px 12px", background: "#1F2A37", border: "1px solid #1F2A37", color: "#FFFFFF", fontSize: 13, fontFamily: theme.font.family }}>{`${row.word} · ${row.count}`}</span>
                              ))}
                              {foundWordRows.map((row) =>
                                row.checked ? (
                                  chip(`${maskSsn(row.word)} · ${row.count}`, () => toggleFoundWord(row.word), row.word)
                                ) : (
                                  <button key={row.word} type="button" onClick={() => toggleFoundWord(row.word)} title="Use this word again" style={{ borderRadius: 999, padding: "5px 12px", background: theme.bg.base, border: `1px dashed ${theme.border.default}`, color: theme.text.tertiary, fontSize: 13, fontFamily: theme.font.family, cursor: "pointer" }}>{`+ ${maskSsn(row.word)}`}</button>
                                )
                              )}
                            </div>
                          )}
                          <div style={{ display: "flex", gap: 8, alignItems: "flex-end", flexWrap: "wrap" }}>
                            <Input label="Add your own words or hashtags" value={deleteDraft} onChange={setDeleteDraft} placeholder="e.g. giveaway, #oldhashtag" />
                            <Button label="Add" onClick={() => addWord("delete")} />
                          </div>
                          {customDeleteWords.length > 0 && (
                            <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginTop: 8 }}>
                              {customDeleteWords.map((w) => chip(maskSsn(w), () => removeDeleteWord(w), w))}
                            </div>
                          )}
                          <div style={{ fontSize: 12.5, color: theme.text.secondary, lineHeight: 1.45, marginTop: 8 }}>Words you add here are checked against your entire archive, including long posts, after you tap Done picking.</div>
                        </div>
                        <div>
                          <div style={{ fontSize: 13, color: theme.text.secondary, marginBottom: 8 }}>Never delete posts containing</div>
                          {rules.keepWords.length > 0 && (
                            <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginBottom: 10 }}>{rules.keepWords.map((w) => chip(w, () => upd({ keepWords: rules.keepWords.filter((x) => x !== w) }), w))}</div>
                          )}
                          <div style={{ display: "flex", gap: 8, alignItems: "flex-end", flexWrap: "wrap" }}>
                            <Input value={keepDraft} onChange={setKeepDraft} placeholder="e.g. wedding, family" />
                            <Button label="Add" onClick={() => addWord("keep")} />
                          </div>
                        </div>

                      </>
                    )}
                    {groupBox(
                      "keep",
                      "Always keep",
                      <>
                        <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
                          <button
                            type="button"
                            aria-pressed={rules.keepMedia}
                            onClick={() => upd({ keepMedia: !rules.keepMedia })}
                            style={{ borderRadius: 999, padding: "6px 14px", background: rules.keepMedia ? theme.fill.successSubtle : theme.bg.base, border: `1.5px solid ${theme.text.success}`, color: theme.text.successDeep, fontSize: 13, fontWeight: 600, fontFamily: theme.font.family, cursor: "pointer" }}
                          >
                            Keep my photos/art
                          </button>
                        </div>
                        <div style={{ fontSize: 12.5, color: theme.text.tertiary, marginTop: -4, lineHeight: 1.45 }}>Keeps your posts with a photo, video, or GIF. Reposts of someone else's media are not included.</div>
                        <Toggle label="Keep the whole thread if you keep any post in it" value={rules.keepThreads} onChange={(v: boolean) => upd({ keepThreads: v })} />
                        <div style={{ fontSize: 12.5, color: theme.text.tertiary, marginTop: -6, lineHeight: 1.45 }}>So your thread doesn't end up with missing pieces.</div>
                        {rules.keepThreads && threadExtraKept > 0 && (
                          <div style={{ fontSize: 12.5, color: theme.text.tertiary, marginTop: -6, lineHeight: 1.45 }}>{`This is also keeping ${threadExtraKept} sibling ${threadExtraKept === 1 ? "post" : "posts"} that share a parent, even if that parent isn't in the archive.`}</div>
                        )}
                        <div>
                          <div style={{ fontSize: 13, color: theme.text.secondary, marginBottom: 8 }}>Find posts to keep</div>
                          <Input value={keepFind} onChange={setKeepFind} placeholder="Search words, or a post id" />
                          <div style={{ fontSize: 12.5, color: theme.text.tertiary, marginTop: 6, lineHeight: 1.45 }}>Searches the sample of posts loaded on this Page, not your whole archive. To keep a post that isn't shown, use "Keep a post by its link" below.</div>
                          <div style={{ fontSize: 12.5, color: theme.text.secondary, marginTop: 4, lineHeight: 1.45 }}>{'Want to search your whole archive? Ask in chat (like "find my posts about …") and the matches pop up right here.'}</div>
                          {keepFind.trim() !== "" && (
                            <div style={{ marginTop: 10 }}>
                              {keepFindHits.length === 0 && <div style={{ fontSize: 13, color: theme.text.tertiary }}>No matches.</div>}
                              {keepFindHits.map((p, i) => {
                                const pinned = pins.includes(p.id);
                                return (
                                  <div key={p.id} style={{ display: "flex", gap: 10, alignItems: "flex-start", padding: "8px 0", borderTop: i === 0 ? "none" : `1px solid ${theme.border.subtle}` }}>
                                    <button
                                      type="button"
                                      className="xpc-keep"
                                      aria-pressed={pinned}
                                      onClick={() => togglePin(p.id)}
                                      style={pinned ? { background: theme.text.success, color: theme.text.onColor, border: `1.5px solid ${theme.text.success}` } : { background: theme.fill.successSubtle, color: theme.text.successDeep, border: `1.5px solid ${theme.text.success}` }}
                                    >
                                      <span>{pinned ? "Kept" : "Keep"}</span>
                                    </button>
                                    <div style={{ flex: "1 1 0", minWidth: 0 }}>
                                      <div style={{ fontSize: 14, lineHeight: 1.4, color: theme.text.primary, overflowWrap: "anywhere" }}>
                                        <SnippetText text={p.text} media={Boolean(p.media || p.gif)} linkColor={theme.text.accent} render={(shown) => <span>{shown}</span>} />
                                      </div>
                                      <div style={{ fontSize: 12.5, color: theme.text.tertiary, marginTop: 4 }}>
                                        {`${ageLabel(p.daysAgo)} · ${effectiveType(p)} · ${pl(p.likes, "like", "likes")}`}
                                        <OpenOnX id={p.id} />
                                      </div>
                                    </div>
                                  </div>
                                );
                              })}
                            </div>
                          )}
                        </div>
                        {archiveFind !== null && (
                          <div id="pick-archive-search" style={{ borderRadius: 12, border: `1px solid ${theme.border.default}`, background: theme.bg.subtle, padding: "12px 14px", display: "flex", flexDirection: "column", gap: 8 }}>
                            <div style={{ fontSize: 14, fontWeight: 650, color: theme.text.primary, lineHeight: 1.4 }}>{archiveFindHeading(archiveFind)}</div>
                            {archiveFind.total > archiveFind.shown && <div style={{ fontSize: 12.5, color: theme.text.tertiary, lineHeight: 1.45 }}>Ask in chat with more words to narrow it down.</div>}
                            <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                              {archiveFind.items.length > 0 && <Button label={archiveFindNew.length === 0 ? "All kept" : `Keep all ${archiveFind.items.length}`} variant="primary" disabled={archiveFindNew.length === 0} onClick={() => setPins([...pins, ...archiveFindNew])} />}
                              <Button label="Clear" onClick={() => setArchiveFindHidden(archiveFindStamp)} />
                            </div>
                            {archiveFind.items.map((h, i) => {
                              const pinned = pins.includes(h.id);
                              return (
                                <div key={h.id} style={{ display: "flex", gap: 10, alignItems: "flex-start", padding: "8px 0", borderTop: i === 0 ? "none" : `1px solid ${theme.border.subtle}` }}>
                                  <button
                                    type="button"
                                    className="xpc-keep"
                                    aria-pressed={pinned}
                                    onClick={() => togglePin(h.id)}
                                    style={pinned ? { background: theme.text.success, color: theme.text.onColor, border: `1.5px solid ${theme.text.success}` } : { background: theme.fill.successSubtle, color: theme.text.successDeep, border: `1.5px solid ${theme.text.success}` }}
                                  >
                                    <span>{pinned ? "Kept" : "Keep"}</span>
                                  </button>
                                  <div style={{ flex: "1 1 0", minWidth: 0 }}>
                                    <div style={{ fontSize: 14, lineHeight: 1.4, color: theme.text.primary, overflowWrap: "anywhere" }}>
                                      <SnippetText text={h.text} media={false} linkColor={theme.text.accent} render={(shown) => <span>{shown}</span>} />
                                    </div>
                                    <div style={{ fontSize: 12.5, color: theme.text.tertiary, marginTop: 4 }}>
                                      {`${h.date} · ${h.type} · ${pl(h.likes, "like", "likes")}`}
                                      <OpenOnX id={h.id} />
                                    </div>
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        )}
                        <div>
                          <div style={{ fontSize: 13, color: theme.text.secondary, marginBottom: 8 }}>Keep a post by its link</div>
                          <div style={{ display: "flex", gap: 8, alignItems: "flex-end", flexWrap: "wrap" }}>
                            <textarea
                              aria-label="Post links or ids"
                              value={pinDraft}
                              rows={pinDraft.includes("\n") ? 6 : 4}
                              placeholder={"https://x.com/you/status/…\nPaste one link or many, one per line"}
                              autoComplete="off"
                              autoCapitalize="none"
                              spellCheck={false}
                              onChange={(e: { target: { value: string } }) => setPinDraft(e.target.value)}
                              style={{ boxSizing: "border-box", flex: "1 1 260px", minWidth: 0, padding: "9px 12px", borderRadius: 10, background: theme.bg.base, border: `1px solid ${theme.border.default}`, color: theme.text.primary, fontSize: 14, fontFamily: theme.font.family, lineHeight: 1.4, minHeight: 104, resize: "vertical" }}
                            />
                            <Button label="Keep" onClick={addPinByLink} />
                          </div>
                          <div style={{ fontSize: 12.5, color: theme.text.tertiary, marginTop: 6, lineHeight: 1.45 }}>Paste one link or many at once (one per line, or split by spaces or commas). Post ids work too.</div>
                          {pinNote !== "" && <div style={{ fontSize: 13, color: theme.text.secondary, lineHeight: 1.45, marginTop: 6 }}>{pinNote}</div>}
                        </div>
                      </>
                    )}
                    {groupBox(
                      "more",
                      "More options",
                      <>
                        <Select
                          label="Run order"
                          value={order as string}
                          onChange={(v: string) => setOrder(v as Order)}
                          options={[
                            { value: "oldest", label: "Oldest first" },
                            { value: "newest", label: "Newest first" },
                            { value: "low", label: "Fewest likes first" },
                          ]}
                        />
                        <Toggle label="Keep posts that @mention someone else" value={rules.skipMentions} onChange={(v: boolean) => upd({ skipMentions: v })} />
                        <div style={{ fontSize: 12.5, color: theme.text.tertiary, marginTop: -6, lineHeight: 1.45 }}>Keeps posts where you tagged someone. Replies don't count just because X added the @name.</div>
                      </>
                    )}
                    <div className="xpc-groups-col">{packed.when}{packed.engage}{packed.keep}</div>
                    <div className="xpc-groups-col">{packed.kind}{packed.words}{packed.more}</div>
                  </div>
                </div>

                {recentOnly && (
                  <div style={{ ...panel, padding: 16, fontSize: 14, color: theme.text.secondary, lineHeight: 1.5 }}>Recent only · not your full history. This list is only about the last 3,200 posts, not your full archive.</div>
                )}
                {archiveReady && (
                  <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                    <div>
                      <Button label="Done picking" variant="primary" disabled={!rulesActive} onClick={() => { setCopied(false); setHandoff("picks"); markSent(); }} />
                    </div>
                    {!rulesActive && <div style={{ fontSize: 13, color: theme.text.secondary, lineHeight: 1.45 }}>Pick a cleanup or turn on a rule to use Done picking.</div>}
                    {!countsExact && <div style={{ fontSize: 13, color: theme.text.secondary, lineHeight: 1.45 }}>Some rules (whole threads, @mentions, word lists) are counted after you tap Done picking.</div>}
                    {picksChanged && handoff !== "picks" && <div style={{ fontSize: 13, color: theme.text.warning, lineHeight: 1.45 }}>You changed picks since Done picking. Tap Done picking again.</div>}
                    {handoff === "picks" && codePanel("These are your picks.", handoffCode("picks"), "This Page can't talk to the bot directly. Paste this code in the chat box below so the bot can save your picks, recount your whole archive, and unlock Review. You don't need to leave this Page.")}
                  </div>
                )}
                {archiveReady && (
                  <div id="pick-posts">
                    <div style={subhead}>Your posts</div>
                    <div style={subhint}>{`Only posts that match your rules are marked for deletion.${LOADED_TOTALS && pool.length < scanned ? ` This list is a sample of ${pl(pool.length, "post", "posts")} from your ${scanned.toLocaleString("en-US")}, the ones most worth a look first; the tab counts cover the whole archive.` : ""}`}</div>
                    <div style={{ display: "flex", flexWrap: "wrap", gap: 12, alignItems: "flex-end", marginBottom: 12 }}>
                      <div style={{ flex: "1 1 280px", minWidth: 0 }}>
                        <Input label="Search posts" value={search} onChange={setSearch} placeholder="Type a word or @name" />
                      </div>
                      <Segmented
                        value={listView}
                        onChange={(v: ListView) => setListView(v)}
                        options={listViewOptions}
                      />
                      <Select
                        label="Run order"
                        value={order as string}
                        onChange={(v: string) => setOrder(v as Order)}
                        options={[
                          { value: "oldest", label: "Oldest first" },
                          { value: "newest", label: "Newest first" },
                          { value: "low", label: "Fewest likes first" },
                        ]}
                      />
                    </div>
                    <div className="xpc-list" style={{ border: `1px solid ${theme.border.default}`, background: theme.bg.elevated }}>
                      {visiblePosts.slice(0, listShown).map((p, i) => renderRow(p, i))}
                      {visiblePosts.length > listShown && (
                        <div style={{ padding: 12, textAlign: "center" }}>
                          <div style={{ fontSize: 12.5, color: theme.text.tertiary, marginBottom: 6 }}>{`Showing ${listShown.toLocaleString("en-US")} of ${visiblePosts.length.toLocaleString("en-US")}`}</div>
                          <Button label="Show more" variant="quiet" onClick={() => setListShown(listShown + 20)} />
                        </div>
                      )}
                      {visiblePosts.length === 0 && <div style={{ padding: 20, fontSize: 14, color: theme.text.tertiary }}>Nothing here for this search or view.</div>}
                    </div>
                  </div>
                )}
              </div>
            )}

            {step === "review" && (
              <div style={{ display: "flex", flexDirection: "column", gap: 32 }}>
                <ForHandle id="for-review" handle={SIGNED_IN_HANDLE} color={loadedColor} what={acctRows.length >= 2 ? "This preview, its Approve and its deletes are only for this account." : "This preview, its Approve and its deletes are for this account."} />
                <style>{`
                  .xpc-totals { width: auto; max-width: 420px; border-collapse: collapse; font-size: 14px; line-height: 1.3; }
                  .xpc-totals th, .xpc-totals td { padding: 5px 16px 5px 0; vertical-align: top; }
                  .xpc-totals th:not(:first-child), .xpc-totals td:not(:first-child) { text-align: right; padding-left: 20px; padding-right: 0; }
                `}</style>
                {!archiveReady && (
                  <div style={{ ...panel, padding: 16, display: "flex", flexWrap: "wrap", alignItems: "center", gap: 12, justifyContent: "space-between" }}>
                    <span style={{ fontSize: 14, color: theme.text.secondary }}>Approve stays off until your archive is loaded.</span>
                  </div>
                )}
                {recentOnly && (
                  <div style={{ ...panel, padding: 16, fontSize: 14, color: theme.text.secondary, lineHeight: 1.5 }}>Recent only · not your full history. This list is only about the last 3,200 posts, not your full archive.</div>
                )}
                {projEl("proj-review")}
                <GoalReviewCard items={goalItems} ids={goalIds} rules={rules} pins={pins} toGoals={toGoals} />
                <div id="rev-totals" data-xsec="Totals">
                  <div style={subhead}>Totals</div>
                  {archiveReady && <div style={subhint}>{!countsExact ? "Counts update after you tap Done picking in Pick." : `${scanned.toLocaleString("en-US")} scanned = ${kept.toLocaleString("en-US")} staying + ${matched.toLocaleString("en-US")} to delete.${protectedCount >= 0 ? ` ${protectedCount.toLocaleString("en-US")} of the staying posts ${protectedCount === 1 ? "is" : "are"} protected by a keep rule or marked Keep by you.` : ""}${rules.keepThreads && threadExtraKept > 0 ? ` The thread rule is keeping ${threadExtraKept.toLocaleString("en-US")} extra ${threadExtraKept === 1 ? "post" : "posts"}.` : ""}`}</div>}
                  {isFullWipe && (
                    <div style={{ ...panel, padding: 16, margin: "0 0 16px" }}>
                      <div style={{ fontSize: 16, fontWeight: 650, color: theme.text.primary, marginBottom: 6 }}>Type to confirm</div>
                      <div style={{ fontSize: 15, lineHeight: 1.55, color: theme.text.secondary, marginBottom: 10 }}>{`Big cleanup: ${matched.toLocaleString("en-US")} of ${scanned.toLocaleString("en-US")} posts. Any cleanup over half your archive or 10,000+ posts needs this step. Type ${wipePhrase} to turn on Approve. Kept posts always stay.`}</div>
                      {countsExact && batchReady ? (
                        <Input label="Confirmation" value={wipeConfirm} onChange={setWipeConfirm} placeholder={wipePhrase} />
                      ) : (
                        <div>
                          <div style={{ fontSize: 13, color: theme.text.secondary, marginBottom: 6 }}>Confirmation</div>
                          <div aria-disabled="true" style={{ borderRadius: 8, padding: "10px 12px", background: theme.bg.base, border: `1px solid ${theme.border.default}`, color: theme.text.tertiary, fontSize: 14, fontFamily: theme.font.family, opacity: 0.6, cursor: "not-allowed" }}>{wipePhrase}</div>
                          <div style={{ fontSize: 13, color: theme.text.secondary, lineHeight: 1.45, marginTop: 6 }}>Tap Done picking in Pick and paste the code in chat first to unlock this box.</div>
                        </div>
                      )}
                    </div>
                  )}
                  {(() => {
                    const rs = totalsRows.filter((r) => r[0] !== "Total" && /^\d+$/.test(r[1]) && /^\d+$/.test(r[2]));
                    if (!rs.length) return null;
                    const now = rs.map((r) => Number(r[1]) + Number(r[2])), after = rs.map((r) => Number(r[2]));
                    const cols = pieColors(rs.map((r) => r[0]));
                    return (
                      <div style={{ display: "flex", gap: 24, flexWrap: "wrap", alignItems: "center", margin: "0 0 12px", fontSize: 13, color: theme.text.secondary }}>
                        {[["Now", now], ["After cleanup", after]].map(([l, v]) => <div key={l as string} style={{ textAlign: "center" }}><div style={{ width: 72, height: 72, borderRadius: "50%", background: pie(v as number[], cols), boxShadow: `0 0 0 1px ${theme.border.default}`, margin: "0 auto 4px" }} />{l as string}</div>)}
                        <div>{rs.map((r, k) => <div key={r[0]} style={{ display: "flex", alignItems: "center", gap: 6 }}><span aria-hidden="true" className="xpc-pieswatch" style={{ display: "inline-block", width: 11, height: 11, borderRadius: 3, backgroundColor: cols[k], background: cols[k], boxShadow: `0 0 0 1px ${theme.border.default}`, flex: "0 0 auto" }} />{r[0] + ": " + now[k].toLocaleString("en-US") + " → " + after[k].toLocaleString("en-US")}</div>)}</div>
                      </div>
                    );
                  })()}
                  <table className="xpc-totals" style={{ color: theme.text.primary, fontFamily: theme.font.family }}>
                    <thead>
                      <tr>
                        {(["Type", "To delete", "Staying"] as const).map((h, i) => (
                          <th
                            key={h}
                            style={{
                              textAlign: i === 0 ? "left" : "right",
                              fontWeight: 600,
                              fontSize: 12,
                              color: theme.text.secondary,
                              borderBottom: `1px solid ${theme.border.default}`,
                            }}
                          >
                            {h}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {totalsRows.map((row, i) => {
                        const last = i === totalsRows.length - 1;
                        return (
                          <tr key={row[0]} style={{ fontWeight: last ? 650 : 400 }}>
                            {row.map((cell, j) => (
                              <td
                                key={`${row[0]}-${j}`}
                                style={{
                                  textAlign: j === 0 ? "left" : "right",
                                  borderTop: last ? `1px solid ${theme.border.default}` : "none",
                                  paddingTop: last ? 8 : 5,
                                  whiteSpace: "nowrap",
                                }}
                              >
                                {j === 0 ? cell : numCell(cell)}
                              </td>
                            ))}
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                  {!ARCHIVE_CAPS.hasQuoteFields && (
                    <div style={{ fontSize: 13, color: theme.text.secondary, marginTop: 8, lineHeight: 1.5, maxWidth: 640 }}>Quotes (n/a): not available from this archive, so that row is left out of the type counts. Posts, replies, reposts, community, and the total still add up.</div>
                  )}
                  <div style={{ fontSize: 14, color: theme.text.secondary, marginTop: 10, lineHeight: 1.5 }}>
                    {archiveReady && <div>{archiveVsProfileLine}</div>}
                    {archiveReady && profileCounterNote !== "" && <div style={{ fontSize: 12.5, color: theme.text.tertiary, lineHeight: 1.45 }}>{profileCounterNote}</div>}
                    {recentOnly && <div style={{ marginTop: 4 }}>{archiveVsProfileNote}</div>}
                  </div>
                </div>

                <div id="rev-stranger" data-xsec="Stranger check">
                  <div style={subhead}>Worth a second look</div>
                  {LOADED_STRANGER && archiveReady ? (
                    <div style={{ fontSize: 14, color: theme.text.secondary, lineHeight: 1.55 }}>
                      <div>{`${(politicalOn && LOADED_STRANGER.flagged_with_political != null ? LOADED_STRANGER.flagged_with_political : LOADED_STRANGER.flagged).toLocaleString("en-US")} of ${LOADED_STRANGER.scanned.toLocaleString("en-US")} posts may be worth a second look. Nothing is deleted from this summary.`}</div>
                      <ul style={{ margin: "8px 0 0", paddingLeft: 18 }}>
                        {([
                          ["leak", "Personal-leak patterns"],
                          ["job_hunt", "Job-hunt wording"],
                          ["fighty", "Fighty replies"],
                          ["old_media", "Old media"],
                          ["giveaway", "Giveaway replies"],
                        ] as const).map(([key, label]) => {
                          const row = LOADED_STRANGER.categories[key];
                          return (
                            <li key={key} style={{ marginBottom: 4 }}>
                              {`${label}: ${row.count.toLocaleString("en-US")}${row.samples.length ? ` — ${row.samples.map((x) => x.text).join(" · ")}` : ""}`}
                            </li>
                          );
                        })}
                        {politicalOn && LOADED_STRANGER.political && (
                          <li style={{ marginBottom: 4 }}>
                            {`Political wording: ${LOADED_STRANGER.political.count.toLocaleString("en-US")}${LOADED_STRANGER.political.samples.length ? ` — ${LOADED_STRANGER.political.samples.map((x) => x.text).join(" · ")}` : ""}`}
                          </li>
                        )}
                      </ul>
                      <label style={{ display: "flex", gap: 8, alignItems: "flex-start", marginTop: 10, cursor: "pointer" }}>
                        <input type="checkbox" checked={politicalOn} onChange={(e) => setPoliticalOn(e.target.checked)} style={{ marginTop: 3 }} />
                        <span>Political posts are only flagged if you turn this on. Off by default.</span>
                      </label>
                      {LOADED_STRANGER.suggested !== "" && <div style={{ marginTop: 8 }}>{`Suggested template (a hint only): ${LOADED_STRANGER.suggested}.`}</div>}
                    </div>
                  ) : (
                    <div style={{ fontSize: 14, color: theme.text.secondary, lineHeight: 1.55 }}>{archiveReady ? "No second-look summary has been added for this archive yet." : "After your archive loads, a short summary of posts that may be worth a second look appears here."}</div>
                  )}
                </div>
                <div id="rev-pace" data-xsec="How it runs">
                  <div style={subhead}>How it runs</div>
                  <div style={{ fontSize: 16, lineHeight: 1.55, color: theme.text.primary, margin: "0 0 14px" }}>X Post Cleaner is free and runs in your browser at a safe pace. Want it faster? Turn on Fast with your own X developer key. X charges that key about $0.01 per delete, billed by X to you. We never charge you or take a cut.</div>
                  <div style={{ fontSize: 13, color: theme.text.secondary, margin: "-6px 0 12px" }}>{`X prices and limits last checked ${formatIsoDate(PRICES_CHECKED)}`}</div>
                  <Segmented
                    value={lane}
                    onChange={(v: Lane) => setLane(v)}
                    options={[
                      { value: "free", label: "Free" },
                      { value: "fast", label: "Fast" },
                    ]}
                  />
                  {lane === "free" && (
                    <div style={{ marginTop: 16, display: "flex", flexDirection: "column", gap: 10 }}>
                      <div style={{ display: "flex", flexWrap: "wrap", gap: 16, alignItems: "flex-start" }}>
                        <div style={{ display: "flex", flexWrap: "wrap", gap: 16, alignItems: "flex-end" }}>
                          <Select
                            label="Pace"
                            value={speed as string}
                            onChange={(v: string) => setSpeed(v as Speed)}
                            options={[
                              { value: "steady", label: "Steady · 100 a day (default)" },
                              { value: "faster", label: "Faster · 200 a day" },
                              { value: "fastest", label: "Fastest · ~350 a day · higher chance of limits and checks" },
                            ]}
                          />
                          <span style={{ fontSize: 14, color: theme.text.secondary, paddingBottom: 8 }}>{matched === 0 ? "No posts selected yet." : `Finishes ${finishDate(days)}, ${days} day${days === 1 ? "" : "s"} at this pace.`}</span>
                        </div>
                        <div style={{ flex: "1 1 280px", minWidth: 0 }}>{paceSafetyNote}</div>
                      </div>
                      <div style={{ fontSize: 13, color: theme.text.tertiary, lineHeight: 1.5 }}>$0, no setup.</div>
                    </div>
                  )}
                  {lane === "fast" && (
                    <div style={{ marginTop: 16, display: "flex", flexDirection: "column", gap: 12 }}>
                      <div style={{ fontSize: 15, fontWeight: 650, color: theme.text.primary }}>Your key, your account, your bill</div>
                      <div style={{ fontSize: 14, color: theme.text.secondary, lineHeight: 1.5 }}>
                        {matched === 0
                          ? "About 4,500 a day (47 every 15 minutes, just under X's limit of 50), posts and replies only. Pick a cleanup to see the cost."
                          : !countsExact
                          ? "About 4,500 a day (47 every 15 minutes, just under X's limit of 50), posts and replies only. The cost shows after Done picking recounts your archive."
                          : `About 4,500 a day (47 every 15 minutes, just under X's limit of 50), posts and replies only. Finishes ${finishDate(days)}. X bills you about ${usd(fastCost)} for ${pl(fastCount, "delete", "deletes")} (about $0.01 each. X doesn't list an exact price, so check your usage in the X developer console after the first day of deletes).${fastReposts > 0 ? ` Your ${pl(fastReposts, "repost runs", "reposts run")} in the Free lane at your Free pace until X's API repost route is tested.` : ""}`}
                      </div>
                      {matched > 0 && (
                        <div style={{ maxWidth: 260 }}>
                          <Input label="Stop at $ (spending limit)" value={spendLimit === "" ? String(Math.ceil(fastCost)) : spendLimit} onChange={setSpendLimit} />
                          {!stopValid && <div style={{ fontSize: 13, color: theme.text.warning, lineHeight: 1.45, marginTop: 6 }}>That isn't a stop the bot can use. Type dollars from 0 to 100,000, like 25 or 1.50. Approve stays off until it's fixed.</div>}
                        </div>
                      )}
                      <div style={{ fontSize: 13, color: theme.text.tertiary, lineHeight: 1.5 }}>We never take money or see your card. Keys stay in your vault; revoke them anytime in X settings. This lane uses only X's official API — no browser clicking — so it stays inside X's developer rules. It deletes posts only (not likes).</div>
                      <div>
                        <Button label="Set it up for me: about 2 minutes of your time." variant="quiet" onClick={() => setFastSetup(fastSetup === "guide" ? "idle" : "guide")} />
                      </div>
                      {fastSetup === "guide" && (
                      <div style={{ ...panel, padding: 16, display: "flex", flexDirection: "column", gap: 10 }}>
                        <div style={{ fontSize: 14, fontWeight: 600 }}>Set it up for me: about 2 minutes of your time (sign in, accept X's terms, add credits)</div>
                        <div style={{ fontSize: 13, color: theme.text.secondary, lineHeight: 1.5 }}>The bot does the clicking in its browser: open the X developer console, create or reuse your app, open the app, then the Settings button at the top right (Authentication settings), and fill in Native App, the loopback callback and the website. The tweet.read, tweet.write, users.read and offline.access scopes are picked later, when you approve access. It pauses before Save and clicks Save only after you say yes. Then it runs the sign-in prompt and saves the tokens to your vault. Never paste keys in chat.</div>
                        <div style={{ fontSize: 13, color: theme.text.secondary, lineHeight: 1.5 }}>You step in only to sign in (and 2FA), accept X's developer terms, confirm Save, and add your card or credits on X.</div>
                        {tapLine("Type \"set it up for me\" in the chat box below. The bot takes it from there.")}
                        {phraseBox("xpc-copy-fast", "set it up for me")}
                        {copyHint("xpc-copy-fast")}
                      </div>
                      )}
                      {fastSetup === "ready" && <div style={{ fontSize: 13, color: theme.text.success, lineHeight: 1.5 }}>Your key is saved in your vault.</div>}
                      <div>
                        <Button label="I'll do it myself: about 10–15 minutes." variant="quiet" onClick={() => setFastSetup(fastSetup === "manual" ? "idle" : "manual")} />
                      </div>
                      {fastSetup === "manual" && (
                        <div style={{ ...panel, padding: 16, display: "flex", flexDirection: "column", gap: 8 }}>
                          <div style={{ fontSize: 14, fontWeight: 600 }}>I'll do it myself: about 10–15 minutes</div>
                          <div style={{ fontSize: 13, color: theme.text.secondary, lineHeight: 1.5 }}>1. Open console.x.com and sign in. 2. Accept X's developer terms. 3. Create a project and app, then open the app and the Settings button at the top right (Authentication settings): Native App, callback http://127.0.0.1:18787/callback, website https://x.com. Choose Native app / Public client, not "Web app, automated app or bot". Leave "Request email from users" off. Save only when you're ready. After Save, close the Client Secret dialog and do not copy the secret. Do not click Access Token – Generate. The scopes tweet.read, tweet.write, users.read and offline.access are picked later, when you approve access. 4. Add a card or credits on X. 5. Tell the bot you're done. It runs the sign-in prompt and saves the tokens to your vault. Never paste keys in chat.</div>
                        </div>
                      )}
                    </div>
                  )}
                </div>

                <div id="rev-sample" data-xsec="Summary">
                  <div style={subhead}>Summary</div>
                  <div style={{ fontSize: 16, lineHeight: 1.55, color: theme.text.primary }}>
                    {archiveReady && !countsExact ? "Counts update after Done picking." : archiveReady ? `${ranAlready ? `This cleanup already ran (see Done). With your current picks, ${matched.toLocaleString("en-US")} would be deleted and ${kept.toLocaleString("en-US")} would stay.` : `${matched.toLocaleString("en-US")} will be deleted. ${kept.toLocaleString("en-US")} stay.`}${noDateCount > 0 ? ` ${noDateCount.toLocaleString("en-US")} have no readable date and are left alone.` : ""}${LOADED_TOTALS && pool.length < scanned ? ` Totals cover the whole archive. Pick shows a sample of ${pl(pool.length, "post", "posts")}, the ones most worth a look first.` : ""}` : "Counts appear once your archive loads."}
                  </div>
                  {archiveReady && matched > 0 && (
                    <div style={{ fontSize: 14, color: theme.text.secondary, lineHeight: 1.5, marginTop: 6 }}>
                      {totalsRows
                        .filter((row) => row[0] !== "Total" && row[1] !== "0" && row[1] !== "n/a")
                        .map((row) => `${numCell(row[1])} ${row[1] === "1" ? ({ Posts: "post", Replies: "reply", Reposts: "repost", Quotes: "quote post", Community: "community post" } as Record<string, string>)[row[0]] || row[0].toLowerCase() : row[0] === "Community" ? "community posts" : row[0].toLowerCase()}`)
                        .join(" · ")}
                    </div>
                  )}
                  {archiveReady && LOADED_BATCH && !picksChanged && (
                    <div style={{ fontSize: 14, color: theme.text.secondary, lineHeight: 1.5, marginTop: 6 }}>{`Delete list saved and checked: ${pl(LOADED_BATCH.n, "post", "posts")}. The file is in the chat (check code ${LOADED_BATCH.sha.slice(0, 8)}).`}</div>
                  )}
                  {archiveReady && picksChanged && <div style={{ fontSize: 14, color: theme.text.warning, lineHeight: 1.5, marginTop: 6 }}>You changed picks since Done picking. Tap Done picking again.</div>}
                  <div style={{ marginTop: 12 }}>
                    <Button
                      label="← Back to Pick to change your rules"
                      variant="quiet"
                      onClick={() => {
                        setListView("delete");
                        goStep("pick");
                      }}
                    />
                  </div>
                </div>

                <div id="rev-export" data-xsec="Export and cooling-off" style={{ display: "flex", flexDirection: "column", gap: 14 }}>
                  <div>
                    <div style={subhead}>Export and cooling-off</div>
                    <div style={{ ...subhint, margin: 0 }}>Deletes are permanent. Download the list first; it has every link, date and the rule that matched.</div>
                  </div>
                  {LOADED_TOTALS ? (
                    <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                      <div>
                        <Button label="Download the delete list" disabled={!countsExact || matched === 0} onClick={() => { setCopied(false); setHandoff("export"); }} />
                      </div>
                      {handoff === "export" && codePanel(`Your full list has ${pl(matched, "post", "posts")}, too many to fit in this Page. Paste this code and the bot sends the file in the chat.`, handoffCode("export"))}
                    </div>
                  ) : (
                    <div style={{ display: "flex", flexWrap: "wrap", gap: 12, alignItems: "flex-end" }}>
                      <Select label="Format" value={exportFmt} onChange={(v: string) => setExportFmt(v)} options={[{ value: "csv", label: "CSV" }, { value: "json", label: "JSON" }]} />
                      <Button label="Download the delete list" onClick={doExport} disabled={matched === 0} />
                    </div>
                  )}
                  {exportNote !== "" && <div style={{ fontSize: 13, color: theme.text.success }}>{exportNote}</div>}
                  <Toggle label={coolOn ? "Cooling-off is on: nothing is deleted for 24 hours after you approve, so you can change your mind." : "Cooling-off: nothing is deleted for 24 hours after you approve, so you can change your mind. Off by default."} value={coolOn} onChange={setCoolOn} />
                  {coolOn && <div style={{ fontSize: 13, color: theme.text.secondary }}>{`First batch starts ${finishDate(1)}. You can cancel or change rules until then. The wait adds one day, so the finish date is ${finishDate(days)}.`}</div>}
                </div>

                <div id="rev-more" data-xsec="More options">
                  <Section heading="More options" collapsible defaultOpen={false}>
                    <Toggle label="Remove my likes (unlike posts I liked)" value={likesOn} onChange={setLikesOn} />
                    <div style={{ fontSize: 13, color: theme.text.secondary, lineHeight: 1.45, marginTop: -6 }}>Separate from deleting your posts. Off unless you turn it on. Runs in the Free browser lane at a slower, safe pace.</div>
                    {likesOn && (
                      <>
                        <Toggle label="Bookmark them first" value={likesBm} onChange={setLikesBm} />
                        <div id="likes-bm-note" style={{ fontSize: 13, color: theme.text.secondary, lineHeight: 1.45, marginTop: -6 }}>Off unless you turn it on. Saves each liked post to your bookmarks before unliking it, so you can still find it. A post is unliked only after its bookmark is confirmed. It adds one action per like to the same daily limit and needs its own Approve in chat: say <strong>Approve bookmark before unlike</strong>.</div>
                        <div style={{ fontSize: 14, fontWeight: 600, color: theme.text.primary }}>{likesTotal > 0 ? `With likes, done by ${finishDate(likesDays)}` : "The finish date shows once your like count loads."}</div>
                        <Text>{likesTotal > 0 ? `Unliking uses the same daily limit as deleting: your posts first, then likes. ${likesTotal.toLocaleString()} likes from like.js, done by ${finishDate(likesDays)}. Some likes on deleted or protected posts can't be reached; we list any that stick.` : "Unliking uses the same daily limit as deleting: your posts first, then likes. Your like count appears once your archive loads."}</Text>
                        {LOADED_LIKE_YEARS && LOADED_LIKE_YEARS.length > 0 && <div style={{ display: "flex", flexDirection: "column", gap: 3, marginTop: 6 }}><div style={{ fontSize: 13, color: theme.text.secondary }}>Likes by year of the liked post</div>{hRows(LOADED_LIKE_YEARS, theme.text.secondary)}</div>}
                      </>
                    )}
                    <Toggle label="Remove my bookmarks" value={bookmarksOn} onChange={setBookmarksOn} />
                    <div style={{ fontSize: 13, color: theme.text.secondary, lineHeight: 1.45, marginTop: -6 }}>Separate from deleting your posts. Off unless you turn it on. The archive has no bookmark list, so the bot reads them live from X (History → Bookmarks), shows you the count first, then runs at the same safe pace. Nobody is told when you remove a bookmark.</div>
                    {bookmarksOn && <div style={{ fontSize: 14, fontWeight: 600, color: theme.text.primary }}>{bookmarksTotal >= 0 ? `${bookmarksTotal.toLocaleString("en-US")} bookmarks · with bookmarks, done by ${finishDate(bookmarkDays)}` : "The bot reads your bookmark count after you Approve, and shows it before anything is removed."}</div>}
                    <Toggle label="Unfollow accounts" value={unfollowOn} onChange={setUnfollowOn} />
                    <div style={{ fontSize: 13, color: theme.text.secondary, lineHeight: 1.45, marginTop: -6 }}>Separate from deleting your posts. Off unless you turn it on. Runs in the Free browser lane at the same slower, safe pace, with its own preview and its own Approve. You choose who to keep: handles, mutuals, verified accounts, or your most recent N follows. X gives no follow dates, so "recent" means list order and is approximate. Unfollowing can't be bulk-undone.</div>
                    <div style={{ fontSize: 13, color: theme.text.secondary, lineHeight: 1.45 }}>Faster pace for these is opt-in and only for Pay Per Use keys. The cost for your list is shown first.</div>
                    {unfollowOn && <div style={{ fontSize: 14, fontWeight: 600, color: theme.text.primary }}>{followingTotal >= 0 ? `${followingTotal.toLocaleString("en-US")} accounts followed · with unfollows, done by ${finishDate(unfollowDays)}` : "The bot reads who you follow after you turn this on, and shows the count and a sample before anything is unfollowed."}</div>}
                  </Section>
                </div>

                <div className="xpc-xv-only" role="note" style={{ fontSize: 14, color: theme.text.secondary, lineHeight: 1.5 }}>Approve isn't in the reading view. Close it to approve from the normal view, where the usual checks stay the same.</div>
                <div id="rev-approve" style={{ paddingTop: 4, display: "flex", flexDirection: "column", gap: 10 }}>
                  <ForHandle id="for-approve" handle={SIGNED_IN_HANDLE} color={loadedColor} what="Approve deletes from this account only. Another account needs its own preview and Approve." />
                  {ranAlready && (
                    <div style={{ ...panel, padding: 14, fontSize: 14, color: theme.text.secondary, lineHeight: 1.5 }}>
                      <div style={{ fontWeight: 650, color: theme.text.primary }}>{runPhase === "running" ? "This cleanup is running now." : "This cleanup already ran."}</div>
                      {(runPhase === "running" ? "See Run for progress. " : "See Done for what was verified. ") + "To clean up more, change your picks in Pick and tap Done picking. Approve turns on again only for a new list the bot has saved and checked."}
                      <div style={{ marginTop: 8 }}>
                        <Button label={runPhase === "running" ? "Open Run" : "Open Done"} variant="quiet" onClick={() => goStep("run")} />
                      </div>
                    </div>
                  )}
                  {!approveAsk && handoff !== "approve" && !ranAlready && (
                    <div>
                      <Button label={countsExact ? `Approve ${pl(matched, "delete", "deletes")}` : "Approve deletes"} variant="primary" disabled={!archiveReady || !countsExact || matched === 0 || (isFullWipe && !wipeOk) || stopBlocks || !batchReady} onClick={() => setApproveAsk(true)} />
                    </div>
                  )}
                  {!countsExact && <div style={{ fontSize: 13, color: theme.text.secondary }}>Tap Done picking in Pick first, so the bot can recount your whole archive.</div>}
                  {countsExact && matched > 0 && !batchReady && !ranAlready && <div style={{ fontSize: 13, color: theme.text.secondary }}>{picksChanged ? "You changed picks since Done picking. Tap Done picking again." : "Approve turns on once the bot has saved and checked your delete list."}</div>}
                  {stopBlocks && <div style={{ fontSize: 13, color: theme.text.warning }}>Fix the Stop at $ amount in the Fast lane first.</div>}
                  {approveAsk && (
                    <div style={{ ...panel, padding: 16, display: "flex", flexDirection: "column", gap: 10 }}>
                      <div style={{ fontSize: 15, fontWeight: 650, color: theme.text.primary }}>{`Delete ${pl(matched, "post", "posts")} from X? This can't be undone.`}</div>
                      <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                        <Button label="Yes, approve" variant="primary" onClick={() => { setApproveAsk(false); setCopied(false); setHandoff("approve"); }} />
                        <Button label="Cancel" variant="quiet" onClick={() => setApproveAsk(false)} />
                      </div>
                    </div>
                  )}
                  {handoff === "approve" && batchReady && codePanel("This is your Approve. It works once, for this list only.", handoffCode("approve"))}
                </div>
              </div>
            )}

            {step === "run" && (
              <div style={{ display: "flex", flexDirection: "column", gap: 28 }}>
                <div id="run-progress" style={{ display: "flex", flexDirection: "column", gap: 16 }}>
                  <ForHandle id="for-run" handle={SIGNED_IN_HANDLE} color={loadedColor} what={runPhase === "idle" ? "Deletes here run on this account only." : "Deleting from this account."} />
                  {ACCOUNT_QUEUE && ACCOUNT_QUEUE.items.length > 0 && <QueueBox queue={ACCOUNT_QUEUE} colorOf={acctColorOf} />}
                  {runPhase === "idle" && (
                    <>
                      <Callout tone="info" lead="Preview">
                        Nothing is running yet. Finish Review and approve a cleanup list to start.
                      </Callout>
                      <Properties
                        items={[
                          { label: "Today", value: "Once a run starts: how many were deleted, how many are left, and the finish date." },
                          { label: "Daily note", value: "A short note each day: deleted, failed, left, and couldn't check." },
                          ...(lane === "fast" ? [{ label: "Spend so far", value: "What X has billed so far. The run stops at your spending limit." }] : []),
                          { label: "Lock or verification check", value: "The run stops and we tell you. It continues after you clear it." },
                        ]}
                      />
                    </>
                  )}
                  {runPhase === "running" && (
                    <>
                      <Callout tone="info" lead="Running, you can leave">
                        Deletes continue at the daily pace. If X slows things down, we wait and continue on our own.
                      </Callout>
                      <Properties
                        items={[
                          { label: "Today", value: `Deleted ${deletedSoFar}. ${leftCount} left. Done by ${finishDate(days)}.` },
                          { label: "Daily note", value: `Deleted ${deletedSoFar}. ${failedCount} failed${failedCount ? " (see tray)" : ""}. ${leftCount} left. Couldn't check: ${uncheckedCount}.` },
                          ...(lane === "fast"
                            ? [
                                { label: "Spend so far", value: `${usd(spentSoFar)} of ${usd(fastCost)} estimate · stops at ${usd(limitUsd)}. X bills you directly.` },
                              ]
                            : []),
                          { label: "Lock or verification check", value: "The run stops and we tell you. It continues after you clear it." },
                        ]}
                      />
                    </>
                  )}
                  {runPhase === "done" && (
                    <Callout tone="success" lead="Run finished">
                      {`Verified gone: ${verifiedGone}. Still live: ${failedCount}. Left: ${leftCount}. Couldn't check: ${uncheckedCount}.${lane === "fast" ? ` Spend ${usd(spentSoFar)} of ${usd(fastCost)} estimate.` : ""}`}
                    </Callout>
                  )}
                </div>

                {runPhase === "idle" && (
                  <div id="run-proof">
                    <div style={subhead}>Proof pass</div>
                    <div style={{ fontSize: 14, color: theme.text.secondary, lineHeight: 1.5, marginBottom: 8 }}>The proof pass runs automatically right after your cleanup finishes, then again 2 days later and 7 days later. You don't need to ask in chat. It checks that each deleted post is really gone.</div>
                    <Table
                      columns={["Check", "When", "Result"]}
                      rows={[
                        ["Right after the run", "Same day", "After a run"],
                        ["Re-check", "2 days later", "After a run"],
                        ["Final re-check", "7 days later", "After a run"],
                      ]}
                    />
                  </div>
                )}

                {runPhase === "done" && (
                  <div id="run-proof">
                    <div style={subhead}>Proof pass</div>
                    <Table
                      columns={["Check", "When", "Result"]}
                      rows={[
                        ["Right after the run", "Today", `Verified gone: ${verifiedGone}. Still live: ${failedCount}. Couldn't check: ${uncheckedCount}.`],
                        ["Re-check", LOADED_PROOF ? LOADED_PROOF.recheck : "Scheduled", proofCell(LOADED_PROOF ? LOADED_PROOF.recheck : "", LOADED_PROOF ? LOADED_PROOF.recheckResult : undefined)],
                        ["Final re-check", LOADED_PROOF ? LOADED_PROOF.final : "Scheduled", proofCell(LOADED_PROOF ? LOADED_PROOF.final : "", LOADED_PROOF ? LOADED_PROOF.finalResult : undefined)],
                      ]}
                    />
                  </div>
                )}

                <div id="run-count">
                  <div style={subhead}>Why didn't my profile post count drop?</div>
                  <div style={{ fontSize: 14, color: theme.text.secondary, lineHeight: 1.5 }}>{`The post number on your X profile${profileCount !== "" ? ` (${profileCount} when your archive loaded)` : ""} is X's lifetime counter. X often updates it slowly, sometimes days later, and it may never drop all the way: it can still count posts deleted years ago and posts that aren't in your archive. It doesn't tell you whether this cleanup worked.`}</div>
                  <div style={{ fontSize: 14, color: theme.text.secondary, lineHeight: 1.5, marginTop: 6 }}>{runPhase === "done" ? `What counts is the proof pass, which checks each post directly: ${verifiedGone} verified gone, ${failedCount} still live${failedCount > 0 ? " (listed with links so you can retry or delete them by hand)" : ""}, ${uncheckedCount} couldn't be checked.` : "What counts is the proof pass: right after your cleanup it checks each deleted post directly and shows how many are verified gone and which are still live."}</div>
                </div>

                {runPhase !== "running" && (
                  <div id="run-kit" style={{ display: "flex", flexDirection: "column", gap: 12 }}>
                    <div style={subhead}>After-cleanup kit</div>
                    {runPhase === "idle" && <div style={{ fontSize: 13, color: theme.text.tertiary, lineHeight: 1.45 }}>Opens after your run finishes. Shown here so you can look it over.</div>}
                    <div style={{ fontSize: 16, color: theme.text.primary, lineHeight: 1.55 }}>Deleting on X doesn't remove copies on Google or the Wayback Machine.</div>
                    <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))", gap: 12 }}>
                      <div style={{ borderRadius: 14, border: `1px solid ${theme.border.default}`, background: theme.bg.subtle, padding: "16px 18px", display: "flex", flexDirection: "column", gap: 10 }}>
                        <div style={{ fontSize: 16, fontWeight: 650, color: theme.text.primary }}>Remove outdated results</div>
                        <div style={{ fontSize: 14, color: theme.text.secondary, lineHeight: 1.5, flex: 1 }}>The bot files Google's Remove Outdated Content requests for deleted post URLs. You sign in to Google once. Removal isn't guaranteed.</div>
                        <div style={{ fontSize: 13, color: theme.text.secondary }}>Bot files the requests after you sign in to Google.</div>
                        {tapLine("File removal requests with the tap card in the chat.")}
                        {tapLine("Tap Recheck in 30 days in chat.")}
                      </div>
                      <div style={{ borderRadius: 14, border: `1px solid ${theme.border.default}`, background: theme.bg.subtle, padding: "16px 18px", display: "flex", flexDirection: "column", gap: 10 }}>
                        <div style={{ fontSize: 16, fontWeight: 650, color: theme.text.primary }}>Wayback Machine</div>
                        <div style={{ fontSize: 14, color: theme.text.secondary, lineHeight: 1.5, flex: 1 }}>The bot finds archived copies of your deleted posts, shows short clickable links, and prepares a removal-request email for you to review and send.</div>
                        <div style={{ fontSize: 13, color: theme.text.tertiary }}>Links to archived copies appear here after the run.</div>
                        <div style={{ fontSize: 13, color: theme.text.secondary, lineHeight: 1.5 }}>If you ask, the bot can also look for older copies of posts you deleted before. A removal request can help ask the Wayback Machine to exclude them. It's a request, not a guarantee.</div>
                        <div style={{ fontSize: 13, color: theme.text.secondary }}>Bot finds the copies and drafts the email. You review it and press Send.</div>
                        {tapLine("Prepare removal email with the tap card in the chat.")}
                        {tapLine("Tap Recheck in 30 days in chat.")}
                      </div>
                    </div>
                    <div>
                      {tapLine("Delete the archive copy from the bot's computer with the tap card in the chat.")}
                    </div>
                    <div style={{ ...panel, padding: 16, display: "flex", flexDirection: "column", gap: 10 }}>
                      <div style={{ fontSize: 16, fontWeight: 650, color: theme.text.primary }}>Disconnect when you're done</div>
                      <div style={{ fontSize: 14, color: theme.text.secondary, lineHeight: 1.5 }}>After a one-time cleanup, you can disconnect access. We never do this unless you ask. We keep access after a cleanup for your 2-day and 7-day proof passes, any retry pass, other cleanups, and optional maintenance. Once you're truly done, follow these steps or tell the bot "disconnect me from X".</div>
                      <div style={{ fontSize: 13, color: theme.text.secondary, lineHeight: 1.5 }}>
                        {lane === "fast"
                          ? "Open X Settings → Security and account access → Apps and sessions, and revoke the developer app you created (you can also remove it in console.x.com)."
                          : "No third-party app was added for the Free lane. Sign out of X in the bot's browser if you want to disconnect."}
                        {" "}Also look over X Settings → Security and account access → Apps and sessions → Connected apps, and revoke any old ones you don't use. You tap Revoke yourself; the bot never does.
                      </div>
                    </div>
                    <div style={{ ...panel, padding: 16, display: "flex", flexDirection: "column", gap: 10 }}>
                      <div style={{ fontSize: 16, fontWeight: 650, color: theme.text.primary }}>Protect your phone and email from spam, scammers, and unwanted calls</div>
                      <div style={{ fontSize: 14, color: theme.text.secondary, lineHeight: 1.5 }}>
                        Made by the same creator as X Post Cleaner, <strong>Spam Fortress</strong> is a free pair of privacy and anti-scam bots — <strong>Phone Fortress</strong> and <strong>Email Fortress</strong> — built to cut down spam calls, texts, junk mail, and scams while locking down your phone, inbox, and personal info. Each bot works on its own or pairs with the other in one tap, coaches you in plain English, and never sends, files, or submits anything without your OK.
                      </div>
                      {fortressDrop("phone", "Phone Fortress", "Cuts down spam calls, texts, and phone scams while locking down your number and personal info.", PHONE_FORTRESS_ITEMS)}
                      {fortressDrop("email", "Email Fortress", "Stops phishing and junk email, hardens your inbox, and tracks down who's selling your address.", EMAIL_FORTRESS_ITEMS)}
                    </div>
                  </div>
                )}

                <div id="run-grok">
                  <div style={subhead}>Grok and X privacy (optional)</div>
                  <div style={{ fontSize: 14, color: theme.text.secondary, lineHeight: 1.55 }}>
                    <div>Want X to stop using your posts and info to train Grok? Here's how to turn that off. It only stops future use. Anything already used for training stays used.</div>
                    <ol style={{ margin: "8px 0 0", paddingLeft: 20 }}>
                      <li style={{ marginBottom: 6 }}>On X, go to Settings and privacy → Privacy and safety → Data sharing and personalization → Grok & Third-party Collaborators. Training and personalization are separate switches.</li>
                      <li style={{ marginBottom: 6 }}>Under Data Sharing, untick "Allow your public data… to be used for training and fine-tuning", if the toggle is there.</li>
                      <li style={{ marginBottom: 6 }}>The personalize option under Grok Personalization is a separate switch.</li>
                      <li style={{ marginBottom: 6 }}>Protected posts are excluded from training.</li>
                      <li style={{ marginBottom: 6 }}>Standalone Grok.com and the Grok app have their own Data Controls setting, separate from X.</li>
                      <li style={{ marginBottom: 6 }}>You can also delete conversation history (X says this can take up to 30 days, with legal exceptions).</li>
                      <li style={{ marginBottom: 6 }}>Thumbs-up and thumbs-down can still feed training after an opt-out.</li>
                    </ol>
                    <div style={{ marginTop: 8 }}>You flip these switches yourself. X Post Cleaner never changes your settings. Official help: help.x.com/en/using-x/about-grok.</div>
                  </div>
                </div>

                <div id="run-tray" style={{ display: "flex", flexDirection: "column", gap: 12 }}>
                  <div style={subhead}>{runPhase === "idle" ? "Failure tray" : failedCount > 0 ? `Failure tray · ${failedCount} need a manual tap` : "Failure tray is clear"}</div>
                  {runPhase === "idle" && <div style={{ fontSize: 14, color: theme.text.secondary, lineHeight: 1.5 }}>If any post doesn't delete during a run, it shows here with a link so you can delete it yourself.</div>}
                  {failedCount > 0 && runPhase !== "idle" && (
                    <>
                      <div style={{ fontSize: 14, color: theme.text.secondary }}>These didn't delete automatically. Open each link on X and delete it yourself if you still want it gone.</div>
                      <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
                        <Button label={showFailed ? "Hide links" : "Show links"} onClick={() => setShowFailed(!showFailed)} />
                      </div>
                      {tapLine("Retry the failed posts with the tap card in the chat.")}
                      {showFailed && (
                        <Table
                          columns={["Link", "Why"]}
                          rows={LOADED_FAILED.map((row) => [statusUrl(row.id), row.reason])}
                        />
                      )}
                    </>
                  )}
                </div>

                <div id="run-more">
                  <Section heading="Maintenance (optional)" collapsible defaultOpen={false}>
                    {tapLine("Tap Weekly digest in chat.")}
                    {tapLine("Tap Auto-continue in chat.")}
                    {tapLine("Tap Rolling cleanup in chat.")}
                    <div style={{ fontSize: 13, color: theme.text.tertiary, lineHeight: 1.45, marginTop: 4 }}>Rolling cleanup is optional ongoing cleanup: once a week it looks for newer posts that have aged past your rule. It stays off until you turn it on in chat, and by default it deletes those posts only after you say continue.</div>
                  </Section>
                </div>
              </div>
            )}
            {step === "pick" && (
              <div style={{ marginTop: 24, display: "flex", flexDirection: "column", alignItems: "flex-start", gap: 10 }}>
                <div style={{ fontSize: 14, lineHeight: 1.45, color: theme.text.secondary }}>{reviewOpen ? "Your picks are saved." : "Your picks are saved. When your archive finishes loading, tap Review to see what goes."}</div>
              </div>
            )}
            <div id="xpc-step-end" aria-hidden="true" style={{ height: 1 }} />
          </main>

          <aside className="xpc-summary" aria-label="Live counts" style={{ ...panel, padding: 22 }}>
            {countsReady ? (
              <>
                <div style={{ display: "grid", gridTemplateColumns: "repeat(3, minmax(0, 1fr))", gap: 10 }}>
                  {step === "run" && runPhase !== "idle"
                    ? runPhase === "done"
                      ? [numBox(String(verifiedGone), "Verified gone", theme.text.primary), numBox(String(failedCount), "Still live", failedCount ? theme.text.warning : theme.text.primary), numBox(String(leftCount), "Left", theme.text.primary)]
                      : [numBox(String(deletedSoFar), "Deleted", theme.text.primary), numBox(String(leftCount), "Left", theme.text.primary), numBox(String(failedCount), "Failed", failedCount ? theme.text.warning : theme.text.primary)]
                    : [numBox(fmt(scanned), "Scanned", theme.text.primary), numBox(fmt(kept), "Keep", theme.text.success), numBox(fmt(matched), "Delete", matched ? theme.text.warning : theme.text.primary)]}
                </div>
                {step === "pick" && (
                  <>
                  <div style={{ fontSize: 13, color: theme.text.secondary, marginTop: 12, lineHeight: 1.45 }}>{archiveVsProfileLine}</div>
                  {profileCounterNote !== "" && <div style={{ fontSize: 12.5, color: theme.text.tertiary, marginTop: 4, lineHeight: 1.45 }}>{profileCounterNote}</div>}
                  </>
                )}
                <div style={{ fontSize: 14, color: theme.text.secondary, margin: "12px 0 18px", lineHeight: 1.45 }}>{finishLine}</div>
              </>
            ) : (
              <div style={{ fontSize: 14, color: theme.text.tertiary, marginBottom: primary ? 18 : 0, lineHeight: 1.45 }}>{archiveReady ? "Your archive is loaded. Counts show from Pick on." : "Counts appear once your archive loads."}</div>
            )}
            {primary && step !== "review" && <Button label={primary.label} variant="primary" disabled={primary.disabled} onClick={primary.action} />}
            {SIGNED_IN_HANDLE !== "" && (
              <div style={{ marginTop: 18, paddingTop: 14, borderTop: `1px solid ${theme.border.default}`, display: "flex", flexDirection: "column", gap: 8 }}>
                <div style={{ fontSize: 12, color: theme.text.tertiary, textTransform: "uppercase", letterSpacing: 0.04 }}>Accounts</div>
                {accountsBoxRows(ACCOUNTS, SIGNED_IN_HANDLE).map((acc) => (
                  <div key={acc.key} style={{ fontSize: 13, lineHeight: 1.4, color: acc.active ? theme.text.primary : theme.text.secondary }}>
                    {acc.handle !== "" && <span style={{ fontWeight: acc.active ? 650 : 400 }}>{`@${acc.handle.replace(/^@/, "")}`}</span>}
                    <span style={{ color: acc.handle !== "" ? theme.text.tertiary : theme.text.accent }}>{acc.handle !== "" ? ` · ${acc.status}` : acc.status}</span>
                  </div>
                ))}
                <div style={{ fontSize: 13, color: theme.text.secondary, lineHeight: 1.45 }}>To add another X account, type this in the chat. Each account gets its own folder, rules and runs. Your first account stays; you can remove the others.</div>
                {phraseBox("xpc-copy-acct", "add account")}
                {copyHint("xpc-copy-acct")}
              </div>
            )}
          </aside>
        </div>
      </div>

      {SHOW_NEXT_BAR && !viewOther && (narrow && primary && step !== "review" ? (
        <>
        <style>{`
          .xpc-wrap-pickbar { padding-bottom: calc(80px + env(safe-area-inset-bottom, 0px)); }
          .xpc-nextbar { position: fixed; left: 0; right: 0; bottom: 0; z-index: 50; display: flex; align-items: center; justify-content: center; gap: 10px; box-sizing: border-box; height: calc(48px + env(safe-area-inset-bottom, 0px)); max-height: calc(48px + env(safe-area-inset-bottom, 0px)); padding: 0 12px env(safe-area-inset-bottom, 0px); transform: translateY(0); transition: transform 0.2s ease, opacity 0.2s ease; }
          .xpc-nextbar-counts { font-size: 13px; line-height: 1.2; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; min-width: 0; }
          .xpc-nextbar-hide { transform: translateY(100%); opacity: 0; pointer-events: none; }
          @media (max-width: 760px) { .xpc-wrap-pickbar { padding: 0 0 calc(80px + env(safe-area-inset-bottom, 0px)); } }
        `}</style>
        <div
          className={barHidden ? "xpc-nextbar xpc-nextbar-hide" : "xpc-nextbar"}
          role="region"
          aria-label="Next step"
          style={{ background: theme.bg.base, borderTop: `1px solid ${theme.border.default}`, color: theme.text.primary, fontFamily: theme.font.family }}
        >
          <span className="xpc-nextbar-counts" style={{ color: theme.text.secondary }}>{shortCounts}</span>
          <button
            type="button"
            disabled={!!primary.disabled}
            onClick={primary.action}
            style={{
              height: 32,
              padding: "0 14px",
              borderRadius: 8,
              border: 0,
              background: primary.disabled ? theme.fill.secondary : theme.fill.primary,
              color: primary.disabled ? theme.text.tertiary : theme.text.onPrimary,
              fontFamily: theme.font.family,
              fontSize: 13,
              fontWeight: 650,
              cursor: primary.disabled ? "not-allowed" : "pointer",
              whiteSpace: "nowrap",
              flex: "0 0 auto",
            }}
          >
            {primary.label}
          </button>
        </div>
        </>
      ) : (
        <Floating edge="bottom" align="end">
          <BackToTop />
        </Floating>
      ))}
    </Page>
  );
}
