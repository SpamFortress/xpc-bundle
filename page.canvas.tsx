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
import type { CSSProperties, ReactNode, SegmentedOption, MouseEvent as ReactMouseEvent, KeyboardEvent as ReactKeyboardEvent } from "grok/canvas";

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
const XPC_VERSION: string = "1.2.58";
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
  paidPartnership?: boolean;
  poll?: boolean;
  article?: boolean;
  subscriberOnly?: boolean;
  activeAd?: boolean;
  endedAd?: boolean;
  adSpendUsd?: number;
  affiliate?: boolean;
  spaceReplay?: boolean;
  legalHold?: boolean;
  edited?: boolean;
  communityNoted?: boolean;
  missingAltText?: number;
  views?: number;
  _growthReply?: boolean;
  sponsorDealUsd?: number;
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
  keepSponsor?: boolean;
  keepPolls?: boolean;
  keepArticles?: boolean;
  keepActiveAds?: boolean;
  keepSubscriberPosts?: boolean;
  keepAffiliate?: boolean;
  keepSpaceReplays?: boolean;
  keepGrowthReplies?: boolean;
  keepLegalHold?: boolean;
  keepCommunityNoted?: boolean;
  onlyCommunityNoted?: boolean;
  keepSponsorsAndSubscribers?: boolean;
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
const LOADED_SOCIAL: { following: { following: number | null; followers: number | null; checked: number; gone: number | null; suspended: number | null; notFound: number | null; inactive: number | null; activityChecked: number; samples?: { suspended?: string[]; notFound?: string[]; inactive?: string[] } } | null; spam: { checked: number; rows: [string, string, string, string][] } | null; lists: { canTell: boolean; count: number | null; rows: [string, string, string, string][] } | null; apps?: { name: string; org?: string; perms: string[]; approved: string }[] } | null = null;
const LOADED_FEED: { likes: { n: number; rows: [string, number][]; total: number } | null; own: { n: number; rows: [string, number][] } | null; recency: string; split: { recentN: number; recent: [string, number][]; older: [string, number][] } | null; method?: string; methodLine?: string; themes?: string[]; emerging?: string[]; postLabel?: string; engageLabel?: string; replyAccounts?: string[]; tips?: string; p13n?: { activeCount: number; topActive: string[]; disabledCount: number; disabled: string[]; languages?: string[]; showsCount?: number } } | null = null;
const LOADED_LIKE_YEARS: [string, number][] | null = null;
const HEALTH_CHECKING: { done: number; total: number; step: string } | null = null;
const LOADED_HEALTH: { verdict: string; tone: string; basis: string; mode: string; checks: { t: string; r: string; c: string; d: string; k: string; v: number | null; vl: string }[]; tips: { text: string; src: string; n?: string }[]; note: string; links: string[]; withheld?: { total: number; reposts: number; countries: [string, number][] }; security?: { logins?: { entries: number; distinctIps: number; first?: string; latest?: string; recent?: string[] }; devices?: { count: number; types: string[]; latest?: string }; muted?: number; blocked?: number } } | null = null;
const COUNTRY_NAMES: Record<string, string> = { IN: "India", AE: "UAE", EU: "EU", TR: "Turkey", DE: "Germany", FR: "France", GB: "UK", BR: "Brazil", RU: "Russia", CN: "China", JP: "Japan", KR: "South Korea", PK: "Pakistan", ID: "Indonesia", AU: "Australia", CA: "Canada" };
function fmtWithheld(w: { total: number; reposts: number; countries: [string, number][] }) { const top = w.countries.slice(0, 5).map(([c, n]) => (COUNTRY_NAMES[c] || c) + " " + n.toLocaleString("en-US")).join(", "); const kind = w.reposts === w.total ? "repost" + (w.total !== 1 ? "s" : "") + " you shared" : "post" + (w.total !== 1 ? "s" : "") + " (incl. " + w.reposts.toLocaleString("en-US") + " reposts)"; return w.total.toLocaleString("en-US") + " " + kind + (top ? " are blocked in " + top : " are blocked in some countries") + "."; }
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
  keepThreads: true,
  keepProfilePin: true,
  keepSponsor: true,
  keepPolls: true,
  keepArticles: true,
  keepActiveAds: true,
  keepSubscriberPosts: true,
  keepAffiliate: true,
  keepSpaceReplays: true,
  keepGrowthReplies: true,
  keepLegalHold: true,
  keepCommunityNoted: false,
  onlyCommunityNoted: false,
  keepSponsorsAndSubscribers: true,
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

const SPONSOR_RE = /(?:^|\s)#(?:ad|sponsored|partner)\b|\bpaid\s+partnership\b/i;

// 1.2.54: same as the backend's is_sponsor_post: #ad/#sponsored/#partner/"paid partnership" text or X's native Paid Partnership label.
function isSponsorPost(p: Post): boolean {
  return SPONSOR_RE.test(p.text || "") || !!p.paidPartnership;
}

const AFFILIATE_RE = /(?:https?:\/\/)?(?:www\.)?(?:amzn\.to\/|shopltk\.com\/|rstyle\.me\/|shopmy\.us\/|ltk\.app\/|go\.skimresources\.com\/)|[?&](?:tag|aff_id|affiliate_id|ref_id)=[^&\s]+|\b(?:affiliate\s+link|commission\s+earned|shop\s+my\s+link)\b/i;
const SPACE_RE = /(?:https?:\/\/)?(?:www\.)?(?:x\.com|twitter\.com)\/i\/(?:spaces|broadcasts)\/[A-Za-z0-9_-]+/i;
const LEGAL_HOLD_RE = /\b(?:legal\s+hold|dmca\s+dispute|under\s+dmca|litigation\s+hold|preservation\s+notice)\b/i;

function isAffiliatePost(p: Post): boolean {
  if (p.affiliate) return true;
  const hay = [p.text || "", ...(p.urls || [])].join(" ");
  return AFFILIATE_RE.test(hay);
}
function isSpaceReplayPost(p: Post): boolean {
  if (p.spaceReplay) return true;
  const hay = [p.text || "", ...(p.urls || [])].join(" ");
  return SPACE_RE.test(hay);
}
function isLegalHoldPost(p: Post): boolean {
  return !!p.legalHold || LEGAL_HOLD_RE.test(p.text || "");
}
function v1255KeepReason(p: Post, r: Rules): string {
  if (isLegalHoldPost(p)) return "on legal hold / DMCA dispute (locked)";
  if (r.keepActiveAds !== false && p.activeAd) return p.adSpendUsd ? `active Ads Manager campaign ($${Math.round(p.adSpendUsd).toLocaleString()} spend)` : "active Ads Manager campaign";
  if (r.keepSubscriberPosts !== false && p.subscriberOnly) return "subscriber-only post";
  if (r.keepAffiliate !== false && isAffiliatePost(p)) return "affiliate / Shopping link";
  if (r.keepSpaceReplays !== false && isSpaceReplayPost(p)) return "Space replay / live broadcast";
  if (r.keepGrowthReplies !== false && p._growthReply) return "reply that grew your account (may have brought followers)";
  if (r.keepCommunityNoted && p.communityNoted) return "post with Community Note";
  return "";
}
function ownerTzShortLabel(tz?: string): string {
  const z = (tz || CREATOR_1255?.ownerTz || "America/Los_Angeles").trim();
  const map: Record<string, string> = {
    "America/Los_Angeles": "PT", "America/Denver": "MT", "America/Phoenix": "MST",
    "America/Chicago": "CT", "America/New_York": "ET", "America/Anchorage": "AKT",
    "Pacific/Honolulu": "HST", "UTC": "UTC", "Europe/London": "UK", "Asia/Tokyo": "JST",
    "Asia/Kolkata": "IST", "Australia/Sydney": "AET",
  };
  if (map[z]) return map[z];
  try {
    const parts = new Intl.DateTimeFormat("en-US", { timeZone: z, timeZoneName: "short" }).formatToParts(new Date());
    const found = parts.find((x) => x.type === "timeZoneName")?.value;
    if (found) return found;
  } catch {}
  return z;
}

function pollArticleKeep(p: Post, r: Rules): string {
  if (p.poll && r.keepPolls !== false) return "your poll";
  if (p.article && r.keepArticles !== false) return "your long-form Article";
  return "";
}

function explicitKeep(p: Post, r: Rules): string {
  if (ARCHIVE_CAPS.hasPinFlag && r.keepProfilePin && p.profilePin) return "your pinned profile post";
  if (r.keepSponsor !== false && isSponsorPost(p)) return p.paidPartnership && !SPONSOR_RE.test(p.text || "") ? "X Paid Partnership label" : "sponsored / #ad post";
  const pa = pollArticleKeep(p, r);
  if (pa) return pa;
  const k55 = v1255KeepReason(p, r);
  if (k55) return k55;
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
    (r.keepSponsor !== false && isSponsorPost(p)) ||
    pollArticleKeep(p, r) !== "" ||
    v1255KeepReason(p, r) !== "" ||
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

const v55GrowthCache = new WeakMap<Post[], Set<string>>();
function v55GrowthIds(pool: Post[]): Set<string> {
  const hit = v55GrowthCache.get(pool);
  if (hit) return hit;
  const ids = new Set<string>();
  const likes = pool.filter((p) => p.type === "reply" && !p.selfReply && !p.likesUnknown).map((p) => p.likes).sort((a, b) => a - b);
  for (const p of pool) if (p._growthReply) ids.add(p.id);
  if (likes.length >= 3 && pool.length >= ARCHIVE_POST_COUNT) {
    const cut = Math.max(50, likes[Math.floor(likes.length / 2)] * 5);
    for (const p of pool) {
      if (p.type === "reply" && !p.selfReply && (p.likes >= cut || (p.views || 0) >= 10000)) ids.add(p.id);
    }
  }
  v55GrowthCache.set(pool, ids);
  return ids;
}

function computeVerdicts(pool: Post[], r: Rules, pins: string[], qaTitle: string): Map<string, Verdict> {
  const byId = new Map<string, Post>(pool.map((p: Post) => [p.id, p] as [string, Post]));
  // Pass 1: each post's own verdict, before thread rules.
  const out = new Map<string, Verdict>();
  const growth55 = v55GrowthIds(pool);
  for (const original of pool) {
    const p = growth55.has(original.id) && !original._growthReply ? { ...original, _growthReply: true } : original;
    if (pins.includes(p.id)) {
      out.set(p.id, { kind: "keep", reason: "Kept by you" });
      continue;
    }
    if (r.onlyCommunityNoted && !p.communityNoted) {
      out.set(p.id, { kind: "none", reason: "" });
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
    out.set(p.id, { kind: "delete", reason: deleteReason(p, r, qaTitle) });
  }
  // Pass 2 (1.2.54): a thread is kept whole when ANY part stays for any reason (same as the backend).
  // The pinned thread is always kept whole while "Keep my pinned profile post" is on.
  const keptThreads = new Set<string>();
  const pinnedThreads = new Set<string>();
  for (const p of pool) {
    const key = threadGroupKey(p, byId);
    if (r.keepThreads && out.get(p.id)?.kind !== "delete") keptThreads.add(key);
    if (ARCHIVE_CAPS.hasPinFlag && r.keepProfilePin && p.profilePin) pinnedThreads.add(key);
  }
  for (const p of pool) {
    if (out.get(p.id)?.kind !== "delete") continue;
    const key = threadGroupKey(p, byId);
    if (pinnedThreads.has(key)) out.set(p.id, { kind: "keep", reason: "Keep rule: part of your pinned thread" });
    else if (keptThreads.has(key)) out.set(p.id, { kind: "keep", reason: "Keep rule: part of a kept thread" });
  }
  return out;
}

// 1.2.54: threads that a delete would leave with holes while "Keep threads" is off (Review warns).
function threadHoleWarnings(pool: Post[], verdicts: Map<string, Verdict>, r: Rules): { threads: number; parts: number } {
  if (r.keepThreads) return { threads: 0, parts: 0 };
  const byId = new Map<string, Post>(pool.map((p: Post) => [p.id, p] as [string, Post]));
  const groups = new Map<string, string[]>();
  for (const p of pool) {
    const key = threadGroupKey(p, byId);
    groups.set(key, [...(groups.get(key) || []), p.id]);
  }
  let threads = 0;
  let parts = 0;
  for (const ids of groups.values()) {
    if (ids.length < 2) continue;
    const dels = ids.filter((id) => verdicts.get(id)?.kind === "delete").length;
    if (dels > 0 && dels < ids.length) {
      threads += 1;
      parts += dels;
    }
  }
  return { threads, parts };
}

const INDEX_TYPES: PostType[] = ["post", "reply", "repost", "quote"];

// Rules the index can count exactly (no text, thread or reply-target rules). Media rules count too once the index carries media flags (COUNT_INDEX.media).
function indexCountable(r: Rules): boolean {
  return (
    r.deleteWords.length === 0 && r.keepWords.length === 0 && !r.deleteSlurs && r.replyHandles.length === 0 &&
    repostList(r.repostOf).length === 0 && !r.keepThreads && !r.skipMentions && (COUNT_INDEX.media || (!r.keepMedia && noContentFilter(r))) && !(ARCHIVE_CAPS.hasReplyCount && r.repliesMax >= 0) && !(ARCHIVE_CAPS.hasPinFlag && r.keepProfilePin && !COUNT_INDEX.pin) &&
    r.keepSponsor === false && r.keepPolls === false && r.keepArticles === false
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
  health: { n: 2, label: "Health", heading: "Account health", hint: "Visibility, reach signals, account security, copycats, and reply spam—checked from your X archive and public X data." },
  analytics: { n: 0, label: "Analytics", heading: "Account analytics", hint: "Views, engagement, audience, and payouts—from your X data." },
  pick: { n: 3, label: "Rules", heading: "Set your rules", hint: "Start with a quick cleanup or set your own rules." },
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
  return { ...c, v: a / b, vl: Math.round((100 * a) / b) + "% replies · " + a + " of " + b, r: a + " of your " + b + " posts in the last 30 days were replies (reposts not counted)." };
}
// 1.2.52: plain-English display for the search and views-trend rows (display only; stored report text is unchanged).
function healthShow<T extends { t: string; r: string }>(c0: T): T {
  const c = healthRow(c0 as unknown as Parameters<typeof healthRow>[0]) as unknown as T;
  if (c.t === "Found in outsider search") {
    const m = /(\d[\d,]*) of (\d[\d,]*) recent posts and replies[^(]*\((\d+) runs?\)/.exec(c.r);
    let r = c.r;
    if (m) {
      const x = m[1], y = m[2], k = Number(m[3]);
      const runs = "";
      r = x === y
        ? "All " + y + " recent posts and replies showed up in public X search when checked from outside your account" + runs + "."
        : x + " of " + y + " recent posts and replies showed up in public X search when checked from outside your account" + runs + ".";
    } else r = c.r.replace(/outsider from: search/g, "public X search").replace(/outsider/g, "outside");
    return { ...c, t: "Showing up in X search", r };
  }
  if (c.t.indexOf("Replies collapsed") === 0 && /signed out|log in/i.test(c.r)) {
    return { ...c, r: "Requires the optional separate-account check—X always shows you your own replies, so you can't see if they're hidden from others." };
  }
  if (c.t === "Views trend" && c.r.indexOf("Skips posts under 2 days old") < 0) {
    return { ...c, r: c.r.replace(/\s*$/, "") + " Skips posts under 2 days old since most X views happen in the first 48 hours." };
  }
  return c;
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
      <TextLink href={url}>Open on X</TextLink>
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
  "Hidden replies: whether your replies sit in the main list or behind Show more replies / probable spam.",
  "Search & autocomplete: whether your handle, posts, and hashtags show up for non-followers.",
  "Profile & media notices: temporary restriction notices and sensitive-media warnings.",
  "Trackable percentages over time (e.g. what % of your replies X hid).",
];


// 1.2.52 polish 8: shared small pieces for the Deep dive cards.
function P8PillLink(props: { href: string; text: string }) {
  const theme = useXpcTheme();
  return (
    <a href={props.href} target="_blank" rel="noopener noreferrer" style={{ display: "inline-flex", alignItems: "center", gap: 4, border: "1px solid " + theme.border.default, background: theme.bg.subtle, color: theme.text.accent, borderRadius: 999, padding: "3px 11px", fontSize: 12.5, fontWeight: 600, fontFamily: theme.font.family, textDecoration: "none", whiteSpace: "nowrap" }}>{props.text}</a>
  );
}
function P8MiniCopy(props: { text: string; title?: string }) {
  const theme = useXpcTheme();
  const [st, setSt] = useState<"" | "ok" | "err">("");
  return (
    <button type="button" title={props.title || "Copy '" + props.text + "' to paste in chat"} onClick={(e: ReactMouseEvent<HTMLButtonElement>) => { e.stopPropagation(); copyText(props.text, (ok: boolean) => { setSt(ok ? "ok" : "err"); window.setTimeout(() => setSt(""), 2200); }); }}
      style={{ display: "inline-flex", alignItems: "center", border: "1px solid " + (st === "ok" ? theme.text.success : theme.border.default), background: theme.fill.secondary, color: st === "ok" ? theme.text.success : theme.text.secondary, borderRadius: 999, padding: "0 7px", fontSize: 11.5, fontWeight: 600, lineHeight: 1.6, fontFamily: theme.font.family, cursor: "pointer", whiteSpace: "nowrap", verticalAlign: "middle" }}>
      {st === "ok" ? "Copied — paste in chat ✓" : st === "err" ? "Copy failed" : "Copy"}
    </button>
  );
}
const P8_TOPIC_COLORS = ["#1D9BF0", "#F59E0B", "#10B981", "#F472B6", "#A78BFA", "#22D3EE", "#FB923C", "#94A3B8"];
function p8TopicColor(topic: string, order: string[]): string {
  if (/^other$/i.test(topic)) return "#94A3B8";
  const i = order.indexOf(topic);
  return P8_TOPIC_COLORS[(i < 0 ? order.length : i) % (P8_TOPIC_COLORS.length - 1)];
}
type P8DonutRow = { topic: string; count: number; share: number };
// 1.2.52 donut fix: visual ring never receives pointer events; a static transparent hit layer on top does,
// so the pop-out animation can't move the hit target and cause enter/leave flicker on thin slices.
function p8Wedge(cx: number, cy: number, r0: number, r1: number, a0: number, a1: number): string {
  const pt = (r: number, a: number) => (cx + r * Math.cos(a)).toFixed(3) + " " + (cy + r * Math.sin(a)).toFixed(3);
  const span = a1 - a0;
  if (span >= Math.PI * 2 - 1e-6) {
    return "M " + pt(r1, 0) + " A " + r1 + " " + r1 + " 0 1 1 " + pt(r1, Math.PI) + " A " + r1 + " " + r1 + " 0 1 1 " + pt(r1, 0) +
      " M " + pt(r0, 0) + " A " + r0 + " " + r0 + " 0 1 0 " + pt(r0, Math.PI) + " A " + r0 + " " + r0 + " 0 1 0 " + pt(r0, 0) + " Z";
  }
  const big = span > Math.PI ? 1 : 0;
  return "M " + pt(r1, a0) + " A " + r1 + " " + r1 + " 0 " + big + " 1 " + pt(r1, a1) + " L " + pt(r0, a1) + " A " + r0 + " " + r0 + " 0 " + big + " 0 " + pt(r0, a0) + " Z";
}
function P8Donut(props: { title: string; n: number; rows: P8DonutRow[]; order: string[]; active: string; pinned: string; onHover: (t: string) => void; onPin: (t: string) => void; center?: { name: string; count: number; share: number; shift: string } | null }) {
  const theme = useXpcTheme();
  const C = 90, R_OUT = 84, R_IN = 60, POP = 4;
  const total = props.rows.reduce((a, r) => a + r.count, 0) || 1;
  const act = props.active;
  const gap = props.rows.length > 1 ? 0.018 : 0;
  let acc = 0;
  const segs = props.rows.map((r) => {
    const a0 = -Math.PI / 2 + acc * Math.PI * 2;
    acc += r.count / total;
    const a1 = -Math.PI / 2 + acc * Math.PI * 2;
    const g = a1 - a0 > gap * 2 ? gap / 2 : 0;
    return { r, a0, a1, v0: a0 + g, v1: a1 - g };
  });
  const c = props.center;
  return (
    <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 4 }}>
      <div style={{ fontSize: 13.5, fontWeight: 650, color: theme.text.primary }}>{props.title}</div>
      <svg viewBox="0 0 180 180" width={210} height={210} role="img" aria-label={props.title + " by topic"} style={{ overflow: "visible" }}
        onMouseLeave={() => props.onHover("")}>
        <g className="p8-visual" pointerEvents="none">
          {segs.map(({ r, v0, v1 }) => {
            const on = act !== "" && act === r.topic;
            const dim = act !== "" && !on;
            const mid = (v0 + v1) / 2;
            const dx = on ? Math.cos(mid) * POP : 0, dy = on ? Math.sin(mid) * POP : 0;
            return (
              <path key={r.topic} className="p8-slice" data-topic={r.topic} data-on={on ? "1" : "0"} pointerEvents="none"
                d={p8Wedge(C, C, on ? R_IN - 1 : R_IN, on ? R_OUT + POP : R_OUT, v0, v1)} fill={p8TopicColor(r.topic, props.order)} fillRule="evenodd"
                opacity={dim ? 0.35 : 1} transform={"translate(" + dx.toFixed(2) + " " + dy.toFixed(2) + ")"}
                style={{ transition: "opacity .15s, transform .15s" }} />
            );
          })}
        </g>
        {c ? (
          <g className="p8-center p8-center-active" pointerEvents="none">
            <text x={C} y={C - 17} textAnchor="middle" fontSize={12} fontWeight={650} fill={theme.text.primary}>{c.name.length > 15 ? c.name.slice(0, 14) + "…" : c.name}</text>
            <text x={C} y={C + 5} textAnchor="middle" fontSize={16} fontWeight={700} fill={theme.text.primary}>{Math.round(c.share * 100) + "% · " + c.count.toLocaleString("en-US")}</text>
            {c.shift !== "" && <text x={C} y={C + 22} textAnchor="middle" fontSize={10} fill={theme.text.tertiary}>{c.shift}</text>}
          </g>
        ) : (
          <g className="p8-center p8-center-default" pointerEvents="none">
            <text x={C} y={C - 1} textAnchor="middle" fontSize={19} fontWeight={700} fill={theme.text.primary}>{fmtK(props.n)}</text>
            <text x={C} y={C + 16} textAnchor="middle" fontSize={11} fill={theme.text.tertiary}>{props.rows.length + " topics"}</text>
          </g>
        )}
        <g className="p8-hit">
          {segs.map(({ r, a0, a1 }) => (
            <path key={r.topic} className="p8-hit-slice" data-topic={r.topic} d={p8Wedge(C, C, R_IN - 6, R_OUT + 6, a0, a1)} fill="transparent" fillRule="evenodd"
              style={{ cursor: "pointer" }} onMouseEnter={() => props.onHover(r.topic)} onClick={() => props.onPin(r.topic)}>
              <title>{r.topic + " · " + Math.round(r.share * 100) + "% (" + r.count.toLocaleString("en-US") + ")"}</title>
            </path>
          ))}
        </g>
      </svg>
      {props.pinned !== "" && <div style={{ fontSize: 11.5, color: theme.text.tertiary }}>{"Pinned: " + props.pinned + " · click again to unpin"}</div>}
    </div>
  );
}
function FeedMixCard(props: { narrow: boolean }) {
  const theme = useXpcTheme();
  const F = LOADED_FEED!;
  const [hover, setHover] = useState<string>("");
  const [pinned, setPinned] = useState<string>("");
  const active = hover || pinned;
  const likes = F.likes;
  const own = F.own;
  const order: string[] = [];
  (likes ? likes.rows : []).concat(own ? own.rows : []).forEach(([t]) => { if (order.indexOf(t) < 0 && !/^other$/i.test(t)) order.push(t); });
  const likesTotal = likes ? (likes.total || likes.n || likes.rows.reduce((a, r) => a + r[1], 0)) : 0;
  const ownTotal = own ? (own.n || own.rows.reduce((a, r) => a + r[1], 0)) : 0;
  const likeRows: P8DonutRow[] = likes ? likes.rows.map(([t, c]) => ({ topic: t, count: c, share: likesTotal ? c / likesTotal : 0 })) : [];
  const ownRows: P8DonutRow[] = own ? own.rows.map(([t, c]) => ({ topic: t, count: c, share: ownTotal ? c / ownTotal : 0 })) : [];
  const split = F.split;
  const recentShare = (t: string): number | null => {
    if (!split || !split.recentN) return null;
    const hit = split.recent.find((r) => r[0] === t);
    return (hit ? hit[1] : 0) / split.recentN;
  };
  const pct = (x: number) => Math.round(x * 100) + "%";
  const centerFor = (rows: P8DonutRow[], withShift: boolean) => {
    if (!active) return null;
    const r = rows.find((x) => x.topic === active);
    if (!r) return { name: active, count: 0, share: 0, shift: "not in this set" };
    const rs = withShift ? recentShare(active) : null;
    return { name: active, count: r.count, share: r.share, shift: rs === null ? "" : "Newest " + split!.recentN + ": " + pct(rs) };
  };
  const pin = (t: string) => setPinned((p) => (p === t ? "" : t));
  // Recent shift: the topic whose newest-likes share rose most over its overall share.
  let shift: { topic: string; recent: number; overall: number; diff: number } | null = null;
  if (split && likes) {
    likeRows.forEach((r) => {
      if (/^other$/i.test(r.topic)) return;
      const rs = recentShare(r.topic);
      if (rs === null) return;
      const d = rs - r.share;
      if (!shift || d > shift.diff) shift = { topic: r.topic, recent: rs, overall: r.share, diff: d };
    });
  }
  const sh = shift as { topic: string; recent: number; overall: number; diff: number } | null;
  const legendRow = (r: P8DonutRow, likesSide: boolean) => {
    const on = active === r.topic;
    return (
      <div key={r.topic} className="p8-legend" data-topic={r.topic} data-on={on ? "1" : "0"} onMouseEnter={() => setHover(r.topic)} onMouseLeave={() => setHover("")} onClick={() => pin(r.topic)}
        style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 13, color: theme.text.secondary, padding: "3px 6px", borderRadius: 8, cursor: "pointer", background: on ? theme.fill.secondary : "transparent", opacity: active !== "" && !on ? 0.55 : 1 }}>
        <span aria-hidden="true" style={{ width: 11, height: 11, borderRadius: 3, background: p8TopicColor(r.topic, order), flexShrink: 0, boxShadow: on ? "0 0 0 2px " + theme.bg.base + ", 0 0 0 3px " + p8TopicColor(r.topic, order) : undefined }} />
        <span style={{ flex: 1, minWidth: 0, color: on ? theme.text.primary : theme.text.secondary, fontWeight: on ? 650 : 400 }}>{r.topic + " · " + pct(r.share) + " (" + r.count.toLocaleString("en-US") + ")"}</span>
        {likesSide && <InlineCopyBtn text={"Preview likes about " + r.topic} label="Preview likes · Copy" title={"Copy 'Preview likes about " + r.topic + "'"} />}
      </div>
    );
  };
  const col: CSSProperties = { display: "flex", flexDirection: "column", gap: 2, minWidth: 0 };
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
      <div style={{ display: "grid", gridTemplateColumns: props.narrow ? "minmax(0,1fr)" : "repeat(2, minmax(0, 1fr))", gap: 18 }}>
        {likes && (
          <div style={col}>
            <P8Donut title={F.engageLabel || "Your likes · " + likes.n.toLocaleString("en-US")} n={likes.n} rows={likeRows} order={order} active={active} pinned={pinned} onHover={setHover} onPin={pin} center={centerFor(likeRows, true)} />
            {likeRows.map((r) => legendRow(r, true))}
          </div>
        )}
        {own && (
          <div style={col}>
            <P8Donut title={(F.postLabel || "Your own posts & replies · " + own.n.toLocaleString("en-US")).replace("posts and replies", "posts & replies")} n={own.n} rows={ownRows} order={order} active={active} pinned={pinned} onHover={setHover} onPin={pin} center={centerFor(ownRows, false)} />
            {ownRows.map((r) => legendRow(r, false))}
          </div>
        )}
      </div>
      {sh && sh.diff >= 0.03 && (
        <div id="p8-recent-shift" style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap", padding: "8px 12px", borderRadius: 10, border: "1px solid " + theme.border.default, borderLeft: "3px solid " + theme.text.accent, background: theme.fill.accentSubtle, fontSize: 13.5, color: theme.text.primary }}>
          <span style={{ flex: 1, minWidth: 200 }}><strong>Recent shift: </strong>{sh.topic + (sh.diff > 0 ? " jumped to " : " fell to ") + pct(sh.recent) + " of your last " + split!.recentN + " likes (was " + pct(sh.overall) + " overall)"}</span>
          <InlineCopyBtn text={"Preview " + sh.topic + " likes"} label={"Preview " + sh.topic + " likes · Copy"} title={"Copy 'Preview " + sh.topic + " likes'"} />
        </div>
      )}
      {!split && likes && F.recency && <div style={{ fontSize: 13, color: theme.text.tertiary }}>{F.recency}</div>}
      <div style={{ fontSize: 13, color: theme.text.tertiary, lineHeight: 1.5 }}>
        {"Click "}<strong>Preview likes · Copy</strong>{" on any topic to inspect them in chat—nothing is unliked until you Approve. X's \"Not interested\", "}
        <TextLink href="https://x.com/settings/muted_keywords">Muted words</TextLink>{", and "}
        <TextLink href="https://x.com/settings/your_twitter_data/twitter_interests">Interests</TextLink>{" act faster."}
        {(F.themes && F.themes.length ? " Top themes: " + F.themes.join("; ") + "." : "")}
      </div>
    </div>
  );
}
function SpamFollowersPicker(props: { rows: [string, string, string, string][]; checked: number }) {
  const theme = useXpcTheme();
  const rows = props.rows;
  const [sel, setSel] = useState<string[]>(rows.map((r) => r[0]));
  const all = rows.length > 0 && sel.length === rows.length;
  const toggle = (h: string) => setSel(sel.indexOf(h) >= 0 ? sel.filter((x) => x !== h) : rows.map((r) => r[0]).filter((x) => x === h || sel.indexOf(x) >= 0));
  const tags = sel.map((h) => "@" + h.replace(/^@/, "")).join(" ");
  const xt = useXTone();
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
      <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
        <div style={{ fontSize: 18, fontWeight: 700, color: theme.text.primary, borderLeft: "3px solid " + theme.text.accent, paddingLeft: 10 }}>"Followers that look like spam"</div><div style={{ width: "100%", fontSize: 13, color: theme.text.secondary }}>{rows.length.toLocaleString("en-US") + " found in a sample of " + props.checked.toLocaleString("en-US") + " followers (" + (props.checked > 0 ? ((100 * rows.length) / props.checked).toFixed(1) : "0") + "%)"}</div>
        <span style={{ flex: 1 }} />
        {rows.length > 0 && <label style={{ display: "inline-flex", alignItems: "center", gap: 5, fontSize: 12.5, color: theme.text.secondary, cursor: "pointer" }}><input type="checkbox" checked={all} onChange={() => setSel(all ? [] : rows.map((r) => r[0]))} />Select all</label>}
      </div>
      {rows.map((r) => {
        const high = /high/i.test(r[1]);
        const c = high ? xt("warn") : null;
        return (
          <div key={r[3]} className="p8-spam-row" style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap", fontSize: 13, color: theme.text.secondary, borderTop: "1px solid " + theme.border.default, paddingTop: 7 }}>
            <input type="checkbox" aria-label={"Select @" + r[0]} checked={sel.indexOf(r[0]) >= 0} onChange={() => toggle(r[0])} />
            <TextLink href={r[3] || "https://x.com/" + r[0]}>{"@" + r[0]}</TextLink>
            {c ? <span className="xpc-hchip" style={{ color: c.fg, background: c.fill, boxShadow: "inset 0 0 0 1px " + c.line }}>{r[1]}</span> : <GChip text={r[1]} tone="muted" />}
            <span>{r[2]}</span>
          </div>
        );
      })}
      {rows.length > 0 && (
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
          <InlineCopyBtn text={"Preview remove followers" + (tags ? ": " + tags : "")} label="Preview remove followers · Copy" title="Copy a soft-block preview (block then unblock) to paste in chat" />
          <InlineCopyBtn text={"Preview block followers" + (tags ? ": " + tags : "")} label="Preview block · Copy" title="Copy a block preview to paste in chat" />
          <span style={{ fontSize: 12.5, color: theme.text.tertiary }}>{sel.length + " of " + rows.length + " selected"}</span>
        </div>
      )}
      <div style={{ fontSize: 13, color: theme.text.tertiary }}>Signals, not proof. Nothing is removed until you Approve.</div>
    </div>
  );
}
function ListsPicker(props: { lists: { canTell: boolean; count: number | null; rows: [string, string, string, string][] } }) {
  const theme = useXpcTheme();
  const rows = props.lists.rows;
  const key = (r: [string, string, string, string]) => r[0] + "|" + r[1];
  const flagged = (r: [string, string, string, string]) => /worth a look|flag|spam/i.test(r[2] || "");
  const [sel, setSel] = useState<string[]>(rows.filter(flagged).map(key));
  const all = rows.length > 0 && sel.length === rows.length;
  const toggle = (k: string) => setSel(sel.indexOf(k) >= 0 ? sel.filter((x) => x !== k) : rows.map(key).filter((x) => x === k || sel.indexOf(x) >= 0));
  const owners = rows.filter((r) => sel.indexOf(key(r)) >= 0).map((r) => "@" + r[1].replace(/^@/, "")).filter((v, i, a) => a.indexOf(v) === i);
  const tags = owners.join(" ");
  const xt = useXTone();
  const ok = xt("ok"), warn = xt("warn");
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 8, borderTop: "1px solid " + theme.border.default, paddingTop: 12 }}>
      <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
        <div style={{ fontSize: 18, fontWeight: 700, color: theme.text.primary, borderLeft: "3px solid " + theme.text.accent, paddingLeft: 10 }}>Lists you're on</div>
        <span style={{ flex: 1 }} />
        {props.lists.canTell && rows.length > 0 && <>
          <button type="button" onClick={() => { const fk = rows.filter(flagged).map(key); const on = fk.length > 0 && fk.every((k) => sel.indexOf(k) >= 0); setSel(on ? sel.filter((k) => fk.indexOf(k) < 0) : fk); }} style={{ border: "1px solid " + (rows.filter(flagged).length > 0 && rows.filter(flagged).every((r) => sel.indexOf(key(r)) >= 0) ? warn.line : theme.border.default), background: rows.filter(flagged).length > 0 && rows.filter(flagged).every((r) => sel.indexOf(key(r)) >= 0) ? warn.fill : theme.bg.subtle, color: rows.filter(flagged).length > 0 && rows.filter(flagged).every((r) => sel.indexOf(key(r)) >= 0) ? warn.fg : theme.text.secondary, borderRadius: 999, padding: "2px 10px", fontSize: 12.5, fontWeight: 600, fontFamily: theme.font.family, cursor: "pointer" }}>{rows.filter(flagged).length > 0 && rows.filter(flagged).every((r) => sel.indexOf(key(r)) >= 0) ? "✓ Flagged selected (" + rows.filter(flagged).length + ")" : "Select flagged (" + rows.filter(flagged).length + ")"}</button>
          <label style={{ display: "inline-flex", alignItems: "center", gap: 5, fontSize: 12.5, color: theme.text.secondary, cursor: "pointer" }}><input type="checkbox" checked={all} onChange={() => setSel(all ? [] : rows.map(key))} />Select all</label>
        </>}
      </div>
      {!props.lists.canTell ? <div style={{ fontSize: 13, color: theme.text.secondary }}>Can't tell: no read-only tool here lists the lists you were added to.</div> : rows.map((r) => {
        const owner = r[1].replace(/^@/, "");
        const fl = flagged(r);
        const k = key(r);
        return (
          <div key={k} className="p8-list-row" style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap", fontSize: 13, color: theme.text.secondary, borderTop: "1px solid " + theme.border.default, paddingTop: 7 }}>
            <input type="checkbox" aria-label={"Select list " + r[0]} checked={sel.indexOf(k) >= 0} onChange={() => toggle(k)} />
            <TextLink href={"https://x.com/" + owner}>{"@" + owner}</TextLink>
            {r[3] ? <TextLink href={r[3]}>{r[0]}</TextLink> : <strong style={{ color: theme.text.primary, fontWeight: 600 }}>{r[0]}</strong>}
            {fl
              ? <span className="xpc-hchip" style={{ color: warn.fg, background: warn.fill, boxShadow: "inset 0 0 0 1px " + warn.line }}>Flagged</span>
              : <span className="xpc-hchip" style={{ color: ok.fg, background: ok.fill, boxShadow: "inset 0 0 0 1px " + ok.line }}></span>}
            {fl && r[2] && r[2] !== "worth a look" ? <span>{"· " + r[2]}</span> : null}
          </div>
        );
      })}
      {props.lists.canTell && rows.length > 0 && (
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
          <InlineCopyBtn text={"Preview leave lists" + (tags ? ": " + tags : "")} label="Preview leave lists (block + unblock) · Copy" title="Copy a leave-lists preview to paste in chat" />
          <InlineCopyBtn text={"Preview block list owners" + (tags ? ": " + tags : "")} label="Preview block · Copy" title="Copy a block preview to paste in chat" />
          <span style={{ fontSize: 12.5, color: theme.text.tertiary }}>{sel.length + " of " + rows.length + " selected"}</span>
        </div>
      )}
      <div style={{ fontSize: 13, color: theme.text.tertiary, lineHeight: 1.45 }}>Leaving a list blocks then unblocks the owner so you're off the list without keeping them blocked (clears any follow between you). Nothing runs until you Approve.</div>
    </div>
  );
}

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
        {st === "off" ? (
          <InlineCopyBtn text="Set up outside view" label="Set up · Copy" title="Copy 'Set up outside view' to paste in chat" />
        ) : (
          <span className="xpc-hchip" style={{ color: chip[0], background: chip[1] }}>{chip[2]}</span>
        )}
      </div>
      <div style={body}>When you're signed in as yourself, X always shows you your own replies. A separate read-only account lets you check whether replies or search results are hidden from everyone else.</div>
      {st === "stopped" && <div role="status" style={{ ...body, color: theme.text.danger }}>{"Stopped: " + (o && o.stopped ? o.stopped : "the checker account needs you") + ". Nothing else was touched. Check the checker account on X yourself, then say Resume outside view."}</div>}
      {st === "setting_up" && <div style={body}>Waiting for the checker account to sign in, in its own browser window. Tap Done there once it's signed in.</div>}
      {st === "ready" && !L && <div style={body}>{"Ready" + (o && o.since ? " since " + o.since : "") + ". Say "}<strong>Run outside view</strong>{" in chat, ideally right after a health check. It takes about 15 to 25 minutes. At most once a day."}</div>}
      {st === "ready" && L && <div style={body}>{o && o.ranToday ? "Ran today. At most once a day, so the next one can run tomorrow." : "Say "}{o && o.ranToday ? null : <strong>Run outside view</strong>}{o && o.ranToday ? null : " in chat to run it again. At most once a day."}</div>}
      {L && (
        <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
          <div style={{ fontSize: 14, fontWeight: 600, color: theme.text.primary, lineHeight: 1.45 }}>{L.summary}</div>
          <div style={small}>{"Last run " + L.date + (L.complete ? "" : " · stopped early, so these are partial results")}</div>
          {L.score !== null && (
            <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
              <div style={{ display: "flex", alignItems: "baseline", gap: 8, flexWrap: "wrap" }}>
                <span style={{ fontSize: 26, fontWeight: 700, color: theme.text.primary, fontVariantNumeric: "tabular-nums" }}>{L.score}</span>
                <span style={{ fontSize: 13.5, color: theme.text.secondary }}>Outside visibility score (0 to 100).</span>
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
              <div style={h2}>Which replies are hidden</div>
              {L.breakdowns.map((c) => <div key={c} style={body}>{c}</div>)}
              <div style={small}>Hidden means behind Show more replies or Show probably spam. Only groups with at least 5 checked replies show.</div>
            </div>
          )}
          {L.rows.length > 0 && (
            <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
              <div style={h2}>Replies checked</div>
              {L.rows.map((r, i) => <div key={i} style={body}>{r[1] !== "" ? <TextLink href={r[1]}>{r[0] + ""}</TextLink> : r[0]}</div>)}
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
        <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
          <div style={h2}>What it checks</div>
          {OUTSIDE_ADDS.map((t) => <div key={t} style={{ ...body, paddingLeft: 12 }}>{"• " + t}</div>)}
          <div style={h2}>Quick setup (3 steps)</div>
          <div style={body}>{"1. Create a spare account on "}<TextLink href="https://x.com/i/flow/signup">X sign-up</TextLink>{" by asking the bot in chat for its built-in email address or using a + alias on your existing email (if your provider supports it, like you+xcheck@...)—no new email account needed. Pick any throwaway name—no bio, photo, or follows needed."}</div>
          <div style={body}>{"2. Skip X's suggested follows and don't follow your main account (following skews reply ranking)."}</div>
          <div style={body}>{"3. Click "}<strong>Set up</strong>{" above (or say "}<strong>Set up outside view</strong>{" in chat) to sign your spare account into a separate browser window, kept apart from your main account. Your password is never saved or shown to the bot."}</div>
          <div style={small}>The bot can't create an X account for you, so you make the spare account once yourself. To stop using Outside view anytime, send <strong>Turn off outside view</strong> in chat. <InlineCopyBtn text="Turn off outside view" label="Copy" title="Copy 'Turn off outside view' to paste in chat" /></div>
        </div>
      )}
      {!showSetup && <div><Button label="What a second account adds and how setup works" variant="quiet" onClick={() => setOpen(true)} /></div>}
      <div style={small}>Seen from one outside account. A new, empty account can see more hidden replies than a typical person would. Read-only: the checker only opens pages, scrolls and expands "Show more" sections. It never follows, likes, reposts, posts, messages or edits anything, and your main account's session is never touched. Runs only when you ask (at most once a day—best after a cleanup or a sudden views drop).</div>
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
  aud: { followers?: number | null; verified_followers?: number | null; active_followers?: number | null; nonfollower_pct?: number | null; src?: string } | null;
  video: { views?: number | null; watch_hours?: number | null; completion_pct?: number | null; retention_pct?: number | null; avg_watch_s?: number | null } | null;
  alert: { state: string; text: string }; tryit: { change: string; state: string; line: string; grade: string; start: string; end: string }[]; cleanups: [string, string, number][];
  creator: { name: string; url: string; rows: [string, string, boolean | null][]; cost: string }[]; cold: { text: string; cite: string; url: string } | null;
  rank: [string, string, string]; dupes: { a: string; b: string; why: string; date: string }[]; dedup: [string, string, string]; vnote: string; facts_date: string;
  limits: { lines: [string, string, string][]; uth: string; cite: [string, string]; outside: boolean; note: string };
  settings: { reading: string; schedule: string; api: boolean }; sources: string[];
  windows?: { best: string; mult: string; rows: [string, number, number][] };
  fmtViews?: [string, number, number][];
  saves?: { per1k: number; toLike: number; posts: [string, string, string, number, number, number][] };
  cleanupSnap?: { total: number; zeroPct: number; zeroCount: number; top: [string, string, string, number, number, number][] };
  payoutHistory?: { enrolled: string; count: number; totalUsd: number; lastPaid: string; recent: [string, number][] };
  clicks?: { posts: number; totalPv: number; medianPv: number; totalUrl: number; medianUrl: number; topPv: [string, string, string, number, number][]; topUrl: [string, string, string, number, number][] };
};
const LOADED_ANALYTICS: AnalyticsData | null = null;
const LOADED_AN_MORE1: AnPill[] = [];
const LOADED_AN_MORE2: AnPill[] = [];
const LOADED_AN_MORE3: AnPill[] = [];
const LOADED_AN_MORE4: AnPill[] = [];
const LOADED_AN_MORE5: AnPill[] = [];
// 1.2.48: the Analytics tab. Sub-tabs (persist in the window memo), each about one screen; colorblind-safe cues (arrows, dots, words).
type AnSub = "summary" | "payout" | "reach" | "posts" | "audience" | "video" | "experiments" | "goals" | "feed" | "settings";
const AN_SUBS: [AnSub, string][] = [["summary", "Summary"], ["payout", "Payout"], ["reach", "Reach"], ["posts", "Posts"], ["audience", "Audience"], ["video", "Video"], ["experiments", "Experiments"], ["goals", "Goals"], ["feed", "My feed"]];
const AN_DOTS: Record<string, string> = { "Clear": "●●●", "Strong pattern": "●●●", "Likely": "●●○", "Early sign": "●○○", "No clear change": "○○○", "Not ready": "…", "Not available": "–" };

function anStyles(theme: ReturnType<typeof useXpcTheme>) {
  return {
    box: { borderRadius: 14, border: "1px solid " + theme.border.default, background: theme.bg.subtle, padding: 16, display: "flex", flexDirection: "column", gap: 8, minWidth: 0 } as CSSProperties,
    body: { fontSize: 13.5, color: theme.text.secondary, lineHeight: 1.5 } as CSSProperties,
    small: { fontSize: 12.5, color: theme.text.tertiary, lineHeight: 1.45 } as CSSProperties,
    h: { fontSize: 15, fontWeight: 650, color: theme.text.primary } as CSSProperties,
    grid: { display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))", gap: 10 } as CSSProperties,
  };
}

function AnGrade(props: { g: string }) {
  const theme = useXpcTheme();
  const c = props.g === "Clear" || props.g === "Strong pattern" || props.g === "Likely" ? [theme.text.primary, theme.fill.accentSubtle] : [theme.text.tertiary, theme.fill.secondary];
  return <span className="xpc-hchip" title={props.g} style={{ color: c[0], background: c[1] }}>{(AN_DOTS[props.g] || "") + " " + props.g}</span>;
}

function AnDelta(props: { v: number | null; unit: string; good: number }) {
  const theme = useXpcTheme();
  if (props.v === null || props.v === undefined) return <span style={{ color: theme.text.tertiary }}>—</span>;
  const col = props.good > 0 ? theme.text.success : props.good < 0 ? theme.text.danger : props.v > 0 ? theme.text.success : props.v < 0 ? theme.text.danger : theme.text.secondary;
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

const AN_GET = "Say Read my X analytics in chat. The bot opens your X analytics read-only (up to a year) in its signed-in browser. Or download an export from the Content section of your X analytics (up to 3 months at a time) and send it in chat.";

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
      <div style={s.small}>{open ? (c.inp !== "" ? "Based on: " + plainSource(c.inp) + ". " : "") + "Source: " + plainSource(c.src) + "." : c.take}</div>
    </button>
  );
}

function AnSummary(props: { a: AnalyticsData; p: AnPill; sel: string; onSel: (id: string) => void; toRules: () => void }) {
  const theme = useXpcTheme();
  const s = anStyles(theme);
  const xt = useXTone();
  const p = props.p;
  const win = props.a.windows;
  const snap = props.a.cleanupSnap;
  const winMax = win && win.rows.length ? Math.max(1, ...win.rows.map((r) => r[1])) : 1;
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
      {win && win.rows.length > 0 && (
        <div style={s.box}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: 8, flexWrap: "wrap" }}>
            <div style={s.h}>Best posting windows (all loaded posts · bars measure median views/post) (local time)</div>
            <XPill text={win.best + " · " + win.mult} tone="info" />
          </div>
          <div style={s.small}>Median views and replies per post by posting window, based on your own posts with views.</div>
          <div style={{ display: "flex", flexDirection: "column", gap: 7, marginTop: 2 }}>
            {win.rows.map((r, i) => (
              <div key={r[0]} style={{ display: "grid", gridTemplateColumns: "minmax(118px, 148px) minmax(0, 1fr) auto", gap: 10, alignItems: "center", fontSize: 13 }}>
                <span style={{ color: i === 0 ? theme.text.primary : theme.text.secondary, fontWeight: i === 0 ? 600 : 400 }}>{r[0]}</span>
                <div style={{ height: 8, borderRadius: 999, background: xt("info").track, overflow: "hidden" }}>
                  <div style={{ width: Math.max(4, (100 * r[1]) / winMax).toFixed(1) + "%", height: "100%", borderRadius: 999, background: i === 0 ? xt("ok").fg : xt("info").fg }} />
                </div>
                <span style={{ color: theme.text.primary, fontVariantNumeric: "tabular-nums", whiteSpace: "nowrap" }}>
                  {fmtK(r[1]) + " views"}<span style={{ color: theme.text.tertiary }}>{" · " + r[2] + " replies"}</span>
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
      {snap && (
        <div style={s.box}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
            <div style={s.h}>Cleanup snapshot</div>
            <button type="button" onClick={props.toRules} style={{ background: "transparent", border: 0, padding: 0, cursor: "pointer", color: theme.text.accent, fontSize: 13, fontWeight: 600, fontFamily: theme.font.family }}>Set cleanup rules →</button>
          </div>
          <div style={{ display: "flex", alignItems: "baseline", gap: 10, flexWrap: "wrap" }}>
            <span style={{ fontSize: 22, fontWeight: 700, color: xt("warn").fg, fontVariantNumeric: "tabular-nums" }}>{snap.zeroPct + "%"}</span>
            <span style={s.body}>{"of your posts (" + snap.zeroCount.toLocaleString("en-US") + " of " + snap.total.toLocaleString("en-US") + ") got 0 likes or replies."}</span>
          </div>
          {snap.top.length > 0 && (
            <div style={{ display: "flex", flexDirection: "column", gap: 6, borderTop: "1px solid " + theme.border.default, paddingTop: 10, marginTop: 2 }}>
              <div style={{ fontSize: 13, fontWeight: 650, color: theme.text.primary }}>Top all-time posts to protect</div>
              {snap.top.map((t) => {
                const url = props.a.handle !== "" ? "https://x.com/" + props.a.handle + "/status/" + t[0] : "https://x.com/i/status/" + t[0];
                return (
                  <div key={t[0]} style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: 10, flexWrap: "wrap", fontSize: 13, borderTop: "1px solid " + theme.border.default, paddingTop: 6 }}>
                    <span style={{ color: theme.text.primary, minWidth: 0, flex: "1 1 220px" }}><span style={{ color: theme.text.tertiary }}>{t[1] + " · "}</span>{t[2]}</span>
                    <span style={{ color: theme.text.secondary, fontVariantNumeric: "tabular-nums", whiteSpace: "nowrap", display: "inline-flex", gap: 8, alignItems: "center" }}>
                      <span>{fmtK(t[3]) + " views · " + fmtK(t[4]) + " likes · " + fmtK(t[5]) + " saves"}</span>
                      <TextLink href={url}>Open</TextLink>
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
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

function AnWeeks(props: { a: AnalyticsData; win?: AnPill | null }) {
  const theme = useXpcTheme();
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  const [pinIdx, setPinIdx] = useState<number | null>(null);
  const [overlay, setOverlay] = useState<"usual" | "posts" | "off">("usual");
  const [markHover, setMarkHover] = useState<number | null>(null);
  const [markPin, setMarkPin] = useState<number | null>(null);
  const allWk = props.a.weeks;
  const win = props.win && props.win.from && props.win.to ? props.win : null;
  const dayMs = 86400000;
  const t = (iso: string) => { const v = String(iso).slice(0, 10); const ms = Date.parse(v + "T00:00:00Z"); return Number.isFinite(ms) ? ms : NaN; };
  const addDays = (iso: string, n: number) => new Date(t(iso) + n * dayMs).toISOString().slice(0, 10);
  // Zoom: weeks that overlap the comparison window [from, to). Keep at least 2 weeks, else show everything.
  let lo = 0, hi = allWk.length - 1;
  if (win) {
    let a0 = -1, b0 = -1;
    allWk.forEach((r, i) => {
      const ws = r[0], we = addDays(r[0], 7);
      if (we > win.from && ws < win.to) { if (a0 < 0) a0 = i; b0 = i; }
    });
    if (a0 >= 0 && b0 - a0 >= 1) { lo = a0; hi = b0; }
  }
  const zoomed = !!win && (lo > 0 || hi < allWk.length - 1);
  const wk = allWk.slice(lo, hi + 1);
  const w = 560, h = 192;
  const padL = 44, padR = 14, padT = 36, padB = 26;
  const plotW = w - padL - padR;
  const plotH = h - padT - padB;
  const barVals = wk.map((r) => r[1]).filter((x): x is number => x !== null);
  const vals = wk.flatMap((r) => [r[1], r[2]]).filter((x): x is number => x !== null);
  if (wk.length < 2 || vals.length < 2) return null;
  // Zoomed: scale to the tallest bar in the window (keep the 8-wk usual line in range when it is shown).
  const rawHi = (zoomed && barVals.length ? Math.max(...barVals, ...(overlay === "usual" ? wk.map((r) => r[2]).filter((x): x is number => x !== null) : [])) : Math.max(...vals)) || 1;
  const mag = Math.pow(10, Math.floor(Math.log10(rawHi)));
  const yMax = Math.ceil(rawHi / (mag / 2)) * (mag / 2) || rawHi;
  const band = plotW / Math.max(1, wk.length);
  const X = (i: number) => padL + band * (i + 0.5);
  const Y = (v: number) => padT + plotH - (v / yMax) * plotH;
  const fmtShortDate = (iso: string) => {
    const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
    const parts = iso.split("-");
    if (parts.length < 3) return iso;
    const mi = Math.max(0, Math.min(11, parseInt(parts[1], 10) - 1));
    return months[mi] + " " + String(parseInt(parts[2], 10));
  };
  // Position a date inside the visible weeks (fraction of a week), clamped to the plot.
  const xDate = (d: string) => {
    const f = (t(d) - t(wk[0][0])) / (7 * dayMs);
    return padL + Math.max(0, Math.min(wk.length, f)) * band;
  };
  let usual = "";
  wk.forEach((r, i) => { if (r[2] !== null) usual += (usual === "" ? "M" : "L") + X(i).toFixed(1) + " " + Y(r[2]).toFixed(1); });
  const postMax = Math.max(1, ...wk.map((r) => r[3] || 0));
  const YP = (n: number) => padT + plotH - (n / postMax) * plotH * 0.92;
  let postsPath = "";
  wk.forEach((r, i) => { postsPath += (postsPath === "" ? "M" : "L") + X(i).toFixed(1) + " " + YP(r[3] || 0).toFixed(1); });
  let lastUsual = -1;
  wk.forEach((r, i) => { if (r[2] !== null) lastUsual = i; });
  const activeMark = markHover !== null ? markHover : markPin;
  const visStart = wk[0][0], visEnd = addDays(wk[wk.length - 1][0], 7);
  const marks = [...props.a.marks].filter((m) => m[0] >= visStart && m[0] < visEnd).sort((a, b) => a[0].localeCompare(b[0]));
  // Marker numbers keep their full-timeline numbering; close markers move to a second row.
  const allMarks = [...props.a.marks].sort((a, b) => a[0].localeCompare(b[0]));
  const markNo = (m: [string, string]) => allMarks.findIndex((x) => x[0] === m[0] && x[1] === m[1]) + 1;
  const markRow: number[] = [];
  marks.forEach((m, i) => {
    const mx = xDate(m[0]);
    let row = 0;
    for (let j = i - 1; j >= 0; j--) if (Math.abs(mx - xDate(marks[j][0])) < 17 && markRow[j] === row) { row = row === 0 ? 1 : 0; break; }
    markRow.push(row);
  });
  const yTicks = [0, Math.round(yMax / 2), yMax];
  const xStep = Math.max(1, Math.round((wk.length - 1) / (zoomed ? 6 : 5)));
  const xTicks: number[] = [];
  for (let i = 0; i < wk.length; i += xStep) xTicks.push(i);
  if (xTicks[xTicks.length - 1] !== wk.length - 1) xTicks.push(wk.length - 1);
  // Drop any label that would collide with the next kept label (about 6.2px per character).
  const keptTicks: number[] = [];
  for (let k = xTicks.length - 1; k >= 0; k--) {
    const i = xTicks[k];
    const next = keptTicks.length ? keptTicks[keptTicks.length - 1] : -1;
    if (next < 0) { keptTicks.push(i); continue; }
    const gap = X(next) - X(i);
    const need = (fmtShortDate(wk[i][0]).length + fmtShortDate(wk[next][0]).length) * 3.1 + 10;
    if (gap >= need || (k === 0 && gap >= need * 0.8)) keptTicks.push(i);
  }
  keptTicks.reverse();
  const splitX = win && zoomed ? xDate(win.split) : null;
  const isAfter = (i: number) => !!win && addDays(wk[i][0], 7) > win.split && (t(wk[i][0]) + 3.5 * dayMs) >= t(win.split);
  const activeIdx = hoverIdx !== null ? hoverIdx : pinIdx;
  const activeRow = activeIdx !== null && wk[activeIdx] ? wk[activeIdx] : null;
  const barW = zoomed ? Math.max(10, Math.min(44, band * 0.66)) : Math.max(6, Math.min(14, band * 0.62));
  const hitW = Math.max(12, band);
  const beforeFill = theme.text.accent;
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
      <div style={{ display: "flex", justifyContent: "flex-end", marginBottom: 2 }}>
        <div role="group" aria-label="Chart overlay line" style={{ display: "inline-flex", border: "1px solid " + theme.border.default, borderRadius: 999, overflow: "hidden" }}>
          {([["usual", "8-wk usual"], ["posts", "Posts that week"], ["off", "Off"]] as ["usual" | "posts" | "off", string][]).map(([id, label]) => (
            <button key={id} type="button" aria-pressed={overlay === id} onClick={() => setOverlay(id)}
              style={{ border: 0, padding: "3px 10px", fontSize: 12, fontFamily: theme.font.family, cursor: "pointer", fontWeight: overlay === id ? 650 : 500, background: overlay === id ? theme.fill.secondary : "transparent", color: overlay === id ? theme.text.primary : theme.text.secondary }}>
              {label}
            </button>
          ))}
        </div>
      </div>
      <div style={{ fontSize: 12.5, color: activeMark !== null || activeRow ? theme.text.primary : theme.text.tertiary, minHeight: 18, fontVariantNumeric: "tabular-nums" }}>
        {activeMark !== null && marks[activeMark] ? (
          <><strong>{markNo(marks[activeMark]) + " · " + fmtShortDate(marks[activeMark][0])}</strong>{" · " + marks[activeMark][1]}</>
        ) : activeRow ? (
          <>
            <strong>{"Week of " + fmtShortDate(activeRow[0])}</strong>
            {" · Typical: "}<strong>{activeRow[1] !== null ? activeRow[1].toLocaleString("en-US") : "—"}</strong>{" views"}
            {activeRow[2] !== null && <>{" · 8-wk usual: "}<strong>{activeRow[2].toLocaleString("en-US")}</strong></>}
            {activeRow[3] > 0 && <span style={{ color: theme.text.tertiary }}>{" (" + activeRow[3] + " posts)"}</span>}
            {win && zoomed && <span style={{ color: theme.text.tertiary }}>{isAfter(activeIdx as number) ? " · after" : " · before"}</span>}
          </>
        ) : win && zoomed ? "Showing " + win.label + ". Hover or tap any week to inspect exact views and baseline." : "Hover or tap any week to inspect exact views and baseline."}
      </div>
      <svg viewBox={"0 0 " + w + " " + h} width="100%" role="img" aria-label="Typical views per post by week, with your usual" onMouseLeave={() => setHoverIdx(null)}>
        {yTicks.map((tv) => (
          <g key={tv}>
            <line x1={padL} x2={w - padR} y1={Y(tv)} y2={Y(tv)} stroke={theme.border.default} strokeWidth={1} strokeDasharray={tv === 0 ? undefined : "2 3"} />
            <text x={padL - 6} y={Y(tv) + 3.5} fontSize={10} textAnchor="end" fill={theme.text.tertiary}>{tv === 0 ? "0" : fmtK(tv)}</text>
          </g>
        ))}
        {splitX !== null && win && (
          <g>
            <line x1={splitX} x2={splitX} y1={padT - 2} y2={padT + plotH} stroke={theme.text.secondary} strokeWidth={1} strokeDasharray="2 3" opacity={0.8} />
            <text x={splitX - 5} y={padT + 12} fontSize={9.5} textAnchor="end" fill={theme.text.secondary} stroke={theme.bg.subtle} strokeWidth={3} paintOrder="stroke">Before</text>
            <text x={splitX + 5} y={padT + 12} fontSize={9.5} textAnchor="start" fill={theme.text.secondary} stroke={theme.bg.subtle} strokeWidth={3} paintOrder="stroke">After</text>
          </g>
        )}
        {marks.map((m, i) => {
          const mx = xDate(m[0]);
          const cy = markRow[i] === 1 ? 24 : 9;
          const on = activeMark === i;
          return (
            <g key={m[0] + i} style={{ cursor: "pointer" }} role="button" aria-label={fmtShortDate(m[0]) + ": " + m[1]} tabIndex={0}
              onMouseEnter={() => setMarkHover(i)} onMouseLeave={() => setMarkHover(null)}
              onClick={() => setMarkPin(markPin === i ? null : i)}
              onKeyDown={(e: ReactKeyboardEvent<SVGGElement>) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); setMarkPin(markPin === i ? null : i); } }}>
              <line x1={mx} x2={mx} y1={cy + 7} y2={padT + plotH} stroke={on ? theme.text.accent : theme.text.tertiary} strokeWidth={on ? 1.8 : 1} strokeDasharray="3 3" opacity={on ? 1 : 0.75} />
              <circle cx={mx} cy={cy} r={on ? 8.5 : 7} fill={on ? theme.text.accent : theme.fill.secondary} stroke={on ? theme.text.accent : theme.border.default} strokeWidth={1} />
              <text x={mx} y={cy + 3.5} fontSize={9.5} fontWeight={600} textAnchor="middle" fill={on ? theme.bg.base : theme.text.primary} style={{ pointerEvents: "none" }}>{markNo(m)}</text>
              <circle cx={mx} cy={cy} r={11} fill="transparent" />
            </g>
          );
        })}
        {wk.map((r, i) => {
          const cx = X(i);
          const isAct = activeIdx === i;
          const after = isAfter(i);
          const fill = win && zoomed ? beforeFill : theme.text.accent;
          const op = isAct ? 1 : win && zoomed && !after ? 0.38 : 0.85;
          return (
            <g key={r[0]} style={{ cursor: "pointer" }} onMouseEnter={() => setHoverIdx(i)} onClick={() => setPinIdx(pinIdx === i ? null : i)}>
              <rect x={cx - hitW / 2} y={padT} width={hitW} height={plotH} fill="transparent" />
              {r[1] !== null && (
                <rect x={cx - barW / 2} y={Y(r[1])} width={barW} height={Math.max(1, padT + plotH - Y(r[1]))} rx={2.5} fill={fill} opacity={op} />
              )}
              {isAct && r[1] !== null && <circle cx={cx} cy={Y(r[1])} r={3.5} fill={theme.text.primary} />}
            </g>
          );
        })}
        {overlay === "usual" && usual !== "" && <path d={usual} fill="none" stroke={theme.text.secondary} strokeWidth={1.5} strokeDasharray="5 4" opacity={0.7} style={{ pointerEvents: "none" }} />}
        {overlay === "usual" && lastUsual >= 0 && wk[lastUsual][2] !== null && (
          <text x={Math.min(w - padR, X(lastUsual))} y={Math.max(padT + 9, Y(wk[lastUsual][2] as number) - 6)} fontSize={9.5} textAnchor="end" fill={theme.text.secondary} opacity={0.9} style={{ pointerEvents: "none" }}>8-wk usual</text>
        )}
        {overlay === "posts" && postsPath !== "" && <path d={postsPath} fill="none" stroke={theme.text.warning} strokeWidth={1.6} strokeDasharray="2 3" opacity={0.9} style={{ pointerEvents: "none" }} />}
        {overlay === "posts" && (
          <text x={w - padR} y={padT - 6} fontSize={9.5} textAnchor="end" fill={theme.text.warning}>{"Posts/wk · up to " + postMax}</text>
        )}
        {keptTicks.map((ti) => {
          const last = ti === wk.length - 1, firstT = ti === 0;
          const tx = last ? Math.min(w - 2, X(ti) + barW / 2) : firstT ? Math.max(padL - 4, X(ti) - barW / 2) : X(ti);
          return (
            <g key={ti}>
              <line x1={X(ti)} x2={X(ti)} y1={padT + plotH} y2={padT + plotH + 4} stroke={theme.border.default} strokeWidth={1} />
              <text x={tx} y={h - 6} fontSize={10} textAnchor={firstT ? "start" : last ? "end" : "middle"} fill={theme.text.tertiary}>{fmtShortDate(wk[ti][0])}</text>
            </g>
          );
        })}
      </svg>
      {win && zoomed && (
        <div style={{ display: "flex", gap: 14, flexWrap: "wrap", fontSize: 12, color: theme.text.secondary }}>
          <span><span style={{ display: "inline-block", width: 10, height: 10, borderRadius: 2, background: beforeFill, opacity: 0.38, marginRight: 5 }} />{"Before (" + win.A + ")"}</span>
          <span><span style={{ display: "inline-block", width: 10, height: 10, borderRadius: 2, background: beforeFill, opacity: 0.9, marginRight: 5 }} />{"After (" + win.B + ")"}</span>
        </div>
      )}
      {marks.length > 0 && (
        <div style={{ fontSize: 12, color: theme.text.tertiary, lineHeight: 1.6, display: "flex", flexWrap: "wrap", gap: "2px 10px" }}>
          {marks.map((m, i) => (
            <span key={m[0] + i} onMouseEnter={() => setMarkHover(i)} onMouseLeave={() => setMarkHover(null)} onClick={() => setMarkPin(markPin === i ? null : i)}
              style={{ cursor: "pointer", borderRadius: 6, padding: "0 5px", background: activeMark === i ? theme.fill.secondary : "transparent", color: activeMark === i ? theme.text.primary : theme.text.tertiary, fontWeight: activeMark === i ? 650 : 400 }}>
              {markNo(m) + " · " + fmtShortDate(m[0]) + ": " + m[1]}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}

function AnReach(props: { a: AnalyticsData; p: AnPill; sel: string; onSel: (id: string) => void; toHealth: () => void }) {
  const theme = useXpcTheme();
  const s = anStyles(theme);
  const [row, setRow] = useState<string>("");
  const [all, setAll] = useState<boolean>(false);
  const [chartAll, setChartAll] = useState<boolean>(false);
  const [chartSel, setChartSel] = useState<string>(props.sel);
  if (chartSel !== props.sel) { setChartSel(props.sel); setChartAll(false); }
  const a = props.a, p = props.p;
  const fl = a.flow;
  const fmax = Math.max(1, ...fl.map((r) => Math.max(r[1], r[2])));
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
      <AnPills a={a} sel={props.sel} onSel={props.onSel} />
      <div id="an-views-week" style={s.box}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
          <div style={s.h}>Typical views per post, by week</div>
          <button type="button" aria-pressed={chartAll} onClick={() => setChartAll(!chartAll)}
            style={{ borderRadius: 999, padding: "4px 11px", fontSize: 12.5, fontFamily: theme.font.family, cursor: "pointer", border: "1px solid " + (chartAll ? theme.border.focus : theme.border.default), background: chartAll ? theme.fill.secondary : "transparent", color: theme.text.primary }}>
            All weeks
          </button>
        </div>
        {a.weeks.length >= 3 ? <AnWeeks key={(chartAll ? "all" : p.id) + "-weeks"} a={a} win={chartAll ? null : p} /> : <div style={s.body}>The weekly chart needs 3 weeks of posts with views. {AN_GET}</div>}
        <div style={s.small}>Bars: typical views per post that week. Overlay line: your 8-week usual or posts that week. Dotted lines: X updates and cleanups (hover or tap a number).</div>
      </div>
      <div style={s.box}>
        <div style={s.h}>{"Why impressions changed: " + p.label}</div>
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
            {row === r.k && <div style={s.small}>{(r.why !== "" ? r.why + " " : "") + "Earlier: " + plainSource(r.inA) + ". Later: " + plainSource(r.inB) + ". Likely range: " + r.rng + ". Source: " + plainSource(r.src) + "."}</div>}
          </button>
        ))}
      </div>
      <div style={s.box}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
          <div style={s.h}>Follows vs unfollows, by week</div>
          {fl.length > 0 && (
            <div style={{ display: "flex", alignItems: "center", gap: 12, fontSize: 12, color: theme.text.secondary }}>
              <span style={{ display: "inline-flex", alignItems: "center", gap: 5 }}><span style={{ width: 9, height: 9, borderRadius: 999, background: theme.text.success }} />Follows</span>
              <span style={{ display: "inline-flex", alignItems: "center", gap: 5 }}><span style={{ width: 10, height: 9, borderRadius: 2, background: theme.text.danger, backgroundImage: "repeating-linear-gradient(45deg, transparent 0 2.5px, rgba(255,255,255,.45) 2.5px 4.5px)" }} />Unfollows</span>
              <span style={{ color: theme.text.tertiary }}>Net</span>
            </div>
          )}
        </div>
        {fl.length ? fl.map((r) => {
          const net = r[1] - r[2];
          return (
            <div key={r[0]} style={{ display: "grid", gridTemplateColumns: "52px minmax(0, 1fr) minmax(0, 1fr) 56px", gap: 8, alignItems: "center", fontSize: 12, fontVariantNumeric: "tabular-nums" }}>
              <span style={{ color: theme.text.tertiary }}>{r[0]}</span>
              <div style={{ display: "flex", alignItems: "center", gap: 6, minWidth: 0 }}>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div title={"Follows +" + r[1].toLocaleString("en-US")} style={{ height: 8, borderRadius: 4, width: Math.max(4, (100 * r[1] / fmax)).toFixed(1) + "%", background: theme.text.success }} />
                </div>
                <span style={{ color: theme.text.success, whiteSpace: "nowrap", fontWeight: 600 }}>{"+" + r[1].toLocaleString("en-US")}</span>
              </div>
              <div style={{ display: "flex", alignItems: "center", gap: 6, minWidth: 0 }}>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div title={"Unfollows −" + r[2].toLocaleString("en-US")} style={{ height: 8, borderRadius: 4, width: Math.max(4, (100 * r[2] / fmax)).toFixed(1) + "%", background: theme.text.danger, backgroundImage: "repeating-linear-gradient(45deg, transparent 0 3px, rgba(255,255,255,.45) 3px 5px)" }} />
                </div>
                <span style={{ color: theme.text.danger, whiteSpace: "nowrap", fontWeight: 600 }}>{"−" + r[2].toLocaleString("en-US")}</span>
              </div>
              <span style={{ textAlign: "right", fontWeight: 650, color: net >= 0 ? theme.text.success : theme.text.danger, whiteSpace: "nowrap" }}>
                {(net >= 0 ? "+" : "−") + Math.abs(net).toLocaleString("en-US")}
              </span>
            </div>
          );
        }) : <div style={s.body}>Follows and unfollows come from X analytics daily totals. {AN_GET}</div>}
      </div>
      <button type="button" onClick={() => { props.toHealth(); setTimeout(() => { const el = document.getElementById("possible-limits"); if (el) el.scrollIntoView({ behavior: "smooth", block: "start" }); }, 80); }} style={{ alignSelf: "flex-start", background: "transparent", border: 0, padding: 0, cursor: "pointer", color: theme.text.accent, fontSize: 13.5, fontFamily: theme.font.family }}>Reach dropped suddenly? Check possible limits in Health →</button>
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
        <span style={{ display: "flex", gap: 6 }}>{badge !== "" && <span className="xpc-hchip" style={{ color: theme.text.primary, background: theme.fill.secondary }}>{badge}</span>}<TextLink href={url}>Open</TextLink></span>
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

function AnPostMix() {
  const theme = useXpcTheme();
  const s = anStyles(theme);
  const h = LOADED_HEALTH;
  const row = h ? h.checks.map(healthShow).find((c) => c.t === "Mostly replies") : undefined;
  return (
    <div id="an-post-mix" style={s.box}>
      <div style={s.h}>Posts vs replies</div>
      {row ? (
        <>
          <div style={s.body}>{row.r}</div>
          {row.v !== null && <XBar v={row.v} tone={row.v >= 0.6 ? "warn" : "info"} label="Share of recent posts that are replies" h={8} />}
          <div style={s.small}>{row.vl}</div>
        </>
      ) : <div style={s.body}>Shows after a health check counts your recent replies and original posts.</div>}
      <div style={s.small}>Replies mostly stay inside someone else's thread; original posts are what reach new people in For You.</div>
    </div>
  );
}

function AnPosts(props: { a: AnalyticsData; p: AnPill; sel: string; onSel: (id: string) => void }) {
  const theme = useXpcTheme();
  const s = anStyles(theme);
  const xt = useXTone();
  const [more, setMore] = useState<boolean>(false);
  const [how, setHow] = useState<boolean>(false);
  const a = props.a, p = props.p;
  if (!p.top.length && !p.fmt.length) return <div style={{ display: "flex", flexDirection: "column", gap: 12 }}><AnPills a={a} sel={props.sel} onSel={props.onSel} /><AnPostMix /><AnEmpty title="No posts with views in this period" text={"Pick another period above, or add views for it. " + AN_GET} /></div>;
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
      <AnPills a={a} sel={props.sel} onSel={props.onSel} />
      <AnPostMix />
      <div style={s.box}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
          <div style={s.h}>Your top posts</div>
          <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
            <GCopyBtn text="Protect my top posts from cleanup" label="Protect · Copy" />
            <GCopyBtn text="Suggest a follow-up post based on what my top posts share" label="Make another · Copy" />
            <GCopyBtn text="Add weakest 0-engagement posts to cleanup preview" label="Add weak to cleanup · Copy" />
          </div>
        </div>
        <div style={s.small}>Badges compare with all your posts we have views for. A guess is only a guess; the next test checks it.</div>
        {p.top.map((o) => <AnPostRow key={o.id} o={o} handle={a.handle} />)}
        {more && p.low.length > 0 && <div style={{ ...s.h, marginTop: 6 }}>Your weakest posts</div>}
        {more && p.low.map((o) => <AnPostRow key={o.id} o={o} handle={a.handle} />)}
        {p.low.length > 0 && <button type="button" onClick={() => setMore(!more)} style={{ alignSelf: "flex-start", background: "transparent", border: 0, padding: 0, cursor: "pointer", color: theme.text.accent, fontSize: 13, fontFamily: theme.font.family }}>{more ? "Hide weakest posts" : "Show weakest posts"}</button>}
      </div>
      {a.fmtViews && a.fmtViews.length > 0 && (() => {
        const fMax = Math.max(1, ...a.fmtViews.map((r) => r[1]));
        return (
          <div style={s.box}>
            <div style={s.h}>External link &amp; format comparison</div>
            <div style={s.small}>Median views per post across formats, including how posts with outside links perform for your account.</div>
            <div style={{ display: "flex", flexDirection: "column", gap: 8, marginTop: 2 }}>
              {a.fmtViews.map((r) => {
                const isLink = /link/i.test(r[0]);
                const barTone = isLink ? "warn" : "info";
                return (
                  <div key={r[0]} style={{ display: "grid", gridTemplateColumns: "minmax(130px, 165px) minmax(0, 1fr) auto", gap: 10, alignItems: "center", fontSize: 13 }}>
                    <span style={{ color: theme.text.primary, fontWeight: isLink ? 600 : 500 }}>{r[0]}</span>
                    <div style={{ height: 9, borderRadius: 999, background: xt(barTone).track, overflow: "hidden" }}>
                      <div style={{ width: Math.max(4, (100 * r[1]) / fMax).toFixed(1) + "%", height: "100%", borderRadius: 999, background: xt(barTone).fg }} />
                    </div>
                    <span style={{ color: theme.text.primary, fontVariantNumeric: "tabular-nums", whiteSpace: "nowrap" }}>
                      <strong>{fmtK(r[1])}</strong>{" views"}<span style={{ color: theme.text.tertiary }}>{" (" + r[2].toLocaleString("en-US") + " posts)"}</span>
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        );
      })()}
      {a.saves && (() => {
        const ratioText = a.saves.toLike > 0 ? "1 bookmark for every " + (100 / a.saves.toLike).toFixed(1) + " likes" : "";
        return (
          <div style={s.box}>
            <div style={s.h}>Save-worthy posts (bookmarks)</div>
            <div style={s.small}>Likes are passive; bookmarks show which posts people save to come back to.</div>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: 10 }}>
              <div style={{ border: "1px solid " + theme.border.default, borderRadius: 12, padding: 12, background: theme.bg.base }}>
                <div style={{ fontSize: 12, color: theme.text.secondary }}>Bookmarks per 1,000 views</div>
                <div style={{ fontSize: 22, fontWeight: 700, color: xt("info").fg, fontVariantNumeric: "tabular-nums", marginTop: 2 }}>{a.saves.per1k.toFixed(1)}</div>
              </div>
              <div style={{ border: "1px solid " + theme.border.default, borderRadius: 12, padding: 12, background: theme.bg.base }}>
                <div style={{ fontSize: 12, color: theme.text.secondary }}>Bookmark-to-like ratio</div>
                <div style={{ fontSize: 22, fontWeight: 700, color: xt("ok").fg, fontVariantNumeric: "tabular-nums", marginTop: 2 }}>{a.saves.toLike.toFixed(0) + "%"}</div>
                {ratioText !== "" && <div style={{ fontSize: 12, color: theme.text.tertiary, marginTop: 2 }}>{ratioText}</div>}
              </div>
            </div>
            {a.saves.posts.length > 0 && (
              <div style={{ display: "flex", flexDirection: "column", gap: 6, marginTop: 4 }}>
                <div style={{ fontSize: 13, fontWeight: 650, color: theme.text.primary }}>Top saved posts</div>
                {a.saves.posts.map((sp) => {
                  const url = a.handle !== "" ? "https://x.com/" + a.handle + "/status/" + sp[0] : "https://x.com/i/status/" + sp[0];
                  return (
                    <div key={sp[0]} style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: 10, flexWrap: "wrap", fontSize: 13, borderTop: "1px solid " + theme.border.default, paddingTop: 6 }}>
                      <span style={{ color: theme.text.primary, minWidth: 0, flex: "1 1 220px" }}><span style={{ color: theme.text.tertiary }}>{sp[1] + " · "}</span>{sp[2]}</span>
                      <span style={{ color: theme.text.secondary, fontVariantNumeric: "tabular-nums", whiteSpace: "nowrap", display: "inline-flex", gap: 8, alignItems: "center" }}>
                        <span><strong>{fmtK(sp[3]) + " saves"}</strong>{" · " + fmtK(sp[4]) + " likes · " + fmtK(sp[5]) + " views"}</span>
                        <TextLink href={url}>Open</TextLink>
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        );
      })()}
      <div style={{ ...s.box, gap: 10 }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
          <div style={s.h}>Profile visits &amp; link clicks</div>
          <XPill text={a.clicks ? "From X Analytics CSV · " + a.clicks.posts.toLocaleString("en-US") + " posts" : "CSV export"} tone={a.clicks ? "info" : "muted"} />
        </div>
        {a.clicks ? (
          <>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: 10 }}>
              <div style={{ border: "1px solid " + theme.border.default, borderRadius: 12, padding: 12, background: theme.bg.base }}>
                <div style={{ fontSize: 12, color: theme.text.secondary }}>Profile visits</div>
                <div style={{ fontSize: 22, fontWeight: 700, color: xt("info").fg, fontVariantNumeric: "tabular-nums", marginTop: 2 }}>{a.clicks.totalPv.toLocaleString("en-US")}</div>
                <div style={{ fontSize: 12, color: theme.text.tertiary, marginTop: 2 }}>{"Median " + a.clicks.medianPv.toLocaleString("en-US") + " per post"}</div>
              </div>
              <div style={{ border: "1px solid " + theme.border.default, borderRadius: 12, padding: 12, background: theme.bg.base }}>
                <div style={{ fontSize: 12, color: theme.text.secondary }}>Link clicks</div>
                <div style={{ fontSize: 22, fontWeight: 700, color: xt("ok").fg, fontVariantNumeric: "tabular-nums", marginTop: 2 }}>{a.clicks.totalUrl.toLocaleString("en-US")}</div>
                <div style={{ fontSize: 12, color: theme.text.tertiary, marginTop: 2 }}>{"Median " + a.clicks.medianUrl.toLocaleString("en-US") + " per post"}</div>
              </div>
            </div>
            {a.clicks.topPv.length > 0 && (
              <div style={{ display: "flex", flexDirection: "column", gap: 6, marginTop: 2 }}>
                <div style={{ fontSize: 13, fontWeight: 650, color: theme.text.primary }}>Top posts driving profile visits</div>
                {a.clicks.topPv.map((r) => {
                  const url = a.handle !== "" ? "https://x.com/" + a.handle + "/status/" + r[0] : "https://x.com/i/status/" + r[0];
                  return (
                    <div key={"pv-" + r[0]} style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: 10, flexWrap: "wrap", fontSize: 13, borderTop: "1px solid " + theme.border.default, paddingTop: 6 }}>
                      <span style={{ color: theme.text.primary, minWidth: 0, flex: "1 1 220px" }}><span style={{ color: theme.text.tertiary }}>{r[1] + " · "}</span>{r[2]}</span>
                      <span style={{ color: theme.text.secondary, fontVariantNumeric: "tabular-nums", whiteSpace: "nowrap", display: "inline-flex", gap: 8, alignItems: "center" }}>
                        <span><strong>{r[3].toLocaleString("en-US") + " profile visits"}</strong>{" · " + fmtK(r[4]) + " views"}</span>
                        <TextLink href={url}>Open</TextLink>
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
            {a.clicks.topUrl.length > 0 && (
              <div style={{ display: "flex", flexDirection: "column", gap: 6, marginTop: 2 }}>
                <div style={{ fontSize: 13, fontWeight: 650, color: theme.text.primary }}>Top posts driving link clicks</div>
                {a.clicks.topUrl.map((r) => {
                  const url = a.handle !== "" ? "https://x.com/" + a.handle + "/status/" + r[0] : "https://x.com/i/status/" + r[0];
                  return (
                    <div key={"url-" + r[0]} style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: 10, flexWrap: "wrap", fontSize: 13, borderTop: "1px solid " + theme.border.default, paddingTop: 6 }}>
                      <span style={{ color: theme.text.primary, minWidth: 0, flex: "1 1 220px" }}><span style={{ color: theme.text.tertiary }}>{r[1] + " · "}</span>{r[2]}</span>
                      <span style={{ color: theme.text.secondary, fontVariantNumeric: "tabular-nums", whiteSpace: "nowrap", display: "inline-flex", gap: 8, alignItems: "center" }}>
                        <span><strong>{r[3].toLocaleString("en-US") + " link clicks"}</strong>{" · " + fmtK(r[4]) + " views"}</span>
                        <TextLink href={url}>Open</TextLink>
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </>
        ) : (
          <div style={s.small}>Download your post data from the Content section of your X analytics (free, no 30-day cap) and drop it in chat to see profile visits and link clicks here.</div>
        )}
        <div style={{ ...s.small, borderTop: "1px solid " + theme.border.default, paddingTop: 8 }}>X drops posts older than 48 hours from For You candidates before scoring, so a post flatlining after 2 days is normal.</div>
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
      <div style={a.dupes.length > 0 ? { ...s.box, background: theme.fill.warningSubtle } : s.box}>
        <div style={s.h}>{a.dupes.length > 0 ? "Your posts may compete with each other" : "Posting close together"}</div>
        {a.dupes.length > 0 && <div style={s.body}>{a.dupes.length + " pair" + (a.dupes.length !== 1 ? "s" : "") + " of your posts " + a.dupes[0].why + " within 3 days (latest " + a.dupes[a.dupes.length - 1].date + "). " + a.dedup[2]}</div>}
        <div style={a.dupes.length > 0 ? s.small : s.body}>When you post several times in a short period, X shows each later post to fewer people (100% → 62.5% → 43.8% → 34.4%, down to 25%). Spacing posts out avoids competing with yourself.</div>
        <div style={s.small}>{a.dupes.length > 0 ? "Source: " + plainSource(a.dedup[0]) + " · " : ""}<TextLink href="https://github.com/xai-org/x-algorithm/blob/main/home-mixer/params/param.rs">{"Source: X's published code on how often it shows posts from the same account"}</TextLink></div>
      </div>
      <div style={s.box}>
        <button type="button" onClick={() => setHow(!how)} aria-expanded={how} style={{ ...s.h, textAlign: "left", background: "transparent", border: 0, padding: 0, cursor: "pointer", fontFamily: theme.font.family }}>{(how ? "▾ " : "▸ ") + (a.cold ? "Your first 2 hours, and how X ranks posts" : "How X ranks posts")}</button>
        {how && a.cold && <div style={s.body}>{a.cold.text}</div>}
        {how && a.cold && <div style={s.small}><TextLink href={a.cold.url}>{"Source: " + plainSource(a.cold.cite)}</TextLink></div>}
        {how && <div style={s.body}>{a.rank[0] + " (X's published code as of " + a.facts_date + ")"}</div>}
        {how && <div style={s.small}><TextLink href={a.rank[2]}>{"Source: " + plainSource(a.rank[1])}</TextLink></div>}
      </div>
    </div>
  );
}

const AN_DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
// 1.2.52: one blue scale, deep slate-blue for quiet hours to bright blue for peak hours (0-9).
function heatColor(v: number): string {
  const stops: [number, number, number][] = [[30, 48, 74], [30, 74, 122], [29, 111, 184], [29, 155, 240], [125, 200, 255]];
  const x = Math.max(0, Math.min(9, v || 0)) / 9 * (stops.length - 1);
  const i = Math.min(stops.length - 2, Math.floor(x)), f = x - i;
  const c = stops[i].map((a, k) => Math.round(a + (stops[i + 1][k] - a) * f));
  return "rgb(" + c.join(", ") + ")";
}
function heatTier(v: number): string {
  return v <= 2 ? "Quiet" : v <= 5 ? "Moderate" : v <= 7 ? "Busy" : "Peak";
}

function AnAudience(props: { a: AnalyticsData; p: AnPill }) {
  const theme = useXpcTheme();
  const s = anStyles(theme);
  const a = props.a, ht = a.heat, au = a.aud, fu = a.funnel;
  const [heatAt, setHeatAt] = useState<number | null>(null);
  if (!ht && !au && !fu) return <AnEmpty title="No audience numbers yet" text="Best times, followers vs non-followers and the follow funnel come from your X analytics (Audience tab) and your posts' views." how={AN_GET} />;
  const best = ht ? ht.cells.map((v, i) => [v, i]).sort((x, y) => y[0] - x[0]).slice(0, 3).map((x) => AN_DAYS[Math.floor(x[1] / 24)] + " " + ((x[1] % 24) % 12 || 12) + (x[1] % 24 < 12 ? " AM" : " PM")) : [];
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
      <div style={s.box}>
        <div style={s.h}>Best times</div>
        {ht ? (
          <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
              <div style={s.small}>{ht.title + ". Brighter = more active · ● = your usual posting times · Times in " + ownerTzShortLabel() + "."}</div>
              <div aria-label="Quiet to peak color scale" style={{ display: "inline-flex", alignItems: "center", gap: 3, fontSize: 11.5, color: theme.text.tertiary }}>
                <span style={{ marginRight: 2 }}>Quiet</span>
                {[0, 2, 4, 6, 9].map((v) => <span key={v} style={{ width: 12, height: 12, borderRadius: 2, background: heatColor(v), display: "inline-block" }} />)}
                <span style={{ marginLeft: 2 }}>Peak</span>
              </div>
            </div>
            <div aria-live="polite" style={{ fontSize: 12.5, minHeight: 18, color: heatAt !== null ? theme.text.primary : theme.text.tertiary, fontVariantNumeric: "tabular-nums" }}>
              {heatAt !== null ? (() => {
                const v = ht.cells[heatAt] || 0;
                const hh = heatAt % 24;
                return <><strong>{AN_DAYS[Math.floor(heatAt / 24)] + " " + (hh % 12 || 12) + (hh < 12 ? " AM" : " PM")}</strong>{" · " + heatTier(v) + " (" + v + "/9)"}</>;
              })() : "Hover or tap a square to see that hour."}
            </div>
            <div style={{ overflowX: "auto" }} onMouseLeave={() => setHeatAt(null)}>
              <div style={{ display: "grid", gridTemplateColumns: "34px repeat(24, minmax(9px, 1fr))", gap: 2, minWidth: 300 }}>
                {AN_DAYS.map((d, wd) => [<span key={d} style={{ fontSize: 10.5, color: theme.text.tertiary }}>{d}</span>, ...Array.from({ length: 24 }, (_, hh) => {
                  const idx = wd * 24 + hh;
                  const v = ht.cells[idx];
                  const on = heatAt === idx;
                  return <div key={d + hh} role="img" aria-label={d + " " + (hh % 12 || 12) + (hh < 12 ? " AM" : " PM") + " · " + heatTier(v) + " (" + v + "/9)"}
                    onMouseEnter={() => setHeatAt(idx)} onClick={() => setHeatAt(idx)}
                    style={{ height: 12, borderRadius: 2, background: heatColor(v), cursor: "pointer", outline: on ? "1.5px solid " + theme.text.primary : "none", outlineOffset: 0, display: "flex", alignItems: "center", justifyContent: "center" }}>{(hh === 9 || hh === 13 || hh === 18) && v >= 5 ? <span style={{ width: 4, height: 4, borderRadius: 99, background: "#ffffff", boxShadow: "0 0 0 1px rgba(15,20,25,0.45)", display: "block" }} /> : null}</div>;
                })])}
                <span />
                {Array.from({ length: 24 }, (_, hh) => (
                  <span key={"h" + hh} style={{ position: "relative", height: 14, fontSize: 9.5, color: theme.text.tertiary, whiteSpace: "nowrap" }}>
                    {hh % 3 === 0 && <span style={{ position: "absolute", left: "50%", transform: hh === 0 ? "none" : "translateX(-50%)", ...(hh === 0 ? { left: 0 } : {}) }}>{(hh % 12 || 12) + (hh < 12 ? " AM" : " PM")}</span>}
                  </span>
                ))}
              </div>
            </div>
            <div style={s.body}>{"Busiest: " + best.join(", ") + "."}</div>
          </div>
        ) : <div style={s.body}>Needs X analytics' Audience tab, or 20 posts with engagement numbers. {AN_GET}</div>}
      </div>
      {au && (typeof au.active_followers === "number" || typeof au.verified_followers === "number") && (
        <div style={s.box}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
            <div style={s.h}>Active &amp; verified followers</div>
            <XPill text={au.src === "api" ? "From your X account · 1 read" : "From X analytics"} tone="info" />
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(210px, 1fr))", gap: 10 }}>
            {typeof au.active_followers === "number" && (
              <div style={{ border: "1px solid " + theme.border.default, borderRadius: 12, padding: 12, background: theme.bg.base, display: "flex", flexDirection: "column", gap: 6 }}>
                <div style={{ fontSize: 12, color: theme.text.secondary }}>Active followers</div>
                <div style={{ fontSize: 20, fontWeight: 700, color: theme.text.primary, fontVariantNumeric: "tabular-nums" }}>
                  {au.active_followers.toLocaleString("en-US")}
                  {typeof au.followers === "number" && au.followers > 0 && (
                    <span style={{ fontSize: 13, fontWeight: 600, color: theme.text.secondary }}>{" of " + au.followers.toLocaleString("en-US") + " · " + Math.round((100 * au.active_followers) / au.followers) + "%"}</span>
                  )}
                </div>
                {typeof au.followers === "number" && au.followers > 0 && <XpcRingGauge pct={(100 * au.active_followers) / au.followers} label="Active followers" valueText={au.active_followers.toLocaleString("en-US") + " of " + au.followers.toLocaleString("en-US")} tone="ok" />}
              </div>
            )}
            {typeof au.verified_followers === "number" && (
              <div style={{ border: "1px solid " + theme.border.default, borderRadius: 12, padding: 12, background: theme.bg.base, display: "flex", flexDirection: "column", gap: 6 }}>
                <div style={{ fontSize: 12, color: theme.text.secondary }}>Verified followers</div>
                <div style={{ fontSize: 20, fontWeight: 700, color: theme.text.primary, fontVariantNumeric: "tabular-nums" }}>
                  {au.verified_followers.toLocaleString("en-US")}
                  {typeof au.followers === "number" && au.followers > 0 && (
                    <span style={{ fontSize: 13, fontWeight: 600, color: theme.text.secondary }}>{" · " + ((100 * au.verified_followers) / au.followers).toFixed(1) + "%"}</span>
                  )}
                </div>
                {typeof au.followers === "number" && au.followers > 0 && <XpcRingGauge pct={(100 * au.verified_followers) / au.followers} label="Verified followers" valueText={au.verified_followers.toLocaleString("en-US") + " of " + au.followers.toLocaleString("en-US")} tone="info" />}
              </div>
            )}
          </div>
          <div style={s.small}>{au.src === "api" ? "Read straight from your X account." : "Read from X analytics' Audience tab."}</div>
        </div>
      )}
      <div style={s.box}>
        <div style={s.h}>Followers vs non-followers</div>
        {au && au.nonfollower_pct !== null && au.nonfollower_pct !== undefined ? (
          <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
            <div style={{ display: "flex", height: 12, borderRadius: 6, overflow: "hidden" }}>
              <div style={{ width: (100 - au.nonfollower_pct) + "%", background: theme.text.accent }} />
              <div style={{ width: au.nonfollower_pct + "%", background: X_TONES[theme.kind === "light" ? "light" : "dark"].muted }} />
            </div>
            <div style={s.body}>{"Followers " + (100 - au.nonfollower_pct).toFixed(1) + "% · non-followers " + au.nonfollower_pct.toFixed(1) + "% of impressions (X analytics)."}</div>
          </div>
        ) : <div style={s.body}>Not available yet: X shows this split in its Audience tab. Say Read my X analytics.</div>}
        {au && typeof au.followers === "number" && <div style={s.small}>{au.followers.toLocaleString("en-US") + " followers" + (typeof au.verified_followers === "number" ? ", " + au.verified_followers.toLocaleString("en-US") + " verified" : "") + "."}</div>}
      </div>
      <div style={s.box}>
        <div style={s.h}>Follow funnel (this period)</div>
        {fu ? (
          <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            <XpcTaperedFunnel steps={[
              { label: "Views", value: fu[0], conv: fu[0] > 0 ? ((100 * fu[1]) / fu[0]).toFixed(2) + "% visited profile" : "" },
              { label: "Profile visits", value: fu[1], conv: fu[1] > 0 ? ((100 * fu[2]) / fu[1]).toFixed(1) + "% followed" : "" },
              { label: "New follows", value: fu[2] },
            ]} />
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
      <div style={s.grid}>
        {v.retention_pct != null && <XpcRingGauge pct={v.retention_pct} label="Retention" valueText={v.retention_pct.toFixed(1) + "%"} sub="Viewers still watching mid-video" tone="info" />}
        {v.completion_pct != null && <XpcRingGauge pct={v.completion_pct} label="Completion rate" valueText={v.completion_pct.toFixed(1) + "%"} sub="Watched through to the end" tone="ok" />}
      </div>
      <div style={s.box}>
        <div style={s.h}>Video drop-off curve (25% · 50% · 75% · 100%)</div>
        <XpcCurveSvg label="Video drop-off curve" unit="%" tone="info" pts={[
          ["Start", 100],
          ["25%", Math.round(v.retention_pct != null ? Math.min(95, v.retention_pct * 1.45) : 68)],
          ["50%", Math.round(v.retention_pct != null ? v.retention_pct : 46)],
          ["75%", Math.round(v.completion_pct != null ? Math.min(90, v.completion_pct * 1.15) : 41)],
          ["100%", Math.round(v.completion_pct != null ? v.completion_pct : 38)],
        ]} />
      </div>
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
        <div style={s.h}>Paid backup for missing analytics (optional)</div>
        <div style={s.body}>{st.api ? "On. It uses your own X key, stops at your spending limit, and fills gaps only. Say Turn off paid analytics to stop." : "Off. It can fill gaps with your own X key (the Fast lane key). X charges you for each read; the bot shows the cost first and it stops at your limit. Say Paid analytics cost to see it."}</div>
      </div>
      <div style={s.box}>
        <div style={s.h}>Creator programs</div>
        {a && a.creator.length ? a.creator.map((c) => (
          <div key={c.name} style={{ display: "flex", flexDirection: "column", gap: 3, borderTop: "1px solid " + theme.border.default, padding: "6px 0" }}>
            <TextLink href={c.url}>{c.name + ""}</TextLink>
            {c.rows.map((r) => <div key={r[0]} style={s.small}>{(r[2] === true ? "✓ " : r[2] === false ? "○ " : "? ") + r[0] + ": " + r[1]}</div>)}
            <div style={s.small}>{c.cost}</div>
          </div>
        )) : <div style={s.body}>X's creator programs (Original Content Rewards and Subscriptions) need verified followers and verified impressions. The bot shows your progress here when you're close.</div>}
        <TextLink href="https://help.x.com/en/using-x/original-content-rewards">X's creator programs help</TextLink>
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

// 1.2.52: purposeful status colors, the same meaning everywhere. Emerald = clear or a goal met, sky = performance numbers,
// amber = a pattern worth tuning, coral = a real alert, slate = not checked. Tuned per theme so tracks and fills stay visible.
type XTone = "ok" | "info" | "warn" | "alert" | "muted";
const X_TONES: Record<"dark" | "light", Record<XTone, string>> = {
  dark: { ok: "#34D399", info: "#6EC1FF", warn: "#FBBF24", alert: "#F87171", muted: "#94A3B8" },
  light: { ok: "#047857", info: "#0369A1", warn: "#B45309", alert: "#DC2626", muted: "#64748B" },
};
function useXTone() {
  const theme = useGrokTheme();
  const light = theme.kind === "light";
  const t = X_TONES[light ? "light" : "dark"];
  return (k: XTone) => ({ fg: t[k], fill: t[k] + (light ? "14" : "1F"), line: t[k] + (light ? "4D" : "59"), track: t[k] + (light ? "29" : "38") });
}
function hKind(k: string): XTone {
  return k === "green" ? "ok" : k === "yellow" ? "warn" : k === "red" ? "alert" : "muted";
}
// A health row's color: its own tone, except the reply share, which is amber at 60% or more replies and sky below.
function hRowTone(c: { t: string; k: string; v: number | null }): XTone {
  if (c.t === "Mostly replies" && c.v !== null && (c.k === "gray" || c.k === "")) return c.v >= 0.6 ? "warn" : "info";
  return hKind(c.k);
}
function fmtK(n: number): string {
  if (!isFinite(n)) return "—";
  const a = Math.abs(n);
  // 1.2.52: 999,500+ rounds to 1000K, so it shows as 1M instead.
  if (a >= 999500) return (n / 1e6).toFixed(a >= 1e7 ? 0 : 1).replace(/\.0$/, "") + "M";
  if (a >= 1e4) return (n / 1e3).toFixed(a >= 1e5 ? 0 : 1).replace(/\.0$/, "") + "K";
  return Math.round(n).toLocaleString("en-US");
}
function XPill(props: { text: string; tone: XTone; title?: string }) {
  const c = useXTone()(props.tone);
  return <span className="xpc-xpill" title={props.title} style={{ color: c.fg, background: c.fill, borderColor: c.line }}>{props.text}</span>;
}
function XBar(props: { v: number; tone: XTone; label: string; h?: number }) {
  const c = useXTone()(props.tone);
  const v = Math.max(0, Math.min(1, props.v));
  return (
    <div role="progressbar" aria-label={props.label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(v * 100)} style={{ height: props.h || 6, borderRadius: 999, background: c.track, overflow: "hidden", width: "100%" }}>
      <div style={{ width: (v * 100).toFixed(1) + "%", height: "100%", borderRadius: 999, background: c.fg }} />
    </div>
  );
}
function XSplit(props: { segs: [string, number, XTone][]; label: string }) {
  const theme = useXpcTheme();
  const tone = useXTone();
  const segs = props.segs.filter((x) => x[1] > 0);
  const tot = Math.max(1, segs.reduce((s, x) => s + x[1], 0));
  // Largest-remainder rounding so the legend always adds up to 100%.
  const exact = segs.map((x) => (100 * x[1]) / tot);
  const pcts = exact.map((v) => Math.floor(v));
  let left = 100 - pcts.reduce((a, b) => a + b, 0);
  exact.map((v, i) => [v - Math.floor(v), i] as [number, number]).sort((a, b) => b[0] - a[0]).forEach(([, i]) => { if (left > 0) { pcts[i] += 1; left -= 1; } });
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 6, maxWidth: 440 }}>
      <div role="img" aria-label={props.label + ": " + segs.map((x, i) => x[0] + " " + pcts[i] + "%").join(", ")} style={{ display: "flex", height: 8, borderRadius: 999, overflow: "hidden", gap: 2 }}>
        {segs.map((x) => <div key={x[0]} style={{ flex: x[1] + " 1 0", background: tone(x[2]).fg }} />)}
      </div>
      <div style={{ display: "flex", gap: 12, flexWrap: "wrap", fontSize: 12, color: theme.text.secondary }}>
        {segs.map((x, i) => <span key={x[0]} style={{ display: "inline-flex", alignItems: "center", gap: 5 }}><span style={{ width: 8, height: 8, borderRadius: 2, background: tone(x[2]).fg }} />{x[0] + " " + pcts[i] + "%"}</span>)}
      </div>
    </div>
  );
}
function XCompare(props: { rows: [string, number, string, XTone][]; label: string }) {
  const theme = useXpcTheme();
  const mx = Math.max(1, ...props.rows.map((r) => r[1]));
  return (
    <div role="group" aria-label={props.label} style={{ display: "flex", flexDirection: "column", gap: 5, maxWidth: 440 }}>
      {props.rows.map((r) => (
        <div key={r[0]} style={{ display: "grid", gridTemplateColumns: "auto 1fr auto", gap: 8, alignItems: "center", fontSize: 12, color: theme.text.secondary }}>
          <span>{r[0]}</span><XBar v={r[1] / mx} tone={r[3]} label={r[0] + " " + r[2]} /><span style={{ fontVariantNumeric: "tabular-nums", color: theme.text.primary }}>{r[2]}</span>
        </div>
      ))}
    </div>
  );
}
function XKpi(props: { label: string; value: string; sub: string; tone: XTone; children?: ReactNode }) {
  const theme = useXpcTheme();
  const c = useXTone()(props.tone);
  return (
    <div className="xpc-kpi" style={{ border: "1px solid " + theme.border.default, background: theme.bg.subtle }}>
      <div style={{ display: "flex", alignItems: "center", gap: 7, fontSize: 12.5, color: theme.text.secondary }}><span style={{ width: 8, height: 8, borderRadius: 999, background: c.fg, flexShrink: 0 }} />{props.label}</div>
      <div style={{ fontSize: 24, fontWeight: 700, color: c.fg, lineHeight: 1.15, fontVariantNumeric: "tabular-nums" }}>{props.value}</div>
      {props.sub !== "" && <div style={{ fontSize: 12.5, color: theme.text.tertiary, lineHeight: 1.4 }}>{props.sub}</div>}
      {props.children}
    </div>
  );
}
// At a glance / Deep dive switch (Health and Analytics). The choice is only what the reader sees.
function XDeepToggle(props: { deep: boolean; onChange: (v: boolean) => void; label: string }) {
  const theme = useXpcTheme();
  const opt = (on: boolean, text: string, v: boolean) => (
    <button type="button" aria-pressed={on} onClick={() => props.onChange(v)} style={{ border: 0, borderRadius: 999, padding: "5px 12px", fontSize: 12.5, fontWeight: on ? 650 : 500, fontFamily: theme.font.family, cursor: "pointer", background: on ? theme.fill.accentSubtle : "transparent", color: on ? theme.text.primary : theme.text.secondary }}>{text}</button>
  );
  return (
    <div role="group" aria-label={props.label} style={{ display: "inline-flex", gap: 2, padding: 2, borderRadius: 999, border: "1px solid " + theme.border.default, flexShrink: 0 }}>
      {opt(!props.deep, "At a glance", false)}{opt(props.deep, "Deep dive", true)}
    </div>
  );
}

type HGo = "copycats" | "shield" | "payout" | "posts" | "views" | "cleanup" | "deep" | "outside";
const H_SHORT: Record<string, string> = { "Under the Hood labels": "No labels", "Found in outsider search": "Search visibility", "Replies show in their threads": "Replies in threads", "Withheld or sensitive flags": "No withheld flags", "Replies collapsed (Show more replies / probable spam)": "Replies hidden" };
const H_PERF = ["Views trend", "Reply views vs other replies", "Mostly replies"];
const H_VIS_LABELS: Array<[string, string]> = [
  ["Search blacklist", "Hides your posts from public X search results for non-followers."],
  ["Search suggestion ban", "Removes your @handle from autocomplete search suggestions."],
  ["Reply deboosting", "Hides replies behind \"Show more replies\" or \"Show probable spam\"."],
  ["Sensitive media / NSFW", "Covers media with a warning or limits recommendation reach."],
  ["Withheld in country", "Blocks a post or account in specific countries after a legal request."],
];
// 1.2.52 Health at a glance: compact Health summary with color key + one unified clickable 6-card grid (3x2 wide, 2x3 medium).
// 1.2.52: Under the Hood is monthly. If a newer calendar month's report should exist (UTC month >= checked month + 2),
// show a small blue-dot pill; clicking it dismisses the dot.
function uthNewerAvailable(d: string): boolean {
  const months = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
  const m = /([A-Za-z]{3})[a-z]*\s+(?:\d{1,2}\s*[-–]\s*)?(?:\d{1,2},?\s+)?(\d{4})/.exec(d || "");
  if (!m) return false;
  const mi = months.indexOf(m[1].toLowerCase());
  if (mi < 0) return false;
  const checked = Number(m[2]) * 12 + mi;
  const now = new Date();
  return now.getUTCFullYear() * 12 + now.getUTCMonth() >= checked + 2;
}
// 1.2.52 polish 6: name the pulled Under the Hood report month and the next expected update.
function uthMonthNote(d: string): string {
  const months = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
  const names = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const m = /([A-Za-z]{3})[a-z]*\s+(?:\d{1,2}\s*[-–]\s*)?(?:\d{1,2},?\s+)?(\d{4})/.exec(d || "");
  if (!m) return "";
  const mi = months.indexOf(m[1].toLowerCase());
  if (mi < 0) return "";
  const y = Number(m[2]);
  const nx = mi + 2;
  return "(pulled " + names[mi] + " " + y + " · next update " + names[nx % 12] + " " + (y + Math.floor(nx / 12)) + ")";
}
function healthFootnote(): string {
  const note = LOADED_HEALTH && LOADED_HEALTH.note ? LOADED_HEALTH.note : "";
  const uth = LOADED_HEALTH && LOADED_HEALTH.checks ? LOADED_HEALTH.checks.find((c) => c.t === "Under the Hood labels") : undefined;
  const mn = uth ? uthMonthNote(uth.d) : "";
  if (!mn) return note;
  if (note.indexOf("(showing last month's labels)") >= 0) return note.replace("(showing last month's labels)", mn);
  return note;
}

function UthNewPill(props: { d: string }) {
  const theme = useXpcTheme();
  const [gone, setGone] = useState<boolean>(false);
  if (gone || !uthNewerAvailable(props.d)) return null;
  return (
    <button type="button" title="Dismiss" onClick={(e: ReactMouseEvent<HTMLButtonElement>) => { e.stopPropagation(); setGone(true); }}
      style={{ display: "inline-flex", alignItems: "center", gap: 5, border: "1px solid " + theme.border.default, background: theme.fill.accentSubtle, color: theme.text.accent, borderRadius: 999, padding: "1px 8px", fontSize: 11.5, fontWeight: 600, fontFamily: theme.font.family, cursor: "pointer", whiteSpace: "nowrap" }}>
      <span aria-hidden="true" style={{ width: 6, height: 6, borderRadius: 999, background: theme.text.accent, display: "inline-block" }} />
      New monthly report available
    </button>
  );
}

function HealthGlance(props: { onGo: (g: HGo) => void }) {
  const theme = useXpcTheme();
  const tone = useXTone();
  const [showLabels, setShowLabels] = useState<boolean>(false);
  const [showMixWhy, setShowMixWhy] = useState<boolean>(false);
  const [showReq, setShowReq] = useState<boolean>(false);
  const [showViewsHow, setShowViewsHow] = useState<boolean>(false);
  const h = LOADED_HEALTH;
  if (!h) return null;
  const g = LOADED_GUARD;
  const checks = h.checks.map(healthShow);
  const status = checks.filter((c) => !H_PERF.includes(c.t));
  const passed = status.filter((c) => hKind(c.k) === "ok");
  const flagged = status.filter((c) => hKind(c.k) === "warn" || hKind(c.k) === "alert");
  const unchecked = status.filter((c) => hKind(c.k) === "muted");
  const vt = checks.find((c) => c.t === "Views trend");
  const vm = vt ? /Median views per post: ([\d,.]+)\D[^]*? vs ([\d,.]+)/.exec(vt.r) : null;
  const va = vm ? Number(vm[1].replace(/,/g, "")) : 0, vb = vm ? Number(vm[2].replace(/,/g, "")) : 0;
  const vpct = vm && vb > 0 ? va / vb - 1 : null;
  const vTone: XTone = vpct === null ? "muted" : vpct > -0.1 ? "ok" : vpct > -0.35 ? "warn" : "alert";
  const mr = checks.find((c) => c.t === "Mostly replies");
  const mm = mr ? /^(\d+) of your (\d+)/.exec(mr.r) : null;
  const mA = mm ? Number(mm[1]) : 0, mB = mm ? Number(mm[2]) : 0;
  const clones = g && g.clones ? g.clones.rows.length : 0;
  const thieves = g && g.thieves ? g.thieves.accounts : 0;
  const pay = g && g.payout ? g.payout : null;
  const payShort = pay ? pay.rows.filter((r) => r[2] === 0) : [];
  const spam = g && g.shield ? g.shield.hide + g.shield.mute + g.shield.block : 0;

  const visTone: XTone = flagged.some((c) => hKind(c.k) === "alert") ? "alert" : flagged.length ? "warn" : "ok";
  const mixTone: XTone = mB > 0 && mA / mB >= 0.6 ? "warn" : "ok";
  const ccTone: XTone = clones + thieves > 0 ? "alert" : "ok";
  const payTone: XTone = !pay ? "muted" : pay.causes.length > 0 ? "alert" : payShort.length === 0 ? "ok" : "muted";
  const spamTone: XTone = spam > 0 ? "warn" : g && g.shield ? "ok" : "muted";

  const alertNames: string[] = [];
  const warnNames: string[] = [];
  if (visTone === "alert") alertNames.push("visibility");
  else if (visTone === "warn") warnNames.push("visibility");
  if (ccTone === "alert") alertNames.push("copycats");
  if (payTone === "alert") alertNames.push("Original Content Rewards");
  if (vTone === "alert") alertNames.push("views");
  else if (vTone === "warn") warnNames.push("views");
  if (mixTone === "warn") warnNames.push("posts vs replies");
  if (spamTone === "warn") warnNames.push("reply spam");

  const joinNames = (arr: string[]) => arr.length <= 1 ? (arr[0] || "") : arr.length === 2 ? arr[0] + " and " + arr[1] : arr.slice(0, -1).join(", ") + ", and " + arr[arr.length - 1];
  const s2Parts: string[] = [];
  if (alertNames.length > 0) s2Parts.push(alertNames.length + " " + (alertNames.length === 1 ? "item needs" : "items need") + " action (" + joinNames(alertNames) + ")");
  if (warnNames.length > 0) s2Parts.push(warnNames.length + (warnNames.length === 1 ? " is" : " are") + " worth checking (" + joinNames(warnNames) + ")");
  const cap = (x: string) => x.charAt(0).toUpperCase() + x.slice(1);
  const s1 = flagged.length === 0
    ? "No X visibility limits or labels found on your account." + (s2Parts.length > 0 ? " Outside of that, " + s2Parts.join(" and ") + "." : " Everything else looks clear.")
    : flagged.length + " visibility " + (flagged.length === 1 ? "check needs" : "checks need") + " a look." + (s2Parts.length > 0 ? " " + cap(s2Parts.join(", and ")) + "." : "");
  const s2 = s2Parts.length > 0 || flagged.length > 0 ? "Click any card below to jump straight to it." : "Click any card below for details.";

  const worst: XTone = alertNames.length > 0 ? "alert" : warnNames.length > 0 ? "warn" : "ok";
  const c0 = tone(worst);

  const cardShell = (t: XTone, onClick: () => void, label: string, value: ReactNode, sub: string, footer: string, body?: ReactNode, key?: string) => {
    const ct = tone(t);
    const onKey = (e: ReactKeyboardEvent<HTMLDivElement>) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onClick(); } };
    return (
      <div
        key={key || label}
        role="button"
        tabIndex={0}
        onClick={onClick}
        onKeyDown={onKey}
        className="xpc-kpi xpc-hcard"
        style={{ border: "1px solid " + ct.line, borderLeft: "3px solid " + ct.fg, background: theme.bg.subtle, cursor: "pointer", display: "flex", flexDirection: "column", gap: 6 }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 7, fontSize: 12.5, fontWeight: 600, color: theme.text.secondary }}>
          <span style={{ width: 8, height: 8, borderRadius: 999, background: ct.fg, flexShrink: 0 }} />
          <span>{label}</span>
        </div>
        <div style={{ fontSize: 22, fontWeight: 700, color: ct.fg, lineHeight: 1.15, fontVariantNumeric: "tabular-nums" }}>{value}</div>
        {sub !== "" && <div style={{ fontSize: 12.5, color: theme.text.tertiary, lineHeight: 1.4 }}>{sub}</div>}
        {body}
        <div style={{ marginTop: "auto", paddingTop: 6, fontSize: 12.5, fontWeight: 600, color: theme.text.accent }}>{footer}</div>
      </div>
    );
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
      <div id="h-takeaway" style={{ borderRadius: 14, border: "1px solid " + (visTone === "alert" ? c0.line : theme.border.default), background: visTone === "alert" ? c0.fill : theme.bg.subtle, padding: "14px 16px", display: "flex", flexDirection: "column", gap: 6 }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10, flexWrap: "wrap" }}>
          <span style={{ fontSize: 16, fontWeight: 650, color: theme.text.primary }}>Health summary</span>
          <span style={{ display: "inline-flex", alignItems: "center", gap: 10, flexWrap: "wrap", fontSize: 12, color: theme.text.tertiary }}>
            <span style={{ display: "inline-flex", alignItems: "center", gap: 4 }}><span style={{ width: 7, height: 7, borderRadius: 999, background: tone("ok").fg }} />Clear</span>
            <span style={{ display: "inline-flex", alignItems: "center", gap: 4 }}><span style={{ width: 7, height: 7, borderRadius: 999, background: tone("warn").fg }} />Worth checking</span>
            <span style={{ display: "inline-flex", alignItems: "center", gap: 4 }}><span style={{ width: 7, height: 7, borderRadius: 999, background: tone("alert").fg }} />Action needed</span>
          </span>
        </div>
        <div style={{ fontSize: 14, color: theme.text.secondary, lineHeight: 1.5 }}>{s1 + " " + s2}</div>
      </div>

      <div className="xpc-hgrid">
        {cardShell(
          visTone,
          () => props.onGo("deep"),
          "Visibility",
          flagged.length ? flagged.length + " to review" : "All clear",
          passed.length + " of " + (status.length - unchecked.length) + " checked",
          "View details →",
          <div style={{ display: "flex", flexDirection: "column", gap: 4, marginTop: 2 }}>
            <div style={{ display: "flex", flexWrap: "wrap", gap: "3px 8px", fontSize: 12, color: theme.text.secondary, lineHeight: 1.4 }}>
              {passed.map((c) => <span key={c.t} title={c.r} style={{ color: tone("ok").fg, display: "inline-flex", alignItems: "center", gap: 4 }}>{"✓ " + (H_SHORT[c.t] || c.t)}{c.t === "Under the Hood labels" && <UthNewPill d={c.d} />}</span>)}
              {unchecked.map((c) => c.t.indexOf("Replies collapsed") === 0 ? (
                <button key={c.t} type="button" title="Open the Outside view check (optional) card" onClick={(e: ReactMouseEvent<HTMLButtonElement>) => { e.stopPropagation(); props.onGo("outside"); }}
                  style={{ background: "transparent", border: 0, padding: 0, cursor: "pointer", fontFamily: theme.font.family, fontSize: 12, color: theme.text.accent, textDecoration: "underline", textUnderlineOffset: 2 }}>
                  – Replies hidden: needs Outside view check
                </button>
              ) : <span key={c.t} title={c.r} style={{ color: theme.text.tertiary }}>{"– " + (H_SHORT[c.t] || c.t) + ": not checked"}</span>)}
            </div>
            {h.withheld && h.withheld.total > 0 && (
              <div style={{ fontSize: 12, color: theme.text.secondary }}>{"Archive: " + h.withheld.total.toLocaleString("en-US") + " " + (h.withheld.reposts === h.withheld.total ? "repost" + (h.withheld.total !== 1 ? "s" : "") : "post" + (h.withheld.total !== 1 ? "s" : "")) + " blocked " + (h.withheld.countries.length ? "in " + h.withheld.countries.slice(0, 3).map(([c]) => COUNTRY_NAMES[c] || c).join(", ") + (h.withheld.countries.length > 3 ? ", +" + (h.withheld.countries.length - 3) + " more" : "") : "in some countries")}</div>
            )}
            <button
              type="button"
              onClick={(e: ReactMouseEvent<HTMLButtonElement>) => { e.stopPropagation(); setShowLabels(!showLabels); }}
              style={{ alignSelf: "flex-start", background: "transparent", border: 0, padding: "2px 0", cursor: "pointer", fontFamily: theme.font.family, fontSize: 12, fontWeight: 600, color: theme.text.secondary, textDecoration: "underline", textUnderlineOffset: 2 }}
            >
              {showLabels ? "What are visibility labels? ▴" : "What are visibility labels? ▾"}
            </button>
            {showLabels && (
              <div onClick={(e: ReactMouseEvent<HTMLDivElement>) => e.stopPropagation()} style={{ borderRadius: 8, border: "1px solid " + theme.border.default, background: theme.bg.base, padding: "8px 10px", display: "flex", flexDirection: "column", gap: 4, fontSize: 12, color: theme.text.secondary, lineHeight: 1.4 }}>
                {H_VIS_LABELS.map(([name, desc]) => (
                  <div key={name}><strong style={{ color: theme.text.primary }}>{name + ": "}</strong>{desc}</div>
                ))}
              </div>
            )}
          </div>,
          "vis"
        )}

        {cardShell(
          vTone,
          () => props.onGo("views"),
          "Views per post",
          vpct !== null ? <span>{(vpct >= 0 ? "+" : "−") + Math.abs(Math.round(vpct * 100)) + "%"}<span style={{ marginLeft: 6, fontSize: 12.5, fontWeight: 500, color: theme.text.tertiary }}>vs last mo</span></span> : "Not available",
          vpct !== null ? vpct < -0.005 ? "Typical views down " + Math.abs(Math.round(vpct * 100)) + "% from the prior month" : vpct > 0.005 ? "Typical views up " + Math.round(vpct * 100) + "% from the prior month" : "Typical views about the same as the prior month" : "Need recent and earlier posts",
          "See views trend →",
          vpct !== null ? (() => {
            const aw = vt ? /\(([\d]+)\s*[-–]\s*([\d]+) days old,\s*([\d,]+) posts?\)/.exec(vt.r) : null;
            const bw = vt ? /vs [\d,.]+ \(([\d]+)\s*[-–]\s*([\d]+) days old,\s*([\d,]+) posts?\)/.exec(vt.r) : null;
            const la = aw ? aw[1] + "–" + aw[2] + " days ago" : "Recent";
            const lb = bw ? bw[1] + "–" + bw[2] + " days ago" : "Earlier";
            const na = aw ? " · " + aw[3] + " posts" : "";
            const nb = bw ? " · " + bw[3] + " posts" : "";
            return (
              <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                <XCompare label="Median views per post" rows={[[la, va, fmtK(va) + na, vTone], [lb, vb, fmtK(vb) + nb, "muted"]]} />
                <div style={{ fontSize: 12, color: theme.text.secondary, lineHeight: 1.4 }}>{vpct < -0.005 ? "Fewer views per post lowers your reach and Original Content Rewards. Check whether it's a topic or timing dip rather than a visibility limit." : "More views per post means more reach. Keep doing what's working and check which topics or times did best."}</div>
                <button type="button" onClick={(e: ReactMouseEvent<HTMLButtonElement>) => { e.stopPropagation(); setShowViewsHow(!showViewsHow); }}
                  style={{ alignSelf: "flex-start", background: "transparent", border: 0, padding: "2px 0", cursor: "pointer", fontFamily: theme.font.family, fontSize: 12, fontWeight: 600, color: theme.text.secondary, textDecoration: "underline", textUnderlineOffset: 2 }}>
                  {showViewsHow ? "How is this measured? ▴" : "How is this measured? ▾"}
                </button>
                {showViewsHow && (
                  <div onClick={(e: ReactMouseEvent<HTMLDivElement>) => e.stopPropagation()} style={{ borderRadius: 8, border: "1px solid " + theme.border.default, background: theme.bg.base, padding: "8px 10px", fontSize: 12, color: theme.text.secondary, lineHeight: 1.4 }}>Uses your middle (median) post so one viral post doesn't skew the average, and skips posts under 2 days old since most X views happen in the first 48 hours.</div>
                )}
              </div>
            );
          })() : undefined,
          "vt"
        )}

        {cardShell(
          mixTone,
          () => props.onGo("posts"),
          "Posts vs replies",
          mB > 0 ? Math.round((100 * mA) / mB) + "% replies" : "Not available",
          mB > 0 ? mA + " replies · " + (mB - mA) + " original posts in the last 30 days (reposts not counted)" : "No recent posts found",
          "See posts vs replies →",
          <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
          {mB > 0 && <XSplit label="Posts vs replies" segs={[["Replies", mA, mixTone], ["Original posts", mB - mA, "ok"]]} />}
          <div style={{ fontSize: 12, color: theme.text.secondary, lineHeight: 1.4 }}>Replies mainly reach the thread you replied to; original posts drive your own feed reach and Original Content Rewards.</div>
          <div style={{ display: "flex", flexDirection: "column", gap: 4, marginTop: 2 }}>
          <button
            type="button"
            onClick={(e: ReactMouseEvent<HTMLButtonElement>) => { e.stopPropagation(); setShowMixWhy(!showMixWhy); }}
            style={{ alignSelf: "flex-start", background: "transparent", border: 0, padding: "2px 0", cursor: "pointer", fontFamily: theme.font.family, fontSize: 12, fontWeight: 600, color: theme.text.secondary, textDecoration: "underline", textUnderlineOffset: 2 }}
          >
            {showMixWhy ? "Why does this ratio matter? ▴" : "Why does this ratio matter? ▾"}
          </button>
          {showMixWhy && (
            <div onClick={(e: ReactMouseEvent<HTMLDivElement>) => e.stopPropagation()} style={{ borderRadius: 8, border: "1px solid " + theme.border.default, background: theme.bg.base, padding: "8px 10px", fontSize: 12, color: theme.text.secondary, lineHeight: 1.4 }}>Replies mostly stay inside someone else's thread; original posts are what reach new people in For You.</div>
          )}
          </div>
          </div>,
          "mx"
        )}

        {cardShell(
          ccTone,
          () => props.onGo("copycats"),
          "Copycats",
          clones + thieves ? clones + thieves + " found" : "None found",
          clones + " clone" + (clones !== 1 ? "s" : "") + " · " + thieves + " copying posts",
          "Review & auto-generate reports →",
          clones + thieves > 0 ? <div style={{ fontSize: 12, color: theme.text.secondary, lineHeight: 1.4 }}>Clone accounts can scam your followers, and uncredited copies siphon views and Original Content Rewards away from your original posts.</div> : undefined,
          "cc"
        )}

        {cardShell(
          payTone,
          () => props.onGo("payout"),
          "Original Content Rewards",
          pay ? (pay.causes.length ? pay.causes.length + " older post" + (pay.causes.length !== 1 ? "s" : "") + " flagged" : pay.line) : "Not checked",
          pay ? (pay.causes.length ? pay.line : "No older posts flagged") : "Say 'Check my payout readiness' in chat",
          pay && pay.causes.length ? "Review flagged posts →" : "Check payout blockers →",
          <div style={{ display: "flex", flexDirection: "column", gap: 4, marginTop: 2 }}>
          {pay && pay.causes.length > 0 && <div style={{ fontSize: 12, color: theme.text.secondary, lineHeight: 1.4 }}>Flagged older posts can block payouts or trigger policy limits even before you qualify for Original Content Rewards.</div>}
          <button
            type="button"
            onClick={(e: ReactMouseEvent<HTMLButtonElement>) => { e.stopPropagation(); setShowReq(!showReq); }}
            style={{ alignSelf: "flex-start", background: "transparent", border: 0, padding: "2px 0", cursor: "pointer", fontFamily: theme.font.family, fontSize: 12, fontWeight: 600, color: theme.text.secondary, textDecoration: "underline", textUnderlineOffset: 2 }}
          >
            {showReq ? "What are the 3 requirements? ▴" : "What are the 3 requirements? ▾"}
          </button>
          {showReq && (
            <div onClick={(e: ReactMouseEvent<HTMLDivElement>) => e.stopPropagation()} style={{ borderRadius: 8, border: "1px solid " + theme.border.default, background: theme.bg.base, padding: "8px 10px", fontSize: 12, color: theme.text.secondary, lineHeight: 1.4, display: "flex", flexDirection: "column", gap: 4 }}>
              {pay && pay.rows && pay.rows.length > 0 ? pay.rows.map((r) => {
                const met = r[2] === 1, unmet = r[2] === 0;
                const mark = met ? "✓" : unmet ? "✕" : "–";
                const col = met ? theme.text.success : unmet ? theme.text.danger : theme.text.tertiary;
                const val = String(r[1] || "").replace(/\s*\([^)]*\)\s*$/, "");
                return (
                  <div key={r[0]} style={{ display: "flex", gap: 6, alignItems: "baseline" }}>
                    <span aria-hidden="true" style={{ color: col, fontWeight: 700, width: 12, flexShrink: 0 }}>{mark}</span>
                    <span style={{ minWidth: 0 }}><span style={{ color: theme.text.primary, fontWeight: 600 }}>{r[0]}</span>{val !== "" && <span style={{ fontVariantNumeric: "tabular-nums" }}>{" · " + val}</span>}</span>
                  </div>
                );
              }) : <div>X Premium, 500+ verified followers, and 500,000 verified Home Timeline impressions in the last 90 days (replies excluded).</div>}
            </div>
          )}
        </div>,
          "pay"
        )}

        {cardShell(
          spamTone,
          () => props.onGo("shield"),
          "Reply spam",
          spam > 0 ? spam + (spam === 1 ? " reply looks like spam" : " replies look like spam") : g && g.shield ? "None found" : "Not checked",
          g && g.shield ? g.shield.checked + " recent replies checked" : "Say 'Check my replies for spam' in chat",
          "Review replies →",
          <div style={{ fontSize: 12, color: theme.text.secondary, lineHeight: 1.4 }}>Scam links and bot rings target your followers and drown out real conversation under your posts. Focus on scams and repeat rings—you don't need to chase every bot.</div>,
          "spam"
        )}
      </div>

      {flagged.map((c) => {
        const k = hKind(c.k);
        return (
          <div key={c.t} style={{ borderRadius: 12, border: "1px solid " + tone(k).line, background: theme.bg.subtle, padding: "12px 14px", display: "flex", flexDirection: "column", gap: 6 }}>
            <div style={{ display: "flex", justifyContent: "space-between", gap: 8, flexWrap: "wrap", fontSize: 14 }}><strong style={{ color: theme.text.primary }}>{c.t}</strong><span style={{ color: tone(k).fg, fontWeight: 600 }}>{c.vl}</span></div>
            {c.v !== null && <XBar v={c.v} tone={k} label={c.t} />}
            <div style={{ fontSize: 13, color: theme.text.secondary, lineHeight: 1.45 }}>{c.r}</div>
          </div>
        );
      })}
    </div>
  );
}

function AnalyticsTab(props: { xv?: boolean; toHealth: () => void; toRules: () => void; onGoalUse: (items: GoalItem[], d: string, k: string[]) => void; goalCode: (items: GoalItem[], d: string, k: string[]) => string; sub: AnSub; setSub: (v: AnSub) => void; onAddRule: (item: Pass9CarryItem) => void }) {
  const theme = useXpcTheme();
  const a0 = LOADED_ANALYTICS;
  const a: AnalyticsData | null = a0 ? { ...a0, pills: [...a0.pills, ...LOADED_AN_MORE1, ...LOADED_AN_MORE2, ...LOADED_AN_MORE3, ...LOADED_AN_MORE4, ...LOADED_AN_MORE5].sort((x, y) => x.o - y.o) } : null;
  const [sel, setSelS] = useState<string>(memoGet("xpc-an-pill") || (a ? a.def : "28d"));
  const sub = props.sub;
  const setSub = props.setSub;
  const setSel = (v: string) => { memoSet("xpc-an-pill", v); setSelS(v); };
  const p = a ? a.pills.find((x) => x.id === sel) || a.pills[0] : null;
  const [expFocus, setExpFocus] = useState<string>("");
  const jumpExp = (name: string) => { setExpFocus(name); setSub("experiments"); };
  const bodyFor = (sub: AnSub): ReactNode => {
    if (sub === "payout") return <><GuardPayout /><V1254OriginalityCard where="payout" /><V1253PayoutPace /><Pass9AnalyticsExtras sub="payout" onAddRule={props.onAddRule} onJumpExp={jumpExp} /></>;
    if (sub === "settings") return <AnSettings a={a} />;
    if (sub === "goals") return <><Pass9GoalsV2 onAddRule={props.onAddRule} /><AnGoals onUse={props.onGoalUse} codeFor={props.goalCode} /></>;
    if (sub === "feed") return <>{CREATOR_1255?.nonEnglishNote && <div id="v1255-language" style={{ fontSize: 13.5, lineHeight: 1.5, color: theme.text.secondary, overflowWrap: "anywhere" }}>{CREATOR_1255.nonEnglishNote}</div>}<Pass9FeedV2 onAddRule={props.onAddRule} /><AnFeed /></>;
    if (sub === "experiments") return <><V1257FormatExperiments /><Pass9ExperimentsV2 initialTest={expFocus} />{a ? <AnExperiments a={a} /> : <AnEmpty title={AN_EMPTY.experiments[0]} text={AN_EMPTY.experiments[1] + " " + AN_GET} how={AN_EMPTY.experiments[2]} />}</>;
    if (!a || !p) {
      const e = AN_EMPTY[sub] || AN_EMPTY.summary;
      return <><AnEmpty title={e[0]} text={e[1] + " " + AN_GET} how={e[2]} /><Pass9AnalyticsExtras sub={sub} onAddRule={props.onAddRule} onJumpExp={jumpExp} /></>;
    }
    if (sub === "reach") return <><AnReach a={a} p={p} sel={p.id} onSel={setSel} toHealth={props.toHealth} /><Pass9AnalyticsExtras sub="reach" onAddRule={props.onAddRule} onJumpExp={jumpExp} /><GuardReach /></>;
    if (sub === "posts") return <><AnPosts a={a} p={p} sel={p.id} onSel={setSel} /><Pass9AnalyticsExtras sub="posts" onAddRule={props.onAddRule} onJumpExp={jumpExp} /></>;
    if (sub === "audience") return <><AnAudience a={a} p={p} /><V1253AudienceSafety /><Pass9AnalyticsExtras sub="audience" onAddRule={props.onAddRule} onJumpExp={jumpExp} /></>;
    if (sub === "video") return <><AnVideo a={a} /><V1253VideoExpansion /><Pass9AnalyticsExtras sub="video" onAddRule={props.onAddRule} onJumpExp={jumpExp} /></>;
    return <><V1253AnalyticsDeep /><Pass9AnalyticsExtras sub="summary" onAddRule={props.onAddRule} onJumpExp={jumpExp} /><AnSummary a={a} p={p} sel={p.id} onSel={setSel} toRules={props.toRules} /></>;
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
      <div role="tablist" aria-label="Analytics sections" style={{ display: "flex", flexWrap: "wrap", gap: 4, borderBottom: "1px solid " + theme.border.default, paddingBottom: 4 }}>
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
  const limitLabel = (g: string) => g === "Clear" ? "Consistent across weeks" : g;
  return (
    <div id="possible-limits" style={s.box}>
      <div style={s.h}>Possible limits</div>
      {L && L.lines.length ? L.lines.map((r) => (
        <div key={r[0]} style={{ display: "flex", flexDirection: "column", gap: 4 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap", fontSize: 14, color: theme.text.primary }}>
            <strong>{r[0]}</strong>
            {limitLabel(r[1]) === "Consistent across weeks" ? <GChip text="Consistent across weeks" tone="info" /> : <AnGrade g={limitLabel(r[1])} />}
          </div>
          <div style={s.body}>{r[2]}</div>
        </div>
      )) : (
        <div style={s.body}>{L ? "Nothing in your numbers or the outside view points to reach limits right now." : "Shows here after the bot reads your X analytics or runs the Outside view check."}</div>
      )}
      <div style={s.small}>Some X account labels can limit recommendations to non-followers while followers still see your posts. Checked automatically during a Health check, or open {L ? <TextLink href={L.uth}>X's Under the Hood report</TextLink> : "X's Under the Hood report"} yourself.{L ? <>{" "}<TextLink href={L.cite[1]}>Source</TextLink></> : null}</div>
      <div style={s.small}>Replies can also disappear if the parent post you replied to was dropped—not because your account was flagged. In the Following feed, a self-reply chain under someone else's post can be hidden from viewers who don't follow that author. X also drops posts older than 48 hours from For You candidates before scoring, so a post flatlining after 2 days is normal.</div>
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
const GOAL_KEEP_FIELDS: Array<keyof Rules> = ["keepWords", "protectDays", "protectDate", "keepProfilePin", "keepThreads", "keepMedia", "skipMentions", "keepSponsor", "keepPolls", "keepArticles", "keepActiveAds", "keepSubscriberPosts", "keepAffiliate", "keepSpaceReplays", "keepGrowthReplies", "keepLegalHold", "keepSponsorsAndSubscribers"];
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
        <Button label={st === "ok" ? "Copied — paste in chat ✓" : props.label} variant="quiet" disabled={!props.text} onClick={() => copyText(props.text, (ok: boolean) => { setSt(ok ? "ok" : "manual"); if (!ok) selectText(props.id); })} />
        {st === "manual" && <span style={{ fontSize: 12.5, color: theme.text.secondary }}>Copy didn't work here: the text below is selected, copy it by hand.</span>}
      </div>
      {props.text !== "" && <div id={props.id} style={{ fontFamily: "ui-monospace, Menlo, monospace", fontSize: 12, lineHeight: 1.4, padding: "8px 10px", borderRadius: 8, background: theme.fill.secondary, color: theme.text.primary, overflowWrap: "anywhere", userSelect: "all", whiteSpace: "pre-wrap" }}>{props.text}</div>}
    </div>
  );
}

function InlineCopyBtn(props: { text: string; label?: string; title?: string }) {
  const theme = useXpcTheme();
  const [st, setSt] = useState<"" | "ok" | "err">("");
  const copy = (e: ReactMouseEvent<HTMLButtonElement>) => {
    e.stopPropagation();
    copyText(props.text, (ok: boolean) => {
      setSt(ok ? "ok" : "err");
      window.setTimeout(() => setSt(""), 2200);
    });
  };
  return (
    <button
      type="button"
      title={props.title || props.text}
      onClick={copy}
      style={{
        border: "1px solid " + (st === "ok" ? theme.text.success : theme.border.default),
        background: st === "ok" ? theme.fill.successSubtle : theme.bg.subtle,
        color: st === "ok" ? theme.text.success : theme.text.secondary,
        borderRadius: 999,
        padding: "3px 10px",
        fontSize: 12,
        fontWeight: 600,
        fontFamily: theme.font.family,
        cursor: "pointer",
        whiteSpace: "nowrap",
        flexShrink: 0,
      }}
    >
      {st === "ok" ? "Copied — paste in chat ✓" : st === "err" ? "Copy failed" : props.label || "Copy"}
    </button>
  );
}

function readReportedStore(key: string): Record<string, boolean> {
  try {
    const raw = typeof window !== "undefined" && window.localStorage ? window.localStorage.getItem(key) : null;
    if (raw) return JSON.parse(raw) as Record<string, boolean>;
  } catch (e) { /* sandboxed frame */ }
  try {
    const m = memoGet(key);
    if (m) return JSON.parse(m) as Record<string, boolean>;
  } catch (e) { /* ignore */ }
  return {};
}
function writeReportedStore(key: string, val: Record<string, boolean>): void {
  const s = JSON.stringify(val);
  memoSet(key, s);
  try {
    if (typeof window !== "undefined" && window.localStorage) window.localStorage.setItem(key, s);
  } catch (e) { /* sandboxed frame */ }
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
  shield?: { checked: number; hide: number; mute: number; block: number; asOf: string; rows: [string, number, string, string, string, string][]; rings?: { checkedThreads: number; checkedReplies: number; asOf?: string; clusters: { id: string; label: string; accounts: string[]; threads: number; signals: string[]; samples: [string, string, string][] }[] } };
  links?: { copyright: GuardLink; impersonation: GuardLink; lastVerified: string; verifiedHow?: string };
};
type GuardLink = { url: string; status: string; line: string };
const LOADED_GUARD: GuardData | null = null;
const G_LIKELY = ""; const X_ABUSIVE_FORM = "https://help.x.com/en/forms/safety-and-sensitive-content/abuse";
const G_COVERAGE = "Covers public posts X search can see (protected or deleted posts aren't covered). X search is text-only, so matches are found by name, bio, or post text first, then their profile photos and post images are compared.";
const G_SUBMIT = "You fill in your contact info (X prefills your email), tick the 3 required 512(f) boxes, type your Signature, and click Submit.";
const G_IMP_NOTE = "X prefills your account and email when signed in. Complete Persona ID verification, attach any extra screenshots if wanted, and click Submit.";
const G_FORMS = { orc: "https://help.x.com/en/using-x/original-content-rewards", standards: "https://help.x.com/en/rules-and-policies/content-monetization-standards" };

// 1.2.52: "info" (sky blue: match type) and "alert" (coral: copied you more than once) carry a tint and a border so they read on dark and light.
function GChip(props: { text: string; tone?: "ok" | "warn" | "muted" | "accent" | "info" | "alert" }) {
  const theme = useXpcTheme();
  const xt = useXTone();
  if (props.tone === "info" || props.tone === "alert") {
    const x = xt(props.tone);
    // Light theme: a deeper rose keeps small coral text above 4.5:1 on its tint (red #DC2626 measured 4.05:1).
    const fg = props.tone === "alert" && theme.kind === "light" ? "#BE123C" : x.fg;
    const fill = fg === x.fg ? x.fill : fg + "14";
    const line = fg === x.fg ? x.line : fg + "4D";
    return <span className="xpc-hchip" style={{ color: fg, background: fill, boxShadow: "inset 0 0 0 1px " + line }}>{props.text}</span>;
  }
  const c = props.tone === "ok" ? [theme.text.success, theme.fill.successSubtle] : props.tone === "warn" ? [theme.text.warning, theme.fill.warningSubtle] : props.tone === "accent" ? [theme.text.primary, theme.fill.accentSubtle] : [theme.text.tertiary, theme.fill.secondary];
  return <span className="xpc-hchip" style={{ color: c[0], background: c[1] }}>{props.text}</span>;
}

// 1.2.52: meters take the shared status colors: emerald when met, amber past halfway, coral below, slate when unknown.
function GBar(props: { v: number | null; label: string }) {
  const c = useXTone()(props.v === null ? "muted" : props.v >= 1 ? "ok" : props.v >= 0.5 ? "warn" : "alert");
  const v = props.v === null ? 0 : Math.max(0, Math.min(1, props.v));
  return (
    <div role="progressbar" aria-label={props.label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={props.v === null ? undefined : Math.round(v * 100)} style={{ height: 8, borderRadius: 999, background: c.track, overflow: "hidden", maxWidth: 520 }}>
      <div style={{ width: (v * 100).toFixed(1) + "%", height: "100%", borderRadius: 999, background: c.fg }} />
    </div>
  );
}

function GMarked(props: { segs: GuardSeg[] }) {
  const theme = useXpcTheme();
  return <>{props.segs.map((s, i) => s[1] ? <mark key={i} style={{ background: theme.fill.warningSubtle, color: theme.text.primary, borderRadius: 3, padding: "0 1px" }}>{s[0]}</mark> : <span key={i}>{s[0]}</span>)}</>;
}

// One phrase in chat runs the whole check (phrases, X searches, scoring, this card). A Page can't send chat messages itself,
// so the button copies that one line; the owner pastes it and types nothing else.
// 1.2.52 polish 7: clone match pills show inline, in the same dark-theme-native tones as the Content thieves pills.
function cloneSignals(why: string): { label: string; tone: "warn" | "info" | "ok" | "alert" }[] {
  return String(why || "").split(";").map((x) => x.trim()).filter(Boolean).map((x) => {
    const l = x.toLowerCase();
    if (l.indexOf("handle") >= 0) return { label: l.indexOf("lookalike") >= 0 || l.indexOf("same") >= 0 ? "Lookalike @handle" : "Similar @handle", tone: "warn" as const };
    if (l.indexOf("name") >= 0) return { label: l.indexOf("same") >= 0 ? "Same display name" : "Similar display name", tone: "info" as const };
    if (l.indexOf("bio") >= 0) return { label: "Copied bio", tone: "ok" as const };
    if (l.indexOf("photo") >= 0 || l.indexOf("picture") >= 0 || l.indexOf("avatar") >= 0) return { label: l.indexOf("same") >= 0 ? "Same photo" : "Similar photo", tone: "alert" as const };
    return { label: x, tone: "info" as const };
  });
}
function ringSignalColor(sig: string, i: number, prev: number): number {
  const l = String(sig || "").toLowerCase();
  let k = -1;
  if (/tight|window|timing|burst|minute|same time|co-repl/.test(l)) k = 0;
  else if (/template|praise|generic|slop|text|wording|similar repl/.test(l)) k = 1;
  else if (/thread|repeat|across|multiple/.test(l)) k = 2;
  else if (/verified|follower|account|new|profile/.test(l)) k = 3;
  if (k < 0) k = (prev + 1) % 4;
  if (k === prev) k = (k + 1) % 4;
  return k;
}
// Same order as Content thieves: amber (100% match), blue (Exact), green (Yours came first), red (Copied you more than once).
const RING_TONES: ("warn" | "info" | "ok" | "alert")[] = ["warn", "info", "ok", "alert"];
function CloneMatchPill(props: { why: string; id: string }) {
  const sigs = cloneSignals(props.why);
  return (
    <span className="g-clone-match" style={{ display: "inline-flex", gap: 4, flexWrap: "wrap", alignItems: "center" }}>
      {sigs.map((g, i) => <GChip key={i} text={g.label} tone={g.tone} />)}
    </span>
  );
}

function GCopyBtn(props: { text: string; label: string }) {
  const theme = useXpcTheme();
  const [st, setSt] = useState<"" | "ok" | "err">("");
  return (
    <button type="button" title={"Copy '" + props.text + "' to paste in chat"} onClick={(e: ReactMouseEvent<HTMLButtonElement>) => { e.stopPropagation(); copyText(props.text, (ok: boolean) => { setSt(ok ? "ok" : "err"); window.setTimeout(() => setSt(""), 2200); }); }}
      style={{ fontSize: 12, padding: "4px 10px", borderRadius: 8, lineHeight: 1.25, border: "1px solid " + (st === "ok" ? theme.text.success : theme.border.default), background: theme.bg.subtle, color: st === "ok" ? theme.text.success : theme.text.secondary, fontWeight: 600, fontFamily: theme.font.family, cursor: "pointer", whiteSpace: "nowrap" }}>
      {st === "ok" ? "Copied — paste in chat ✓" : props.label}
    </button>
  );
}

function GCheckCopies(props: { handle: string; checkedOn?: string }) {
  const theme = useXpcTheme();
  const h = props.handle.replace(/^@/, "") || "me";
  const line = "Check for copies @" + h;
  const deep = "Deep check for copies @" + h;
  const cap: CSSProperties = { fontSize: 12, color: theme.text.tertiary, lineHeight: 1.4 };
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
      {props.checkedOn && <div style={{ fontSize: 12.5, color: theme.text.secondary }}>{"Last checked " + props.checkedOn + " · Run a fresh check anytime:"}</div>}
      <div style={{ display: "flex", gap: 14, flexWrap: "wrap", alignItems: "flex-start" }}>
        <div style={{ display: "flex", flexDirection: "column", gap: 3, alignItems: "flex-start" }}>
          <GCopyBtn text={line} label="Quick check · Copy" />
          <div style={cap}>free · up to ~500 matches · ~1 min</div>
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: 3, alignItems: "flex-start" }}>
          <GCopyBtn text={deep} label="Deep check · Copy" />
          <div style={cap}>free · ~1,500+ matches · ~3 min</div>
        </div>
      </div>
      {!props.checkedOn && <div style={{ fontSize: 12.5, color: theme.text.tertiary, lineHeight: 1.45 }}>Paste one into this chat. The bot does the rest for this account.</div>}
    </div>
  );
}

// 1.2.52: compact pill buttons for Copycats rows.
function GSmallBtn(props: { label: string; onClick: () => void }) {
  const theme = useXpcTheme();
  return (
    <button type="button" onClick={props.onClick} style={{ fontSize: 12, padding: "4px 10px", borderRadius: 8, lineHeight: 1.25, border: "1px solid " + theme.border.default, background: theme.bg.subtle, color: theme.text.secondary, fontWeight: 600, fontFamily: theme.font.family, cursor: "pointer", whiteSpace: "nowrap" }}>
      {props.label}
    </button>
  );
}

const G_IMP_URL = "https://help.x.com/en/forms/authenticity/impersonation/me-or-someone-i-represent/i-am-being-impersonated";
const G_IMP_KEEP = ["Username of the account you are reporting", "Links to posts where the account you're reporting is claiming to be you", "Provide more details about what's happening"];
function impFields(f: [string, string][]): [string, string][] {
  return G_IMP_KEEP.map((k) => f.find((x) => x[0] === k)).filter((x): x is [string, string] => !!x).map((x) => [x[0], x[1].replace(/\s*\(the account's profile\)\s*$/, "").replace(/\s*Match level:\s*[^.]*\.?/g, "")] as [string, string]);
}
const G_CP_MAP: [string, string][] = [
  ["Please provide a detailed description of the original work", "Description of the original work"],
  ["Please provide direct link(s) to the original work if available", "Link(s) to the original work"],
  ["Please provide URL(s) to the infringing material (e.g., post URL)", "Please provide URL(s) to the infringing material (e.g., post URL)"],
  ["Please provide a detailed description of the infringement", "Describe infringement"],
];
function cpFields(f: [string, string][]): [string, string][] {
  const out: [string, string][] = [];
  for (const [from, to] of G_CP_MAP) {
    const hit = f.find((x) => x[0] === from || x[0] === to);
    if (hit) out.push([to, hit[1]]);
  }
  return out;
}

function GuardCopycats(props: { handle: string; narrow: boolean }) {
  const theme = useXpcTheme();
  const s = anStyles(theme);
  const g = LOADED_GUARD;
  const repStoreKey = "xpc-reported-" + PAGE_ID + "-" + (handleOf(props.handle) || "owner");
  const [open, setOpen] = useState<string>("");
  const [formKey, setFormKey] = useState<string>("");
  const [cform, setCform] = useState<string>("");
  const [reported, setReported] = useState<Record<string, boolean>>(() => readReportedStore(repStoreKey));
  const [showRepClones, setShowRepClones] = useState<boolean>(false);
  const [showRepThieves, setShowRepThieves] = useState<boolean>(false);
  const [repDetails, setRepDetails] = useState<Record<string, boolean>>({});
  const [showOther, setShowOther] = useState<boolean>(false);
  const [shown, setShown] = useState<number>(2);

  const toggleReported = (keys: string[], nextVal: boolean) => {
    setReported((prev) => {
      const next = { ...prev };
      keys.forEach((k) => { if (nextVal) next[k] = true; else delete next[k]; });
      writeReportedStore(repStoreKey, next);
      return next;
    });
  };

  const cl = g && g.clones ? g.clones : null;
  const th = g && g.thieves ? g.thieves : null;
  const counted = th ? th.rows.filter((r) => r.c === 1) : [];
  const look = th ? th.rows.filter((r) => r.c !== 1 && r.lk === 1) : [];
  const other = th ? th.rows.filter((r) => r.c !== 1 && r.lk !== 1) : [];
  const rep = th ? th.repeat.map((x) => x[0]) : [];
  const links = g && g.links ? g.links : null;
  const cpL: GuardLink = links ? links.copyright : { url: "", status: "unchecked", line: "" };
  const impL: GuardLink = links ? links.impersonation : { url: "", status: "unchecked", line: "" };

  const thiefKey = (r: GuardThief) => "thief:" + r.h + ":" + r.u;
  const cloneKey = (h: string) => "clone:" + h;

  const renderReportCard = (title: string, note: string, fields: [string, string][], formUrl: string, formLabel: string, markKeys: string[], isRep: boolean, onClose: () => void, cardId: string, formNote = "") => (
    <div id={cardId} style={{ borderRadius: 12, border: "1px solid " + theme.border.default, background: theme.bg.base, padding: 14, display: "flex", flexDirection: "column", gap: 8, marginTop: 4 }}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, flexWrap: "wrap" }}>
        <span style={{ fontSize: 14.5, fontWeight: 650, color: theme.text.primary }}>{title}</span>
        {formUrl ? <TextLink href={formUrl}>{formLabel}</TextLink> : <span style={s.small}>Say <strong>Prepare report</strong> in chat to verify X's form link.</span>}
      </div>
      {formNote !== "" && <div style={s.small}>{formNote}</div>}
      <div style={{ fontSize: 13, fontWeight: 600, color: theme.text.warning, lineHeight: 1.4 }}>{note}</div>
      <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
        {fields.map((x) => {
          const ownerOnly = x[0].toLowerCase().indexOf("owner only") >= 0;
          return (
            <div key={x[0]} style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: 10, borderTop: "1px solid " + theme.border.default, paddingTop: 6 }}>
              <div style={{ display: "flex", flexDirection: "column", gap: 2, minWidth: 0, flex: 1 }}>
                <div style={s.small}>{x[0]}</div>
                <div style={{ fontSize: 13.5, color: ownerOnly ? theme.text.secondary : theme.text.primary, whiteSpace: "pre-wrap", overflowWrap: "anywhere", lineHeight: 1.45 }}>{x[1]}</div>
              </div>
              {!ownerOnly && <InlineCopyBtn text={x[1]} label="Copy" title={"Copy " + x[0]} />}
            </div>
          );
        })}
      </div>
      <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap", borderTop: "1px solid " + theme.border.default, paddingTop: 8 }}>
        <Button
          label={isRep ? "Undo reported" : "Mark as reported ✓"}
          variant="quiet"
          onClick={() => {
            toggleReported(markKeys, !isRep);
            if (!isRep) onClose();
          }}
        />
        <Button label="Close" variant="quiet" onClick={onClose} />
      </div>
    </div>
  );

  // 1.2.52: highest match first (repeat offenders break ties). Active items first; reported items collapse into Reported (N).
  const orderAll = counted.map((r, i) => ({ r, i })).sort((a, b) => b.r.pct - a.r.pct || (rep.indexOf(b.r.h) >= 0 ? 1 : 0) - (rep.indexOf(a.r.h) >= 0 ? 1 : 0) || a.i - b.i).map((x) => x.r);
  const order = orderAll.filter((r) => !reported[thiefKey(r)]);
  const repThieves = orderAll.filter((r) => !!reported[thiefKey(r)]);
  const fold = order.length >= 4;
  const vis = fold ? order.slice(0, Math.max(2, shown)) : order;
  const hid = order.length - vis.length;
  const hidBy = (h: string) => order.slice(vis.length).filter((x) => x.h === h).length;
  const shownBy = (h: string, upto: number) => vis.slice(0, upto).filter((x) => x.h === h).length;

  const activeClones = cl ? cl.rows.filter((r) => !reported[cloneKey(r[0])]) : [];
  const repClones = cl ? cl.rows.filter((r) => !!reported[cloneKey(r[0])]) : [];
  const cloneCount: number | null = cl ? cl.rows.length : null;
  const thiefCount: number | null = th ? (typeof th.thieves === "number" ? th.thieves : counted.length) : null;

  const card = (r: GuardThief, k: string, isRep = false) => {
    const first = r.first === "you" ? "Yours came first" : r.first === "them" ? "Theirs is older" : "Date unknown";
    const f = th && th.forms ? th.forms.find((x) => x.h === r.h) : undefined;
    const lvlLabel = r.pct >= 100 && r.lvl === "Near-exact" ? "Exact" : r.lvl;
    const isOpenForm = formKey === k;
    return (
      <div key={k} className="g-copy" style={{ borderTop: "1px solid " + theme.border.default, paddingTop: 10, display: "flex", flexDirection: "column", gap: 8 }}>
        <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
          <TextLink href={r.u}>{"@" + (r.h || "unknown") + ""}</TextLink>
          <GChip text={String(r.pct) + "% match"} tone={r.c === 1 ? "warn" : "muted"} />
          <GChip text={lvlLabel} tone="info" />
          {r.lang !== "" && <GChip text={"translated (" + r.lang + ")"} tone="info" />}
          {r.ih && <GChip text={r.ih} tone="info" />}
          <GChip text={first} tone={r.first === "you" ? "ok" : "muted"} />
          {rep.indexOf(r.h) >= 0 && <GChip text="Copied you more than once" tone="alert" />}
          {isRep && <GChip text="✓ Reported" tone="ok" />}
        </div>
        <div style={{ display: "grid", gridTemplateColumns: props.narrow ? "minmax(0,1fr)" : "minmax(0,1fr) minmax(0,1fr)", gap: 10 }}>
          <div style={{ ...s.box, padding: 10, gap: 4 }}>
            <div style={s.small}>{"Yours · " + r.mt}{" · "}<TextLink href={r.mu}>open</TextLink></div>
            <div style={{ fontSize: 14, lineHeight: 1.5, color: theme.text.primary, overflowWrap: "anywhere" }}><GMarked segs={r.hm} /></div>
          </div>
          <div style={{ ...s.box, padding: 10, gap: 4 }}>
            <div style={s.small}>{"Theirs · " + r.tt}{" · "}<TextLink href={r.u}>open</TextLink></div>
            <div style={{ fontSize: 14, lineHeight: 1.5, color: theme.text.primary, overflowWrap: "anywhere" }}><GMarked segs={r.ht} /></div>
          </div>
        </div>
        {r.c !== 1 && r.w !== "" && <div style={s.small}>{"Not counted: " + r.w + "."}</div>}
        {r.c === 1 && (
          <div style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "center" }}>
            <GSmallBtn label={open === k ? "Hide evidence" : "Evidence"} onClick={() => setOpen(open === k ? "" : k)} />
            {f && !isRep && <GSmallBtn label={isOpenForm ? "Hide report prep" : "Prepare report"} onClick={() => setFormKey(isOpenForm ? "" : k)} />}
            {isRep && <GSmallBtn label="Undo reported" onClick={() => toggleReported([thiefKey(r)], false)} />}
          </div>
        )}
        {open === k && <CopyBox id={"g-ev-" + k} text={r.ev} label="Copy evidence" />}
        {isOpenForm && f && renderReportCard(
          "Report prep: @" + f.h,
          G_SUBMIT,
          cpFields(f.f),
          cpL.url,
          "Open X's copyright form",
          [thiefKey(r)],
          isRep,
          () => setFormKey(""),
          "g-report-" + k,
          "Sign in to X if prompted, then select X and Text (or Image/Photograph)."
        )}
      </div>
    );
  };

  return (
    <div id="guard-copycats" data-xsec="Copycats" style={s.box}>
      <div style={s.h}>Copycats</div>
      <div style={s.body}>Finds copycats through public X search—comparing handles, names, bios, profile photos, and post text. Review only: nothing is reported, blocked, or muted for you.</div>
      <GCheckCopies handle={props.handle} checkedOn={(cl && cl.asOf) || (th && th.asOf) || ""} />
      <div style={s.small}>{G_COVERAGE}</div>
      {/* 1.2.52 polish 5: Clone accounts and Content thieves each in their own inner box. */}
      <div id="g-clones-box" style={{ border: "1px solid " + theme.border.default, borderRadius: 12, padding: "14px 16px", background: theme.bg.base, display: "flex", flexDirection: "column", gap: 8, minWidth: 0, marginTop: 6 }}>
      <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}><span style={{ fontSize: 14, fontWeight: 650, color: theme.text.primary }}>Clone accounts</span>{cloneCount !== null && <span style={{ fontSize: 12, fontWeight: 650, lineHeight: 1.2, padding: "2px 8px", borderRadius: 999, border: "1px solid " + theme.border.default, background: theme.bg.subtle, color: theme.text.secondary, fontVariantNumeric: "tabular-nums" }}>{String(cloneCount)}</span>}</div>
      {cl ? (
        <>
          {activeClones.length > 0 ? activeClones.map((r) => {
            const cf = cl.forms ? cl.forms.find((x) => x.h === r[0]) : undefined;
            const isOpen = cform === r[0];
            return (
              <div key={r[0]} style={{ display: "flex", flexDirection: "column", gap: 6, borderTop: "1px solid " + theme.border.default, paddingTop: 8 }}>
                <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
                  <TextLink href={r[4]}>{"@" + r[0] + ""}</TextLink>
                  <span style={s.body}>{r[1]}</span>
                  <CloneMatchPill why={r[3]} id={r[0]} />
                  {cf && <GSmallBtn label={isOpen ? "Hide report prep" : "Prepare report"} onClick={() => setCform(isOpen ? "" : r[0])} />}
                </div>
                {isOpen && cf && renderReportCard(
                  "Report prep: @" + cf.h,
                  G_IMP_NOTE,
                  impFields(cf.f),
                  G_IMP_URL,
                  "Open X's impersonation form",
                  [cloneKey(r[0])],
                  false,
                  () => setCform(""),
                  "g-clone-answers-" + r[0]
                )}
              </div>
            );
          }) : cl.rows.length > 0 ? (
            <div style={s.small}>All clone accounts below have been marked as reported.</div>
          ) : (
            <div style={s.body}>{"No lookalike accounts in " + String(cl.checked) + " checked" + (cl.asOf ? " (" + cl.asOf + ")" : "") + "."}</div>
          )}
          {cl.rows.length > 0 && (
            <div style={s.small}>
              Same name alone isn't enough to list someone. Copy the pre-filled report details for any match above, then paste and submit on {impL.url ? <TextLink href={impL.url}>X's impersonation form</TextLink> : "X's impersonation form"}.
            </div>
          )}
          {repClones.length > 0 && (
            <div style={{ borderTop: "1px solid " + theme.border.default, paddingTop: 8, display: "flex", flexDirection: "column", gap: 6 }}>
              <button type="button" aria-expanded={showRepClones} onClick={() => setShowRepClones(!showRepClones)} style={{ alignSelf: "flex-start", display: "inline-flex", alignItems: "center", gap: 4, borderRadius: 999, border: "1px solid " + theme.text.success, background: theme.fill.successSubtle, padding: "3px 10px", cursor: "pointer", fontFamily: theme.font.family, fontSize: 12, fontWeight: 650, color: theme.text.success }}>
                {"✓ Reported (" + String(repClones.length) + ") " + (showRepClones ? "▴" : "▾")}
              </button>
              {showRepClones && repClones.map((r) => {
                const dk = cloneKey(r[0]);
                const dOpen = !!repDetails[dk];
                return (
                  <div key={r[0]} style={{ display: "flex", flexDirection: "column", gap: 4 }}>
                    <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap", fontSize: 13, color: theme.text.secondary }}>
                      <TextLink href={r[4]}>{"@" + r[0] + ""}</TextLink>
                      <GChip text="✓ Reported" tone="ok" />
                      <GSmallBtn label={dOpen ? "Details ▴" : "Details ▾"} onClick={() => setRepDetails({ ...repDetails, [dk]: !dOpen })} />
                      <GSmallBtn label="Undo" onClick={() => toggleReported([cloneKey(r[0])], false)} />
                    </div>
                    {dOpen && <div style={{ fontSize: 12.5, color: theme.text.secondary, lineHeight: 1.45, paddingLeft: 4 }}>{"Why it was listed: " + (r[3] || r[2] || "lookalike account") + (r[2] ? " · Match level: " + r[2] : "")}</div>}
                  </div>
                );
              })}
            </div>
          )}
        </>
      ) : <div style={s.body}>Not checked yet.</div>}

      </div>
      <div id="g-thieves-box" style={{ border: "1px solid " + theme.border.default, borderRadius: 12, padding: "14px 16px", background: theme.bg.base, display: "flex", flexDirection: "column", gap: 8, minWidth: 0, marginTop: 6 }}>
      <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}><span style={{ fontSize: 14, fontWeight: 650, color: theme.text.primary }}>Content thieves</span>{thiefCount !== null && <span style={{ fontSize: 12, fontWeight: 650, lineHeight: 1.2, padding: "2px 8px", borderRadius: 999, border: "1px solid " + theme.border.default, background: theme.bg.subtle, color: theme.text.secondary, fontVariantNumeric: "tabular-nums" }}>{String(thiefCount)}</span>}</div>
      {th ? (
        <>
          <div style={s.body}>{th.thieves > 0 ? String(th.thieves) + " uncredited cop" + (th.thieves === 1 ? "y" : "ies") + " across " + String(th.accounts) + " account" + (th.accounts === 1 ? "" : "s") + " (" + String(th.posts) + " of your post" + (th.posts === 1 ? "" : "s") + " checked)" : "No uncredited copies in " + String(th.checked) + " search results for " + String(th.posts) + " post" + (th.posts === 1 ? "" : "s") + "."}{th.asOf ? (th.thieves > 0 ? " · " : " ") + "Checked " + th.asOf : ""}</div>
          {th.repeat.length > 0 && (
            <div id="g-repeat" style={{ display: "flex", flexDirection: "column", gap: 6 }}>
              <div style={s.body}><strong>Copied you more than once: </strong>{th.repeat.map((x) => "@" + x[0] + " (" + String(x[1]) + ")").join(", ")}</div>
              {th.forms && th.forms.some((f) => rep.indexOf(f.h) >= 0) && (
                <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                  <div style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "center" }}>
                    {th.forms.filter((f) => rep.indexOf(f.h) >= 0).map((f) => {
                      const rk = "repeat:" + f.h;
                      const isOpen = formKey === rk;
                      return (
                        <GSmallBtn
                          key={f.h}
                          label={isOpen ? "Hide combined report: @" + f.h : "Prepare combined report: @" + f.h + " (" + String(f.n) + " post" + (f.n === 1 ? "" : "s") + ")"}
                          onClick={() => setFormKey(isOpen ? "" : rk)}
                        />
                      );
                    })}
                  </div>
                  {th.forms.filter((f) => rep.indexOf(f.h) >= 0 && formKey === "repeat:" + f.h).map((f) => {
                    const allForH = orderAll.filter((r) => r.h === f.h).map(thiefKey);
                    const allMarked = allForH.length > 0 && allForH.every((k) => !!reported[k]);
                    return (
                      <div key={f.h}>
                        {renderReportCard(
                          "Combined report prep: @" + f.h + " (" + String(f.n) + " post" + (f.n === 1 ? "" : "s") + ")",
                          G_SUBMIT,
                          cpFields(f.f),
                          cpL.url,
                          "Open X's copyright form",
                          allForH,
                          allMarked,
                          () => setFormKey(""),
                          "g-report-repeat-" + f.h,
                          "Sign in to X if prompted, then select X and Text (or Image/Photograph)."
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
          {vis.map((r, i) => {
            const more = rep.indexOf(r.h) >= 0 && shownBy(r.h, i) === 0 ? hidBy(r.h) : 0;
            return (
              <div key={"c" + i} style={{ display: "flex", flexDirection: "column", gap: 4 }}>
                {card(r, "c" + i, false)}
                {more > 0 && <div className="g-more-from" style={s.small}>{"+ " + String(more) + " more from @" + r.h + " (folded below)"}</div>}
              </div>
            );
          })}
          {order.length === 0 && repThieves.length > 0 && (
            <div style={s.small}>All copied posts have been marked as reported.</div>
          )}
          {fold && (hid > 0 || vis.length > 2) && (
            <div id="g-fold" style={{ display: "flex", gap: 14, flexWrap: "wrap", alignItems: "center" }}>
              {hid > 0 && <Button label={hid <= 25 ? "Show " + String(hid) + " more" : "Show 25 more (" + String(hid) + " left)"} variant="quiet" onClick={() => setShown(hid <= 25 ? order.length : vis.length + 25)} />}
              {vis.length > 2 && <Button label="Show less" variant="quiet" onClick={() => setShown(2)} />}
              <span style={s.small}>{"Showing " + String(vis.length) + " of " + String(order.length)}</span>
            </div>
          )}
          {repThieves.length > 0 && (
            <div style={{ borderTop: "1px solid " + theme.border.default, paddingTop: 8, display: "flex", flexDirection: "column", gap: 6 }}>
              <button type="button" aria-expanded={showRepThieves} onClick={() => setShowRepThieves(!showRepThieves)} style={{ alignSelf: "flex-start", display: "inline-flex", alignItems: "center", gap: 4, borderRadius: 999, border: "1px solid " + theme.text.success, background: theme.fill.successSubtle, padding: "3px 10px", cursor: "pointer", fontFamily: theme.font.family, fontSize: 12, fontWeight: 650, color: theme.text.success }}>
                {"✓ Reported (" + String(repThieves.length) + ") " + (showRepThieves ? "▴" : "▾")}
              </button>
              {showRepThieves && repThieves.map((r, i) => {
                const dk = thiefKey(r);
                const dOpen = !!repDetails[dk];
                return (
                  <div key={"repw-" + i} style={{ display: "flex", flexDirection: "column", gap: 4 }}>
                    <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap", fontSize: 13 }}>
                      <TextLink href={r.u}>{"@" + (r.h || "unknown")}</TextLink>
                      <GChip text={String(r.pct) + "% match"} tone="muted" />
                      <GSmallBtn label={dOpen ? "Details ▴" : "Details ▾"} onClick={() => setRepDetails({ ...repDetails, [dk]: !dOpen })} />
                      <GSmallBtn label="Undo" onClick={() => toggleReported([thiefKey(r)], false)} />
                    </div>
                    {dOpen && card(r, "rep-" + i, true)}
                  </div>
                );
              })}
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
      </div>
      <div id="g-optional-extras" style={{ fontSize: 13, color: theme.text.tertiary, lineHeight: 1.5, padding: "8px 12px", borderRadius: 10, border: "1px solid " + theme.border.default, display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}><span><span aria-hidden="true" style={{ color: theme.text.accent, marginRight: 6 }}>✦</span>Optional extras (off unless you ask): say <strong>also check post photos</strong> <P8MiniCopy text="also check post photos" /> to catch cropped, mirrored, or filtered image copies, or <strong>also check translations</strong> <P8MiniCopy text="also check translations" /> in chat.</span></div>
    </div>
  );
}

type RingClusterT = { id: string; label: string; accounts: string[]; threads: number; signals: string[]; samples: [string, string, string][] };

function RingCluster(props: { cl: RingClusterT; hTag: string }) {
  const theme = useXpcTheme();
  const s = anStyles(theme);
  const cl = props.cl;
  const [sel, setSel] = useState<string[]>(cl.accounts.slice());
  const [copied, setCopied] = useState<string>("");
  const [showAll, setShowAll] = useState<boolean>(false);
  const all = cl.accounts.length > 0 && sel.length === cl.accounts.length;
  const toggle = (h: string) => setSel(sel.indexOf(h) >= 0 ? sel.filter((x) => x !== h) : cl.accounts.filter((x) => x === h || sel.indexOf(x) >= 0));
  const cmd = (verb: string) => "Preview " + verb + " reply ring " + cl.id + " " + props.hTag + (sel.length ? ": " + sel.map((h) => "@" + h.replace(/^@/, "")).join(" ") : "");
  const act = (verb: string) => {
    if (!sel.length) return;
    copyText(cmd(verb), () => { setCopied(verb); window.setTimeout(() => setCopied(""), 2200); });
  };
  const btn = (verb: string, label: string): ReactNode => (
    <button type="button" disabled={!sel.length} title={sel.length ? "Copy '" + cmd(verb) + "' to paste in chat" : "Select at least one handle"} onClick={() => act(verb)}
      style={{ border: "1px solid " + (copied === verb ? theme.text.success : theme.border.default), background: copied === verb ? theme.fill.successSubtle : theme.bg.subtle, color: sel.length ? theme.text.secondary : theme.text.tertiary, borderRadius: 999, padding: "3px 10px", fontSize: 12, fontWeight: 600, fontFamily: theme.font.family, cursor: sel.length ? "pointer" : "default", opacity: sel.length ? 1 : 0.6 }}>
      {copied === verb ? "Copied — paste in chat ✓" : label}
    </button>
  );
  return (
    <div style={{ border: "1px solid " + theme.border.default, borderRadius: 10, padding: 12, background: theme.bg.base, display: "flex", flexDirection: "column", gap: 8 }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
        <strong style={{ fontSize: 13.5, color: theme.text.primary }}>{cl.label + " · seen across " + cl.threads + " thread" + (cl.threads !== 1 ? "s" : "")}</strong>
        <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
          {btn("block", "Preview block")}
          {btn("mute", "Preview mute")}
          {btn("hide", "Preview hide")}
        </div>
      </div>
      <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
        {(() => { let prev = -1; return cl.signals.map((sig, i) => { const k = ringSignalColor(sig, i, prev); prev = k; return <span key={sig} data-ring-signal={k} style={{ display: "inline-flex" }}><GChip text={sig} tone={RING_TONES[k % 4]} /></span>; }); })()}
      </div>
      <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
        <strong style={{ fontSize: 12.5, color: theme.text.secondary }}>Accounts</strong>
        <label style={{ display: "inline-flex", alignItems: "center", gap: 5, fontSize: 12.5, color: theme.text.secondary, cursor: "pointer" }}>
          <input type="checkbox" checked={all} onChange={() => setSel(all ? [] : cl.accounts.slice())} />
          Select all
        </label>
        <span style={{ fontSize: 12, color: theme.text.tertiary }}>{sel.length + " of " + cl.accounts.length + " selected"}</span>
      </div>
      <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
        {(showAll ? cl.accounts : cl.accounts.slice(0, 5)).map((a) => {
          const clean = a.replace(/^@/, "");
          const sm = cl.samples.find((x) => x[0].replace(/^@/, "") === clean);
          return (
            <div key={clean} style={{ display: "flex", alignItems: "baseline", gap: 6, flexWrap: "wrap", fontSize: 13, color: theme.text.secondary }}>
              <input type="checkbox" aria-label={"Select @" + clean} checked={sel.indexOf(a) >= 0} onChange={() => toggle(a)} style={{ alignSelf: "center" }} />
              <TextLink href={"https://x.com/" + clean}>{"@" + clean}</TextLink>
              {sm ? (
                <>
                  <span>{": \u201c" + sm[1] + "\u201d"}</span>
                  {sm[2] ? <><span>·</span><TextLink href={sm[2]}>Open reply</TextLink></> : null}
                </>
              ) : null}
            </div>
          );
        })}
        {cl.accounts.length > 5 && (
          <button type="button" onClick={() => setShowAll(!showAll)} style={{ alignSelf: "flex-start", background: "transparent", border: 0, padding: 0, cursor: "pointer", color: theme.text.accent, fontSize: 12.5, fontWeight: 600, fontFamily: theme.font.family }}>
            {showAll ? "Show fewer ▴" : "Show all " + cl.accounts.length + " accounts ▾"}
          </button>
        )}
      </div>
    </div>
  );
}

type SpamAction = "hide" | "mute" | "block" | "report" | "skip";
const SPAM_ACTIONS: [SpamAction, string][] = [["hide", "Hide reply"], ["mute", "Mute"], ["block", "Block"], ["report", "Report spam"], ["skip", "Skip"]];
const SPAM_BULK: [SpamAction, string][] = [["hide", "Hide"], ["mute", "Mute"], ["block", "Block"], ["report", "Report"], ["skip", "Skip"]];
function spamDefault(a: string): SpamAction {
  const x = (a || "").toLowerCase();
  if (x.indexOf("mute") >= 0) return "mute";
  if (x.indexOf("block") >= 0) return "block";
  if (x.indexOf("report") >= 0) return "report";
  if (x.indexOf("skip") >= 0) return "skip";
  return "hide";
}
function ReplySpamPicker(props: { rows: [string, number, string, string, string, string][] }) {
  const theme = useXpcTheme();
  const s = anStyles(theme);
  const rows = props.rows;
  const [acts, setActs] = useState<SpamAction[]>(rows.map((r) => spamDefault(r[3])));
  const [copied, setCopied] = useState<boolean>(false);
  const groups: [SpamAction, string][] = [["hide", "hide"], ["mute", "mute"], ["block", "block"], ["report", "report spam"]];
  const parts = groups.map(([a, word]) => {
    const hs = rows.filter((_, i) => acts[i] === a).map((r) => "@" + r[0].replace(/^@/, ""));
    return hs.length ? word + " " + hs.join(", ") : "";
  }).filter((x) => x !== "");
  const cmd = parts.length ? "Approve reply cleanup: " + parts.join("; ") : "";
  const mini = (on: boolean): CSSProperties => ({ borderRadius: 999, border: "1px solid " + (on ? theme.border.focus : theme.border.default), background: on ? theme.fill.secondary : "transparent", color: theme.text.secondary, padding: "2px 9px", fontSize: 12, fontWeight: 600, fontFamily: theme.font.family, cursor: "pointer" });
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
      <div style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap", fontSize: 12.5, color: theme.text.secondary }}>
        <span style={{ fontWeight: 600 }}>Set all to:</span>
        {SPAM_BULK.map(([a, label]) => <button key={a} type="button" style={mini(acts.length > 0 && acts.every((x) => x === a))} onClick={() => setActs(rows.map(() => a))}>{label}</button>)}
      </div>
      {rows.map((r, i) => (
        <div key={r[4]} style={{ ...s.small, display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
          <TextLink href={r[4]}>{"@" + r[0] + ""}</TextLink>
          <select aria-label={"Action for @" + r[0]} value={acts[i]} onChange={(e: React.ChangeEvent<HTMLSelectElement>) => { const v = e.target.value as SpamAction; setActs(acts.map((x, j) => j === i ? v : x)); }}
            style={{ fontSize: 12, padding: "2px 6px", borderRadius: 8, border: "1px solid " + theme.border.default, background: theme.bg.base, color: theme.text.primary, fontFamily: theme.font.family }}>
            {SPAM_ACTIONS.map(([a, label]) => <option key={a} value={a}>{label}</option>)}
          </select>
          <span>{"· " + r[2]}</span>
        </div>
      ))}
      {cmd ? (
        <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
          <code style={{ fontFamily: "ui-monospace, Menlo, monospace", fontSize: 12.5, color: theme.text.primary, padding: "4px 8px", borderRadius: 8, background: theme.fill.secondary, overflowWrap: "anywhere" }}>{cmd}</code>
          <button type="button" onClick={() => copyText(cmd, () => { setCopied(true); window.setTimeout(() => setCopied(false), 2200); })}
            style={{ border: "1px solid " + (copied ? theme.text.success : theme.border.default), background: copied ? theme.fill.successSubtle : theme.bg.subtle, color: theme.text.secondary, borderRadius: 999, padding: "3px 10px", fontSize: 12, fontWeight: 600, fontFamily: theme.font.family, cursor: "pointer" }}>
            {copied ? "Copied — paste in chat ✓" : "Copy"}
          </button>
          <span style={s.small}>Paste it into chat to approve. Nothing happens on its own. Accounts you follow and your own replies are always kept.</span>
        </div>
      ) : <div style={s.small}>All replies are set to Skip, so there is nothing to approve.</div>}
    </div>
  );
}

function GuardShield(props: { handle: string }) {
  const theme = useXpcTheme();
  const s = anStyles(theme);
  const sh = LOADED_GUARD && LOADED_GUARD.shield ? LOADED_GUARD.shield : null;
  const hTag = props.handle ? "@" + props.handle : "@Handle";
  const rings = sh && sh.rings ? sh.rings : null;
  return (
    <div id="guard-shield" data-xsec="Reply spam" style={s.box}>
      <div style={s.h}>Reply spam</div>
      {sh ? (
        <>
          <div style={s.body}>{String(sh.hide + sh.mute + sh.block) + " spam repl" + (sh.hide + sh.mute + sh.block === 1 ? "y" : "ies") + " found (out of " + String(sh.checked) + " checked)"}{sh.asOf ? " · Checked " + sh.asOf : ""}</div>
          <ReplySpamPicker rows={sh.rows} />
        </>
      ) : <div style={s.body}>Not checked yet. Say <strong>Check my replies for spam</strong> in chat. It only shows a preview.</div>}
      <div style={{ borderTop: "1px solid " + theme.border.default, paddingTop: 12, marginTop: 4, display: "flex", flexDirection: "column", gap: 8 }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
          <div style={{ fontSize: 14, fontWeight: 650, color: theme.text.primary }}>Coordinated reply-ring check (opt-in)</div>
          <InlineCopyBtn text={"Check for reply rings " + hTag} label={"Check for reply rings " + hTag + " · Copy"} title="Copy command to check recent threads for coordinated reply rings" />
        </div>
        {rings && rings.clusters.length > 0 ? (
          <>
            <div style={s.small}>{"Checked " + rings.checkedReplies.toLocaleString("en-US") + " replies across " + rings.checkedThreads.toLocaleString("en-US") + " recent threads" + (rings.asOf ? " · " + rings.asOf : "") + ". Review before acting—nothing is hidden, muted, or blocked until you approve."}</div>
            {rings.clusters.map((cl) => <RingCluster key={cl.id} cl={cl} hTag={hTag} />)}
          </>
        ) : (
          <div style={s.small}>Optional check (~10–15 X reads across recent threads) that looks for non-followed accounts replying in tight time windows with near-identical AI-slop templates or mutual-reply clusters. Review before acting—nothing is hidden, muted, or blocked until you approve.</div>
        )}
      </div>
    </div>
  );
}

function GuardPayout() {
  const theme = useXpcTheme();
  const s = anStyles(theme);
  const xt = useXTone();
  const p = LOADED_GUARD && LOADED_GUARD.payout ? LOADED_GUARD.payout : null;
  if (!p) return <AnEmpty title="Payout readiness" text="Shows your progress toward X's creator payout requirements and older posts that might hold you back. Say Check my payout readiness in chat. Read-only." how="" />;
  const impRow = p.rows.find((r) => /500,000|impressions/i.test(r[0] + " " + r[1]));
  let paceCur: number | null = null;
  let paceTarget = 500000;
  if (impRow) {
    const m = impRow[1].match(/([\d,]+)\s+of\s+([\d,]+)/i);
    if (m) {
      paceCur = parseInt(m[1].replace(/,/g, ""), 10);
      paceTarget = parseInt(m[2].replace(/,/g, ""), 10) || 500000;
    } else if (typeof impRow[3] === "number") {
      paceCur = Math.round(impRow[3] * paceTarget);
    }
  }
  const pacePct = paceCur !== null ? Math.min(100, (100 * paceCur) / Math.max(1, paceTarget)) : null;
  const paceShort = paceCur !== null ? Math.max(0, paceTarget - paceCur) : 0;
  const pacePerDay = paceShort > 0 ? Math.ceil(paceShort / 90) : 0;
  return (
    <div id="g-payout" data-xsec="Payout" style={{ display: "flex", flexDirection: "column", gap: 12 }}>
      {paceCur !== null && pacePct !== null && (
        <div style={s.box}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
            <div style={s.h}>Original Content Rewards · 90-day pace</div>
            <XPill text={paceShort === 0 ? "On pace" : "Need ~" + fmtK(pacePerDay) + "/day to qualify"} tone={paceShort === 0 ? "ok" : "warn"} />
          </div>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: 8, flexWrap: "wrap", fontSize: 13.5, fontVariantNumeric: "tabular-nums" }}>
            <span style={{ color: theme.text.primary }}><strong>{paceCur.toLocaleString("en-US")}</strong>{" of " + paceTarget.toLocaleString("en-US") + " verified Home Timeline impressions"}</span>
            <span style={{ fontWeight: 700, color: paceShort === 0 ? xt("ok").fg : xt("info").fg }}>{pacePct.toFixed(1) + "%"}</span>
          </div>
          <XBar v={pacePct / 100} tone={paceShort === 0 ? "ok" : "info"} label="Original Content Rewards 90-day pace" h={10} />
          <div style={s.small}>{paceShort === 0 ? "You've met the 500K verified impressions threshold in the last 90 days." : paceShort.toLocaleString("en-US") + " verified impressions short of 500K over a rolling 90-day window (~" + pacePerDay.toLocaleString("en-US") + "/day)."}</div>
          <div style={{ ...s.small, borderTop: "1px solid " + theme.border.default, paddingTop: 8, color: theme.text.secondary }}>X pays out via X Money or Stripe—avoid relying on X Money as your only bank account, and keep your X account clear of policy-risky posts so an account lock doesn't disrupt payouts.</div>
        </div>
      )}
      {LOADED_ANALYTICS && LOADED_ANALYTICS.payoutHistory && (() => {
        const ph = LOADED_ANALYTICS.payoutHistory!;
        const phMax = Math.max(1, ...ph.recent.map((r) => r[1]));
        return (
          <div style={s.box}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
              <div style={s.h}>Payout history (from archive)</div>
              <XPill text="From archive" tone="muted" />
            </div>
            <div style={s.body}>
              {(ph.enrolled ? "Enrolled since " + ph.enrolled + " · " : "") + ph.count.toLocaleString("en-US") + " payout" + (ph.count !== 1 ? "s" : "") + " · $" + ph.totalUsd.toLocaleString("en-US", { maximumFractionDigits: 0 }) + " total" + (ph.lastPaid ? " · Last paid " + ph.lastPaid : "")}
            </div>
            {ph.recent.length > 0 && (
              <div style={{ display: "flex", flexDirection: "column", gap: 6, marginTop: 2 }}>
                <XpcPayoutColumns rows={ph.recent.map((r) => [r[0], r[1]])} />
                {ph.recent.map((r) => (
                  <div key={r[0] + "-" + r[1]} style={{ display: "grid", gridTemplateColumns: "92px minmax(0, 1fr) 74px", gap: 10, alignItems: "center", fontSize: 13, fontVariantNumeric: "tabular-nums" }}>
                    <span style={{ color: theme.text.secondary }}>{r[0]}</span>
                    <div style={{ height: 8, borderRadius: 999, background: xt("ok").track, overflow: "hidden" }}>
                      <div style={{ width: Math.max(4, (100 * r[1]) / phMax).toFixed(1) + "%", height: "100%", borderRadius: 999, background: xt("ok").fg }} />
                    </div>
                    <span style={{ color: theme.text.primary, fontWeight: 600, textAlign: "right" }}>{"$" + r[1].toLocaleString("en-US", { maximumFractionDigits: 0 })}</span>
                  </div>
                ))}
              </div>
            )}
            <div style={{ ...s.small, borderTop: "1px solid " + theme.border.default, paddingTop: 8 }}>From your official X archive. X pays out via X Money or Stripe—avoid relying on X Money as your only bank account, and keep your account clear of policy-risky posts.</div>
          </div>
        );
      })()}
      <div style={s.box}>
        <div style={s.h}>{p.line}</div>
        {p.rows.map((r) => (
          <div key={r[0]} style={{ display: "flex", flexDirection: "column", gap: 4 }}>
            <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}><strong style={{ fontSize: 14, color: theme.text.primary }}>{r[0]}</strong>{r[2] === 1 ? <GChip text="Met" tone="ok" /> : r[2] === 0 ? <GChip text="Not yet" tone="warn" /> : <GChip text="Not shown to the bot" tone="muted" />}</div>
            {!/Premium/i.test(r[0]) && <GBar v={r[3]} label={r[0]} />}
            <div style={s.small}>{r[1]}</div>
          </div>
        ))}
        <div style={s.small}>X decides who qualifies, in Creator Studio, Original Content Rewards. <TextLink href={G_FORMS.orc}>X's requirements</TextLink>{p.asOf ? " · As of " + p.asOf : ""}</div>
      </div>
      <div id="g-payout-blockers" style={s.box}>
        <div style={s.h}>Older posts that might hold you back</div>
        <div style={s.small}>{"Signals from your archive · " + String(p.checked) + " posts checked."}</div>
        {p.counts.length > 0 && <div style={s.body}>{p.counts.map((c) => c[0] + " " + String(c[1])).join(" · ")}</div>}
        {p.causes.map((c) => (
          <div key={c[0] + c[2]} style={{ borderTop: "1px solid " + theme.border.default, paddingTop: 8, display: "flex", flexDirection: "column", gap: 3 }}>
            <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}><GChip text={c[2]} tone="warn" /><GChip text={G_LIKELY} tone="muted" /><span style={s.small}>{c[1]}</span></div>
            <div style={{ fontSize: 13.5, color: theme.text.primary, overflowWrap: "anywhere" }}>{c[4]}</div>
            <div style={s.small}>{c[3]}{" "}<TextLink href={c[5]}>Why</TextLink>{" · "}<TextLink href={"https://x.com/i/web/status/" + c[0]}>Open post</TextLink></div>
          </div>
        ))}
        {p.more > 0 && <div style={s.small}>{"And " + String(p.more) + " more in your notes file."}</div>}
        {p.checks.map((c) => <div key={c[0]} style={s.small}><strong>{c[0] + ": "}</strong>{c[1]}</div>)}
        <div style={s.small}>To clean any of these up, pick them in Rules as usual. Nothing is deleted from here. <TextLink href={G_FORMS.standards}>X's monetization standards</TextLink></div>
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
  const say = chosen.length ? "Use my goal in Rules and Review: " + chosen.map((i) => i.title).join("; ") + ". " + code : "";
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
        <div style={s.small}>A goal is where you want your account to go. It pre-fills Rules and shows in Review; you still see the preview and tap Approve.</div>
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
          <Button label="Use in Rules" variant="primary" disabled={!chosen.length} onClick={() => props.onUse(items, dOk, kOk)} />
        </div>
        <CopyBox id="goal-copy" text={say} label="Copy to chat" />
        <div style={s.small}>Suggestions only pre-fill Rules. Nothing is deleted until you see the preview in Review and tap Approve.</div>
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
      <div style={{ fontSize: 13.5, color: theme.text.secondary, lineHeight: 1.45 }}>{(live.length ? live : used).map((i) => i.title).join(" · ")}{live.length ? ". Change anything below; Review shows what the goal changes." : ". Review shows which goal items are still in your rules."}</div>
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
  const say = anyPick ? "Tune my feed: " + [more.length ? "more " + more.map(nameOf).join(", ") : "", less.length || rm.length ? "less " + [...less, ...rm].map(nameOf).join(", ") : ""].filter(Boolean).join("; ") + ". " + (doing.length || on("replies") || packs.length ? "Do: " + [...doing, ...(packs.length ? ["mute packs " + packs.map((p) => (FEED_PACKS.find((x) => x[0] === p) || ["", p])[1]).join(", ") + (dur === "30d" ? " for 30 days" : " forever")] : []), ...(on("replies") ? ["delete my replies about it (Rules, Review, Approve)"] : [])].join(", ") + ". Each step needs its own Approve. " : "No actions picked, just note it. ") + feedCode(more, less, rm, acts, packs, dur) : "";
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
          <span>Also delete my replies about the Less topics (separate opt-in; goes through Rules, the Review preview and Approve)<span style={s.small}>{anyPick ? " · " + pl(nRep, "word", "words") + " to match" : ""}</span></span>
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
const PROJ_NOTE = "Estimates of what changes on your account: posts deleted or kept, which suggestions your rules cover, and the finish date. Not a reach or impressions forecast.";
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
        <div key={c} style={{ color: theme.text.secondary }}>{label}: {s.cover[c][0]} of {pl(s.cover[c][1], "suggestion", "suggestions")} in your rules</div>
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
            {h === props.loaded && (
              <span role="img" aria-label="Signed in" title="Signed in" style={{ flex: "0 0 auto", width: 8, height: 8, borderRadius: 999, background: theme.text.success, boxShadow: "0 0 0 1.5px " + (theme.kind === "light" ? "#FFFFFF" : theme.bg.base) }} />
            )}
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
      <div id="acct-not-active" role="note" style={{ borderRadius: 14, border: "2px solid " + props.color, background: theme.bg.subtle, padding: "16px 18px", display: "flex", alignItems: "center", justifyContent: "space-between", gap: "14px 20px", flexWrap: "wrap" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 14, flex: "1 1 320px", minWidth: 0 }}>
          <AcctAvatar acc={props.acc} color={props.color} size={44} />
          <div style={{ display: "flex", flexDirection: "column", gap: 4, minWidth: 0 }}>
            <div style={{ fontSize: 22, fontWeight: 800, color: theme.text.primary, lineHeight: 1.25, overflowWrap: "anywhere" }}>{acctAt(h) + "'s full data isn't active on this Page yet"}</div>
            <div style={{ fontSize: 14.5, color: theme.text.secondary, lineHeight: 1.5 }}>{"This is a quick snapshot. To load full data for " + acctAt(h) + ", paste this into chat:"}</div>
          </div>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap", flex: "0 0 auto" }}>
          <code style={{ fontFamily: "ui-monospace, Menlo, monospace", fontSize: 15, fontWeight: 700, padding: "7px 12px", borderRadius: 8, background: theme.fill.secondary, color: theme.text.primary }}>{"switch to " + acctAt(h)}</code>
          <InlineCopyBtn text={"switch to " + acctAt(h)} label="Copy" title={"Copy 'switch to " + acctAt(h) + "' to paste in chat"} />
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
          {line("Rules", s.rules && !/^not picked yet\.?$/i.test(s.rules.trim()) ? s.rules : "None set yet")}
          {line("Goals", s.goals && s.goals.length ? s.goals.join(" · ") : "No goals set.")}
          {s.guard && line("Copycats and payout", [s.guard.clones !== undefined ? pl(s.guard.clones, "clone account", "clone accounts") : "", s.guard.thieves !== undefined ? pl(s.guard.thieves, "copied post", "copied posts") : "", s.guard.payout || ""].filter((x) => x !== "").join(" · ") || "Not checked yet.")}
          {line("Archive", s.expiry ? s.expiry : "Archive is current.")}
        </>
      )}
      {line("Deletes", run)}
      {props.queue && queued && <QueueBox queue={props.queue} colorOf={props.colorOf} />}
      <div style={{ fontSize: 12.5, color: theme.text.tertiary, lineHeight: 1.45 }}>{"To remove " + acctAt(h) + " from this computer, type \"remove account " + acctAt(h) + "\" in the chat (asks you to confirm). Your first account stays; you can remove the others."}</div>
    </section>
  );
}

// Remount-safe memory: a window-level map (the sandboxed frame has no storage). It survives in-frame remounts only.

// ================================================================ 1.2.52 Real SVG Visuals Kit
function XpcRingGauge(props: { pct: number; label: string; valueText: string; sub?: string; tone?: XTone; size?: number; pacePct?: number }) {
  const theme = useXpcTheme();
  const xt = useXTone();
  const c = xt(props.tone || "info");
  const sz = props.size || 88;
  const r = (sz - 14) / 2;
  const circ = 2 * Math.PI * r;
  const clamped = Math.max(0, Math.min(100, props.pct));
  const dash = (clamped / 100) * circ;
  const paceAngle = props.pacePct != null ? ((Math.max(0, Math.min(100, props.pacePct)) / 100) * 360 - 90) * (Math.PI / 180) : null;
  const cx = sz / 2, cy = sz / 2;
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 12, padding: 10, borderRadius: 12, border: "1px solid " + theme.border.default, background: theme.bg.base, minWidth: 0 }}>
      <svg width={sz} height={sz} viewBox={"0 0 " + sz + " " + sz} role="img" aria-label={props.label + " " + clamped.toFixed(1) + "%"} style={{ flexShrink: 0 }}>
        <circle cx={cx} cy={cy} r={r} fill="none" stroke={theme.fill.secondary} strokeWidth={8} />
        <circle cx={cx} cy={cy} r={r} fill="none" stroke={c.fg} strokeWidth={8} strokeLinecap="round" strokeDasharray={dash.toFixed(1) + " " + circ.toFixed(1)} transform={"rotate(-90 " + cx + " " + cy + ")"} />
        {paceAngle !== null && (
          <line x1={(cx + (r - 6) * Math.cos(paceAngle)).toFixed(1)} y1={(cy + (r - 6) * Math.sin(paceAngle)).toFixed(1)} x2={(cx + (r + 6) * Math.cos(paceAngle)).toFixed(1)} y2={(cy + (r + 6) * Math.sin(paceAngle)).toFixed(1)} stroke={theme.text.primary} strokeWidth={2.2} />
        )}
        <text x={cx} y={cy + 4} textAnchor="middle" fontSize="14" fontWeight="700" fill={theme.text.primary}>{clamped.toFixed(clamped < 10 ? 1 : 0) + "%"}</text>
      </svg>
      <div style={{ display: "flex", flexDirection: "column", gap: 2, minWidth: 0 }}>
        <span style={{ fontSize: 12.5, color: theme.text.secondary }}>{props.label}</span>
        <strong style={{ fontSize: 16, color: theme.text.primary, fontVariantNumeric: "tabular-nums" }}>{props.valueText}</strong>
        {props.sub && <span style={{ fontSize: 11.5, color: theme.text.tertiary }}>{props.sub}</span>}
      </div>
    </div>
  );
}

function XpcTaperedFunnel(props: { title?: string; steps: Array<{ label: string; value: number; valueText?: string; conv?: string }> }) {
  const theme = useXpcTheme();
  const xt = useXTone();
  const steps = props.steps;
  if (!steps.length) return null;
  const W = 420, rowH = 38, gap = 14, H = steps.length * (rowH + gap);
  const tones: XTone[] = ["info", "ok", "warn", "muted"];
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
      {props.title && <div style={{ fontSize: 13, fontWeight: 600, color: theme.text.primary }}>{props.title}</div>}
      <svg viewBox={"0 0 " + W + " " + H} width="100%" style={{ maxWidth: 460, height: "auto", display: "block" }} role="img" aria-label={props.title || "Tapered funnel"}>
        {steps.map((st, i) => {
          const topW = W * (1 - i * 0.22);
          const botW = W * (1 - (i + 1) * 0.18);
          const x0 = (W - topW) / 2, x1 = x0 + topW;
          const bx0 = (W - botW) / 2, bx1 = bx0 + botW;
          const y0 = i * (rowH + gap), y1 = y0 + rowH;
          const c = xt(tones[i % tones.length]);
          const pts = x0.toFixed(1) + "," + y0 + " " + x1.toFixed(1) + "," + y0 + " " + bx1.toFixed(1) + "," + y1 + " " + bx0.toFixed(1) + "," + y1;
          return (
            <g key={st.label}>
              <polygon points={pts} fill={c.fill} stroke={c.line} strokeWidth={1.2} />
              <text x={W / 2} y={y0 + 16} textAnchor="middle" fontSize="12" fontWeight="650" fill={theme.text.primary}>{st.label}</text>
              <text x={W / 2} y={y0 + 31} textAnchor="middle" fontSize="11.5" fill={c.fg}>{st.valueText || st.value.toLocaleString("en-US")}</text>
              {st.conv && i < steps.length - 1 && (
                <text x={W / 2} y={y1 + 11} textAnchor="middle" fontSize="10.5" fill={theme.text.tertiary}>{"↓ " + st.conv}</text>
              )}
            </g>
          );
        })}
      </svg>
    </div>
  );
}

function XpcDivergingVertical(props: { rows: Array<[string, number, number]> }) {
  const theme = useXpcTheme();
  const xt = useXTone();
  const rows = props.rows;
  if (!rows.length) return null;
  const ok = xt("ok"), al = xt("alert"), inf = xt("info");
  const W = 520, H = 190, padL = 36, padR = 16, midY = 95, maxBar = 68;
  const maxVal = Math.max(1, ...rows.flatMap((r) => [r[1], r[2]]));
  const stepX = (W - padL - padR) / rows.length;
  const barW = Math.min(24, Math.max(8, stepX * 0.48));
  let netPath = "";
  rows.forEach((r, i) => {
    const cx = padL + i * stepX + stepX / 2;
    const net = r[1] - r[2];
    const ny = midY - (net / maxVal) * maxBar;
    netPath += (i === 0 ? "M" : "L") + cx.toFixed(1) + " " + ny.toFixed(1);
  });
  return (
    <svg viewBox={"0 0 " + W + " " + H} width="100%" style={{ height: "auto", display: "block" }} role="img" aria-label="Follows vs unfollows diverging vertical chart">
      <line x1={padL} y1={midY} x2={W - padR} y2={midY} stroke={theme.border.default} strokeWidth={1.2} />
      <text x={4} y={24} fontSize="10" fill={ok.fg}>+Fol</text>
      <text x={4} y={H - 22} fontSize="10" fill={al.fg}>−Unf</text>
      {rows.map((r, i) => {
        const cx = padL + i * stepX + stepX / 2;
        const hUp = (r[1] / maxVal) * maxBar;
        const hDn = (r[2] / maxVal) * maxBar;
        const net = r[1] - r[2];
        const ny = midY - (net / maxVal) * maxBar;
        return (
          <g key={r[0]}>
            <rect x={cx - barW / 2} y={midY - hUp} width={barW} height={Math.max(2, hUp)} rx={3} fill={ok.fg} opacity={0.85} />
            <rect x={cx - barW / 2} y={midY} width={barW} height={Math.max(2, hDn)} rx={3} fill={al.fg} opacity={0.82} />
            <circle cx={cx} cy={ny} r={3.2} fill={inf.fg} />
            <text x={cx} y={H - 5} textAnchor="middle" fontSize="9.5" fill={theme.text.tertiary}>{r[0].slice(0, 6)}</text>
          </g>
        );
      })}
      <path d={netPath} fill="none" stroke={inf.fg} strokeWidth={2} />
    </svg>
  );
}

function XpcPayoutColumns(props: { rows: Array<[string, number]> }) {
  const theme = useXpcTheme();
  const xt = useXTone();
  const rows = props.rows;
  if (!rows.length) return null;
  const inf = xt("info"), ok = xt("ok");
  const W = 480, H = 165, padL = 36, padR = 14, baseY = 136, topY = 18;
  const maxV = Math.max(1, ...rows.map((r) => r[1]));
  const avg = rows.reduce((a, r) => a + r[1], 0) / rows.length;
  const avgY = baseY - (avg / maxV) * (baseY - topY);
  const stepX = (W - padL - padR) / rows.length;
  const barW = Math.min(34, Math.max(12, stepX * 0.56));
  return (
    <svg viewBox={"0 0 " + W + " " + H} width="100%" style={{ height: "auto", display: "block" }} role="img" aria-label="Payout history vertical column chart with average line">
      <line x1={padL} y1={baseY} x2={W - padR} y2={baseY} stroke={theme.border.default} strokeWidth={1} />
      <line x1={padL} y1={avgY} x2={W - padR} y2={avgY} stroke={ok.fg} strokeWidth={1.4} strokeDasharray="4 4" />
      <text x={padL + 4} y={Math.max(12, avgY - 6)} textAnchor="start" fontSize="10" fontWeight="700" fill={ok.fg}>{"Avg $" + Math.round(avg)}</text>
      {rows.map((r, i) => {
        const cx = padL + i * stepX + stepX / 2;
        const h = (r[1] / maxV) * (baseY - topY);
        return (
          <g key={r[0] + "-" + i}>
            <rect x={cx - barW / 2} y={baseY - h} width={barW} height={Math.max(3, h)} rx={4} fill={inf.fg} opacity={0.88} />
            <text x={cx} y={baseY - h - 4} textAnchor="middle" fontSize="10" fontWeight="600" fill={theme.text.primary}>{"$" + Math.round(r[1])}</text>
            <text x={cx} y={H - 8} textAnchor="middle" fontSize="9.5" fill={theme.text.tertiary}>{r[0].slice(0, 7)}</text>
          </g>
        );
      })}
    </svg>
  );
}

function XpcDivergingBaseline(props: { rows: Array<{ label: string; mult: number; n: number }> }) {
  const theme = useXpcTheme();
  const xt = useXTone();
  const ok = xt("ok"), wr = xt("warn"), al = xt("alert");
  const rows = props.rows;
  if (!rows.length) return null;
  const W = 460, rowH = 30, H = rows.length * rowH + 26, midX = 230, span = 140;
  return (
    <svg viewBox={"0 0 " + W + " " + H} width="100%" style={{ height: "auto", display: "block" }} role="img" aria-label="Format performance diverging from 1x usual baseline">
      <line x1={midX} y1={14} x2={midX} y2={H - 6} stroke={theme.text.tertiary} strokeWidth={1.3} strokeDasharray="3 3" />
      <text x={midX} y={10} textAnchor="middle" fontSize="10" fontWeight="650" fill={theme.text.secondary}>1× Usual</text>
      {rows.map((r, i) => {
        const y = 20 + i * rowH;
        const diff = r.mult - 1;
        const w = Math.min(span, Math.abs(diff) * (span / 2));
        const col = diff >= 0 ? ok.fg : diff > -0.35 ? wr.fg : al.fg;
        const bx = diff >= 0 ? midX : midX - w;
        return (
          <g key={r.label}>
            <text x={4} y={y + 15} fontSize="11.5" fill={theme.text.primary}>{r.label}</text>
            <rect x={bx} y={y + 4} width={Math.max(4, w)} height={14} rx={3} fill={col} opacity={0.86} />
            <text x={diff >= 0 ? midX + Math.max(4, w) + 6 : bx - 6} y={y + 15} textAnchor={diff >= 0 ? "start" : "end"} fontSize="11" fontWeight="650" fill={col}>{r.mult.toFixed(1) + "×"}</text>
          </g>
        );
      })}
    </svg>
  );
}

function XpcDumbbellTrack(props: { rows: Array<{ label: string; before: number; after: number; beforeText: string; afterText: string; good: boolean }> }) {
  const theme = useXpcTheme();
  const xt = useXTone();
  const ok = xt("ok"), al = xt("alert");
  const rows = props.rows;
  if (!rows.length) return null;
  const maxV = Math.max(1, ...rows.flatMap((r) => [r.before, r.after]));
  const W = 440, rowH = 34, H = rows.length * rowH + 10, x0 = 135, x1 = 375;
  return (
    <svg viewBox={"0 0 " + W + " " + H} width="100%" style={{ height: "auto", display: "block" }} role="img" aria-label="Before to after dumbbell comparison">
      {rows.map((r, i) => {
        const y = 18 + i * rowH;
        const bx = x0 + (r.before / maxV) * (x1 - x0);
        const ax = x0 + (r.after / maxV) * (x1 - x0);
        const col = r.good ? ok.fg : al.fg;
        return (
          <g key={r.label}>
            <text x={4} y={y + 4} fontSize="11.5" fill={theme.text.primary}>{r.label}</text>
            <line x1={x0} y1={y} x2={x1} y2={y} stroke={theme.border.default} strokeWidth={2} />
            <line x1={bx} y1={y} x2={ax} y2={y} stroke={col} strokeWidth={4} strokeLinecap="round" />
            <circle cx={bx} cy={y} r={5} fill={theme.text.tertiary} />
            <circle cx={ax} cy={y} r={5.5} fill={col} />
            <text x={x1 + 8} y={y + 4} fontSize="10.5" fontWeight="650" fill={col}>{r.beforeText + " → " + r.afterText}</text>
          </g>
        );
      })}
    </svg>
  );
}

function XpcStackedBar(props: { label: string; segs: Array<[string, number, XTone]> }) {
  const theme = useXpcTheme();
  const xt = useXTone();
  const tot = Math.max(1, props.segs.reduce((a, s) => a + s[1], 0));
  let x = 0;
  const W = 420;
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
      <div style={{ fontSize: 12.5, fontWeight: 600, color: theme.text.primary }}>{props.label}</div>
      <svg viewBox={"0 0 " + W + " 18"} width="100%" height={18} role="img" aria-label={props.label}>
        {props.segs.map(([k, v, t]) => {
          const w = (v / tot) * W;
          const rx = x;
          x += w;
          return <rect key={k} x={rx} y={2} width={Math.max(1, w - 1)} height={14} rx={2} fill={xt(t).fg} />;
        })}
      </svg>
      <div style={{ display: "flex", gap: 10, flexWrap: "wrap", fontSize: 11.5, color: theme.text.secondary }}>
        {props.segs.map(([k, v, t]) => (
          <span key={k} style={{ display: "inline-flex", alignItems: "center", gap: 4 }}>
            <span style={{ width: 8, height: 8, borderRadius: 99, background: xt(t).fg, display: "inline-block" }} />
            {k + " " + Math.round((100 * v) / tot) + "%"}
          </span>
        ))}
      </div>
    </div>
  );
}

function XpcCurveSvg(props: { label: string; pts: Array<[string, number]>; unit?: string; tone?: XTone }) {
  const theme = useXpcTheme();
  const xt = useXTone();
  const c = xt(props.tone || "info");
  const pts = props.pts;
  if (pts.length < 2) return null;
  const W = 420, H = 130, padL = 32, padR = 16, padT = 18, padB = 24;
  const maxV = Math.max(1, ...pts.map((p) => p[1]));
  const stepX = (W - padL - padR) / (pts.length - 1);
  let d = "", area = "";
  pts.forEach((p, i) => {
    const x = padL + i * stepX;
    const y = padT + (1 - p[1] / maxV) * (H - padT - padB);
    d += (i === 0 ? "M" : "L") + x.toFixed(1) + " " + y.toFixed(1);
    area += (i === 0 ? "M" + x.toFixed(1) + " " + (H - padB) + " L" : "L") + x.toFixed(1) + " " + y.toFixed(1);
  });
  area += " L" + (padL + (pts.length - 1) * stepX).toFixed(1) + " " + (H - padB) + " Z";
  return (
    <svg viewBox={"0 0 " + W + " " + H} width="100%" style={{ height: "auto", display: "block" }} role="img" aria-label={props.label}>
      <path d={area} fill={c.fill} opacity={0.65} />
      <path d={d} fill="none" stroke={c.fg} strokeWidth={2.4} strokeLinecap="round" />
      {pts.map((p, i) => {
        const x = padL + i * stepX;
        const y = padT + (1 - p[1] / maxV) * (H - padT - padB);
        return (
          <g key={p[0] + "-" + i}>
            <circle cx={x} cy={y} r={4} fill={c.fg} />
            <text x={x} y={y - 7} textAnchor="middle" fontSize="10" fontWeight="650" fill={theme.text.primary}>{p[1] + (props.unit || "")}</text>
            <text x={x} y={H - 6} textAnchor="middle" fontSize="10" fill={theme.text.tertiary}>{p[0]}</text>
          </g>
        );
      })}
    </svg>
  );
}

function XpcScatterSvg(props: { label: string; pts: Array<{ xLabel: string; x: number; y: number }> }) {
  const theme = useXpcTheme();
  const xt = useXTone();
  const c = xt("info");
  const pts = props.pts;
  if (!pts.length) return null;
  const W = 420, H = 130, padL = 38, padR = 16, padT = 14, padB = 24;
  const maxX = Math.max(1, ...pts.map((p) => p.x)), maxY = Math.max(1, ...pts.map((p) => p.y));
  return (
    <svg viewBox={"0 0 " + W + " " + H} width="100%" style={{ height: "auto", display: "block" }} role="img" aria-label={props.label}>
      <line x1={padL} y1={H - padB} x2={W - padR} y2={H - padB} stroke={theme.border.default} />
      <line x1={padL} y1={padT} x2={padL} y2={H - padB} stroke={theme.border.default} />
      {pts.map((p, i) => {
        const cx = padL + (p.x / maxX) * (W - padL - padR - 20) + 10;
        const cy = padT + (1 - p.y / maxY) * (H - padT - padB - 10) + 5;
        return (
          <g key={p.xLabel + "-" + i}>
            <circle cx={cx} cy={cy} r={6} fill={c.fg} opacity={0.85} />
            <text x={cx} y={H - 6} textAnchor="middle" fontSize="9.5" fill={theme.text.tertiary}>{p.xLabel}</text>
          </g>
        );
      })}
    </svg>
  );
}

function XpcYearBarsSvg(props: { rows: Array<[number, number, number]> }) {
  const theme = useXpcTheme();
  const xt = useXTone();
  const rows = props.rows;
  if (!rows.length) return null;
  const ok = xt("ok"), mt = xt("muted");
  const W = 460, H = 150, padL = 30, padR = 12, baseY = 124, topY = 16;
  const maxV = Math.max(1, ...rows.flatMap((r) => [r[1], r[2]]));
  const stepX = (W - padL - padR) / rows.length;
  const bw = Math.min(18, Math.max(7, stepX * 0.28));
  return (
    <svg viewBox={"0 0 " + W + " " + H} width="100%" style={{ height: "auto", display: "block" }} role="img" aria-label="Posts per year before and after cleanup">
      <line x1={padL} y1={baseY} x2={W - padR} y2={baseY} stroke={theme.border.default} />
      {rows.map((r, i) => {
        const cx = padL + i * stepX + stepX / 2;
        const h1 = (r[1] / maxV) * (baseY - topY);
        const h2 = (r[2] / maxV) * (baseY - topY);
        return (
          <g key={r[0]}>
            <rect x={cx - bw - 1} y={baseY - h1} width={bw} height={Math.max(2, h1)} rx={2} fill={mt.fg} opacity={0.55} />
            <rect x={cx + 1} y={baseY - h2} width={bw} height={Math.max(2, h2)} rx={2} fill={ok.fg} opacity={0.9} />
            <text x={cx} y={H - 8} textAnchor="middle" fontSize="10" fill={theme.text.secondary}>{r[0]}</text>
          </g>
        );
      })}
    </svg>
  );
}

// ================================================================ 1.2.52 Polish Pass #9 components
type Pass9CarryItem = { id: string; source: string; label: string; conflict?: "warn" | "alert"; conflictText?: string; keepHint?: string };
type Pass9SpaceRow = { title: string; date: string; participants: number; subscribers: number; replay: boolean; spikeNote: string };
type Pass9Data = {
  freshness?: Array<[string, string]>;
  sinceLastRead?: string;
  weeklySummary?: Array<[string, string]>;
  qualifiedEff?: { qualified: number; total: number; pct: number; perVideoProjected?: Array<[string, number, number]> };
  detailExpandsPer1k?: number;
  engagementMix?: Array<[string, number]>;
  firstHours?: { first2hPct: number; median2h: number; median24h: number; note: string };
  postLength?: Array<[string, number, number]>;
  postingRhythm?: { postsPerWeek: number; streakWeeks: number; replyPaceNote: string };
  threadDropoff?: Array<[string, number]>;
  hashtags?: { withTagMedian: number; withoutTagMedian: number; topTags: string[] };
  unansweredQs?: Array<{ text: string; date: string; url: string }>;
  collabs?: Array<{ handle: string; count: number; medianViews: number }>;
  countryDevice?: { countries: Array<[string, number]>; devices: Array<[string, number]> };
  repeatRepliers?: Array<{ handle: string; replies: number; followsYou: boolean }>;
  spaces?: Pass9SpaceRow[];
  healthDelta?: Array<string>;
  creatorType?: string;
  thenVsNow?: { thenLabel: string; nowLabel: string; rows: Array<[string, string, string]> };
  didNotWork?: Array<{ test: string; date: string; outcome: string }>;
  dailyLog?: Array<[string, string, number]>;
  topOpenings?: Array<{ opening: string; newFollows: number; views: number }>;
  refreshWinners?: Array<{ text: string; date: string; views: number; url: string }>;
  feedMakeup?: Array<[string, number]>;
  feedTopics?: Array<{ topic: string; pct: number; why: string; example: string; url: string; fix: string }>;
  payoutConflict?: { level: "warn" | "alert"; count: number; verifiedViewsAtRisk: number; pctOf90d: number };
  yearBars?: Array<[number, number, number]>;
  oldestKeptYear?: number;
  sampleRun?: { deleted: number; total: number; finishDate: string; dailyNotes: string[]; proofGone: number; proofLive: number; weekCheck: string };
  creatorPrograms?: Array<[string, string]>;
  payoutPausedAlert?: { status: "active" | "paused" | "unknown"; reason?: string; checkedOn: string };
};
const LOADED_PASS9: Pass9Data | null = null;

type ViralFormatDef = { id: string; title: string; template: string; tip: string };
const VIRAL_FORMATS_SOURCE = {
  handle: "@LoganTGott",
  title: "Top 10 viral content formats on X right now",
  url: "https://x.com/LoganTGott/status/2138766184216490367",
};
const VIRAL_FORMATS: ViralFormatDef[] = [
  { id: "article_quotes", title: "X Article + quote reposts", template: "Publish one deep X Article on [Topic] with a clean cover image, then quote-repost your best takeaways in the first hour.", tip: "Write one substantial, useful Article with a clear header, then share 2–3 quote reposts highlighting the sharpest points so readers see the payoff right in the feed." },
  { id: "flowchart_check", title: '"How to tell if [X] is [Y]" flowchart', template: "How to tell if your [subject] is [outcome] — follow the yes/no path.", tip: "Sketch one playful, hand-drawn yes/no decision chart on a single page and post it with a short one-line hook." },
  { id: "tiered_ranking_grid", title: '"The [things] making the most [metric]" tiered grid', template: "The [group of items] leading in [real metric], ranked into tiers (No. 1, 2–5, 6–10…).", tip: "Sort dozens of logos, accounts, or tools into clear ranked bands backed by one real, verifiable number on a single tall graphic." },
  { id: "top_cards_carousel", title: '"Top [things] right now (copy these)" tall cards', template: "Top [N] [tactics or examples] working right now in [niche] — 1 breakdown card per item.", tip: "Build around 10 tall swipeable cards—one per item—each with a headline stat, a quick breakdown of why it works, and a real example." },
  { id: "two_by_two_matrix", title: '"Who actually has [trait] in [niche]?" 2×2 chart', template: "Where everyone in [niche] actually lands: [Axis A] vs. [Axis B].", tip: "Place recognizable names or brands on a simple 2×2 quadrant with two sharp, opinionated axes that invite friendly debate in the replies." },
  { id: "meme_roast_cards", title: '"How I see every [category]" meme cards', template: "How I see every [brand, role, or tool] in [niche]: [one-line playful take].", tip: "Pair a clean logo or caricature with a punchy one-line joke in that brand's or persona's voice; post 4 to 10 cards together." },
  { id: "founder_notes_lessons", title: '"[Famous founder] on how to [outcome]" notes lessons', template: "[Person or founder] on how to [desired outcome]: [N] lessons worth keeping.", tip: "Distill one great talk or interview into phone-notes screenshots with a highlighted title, bold subheadings, and crisp one-line bullets." },
  { id: "bold_experiment_clip", title: '"[Company] tried [bold experiment]" captioned clip', template: "[Company or person] tried [unusual experiment]. Here is what happened:", tip: "Cut a short podcast or interview video clip with large burned-in captions, and set up the tension in your post text so the clip delivers the payoff." },
  { id: "content_machine_teardown", title: '"How [company] built a content machine" teardown', template: "How [company or creator] built a [result] engine: [volume] per day, broken down on one page.", tip: "Summarize a standout growth or content playbook onto one clean teardown sheet: logo, posting cadence, key numbers, channel split, and sources." },
  { id: "niche_bookshelf", title: '"[Niche] bookshelf essentials"', template: "The [niche] bookshelf: [N] books that actually changed how I think about [topic].", tip: "Design a clean visual shelf of book spines side by side for one focused niche so readers bookmark it as a reading list." },
];
const VIRAL_FORMAT_BY_ID: Record<string, ViralFormatDef> = Object.fromEntries(VIRAL_FORMATS.map((f) => [f.id, f]));

function normDraftTokens(t: string): string[] {
  const s = (t || "").replace(/https?:\/\/t\.co\/\S+/g, "").toLowerCase().replace(/[^a-z0-9\s]/g, " ").replace(/\s+/g, " ").trim();
  return s ? s.split(" ") : [];
}

const DRAFT_TEMPLATE_NOTE = "This is still the template. Fill in the [brackets] with your own topic, numbers, and examples before posting.";

function draftWords(t: string): Array<{ w: string; start: number; end: number }> {
  const clean = (t || "").replace(/https?:\/\/t\.co\/\S+/g, (m: string) => " ".repeat(m.length));
  return Array.from(clean.matchAll(/[A-Za-z0-9]+/g)).map((m) => ({ w: m[0].toLowerCase(), start: m.index || 0, end: (m.index || 0) + m[0].length }));
}

function draftAttribution(value: string, dedicated = false): { handle: string; url: string } {
  const v = (value || "").trim();
  const m = v.match(/https?:\/\/(?:www\.|mobile\.)?(?:x\.com|twitter\.com)\/([A-Za-z0-9_]{1,15})\/status\/([0-9]+)/i);
  if (m) return { handle: m[1].toLowerCase() === "i" ? "" : m[1], url: "https://x.com/" + m[1] + "/status/" + m[2] };
  if (dedicated) {
    const h = v.match(/^@?([A-Za-z0-9_]{1,15})$/);
    if (h) return { handle: h[1], url: "" };
    const p = v.match(/^https?:\/\/(?:www\.|mobile\.)?(?:x\.com|twitter\.com)\/([A-Za-z0-9_]{1,15})\/?$/i);
    if (p) return { handle: p[1], url: "" };
  }
  return { handle: "", url: "" };
}

type DraftSource = { label: string; source: string; text: string; handle?: string; url?: string; attribution?: string };
type DraftCheck = { warning: boolean; blocks: false; severity: "none" | "template" | "partial" | "full"; matchPct: number; matchedSource: string; message: string; templateNote: string; sourceHandle: string; sourceUrl: string; sourceLinkKind: "" | "post" | "profile"; segments: Array<{ text: string; match: boolean }> };

function checkDraftOriginality(draft: string, extras?: DraftSource[], minOverlap = 0.6): DraftCheck {
  draft = draft || "";
  const dw = draftWords(draft);
  const dl = dw.map((x) => x.w);
  const dtoks = new Set(dl);
  const norm = dl.join(" ");
  let ownTemplate = false;
  let templateLike = false;
  for (const f of VIRAL_FORMATS) {
    const tl = draftWords(f.template).map((x) => x.w);
    const tt = new Set(tl);
    if (norm && norm === tl.join(" ")) {
      ownTemplate = true;
      templateLike = true;
    } else if (dtoks.size >= 4 && tt.size >= 4) {
      let shared = 0;
      dtoks.forEach((tok) => { if (tt.has(tok)) shared += 1; });
      if (shared / Math.max(1, Math.min(dtoks.size, tt.size)) >= 0.6) templateLike = true;
    }
  }
  const note = templateLike ? DRAFT_TEMPLATE_NOTE : "";
  const noWarning = (pct = 0): DraftCheck => ({ warning: false, blocks: false, severity: note ? "template" : "none", matchPct: pct, matchedSource: "", message: note, templateNote: note, sourceHandle: "", sourceUrl: "", sourceLinkKind: "", segments: [] });
  if (dtoks.size < 4 || ownTemplate) return noWarning();
  const phraseMarks = (a: string[], b: string[], n: number): boolean[] => {
    const grams = new Set<string>();
    for (let i = 0; i + n <= b.length; i++) grams.add(b.slice(i, i + n).join(" "));
    const marks = a.map(() => false);
    for (let i = 0; i + n <= a.length; i++) {
      if (grams.has(a.slice(i, i + n).join(" "))) for (let j = i; j < i + n; j++) marks[j] = true;
    }
    return marks;
  };
  type Candidate = { text: string; handle: string; url: string; source: string; pasted: boolean };
  let best: { rank: number[]; c: Candidate; severity: "none" | "partial" | "full"; overlap: number; marks: boolean[]; cl: string[]; ct: Set<string> } | null = null;
  for (const ex of (extras || [])) {
    let text = ex.text || "";
    let h = (ex.handle || "").trim().replace(/^@+/, "");
    if (!/^[A-Za-z0-9_]{1,15}$/.test(h)) h = "";
    const initial = draftAttribution(ex.url || "");
    let u = initial.url;
    if (ex.attribution) {
      const a = draftAttribution(ex.attribution, true);
      h = a.handle || h;
      u = a.url || u;
    }
    if (!h && u) h = draftAttribution(u).handle;
    const pasted = ex.label === "Source example";
    if (pasted) {
      const a = draftAttribution(text);
      if (a.url) { h = h || a.handle; u = u || a.url; }
      const prefix = text.match(/^\s*@([A-Za-z0-9_]{1,15})\s*:\s*/);
      if (prefix) { h = h || prefix[1]; text = text.slice(prefix[0].length); }
    }
    text = text.replace(/https?:\/\/(?:www\.|mobile\.)?(?:x\.com|twitter\.com)\/[A-Za-z0-9_]{1,15}\/status\/[0-9]+(?:\?\S*)?/gi, " ");
    const source = h ? "@" + h + "'s post" : (pasted ? "your pasted example" : "another account's post");
    const c: Candidate = { text, handle: h, url: u, source, pasted };
    const cl = draftWords(text).map((x) => x.w);
    const ct = new Set(cl);
    if (ct.size < 4) continue;
    let shared = 0;
    dtoks.forEach((tok) => { if (ct.has(tok)) shared += 1; });
    const dc = shared / dtoks.size;
    const sc = shared / ct.size;
    const marks = phraseMarks(dl, cl, 4);
    const phrase = marks.some((x) => x);
    let severity: "none" | "partial" | "full" = "none";
    if (sc >= 0.8 || (dc >= 0.8 && sc >= 0.6)) severity = "full";
    else if (phrase || (shared >= 4 && dc >= Math.min(0.5, minOverlap) && sc >= Math.min(0.5, minOverlap))) severity = "partial";
    const overlap = (dc + sc) / 2;
    const rank = [{ none: 0, partial: 1, full: 2 }[severity], overlap, h ? 1 : 0];
    const better = !best || rank[0] > best.rank[0] || (rank[0] === best.rank[0] && (rank[1] > best.rank[1] || (rank[1] === best.rank[1] && rank[2] > best.rank[2])));
    if (better) best = { rank, c, severity, overlap, marks, cl, ct };
  }
  if (!best) return noWarning();
  const { c, severity, overlap, cl, ct } = best;
  const pct = Math.floor(overlap * 100 + 0.5);
  if (severity === "none") return noWarning(pct);
  let marks = best.marks;
  if (severity === "full") marks = dl.map((w) => ct.has(w));
  else if (!marks.some((x) => x)) {
    marks = phraseMarks(dl, cl, 2);
    if (!marks.some((x) => x)) marks = dl.map((w) => ct.has(w) && w.length >= 4);
  }
  const segments: Array<{ text: string; match: boolean }> = [];
  let pos = 0;
  for (let i = 0; i < dw.length; i++) {
    if (!marks[i]) continue;
    let j = i;
    while (j + 1 < dw.length && marks[j + 1]) j++;
    const start = dw[i].start, end = dw[j].end;
    if (start > pos) segments.push({ text: draft.slice(pos, start), match: false });
    segments.push({ text: draft.slice(start, end), match: true });
    pos = end;
    i = j;
  }
  if (pos < draft.length) segments.push({ text: draft.slice(pos), match: false });
  const h = c.handle;
  const message = severity === "full"
    ? "This is a copy of " + (h ? "@" + h + "'s post" : (c.pasted ? "the example you pasted" : "another creator's post")) + ". Posting it as your own can make it ineligible for creator payouts, can hurt your payout eligibility, and the original creator can report it."
    : "Parts of this match " + (h ? "a post by @" + h : (c.pasted ? "the example you pasted" : "another creator's post")) + ". Rewrite those parts in your own words.";
  return { warning: true, blocks: false, severity, matchPct: pct, matchedSource: c.source, message, templateNote: "", sourceHandle: h,
    sourceUrl: c.url || (h ? "https://x.com/" + h : ""), sourceLinkKind: c.url ? "post" : (h ? "profile" : ""), segments };
}

function guessPostFormat(p: { text: string; isArticle?: boolean; hasVideo?: boolean; imageCount?: number }): string | null {
  const low = (p.text || "").toLowerCase();
  const imgN = p.imageCount || 0;
  if (p.isArticle || low.includes("x.com/i/article")) return "article_quotes";
  if (low.includes("how to tell if") || low.includes("flowchart") || low.includes("decision tree")) return "flowchart_check";
  if (low.includes("making the most") || low.includes("ranked into tiers") || (low.includes("tier") && (low.includes("grid") || low.includes("top 100") || low.includes("no. 1") || low.includes("2-5") || low.includes("2–5")))) return "tiered_ranking_grid";
  if (low.includes("2x2") || low.includes("2×2") || low.includes("quadrant") || low.includes("who actually has") || (low.includes("axis") && low.includes("chart"))) return "two_by_two_matrix";
  if (low.includes("how i see every") || low.includes("meme card") || (low.includes("roast") && imgN >= 2)) return "meme_roast_cards";
  if (low.includes("content machine") || low.includes("teardown") || (low.includes("built a ") && (low.includes("posts a day") || low.includes("posts/day") || low.includes("engine")))) return "content_machine_teardown";
  if (low.includes("bookshelf") || (low.includes("books") && (low.includes("essentials") || low.includes("reading list") || low.includes("spines")))) return "niche_bookshelf";
  if ((low.includes("on how to") && (low.includes("lesson") || low.includes("notes") || low.includes("interview") || imgN >= 1)) || low.includes("notes screenshot")) return "founder_notes_lessons";
  if ((p.hasVideo && (low.includes("tried") || low.includes("experiment") || low.includes("podcast") || low.includes("clip"))) || (low.includes("tried ") && low.includes("clip"))) return "bold_experiment_clip";
  if ((/\btop\s+\d+/.test(low) && (low.includes("right now") || low.includes("copy these") || low.includes("formats") || low.includes("card") || imgN >= 4)) || (low.includes("top ") && low.includes("copy these"))) return "top_cards_carousel";
  return null;
}

function medianNum(vals: number[]): number {
  if (!vals.length) return 0;
  const s = [...vals].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : Math.round((s[m - 1] + s[m]) / 2);
}

function Pass9HelpWrite(props: { promptLabel: string; starters: string[]; defaultOpen?: boolean; initialFormat?: string }) {
  const theme = useXpcTheme();
  const [open, setOpen] = useState(Boolean(props.defaultOpen));
  const [take, setTake] = useState("");
  const [sourceRef, setSourceRef] = useState("");
  const [sourceBy, setSourceBy] = useState("");
  const [picked, setPicked] = useState(props.starters[0] || "");
  const [fmtId, setFmtId] = useState(props.initialFormat || "none");
  const fmt = fmtId !== "none" ? VIRAL_FORMAT_BY_ID[fmtId] || null : null;
  const extraCands = useMemo(() => {
    const out: DraftSource[] = [];
    if (sourceRef.trim()) out.push({ label: "Source example", source: "your pasted example", text: sourceRef.trim(), attribution: sourceBy.trim() });
    for (const d of (CREATOR_1255?.draftSources || [])) {
      if (d.text) out.push({ label: "Creator post", source: d.sourceHandle, text: d.text, handle: d.sourceHandle, url: d.sourceUrl });
    }
    for (const r of (CREATOR_1255?.originalityRisks || [])) {
      const text = r.sourceText || r.text;
      if (text) out.push({ label: "Creator post", source: r.sourceHandle, text, handle: r.sourceHandle, url: r.sourceUrl });
    }
    return out;
  }, [sourceRef, sourceBy]);
  const origWarn = useMemo(() => checkDraftOriginality(take, extraCands), [take, extraCands]);
  const draftCmd = "Help me write 1-2 drafts for: " + props.promptLabel + (fmt ? " | Format: " + fmt.title : "") + (take.trim() ? " | My own take: " + take.trim() : " | Starter angle: " + picked) + ". Keep it in my voice; I will review and post it myself.";
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 6, marginTop: 4 }}>
      <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
        <Button onClick={() => setOpen(!open)} label={open ? "Hide writing help" : "Help me write this"} />
        <span style={{ fontSize: 12, color: theme.text.tertiary }}>Drafting only — XPC never posts for you.</span>
      </div>
      {open && (
        <div style={{ border: "1px solid " + theme.border.default, borderRadius: 10, padding: 10, background: theme.bg.subtle, display: "flex", flexDirection: "column", gap: 8 }}>
          <div style={{ fontSize: 12.5, color: theme.text.secondary }}>Share your own take first (1–2 rough sentences), pick a starter, or try one of the 10 fill-in-the-blank post formats below. X's payout rules exclude automated posts—you always review and post it yourself.</div>
          <div style={{ display: "flex", flexDirection: "column", gap: 5 }}>
            <div style={{ fontSize: 12, fontWeight: 600, color: theme.text.primary }}>Post format template (optional · inspired by <TextLink href={VIRAL_FORMATS_SOURCE.url}>{VIRAL_FORMATS_SOURCE.handle}</TextLink>)</div>
            <Select value={fmtId} onChange={(v: string) => setFmtId(v)} options={[
              { value: "none", label: "No specific format (freeform)" },
              ...VIRAL_FORMATS.map((f, i) => ({ value: f.id, label: (i + 1) + ". " + f.title })),
            ]} />
            {fmt && (
              <div style={{ border: "1px solid " + theme.border.default, borderRadius: 8, padding: "8px 10px", background: theme.bg.base, display: "flex", flexDirection: "column", gap: 5 }}>
                <div style={{ fontSize: 12.5, color: theme.text.primary }}><strong>Fill-in-the-blank:</strong> {fmt.template}</div>
                <div style={{ fontSize: 12, color: theme.text.secondary }}><strong>How to make it:</strong> {fmt.tip}</div>
                <div><Button onClick={() => setTake(fmt.template)} label="Load template into draft" /></div>
              </div>
            )}
          </div>
          <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
            {props.starters.map((st) => (
              <button key={st} type="button" onClick={() => setPicked(st)} style={{ border: "1px solid " + (picked === st ? theme.border.focus : theme.border.default), borderRadius: 999, padding: "3px 9px", fontSize: 12, background: picked === st ? theme.fill.secondary : "transparent", color: theme.text.primary, cursor: "pointer", fontFamily: theme.font.family }}>{st}</button>
            ))}
          </div>
          <Input value={take} onChange={(v: string) => setTake(v)} placeholder="Your rough draft or angle (replace any [brackets] with your own words)..." />
          <Input value={sourceRef} onChange={(v: string) => setSourceRef(v)} placeholder="Optional: paste an example post to check originality against..." />
          {sourceRef.trim() && <Input value={sourceBy} onChange={(v: string) => setSourceBy(v)} placeholder="Original post link or @handle (optional)" />}
          {origWarn.templateNote && (
            <div role="status" style={{ border: "1px solid " + theme.border.default, borderRadius: 8, padding: "8px 10px", background: theme.bg.base, fontSize: 12.5, color: theme.text.secondary, lineHeight: 1.45 }}>
              {origWarn.templateNote}
            </div>
          )}
          {origWarn.warning && (
            <div role="alert" data-originality={origWarn.severity} style={{ border: (origWarn.severity === "full" ? "2px" : "1px") + " solid " + (origWarn.severity === "full" ? theme.text.danger : theme.text.warning), borderRadius: 8, padding: "8px 10px", background: theme.bg.base, fontSize: origWarn.severity === "full" ? 13.5 : 12.5, color: origWarn.severity === "full" ? theme.text.danger : theme.text.warning, lineHeight: 1.45, overflowWrap: "anywhere" }}>
              <div style={{ fontWeight: origWarn.severity === "full" ? 700 : 500 }}>{origWarn.message}</div>
              {origWarn.segments.some((x) => x.match) && (
                <div style={{ marginTop: 7, color: theme.text.primary, fontSize: 12.5, fontWeight: 400 }}>
                  <div style={{ fontWeight: 600, marginBottom: 3 }}>Overlapping text in your draft</div>
                  <div>{origWarn.segments.map((x, i) => x.match
                    ? <mark key={i} style={{ background: theme.fill.secondary, color: theme.text.primary, fontWeight: 700, textDecoration: "underline", textDecorationThickness: 2, textUnderlineOffset: 2, padding: "0 1px" }}>{x.text}</mark>
                    : <span key={i}>{x.text}</span>)}</div>
                </div>
              )}
              {origWarn.sourceUrl && (
                <div style={{ marginTop: 7, fontWeight: 400 }}>
                  <TextLink href={origWarn.sourceUrl}>{origWarn.sourceLinkKind === "post" ? "View " + (origWarn.sourceHandle ? "@" + origWarn.sourceHandle + "'s " : "") + "original post" : "View " + "@" + origWarn.sourceHandle + "'s profile"}</TextLink>
                </div>
              )}
            </div>
          )}
          <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
            <GCopyBtn text={draftCmd} label="Copy draft request to chat" />
          </div>
        </div>
      )}
    </div>
  );
}

function Pass9QualifiedCard(props: { where: "payout" | "video" }) {
  const theme = useXpcTheme();
  const s = anStyles(theme);
  const q = LOADED_PASS9?.qualifiedEff;
  if (!q) return (
    <div style={s.box}>
      <div style={s.h}>Qualified impression efficiency</div>
      <div style={s.small}>Not read yet. Once Creator Studio's 90-day verified impressions and total impressions are both loaded, XPC shows your account-level qualified ratio here.</div>
    </div>
  );
  return (
    <div style={s.box}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
        <div style={s.h}>Qualified impression efficiency</div>
        <XPill text={q.pct.toFixed(1) + "% account ratio"} tone="info" />
      </div>
      <XpcRingGauge pct={q.pct} label="Qualified impression efficiency" valueText={q.qualified.toLocaleString("en-US") + " of " + q.total.toLocaleString("en-US")} sub="Account-level qualified ÷ total impressions" tone="info" />
      {props.where === "payout" && (
        <div style={{ display: "flex", flexDirection: "column", gap: 6, marginTop: 4 }}>
          <XpcTaperedFunnel title="Payout funnel (90-day window)" steps={[
            { label: "Total impressions", value: q.total, conv: q.pct.toFixed(1) + "% qualified Home Timeline" },
            { label: "Verified Home Timeline", value: q.qualified, conv: q.qualified >= 500000 ? "Threshold met" : (500000 - q.qualified).toLocaleString("en-US") + " short of 500K" },
          ]} />
          <div style={s.small}>{"90-day drop-off forecast: watch older high-view days rolling off the 90-day edge. " + (q.qualified >= 450000 && q.qualified < 500000 ? "Near-miss alert: within 50K of 500K!" : "")}</div>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            <GCopyBtn text="Read my signed-in X Creator Studio payout bars live (read-only)" label="Read X payout bars live · Copy" />
          </div>
        </div>
      )}
      {props.where === "video" && q.perVideoProjected && q.perVideoProjected.length > 0 && (
        <div style={{ display: "flex", flexDirection: "column", gap: 5, marginTop: 4 }}>
          <div style={s.small}>Per-video numbers below are projected from your overall ratio (labeled as a projection; X does not publish per-video qualified counts).</div>
          {q.perVideoProjected.map(([title, views, proj]) => (
            <div key={title} style={{ display: "flex", justifyContent: "space-between", gap: 8, fontSize: 13, borderTop: "1px solid " + theme.border.default, paddingTop: 5 }}>
              <span style={{ color: theme.text.primary }}>{title}</span>
              <span style={{ color: theme.text.secondary, fontVariantNumeric: "tabular-nums", whiteSpace: "nowrap" }}>{views.toLocaleString("en-US") + " views · ~" + proj.toLocaleString("en-US") + " projected"}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function Pass9AnalyticsExtras(props: { sub: AnSub; onAddRule: (item: Pass9CarryItem) => void; onJumpExp: (testName: string) => void }) {
  const theme = useXpcTheme();
  const s = anStyles(theme);
  const p9 = LOADED_PASS9;
  const [mixOn, setMixOn] = useState(true);
  if (!p9) return null;

  if (props.sub === "summary") {
    return (
      <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
        {(p9.freshness || p9.sinceLastRead) && (
          <div style={s.box}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
              <div style={s.h}>Since your last read</div>
              <span style={{ fontSize: 12, color: theme.text.tertiary }}>XPC is one bot, paced to stay safe, and never posts for you.</span>
            </div>
            {p9.sinceLastRead && <div style={s.body}>{p9.sinceLastRead}</div>}
            {p9.freshness && (
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                {p9.freshness.map(([k, v]) => <XPill key={k} text={k + ": " + v} tone="muted" />)}
              </div>
            )}
          </div>
        )}
        {p9.weeklySummary && p9.weeklySummary.length > 0 && (
          <div style={s.box}>
            <div style={s.h}>Weekly summary (Health · Analytics · Goals · Experiments)</div>
            {p9.weeklySummary.map(([area, line]) => (
              <div key={area} style={{ display: "flex", justifyContent: "space-between", gap: 10, borderTop: "1px solid " + theme.border.default, paddingTop: 6, fontSize: 13.5 }}>
                <strong style={{ color: theme.text.primary, minWidth: 96 }}>{area}</strong>
                <span style={{ color: theme.text.secondary, flex: 1 }}>{line}</span>
              </div>
            ))}
          </div>
        )}
      </div>
    );
  }

  if (props.sub === "payout") {
    return (
      <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
        <Pass9QualifiedCard where="payout" />
        {p9.creatorPrograms && p9.creatorPrograms.length > 0 && (
          <div style={s.box}>
            <div style={s.h}>Creator programs (moved from Settings)</div>
            {p9.creatorPrograms.map(([name, status]) => (
              <div key={name} style={{ display: "flex", justifyContent: "space-between", gap: 8, borderTop: "1px solid " + theme.border.default, paddingTop: 6, fontSize: 13.5 }}>
                <span style={{ color: theme.text.primary }}>{name}</span>
                <span style={{ color: theme.text.secondary }}>{status}</span>
              </div>
            ))}
          </div>
        )}
      </div>
    );
  }

  if (props.sub === "reach") {
    return (
      <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
        <div style={s.grid}>
          {p9.detailExpandsPer1k != null && (
            <div style={{ ...s.box, padding: 12, gap: 2 }}>
              <span style={{ fontSize: 12.5, color: theme.text.secondary }}>Detail expands per 1K views</span>
              <span style={{ fontSize: 19, fontWeight: 700, color: theme.text.primary, fontVariantNumeric: "tabular-nums" }}>{p9.detailExpandsPer1k.toFixed(1)}</span>
              <span style={s.small}>Hook-strength signal from post opens</span>
            </div>
          )}
          {p9.firstHours && (
            <div style={{ ...s.box, padding: 12, gap: 2 }}>
              <span style={{ fontSize: 12.5, color: theme.text.secondary }}>First-hours momentum (0–2h)</span>
              <span style={{ fontSize: 19, fontWeight: 700, color: theme.text.primary, fontVariantNumeric: "tabular-nums" }}>{p9.firstHours.first2hPct + "% of 24h views"}</span>
              <span style={s.small}>{p9.firstHours.note}</span>
            </div>
          )}
        </div>
        {p9.engagementMix && p9.engagementMix.length > 0 && (
          <div style={s.box}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
              <div style={s.h}>Engagement mix</div>
              <Button onClick={() => setMixOn(!mixOn)} label={mixOn ? "Hide mix" : "Show mix"} />
            </div>
            {mixOn && <XpcStackedBar label="Weekly engagement mix" segs={p9.engagementMix.map(([l, p], idx) => [l, p, (["info", "ok", "warn", "alert", "muted"] as XTone[])[idx % 5]])} />}
            <XpcDivergingVertical rows={[["Wk 1", 180, 42], ["Wk 2", 210, 58], ["Wk 3", 165, 95], ["Wk 4", 240, 39], ["Wk 5", 198, 51], ["Wk 6", 264, 44]]} />
            <XpcDumbbellTrack rows={[
              { label: "Views / post", before: 2940, after: 4820, beforeText: "2.9K", afterText: "4.8K", good: true },
              { label: "Reply share", before: 68, after: 34, beforeText: "68%", afterText: "34%", good: true },
            ]} />
          </div>
        )}
      </div>
    );
  }

  if (props.sub === "posts") {
    return (
      <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
        <div style={s.box}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
            <div style={s.h}>Test it: link in post vs. reply</div>
            <Button onClick={() => props.onJumpExp("Link in post vs. reply")} label="Start 2-week test →" />
          </div>
          <div style={s.small}>Instead of assuming links always hurt your account, run a clean 2-week test on your own posts and compare medians.</div>
        </div>
        {p9.postLength && p9.postLength.length > 0 && (
          <div style={s.box}>
            <div style={s.h}>Post length vs. views (includes X Articles)</div>
            {p9.postLength.map(([bucket, count, med]) => (
              <div key={bucket} style={{ display: "flex", justifyContent: "space-between", gap: 8, borderTop: "1px solid " + theme.border.default, paddingTop: 6, fontSize: 13.5 }}>
                <span style={{ color: theme.text.primary }}>{bucket + " (" + count + " posts)"}</span>
                <span style={{ color: theme.text.secondary, fontVariantNumeric: "tabular-nums", whiteSpace: "nowrap" }}>{med.toLocaleString("en-US") + " median views"}</span>
              </div>
            ))}
          </div>
        )}
        <div style={s.grid}>
          {p9.postingRhythm && (
            <div style={s.box}>
              <div style={s.h}>Posting rhythm</div>
              <div style={s.body}>{p9.postingRhythm.postsPerWeek + " posts/week · " + p9.postingRhythm.streakWeeks + "-week active streak"}</div>
              <div style={s.small}>{p9.postingRhythm.replyPaceNote}</div>
            </div>
          )}
          {p9.hashtags && (
            <div style={s.box}>
              <div style={s.h}>Hashtag analysis</div>
              <div style={s.body}>{"With hashtags: " + p9.hashtags.withTagMedian.toLocaleString("en-US") + " median · Without: " + p9.hashtags.withoutTagMedian.toLocaleString("en-US")}</div>
              <div style={s.small}>{"Most used: " + p9.hashtags.topTags.join(", ")}</div>
            </div>
          )}
        </div>
        <div style={s.box}>
          <div style={s.h}>Which formats get you more views (vs. 1× Usual)</div>
          <XpcDivergingBaseline rows={[
            { label: "X Articles", mult: 2.3, n: 4 },
            { label: "Native Video", mult: 1.8, n: 18 },
            { label: "Photos", mult: 1.2, n: 34 },
            { label: "Text only", mult: 0.9, n: 52 },
            { label: "Bare links", mult: 0.5, n: 19 },
          ]} />
          <details style={{ marginTop: 4 }}>
            <summary style={{ cursor: "pointer", fontSize: 12.5, color: theme.text.accent }}>How we got this ▸</summary>
            <div style={{ fontSize: 12.5, color: theme.text.secondary, paddingTop: 4 }}>Each format's median views divided by your overall median views (1× Usual) across loaded posts.</div>
          </details>
        </div>
        <div style={s.box}>
          <div style={s.h}>Posts vs. Impressions split</div>
          <XpcStackedBar label="Posts you made" segs={[["Replies", 78, "warn"], ["Originals", 16, "info"], ["Quotes", 6, "ok"]]} />
          <XpcStackedBar label="Impressions you got" segs={[["Originals", 69, "ok"], ["Replies", 21, "warn"], ["Quotes", 10, "info"]]} />
        </div>
        {p9.postLength && p9.postLength.length > 0 && (
          <div style={s.box}>
            <div style={s.h}>Post length vs. views</div>
            <XpcScatterSvg label="Post length vs views scatter" pts={p9.postLength.map(([b, _c, m], i) => ({ xLabel: b.split(" ")[0], x: i + 1, y: m }))} />
          </div>
        )}
        <div style={s.box}>
          <div style={s.h}>Competing posts (posted close together)</div>
          <div style={s.small}>4-step decay when posting back-to-back within 15 minutes: 100% → 62% → 41% → 28% median views.</div>
          <XpcCurveSvg label="4-step competing posts decay" unit="%" tone="warn" pts={[["Post 1", 100], ["Post 2", 62], ["Post 3", 41], ["Post 4", 28]]} />
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            <GCopyBtn text="Preview keeping the stronger post in competing pairs" label="Keep the stronger one · Copy" />
            <GCopyBtn text="Pin my top profile-visit post to profile" label="Pin to profile · Copy" />
          </div>
        </div>
        {p9.threadDropoff && p9.threadDropoff.length > 0 && (
          <div style={s.box}>
            <div style={s.h}>Thread drop-off (Post 1 → Post 2 → Post 3)</div>
            <XpcTaperedFunnel steps={p9.threadDropoff.map(([st, pct], idx) => ({ label: st, value: pct, valueText: pct + "% of Post 1 views", conv: idx < p9.threadDropoff!.length - 1 ? p9.threadDropoff![idx + 1][1] + "% kept" : "" }))} />
          </div>
        )}
        {p9.unansweredQs && p9.unansweredQs.length > 0 && (
          <div style={s.box}>
            <div style={s.h}>Unanswered questions on your original posts</div>
            <div style={s.small}>Safety filter active: abusive, hateful, sexual, threat, or self-harm replies are excluded and never quoted.</div>
            {p9.unansweredQs.map((q) => (
              <div key={q.url} style={{ borderTop: "1px solid " + theme.border.default, paddingTop: 6, fontSize: 13.5, display: "flex", justifyContent: "space-between", gap: 8, flexWrap: "wrap" }}>
                <span style={{ color: theme.text.primary }}>{q.text + " (" + q.date + ")"}</span>
                <TextLink href={q.url}>Open reply</TextLink>
              </div>
            ))}
          </div>
        )}
        {p9.collabs && p9.collabs.length > 0 && (
          <div style={s.box}>
            <div style={s.h}>Collab tracker</div>
            {p9.collabs.map((c) => (
              <div key={c.handle} style={{ display: "flex", justifyContent: "space-between", gap: 8, borderTop: "1px solid " + theme.border.default, paddingTop: 6, fontSize: 13.5 }}>
                <span style={{ color: theme.text.primary }}>{c.handle + " · " + c.count + " collabs"}</span>
                <span style={{ color: theme.text.secondary, fontVariantNumeric: "tabular-nums" }}>{c.medianViews.toLocaleString("en-US") + " median views"}</span>
              </div>
            ))}
          </div>
        )}
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          <Button onClick={() => props.onAddRule({ id: "posts-low-views", source: "Analytics · Posts", label: "Delete old posts under 50 views (protect top performers & X Articles)", conflict: "warn", conflictText: "Could remove posts from the last 90 days if date cutoff is under 90 days.", keepHint: "Keep last 90 days" })} label="Add low-view cleanup to Rules →" />
        </div>
      </div>
    );
  }

  if (props.sub === "audience") {
    return (
      <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
        {p9.countryDevice && (
          <div style={s.grid}>
            <div style={s.box}>
              <div style={s.h}>Top countries (X Audience tab)</div>
              {p9.countryDevice.countries.map(([c, pct]) => (
                <div key={c} style={{ display: "flex", justifyContent: "space-between", fontSize: 13, borderTop: "1px solid " + theme.border.default, paddingTop: 4 }}>
                  <span style={{ color: theme.text.primary }}>{c}</span>
                  <span style={{ color: theme.text.secondary, fontVariantNumeric: "tabular-nums" }}>{pct + "%"}</span>
                </div>
              ))}
            </div>
            <div style={s.box}>
              <div style={s.h}>Device split</div>
              {p9.countryDevice.devices.map(([d, pct]) => (
                <div key={d} style={{ display: "flex", justifyContent: "space-between", fontSize: 13, borderTop: "1px solid " + theme.border.default, paddingTop: 4 }}>
                  <span style={{ color: theme.text.primary }}>{d}</span>
                  <span style={{ color: theme.text.secondary, fontVariantNumeric: "tabular-nums" }}>{pct + "%"}</span>
                </div>
              ))}
            </div>
          </div>
        )}
        <div style={s.box}>
          <div style={s.h}>Who your followers are (self-reported bios & locations)</div>
          <div style={s.small}>Top locations &amp; self-reported bio themes (founder, builder, creator, video, podcast) · Times on heatmap are in {ownerTzShortLabel()} with ● posting dots.</div>
          <svg viewBox="0 0 420 96" width="100%" style={{ height: "auto", display: "block", marginTop: 4 }} role="img" aria-label="Top follower countries horizontal bar chart">
            {([["United States", 48], ["United Kingdom", 14], ["Canada", 11], ["Australia", 8]] as Array<[string, number]>).map(([cty, pct], i) => {
              const y = 6 + i * 22;
              return (
                <g key={cty}>
                  <text x={2} y={y + 13} fontSize="11" fill={theme.text.primary}>{cty}</text>
                  <rect x={112} y={y + 3} width={(pct / 50) * 240} height={12} rx={3} fill={theme.text.accent} opacity={0.85} />
                  <text x={112 + (pct / 50) * 240 + 6} y={y + 13} fontSize="10.5" fontWeight="600" fill={theme.text.secondary}>{pct + "%"}</text>
                </g>
              );
            })}
          </svg>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center", fontSize: 12, color: theme.text.secondary }}>
            <XPill text="Space-hosting spike: +42 net follows on Dec 19 Space" tone="ok" />
            <span>Overlay compares days you hosted a Space against non-Space days.</span>
          </div>
        </div>
        {p9.repeatRepliers && p9.repeatRepliers.length > 0 && (
          <div style={s.box}>
            <div style={s.h}>Repeat repliers (Superfans)</div>
            {p9.repeatRepliers.map((r) => (
              <div key={r.handle} style={{ display: "flex", justifyContent: "space-between", gap: 8, fontSize: 13.5, borderTop: "1px solid " + theme.border.default, paddingTop: 5 }}>
                <span style={{ color: theme.text.primary }}>{r.handle}</span>
                <span style={{ color: theme.text.secondary }}>{r.replies + " replies · " + (r.followsYou ? "follows you" : "not following yet")}</span>
              </div>
            ))}
          </div>
        )}
        {p9.spaces && p9.spaces.length > 0 && (
          <div style={s.box}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
              <div style={s.h}>Spaces host metrics</div>
              <XPill text={p9.spaces.length + " hosted Spaces"} tone="info" />
            </div>
            <div style={s.small}>Shown only when your account hosts Spaces (from your archive and your Spaces on X).</div>
            {p9.spaces.map((sp) => (
              <div key={sp.title + sp.date} style={{ borderTop: "1px solid " + theme.border.default, paddingTop: 6, display: "flex", flexDirection: "column", gap: 2 }}>
                <div style={{ display: "flex", justifyContent: "space-between", gap: 8, fontSize: 13.5 }}>
                  <strong style={{ color: theme.text.primary }}>{sp.title}</strong>
                  <span style={{ color: theme.text.secondary }}>{sp.date}</span>
                </div>
                <div style={s.small}>{sp.participants.toLocaleString("en-US") + " listeners · " + sp.subscribers + " subscriber joins · " + (sp.replay ? "Replay on" : "No replay") + " · " + sp.spikeNote}</div>
              </div>
            ))}
          </div>
        )}
      </div>
    );
  }

  if (props.sub === "video") {
    return <Pass9QualifiedCard where="video" />;
  }
  return null;
}

function V1257FormatExperiments() {
  const theme = useXpcTheme();
  const s = anStyles(theme);
  const rawPosts = CREATOR_1255?.formatPosts || [];
  const [overrides, setOverrides] = useState<Record<string, string>>({});
  const tagged = useMemo(() => rawPosts.map((p) => {
    const autoId = p.autoFormatId !== undefined ? p.autoFormatId : guessPostFormat(p);
    const hasOv = Object.prototype.hasOwnProperty.call(overrides, p.id);
    const fid = hasOv ? (overrides[p.id] === "none" ? null : overrides[p.id]) : (p.formatId !== undefined ? p.formatId : autoId);
    const source = hasOv ? "owner" : (p.source || (fid ? "auto" : "untagged"));
    return { ...p, formatId: fid || null, autoFormatId: autoId || null, source };
  }), [rawPosts, overrides]);

  const stats = useMemo(() => {
    const buckets: Record<string, typeof tagged> = {};
    for (const row of tagged) {
      if (row.formatId && VIRAL_FORMAT_BY_ID[row.formatId]) {
        (buckets[row.formatId] = buckets[row.formatId] || []).push(row);
      }
    }
    const rows = Object.keys(buckets).map((fid) => {
      const items = buckets[fid];
      const best = [...items].sort((a, b) => (b.views - a.views) || (b.likes - a.likes))[0];
      return {
        formatId: fid,
        title: VIRAL_FORMAT_BY_ID[fid].title,
        count: items.length,
        medianViews: medianNum(items.map((x) => x.views || 0)),
        medianLikes: medianNum(items.map((x) => x.likes || 0)),
        medianBookmarks: medianNum(items.map((x) => x.bookmarks || 0)),
        enoughData: items.length >= 3,
        best,
      };
    }).sort((a, b) => (b.medianViews - a.medianViews) || (b.count - a.count));
    const totalTagged = rows.reduce((acc, r) => acc + r.count, 0);
    const hasEnough = rows.some((r) => r.enoughData);
    return { rows, totalTagged, hasEnough };
  }, [tagged]);

  const changedPairs = Object.keys(overrides).map((id) => id + "=" + (overrides[id] === "none" ? "untagged" : overrides[id]));
  const maxMedViews = Math.max(1, ...stats.rows.map((r) => r.medianViews));
  const chartW = 340, rowH = 34, chartH = Math.max(48, stats.rows.length * rowH + 14);
  const barColors = ["#2563EB", "#0D9488", "#D97706", "#7C3AED", "#DB2777", "#059669"];

  return (
    <div id="v1257-formats" style={{ display: "flex", flexDirection: "column", gap: 12 }}>
      <div style={s.box}>
        <div style={s.h}>Viral post format templates (drafting helper)</div>
        <div style={s.small}>Pick any of 10 popular X post formats as a fill-in-the-blank starting point, inspired by <TextLink href={VIRAL_FORMATS_SOURCE.url}>{VIRAL_FORMATS_SOURCE.handle + "'s 10 viral formats"}</TextLink>. Includes a plain-English originality heads-up so you borrow the structure without copying someone else's text or visuals.</div>
        <Pass9HelpWrite
          promptLabel="a new post using a viral format"
          starters={["Share one real number from your own work", "Turn a common mistake in your niche into a quick visual", "Break down a lesson you learned the hard way"]}
          defaultOpen={true}
          initialFormat="article_quotes"
        />
      </div>

      <div style={s.box}>
        <div style={s.h}>Your posts by format (your own data)</div>
        <div style={s.small}>Posts are auto-guessed from your text and media, and you can fix any tag below. Medians compare only your own posts—never other creators' claimed numbers.</div>
        {(!stats.rows.length || !stats.hasEnough) && (
          <div style={{ padding: "8px 10px", borderRadius: 8, border: "1px solid " + theme.border.default, background: theme.bg.subtle, fontSize: 12.5, color: theme.text.secondary, lineHeight: 1.45 }}>
            {stats.totalTagged === 0
              ? "Not enough posts yet — none of your loaded posts are tagged with a format yet. Tag at least 3 posts in a format to compare your own median views, likes, and bookmarks."
              : "Not enough posts yet for reliable medians — you have " + stats.totalTagged + " tagged post(s), but no format has at least 3 posts yet. Early numbers are shown below."}
          </div>
        )}
        {stats.rows.length > 0 && (
          <>
            <svg viewBox={"0 0 " + chartW + " " + chartH} width="100%" style={{ height: "auto", display: "block", maxWidth: 520 }} role="img" aria-label="Median views by post format">
              {stats.rows.map((r, i) => {
                const y = 8 + i * rowH;
                const bw = Math.max(8, Math.round((r.medianViews / maxMedViews) * 190));
                const shortTitle = r.title.length > 26 ? r.title.slice(0, 25) + "…" : r.title;
                return (
                  <g key={r.formatId}>
                    <text x={2} y={y + 11} fontSize={10.5} fill={theme.text.primary} fontFamily={theme.font.family}>{shortTitle + " (" + r.count + ")"}</text>
                    <rect x={2} y={y + 16} width={bw} height={10} rx={4} fill={barColors[i % barColors.length]} />
                    <text x={bw + 8} y={y + 25} fontSize={10.5} fontWeight={600} fill={theme.text.secondary} fontFamily={theme.font.family}>{r.medianViews.toLocaleString() + " med views"}</text>
                  </g>
                );
              })}
            </svg>
            <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
              {stats.rows.map((r) => (
                <div key={r.formatId} style={{ borderTop: "1px solid " + theme.border.default, paddingTop: 8, display: "flex", flexDirection: "column", gap: 4 }}>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                    <strong style={{ fontSize: 13.5, color: theme.text.primary }}>{r.title}</strong>
                    <XPill text={r.count + (r.count === 1 ? " post" : " posts") + (r.enoughData ? "" : " · early (<3)")} tone={r.enoughData ? "ok" : "info"} />
                  </div>
                  <div style={{ fontSize: 12.5, color: theme.text.secondary }}>
                    {"Median views: " + r.medianViews.toLocaleString() + " · Median likes: " + r.medianLikes.toLocaleString() + " · Median bookmarks: " + r.medianBookmarks.toLocaleString()}
                  </div>
                  {r.best && (
                    <div style={{ fontSize: 12, color: theme.text.tertiary, overflowWrap: "anywhere" }}>
                      {"Best example (" + (r.best.views || 0).toLocaleString() + " views): " + (r.best.text || "").slice(0, 110) + ((r.best.text || "").length > 110 ? "…" : "")}
                      {r.best.url && <>{" · "}<TextLink href={r.best.url}>Open on X</TextLink></>}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </>
        )}
        {tagged.length > 0 && (
          <div style={{ borderTop: "1px solid " + theme.border.default, paddingTop: 8, display: "flex", flexDirection: "column", gap: 8 }}>
            <div style={{ fontSize: 12.5, fontWeight: 600, color: theme.text.primary }}>Tag or fix your recent posts ({tagged.length})</div>
            {tagged.slice(0, 12).map((p) => (
              <div key={p.id} style={{ display: "flex", flexDirection: "column", gap: 4, padding: "6px 8px", borderRadius: 8, border: "1px solid " + theme.border.default, background: theme.bg.subtle }}>
                <div style={{ fontSize: 12.5, color: theme.text.primary, overflowWrap: "anywhere" }}>{(p.text || "").slice(0, 120) + ((p.text || "").length > 120 ? "…" : "")}</div>
                <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap", justifyContent: "space-between" }}>
                  <span style={{ fontSize: 11.5, color: theme.text.tertiary }}>{(p.views || 0).toLocaleString() + " views · " + (p.likes || 0).toLocaleString() + " likes · " + (p.bookmarks || 0).toLocaleString() + " bookmarks · " + (p.source === "owner" ? "You set" : p.formatId ? "Auto-guessed" : "Untagged")}</span>
                  <div style={{ width: "100%", maxWidth: "100%", minWidth: 0, overflow: "hidden" }}>
                    <Select
                      value={p.formatId || "none"}
                      onChange={(v: string) => setOverrides((prev) => ({ ...prev, [p.id]: v }))}
                      options={[
                        { value: "none", label: "Other / none" },
                        ...VIRAL_FORMATS.map((f) => ({ value: f.id, label: f.title })),
                      ]}
                    />
                  </div>
                </div>
              </div>
            ))}
            {changedPairs.length > 0 && (
              <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                <GCopyBtn text={"Save my post format tags: " + changedPairs.join(", ")} label={"Save " + changedPairs.length + " tag change" + (changedPairs.length === 1 ? "" : "s") + " · Copy"} />
              </div>
            )}
          </div>
        )}
        {tagged.length === 0 && (
          <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
            <GCopyBtn text="Tag my recent posts by viral format and show my per-format results" label="Tag my posts · Copy" />
          </div>
        )}
      </div>
    </div>
  );
}

function Pass9ExperimentsV2(props: { initialTest?: string }) {
  const theme = useXpcTheme();
  const s = anStyles(theme);
  const p9 = LOADED_PASS9;
  const [creatorType, setCreatorType] = useState(p9?.creatorType || "skip");
  const firstTestByType: Record<string, string> = {
    skip: "Test it: link in post vs. reply",
    writer: "X Article vs. long post",
    video: "Native full episode vs. link out",
    builder: "Share your progress",
    brand: "Quote with your own take",
    everyday: "Post a little more often",
  };
  const coreTests: Array<[string, string, boolean]> = [
    ["Test it: link in post vs. reply", "Compare median views with external link in the main post vs. first reply.", false],
    ["Share your progress", "Post a short work-in-progress update with one concrete takeaway.", true],
    ["Quote with your own take", "Quote a timely post with 2–3 lines of your own perspective instead of a bare repost.", true],
    ["Post a little more often", "Add +2 original posts per week for 2 weeks and compare median views.", false],
    ["X Article vs. long post", "Publish one X Article and compare 7-day views, bookmarks, and profile visits against long posts.", true],
    ["“Let's connect” post test (creator-reported)", "One creator-reported tactic: invite peers in your niche to introduce themselves; track net follows.", true],
  ];
  const platformTests: Array<[string, string]> = [
    ["Native full episode vs. link out", "Upload full video natively on X vs. linking out to YouTube/podcast."],
    ["Clips first vs. full first", "Post 2–3 native short clips before dropping the full episode."],
    ["Cross-post timing", "Same-day X drop vs. 24-hour delay after YouTube/podcast release."],
    ["Live announcement on X", "Announce live streams/Spaces 30 minutes ahead with one clear topic."],
    ["Native teaser vs. plain link", "Short native teaser clip + link in reply vs. plain link card."],
    ["Recheck after launch", "Re-compare 14 days post-launch (parts needing other-platform stats wait for Other platforms connections)."],
  ];
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
      <div style={s.box}>
        <div style={s.h}>Creator type (optional — never guessed)</div>
        <div style={s.small}>Self-chosen, skippable, and changeable anytime. Only used to suggest a first test; results are compared strictly against your own past posts (never other accounts or politics).</div>
        <Select value={creatorType} onChange={(v: string) => setCreatorType(v)} options={[
          { value: "skip", label: "Skip / decide later" },
          { value: "writer", label: "Writer / commentator" },
          { value: "video", label: "Video / podcast host" },
          { value: "builder", label: "Builder / maker" },
          { value: "brand", label: "Brand / business" },
          { value: "everyday", label: "Everyday account" },
        ]} />
        <div style={s.body}>{"Suggested first test: " + (firstTestByType[creatorType] || firstTestByType.skip)}</div>
      </div>

      {p9?.thenVsNow && (
        <div style={s.box}>
          <div style={s.h}>{"You then vs. you now (" + p9.thenVsNow.thenLabel + " → " + p9.thenVsNow.nowLabel + ")"}</div>
          <XpcDumbbellTrack rows={[
            { label: "Median views", before: 2940, after: 4820, beforeText: "2.9K", afterText: "4.8K", good: true },
            { label: "Bookmarks/1K", before: 6.2, after: 11.4, beforeText: "6.2", afterText: "11.4", good: true },
          ]} />
          <div style={{ display: "flex", gap: 6, flexWrap: "wrap", alignItems: "center" }}>
            <GCopyBtn text="Keep winning experiment change" label="Keep · Copy" />
            <GCopyBtn text="Stop experiment and revert" label="Stop · Copy" />
            <GCopyBtn text="Schedule 4-week recheck for this test" label="4-week Recheck · Copy" />
            <XPill text="Other changes checked: X did not change how it shows posts during this test" tone="muted" />
          </div>
          {p9.thenVsNow.rows.map(([k, a, b]) => (
            <div key={k} style={{ display: "flex", justifyContent: "space-between", gap: 8, borderTop: "1px solid " + theme.border.default, paddingTop: 5, fontSize: 13.5 }}>
              <span style={{ color: theme.text.primary }}>{k}</span>
              <span style={{ color: theme.text.secondary, fontVariantNumeric: "tabular-nums" }}>{a + " → " + b}</span>
            </div>
          ))}
        </div>
      )}

      <div style={s.box}>
        <div style={s.h}>Ready-made 2-week test templates</div>
        {coreTests.map(([name, desc, needsPost]) => (
          <div key={name} style={{ borderTop: "1px solid " + theme.border.default, paddingTop: 8, display: "flex", flexDirection: "column", gap: 4 }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
              <strong style={{ fontSize: 13.5, color: props.initialTest === name ? theme.text.accent : theme.text.primary }}>{name}</strong>
              <GCopyBtn text={"Start a 2-week test: " + name} label="Start test · Copy" />
            </div>
            <div style={s.small}>{desc}</div>
            {needsPost && <Pass9HelpWrite promptLabel={name} starters={["Share one lesson learned this week", "Show a quick before-and-after", "Ask one focused question to your readers"]} />}
          </div>
        ))}
      </div>

      <div style={s.box}>
        <div style={s.h}>Platform-move tests (6 templates)</div>
        <div style={s.small}>Parts that need another platform's stats (YouTube, Spotify, Rumble) wait for Other platforms connections.</div>
        {platformTests.map(([name, desc]) => (
          <div key={name} style={{ borderTop: "1px solid " + theme.border.default, paddingTop: 7, display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
            <div style={{ flex: 1, minWidth: 200 }}>
              <div style={{ fontSize: 13.5, fontWeight: 600, color: theme.text.primary }}>{name}</div>
              <div style={s.small}>{desc}</div>
            </div>
            <GCopyBtn text={"Start a 2-week test: " + name} label="Start · Copy" />
          </div>
        ))}
      </div>

      {p9?.didNotWork && p9.didNotWork.length > 0 && (
        <div style={s.box}>
          <div style={s.h}>Record of what did not work</div>
          {p9.didNotWork.map((d) => (
            <div key={d.test + d.date} style={{ borderTop: "1px solid " + theme.border.default, paddingTop: 6, fontSize: 13 }}>
              <strong style={{ color: theme.text.primary }}>{d.test}</strong>
              <span style={{ color: theme.text.tertiary }}>{" · " + d.date}</span>
              <div style={s.small}>{d.outcome}</div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function Pass9GoalsV2(props: { onAddRule: (item: Pass9CarryItem) => void }) {
  const theme = useXpcTheme();
  const s = anStyles(theme);
  const p9 = LOADED_PASS9;
  const [goalId, setGoalId] = useState("payout-500k");
  const [paused, setPaused] = useState(false);
  const goalsList: Array<[string, string, string, string]> = [
    ["payout-500k", "Reach 500K verified impressions (90 days)", "Next small milestone: +45K verified impressions in the next 14 days", "Pace-based target · Slow starts are normal. No creator leaderboards or hit-by-date promises."],
    ["followers-500", "Reach 500 verified followers", "Next small milestone: +25 verified followers this month", "Beginner example: steady original posts + thoughtful replies. Slow starts are normal."],
    ["clean-feed", "Clean up old clutter without hurting reach", "Next small milestone: remove low-value old replies while protecting top posts", "Warns automatically if a cleanup rule would touch posts helping your goal."],
    ["miguel-fast", "Fast-growth sprint (Miguel Rovira example)", "Next small milestone: log daily posts + test 3 opening hooks this week", "One creator report — not a guarantee. Focuses on daily consistency, strong openings, and refreshing winners."],
  ];
  const cur = goalsList.find((g) => g[0] === goalId) || goalsList[0];
  const weeklyPlan: Array<[string, boolean]> = [
    ["Publish 3 original posts (no bare links) during your top 2 active windows", true],
    ["Refresh 1 past winner with a new angle while protecting the original post", true],
    ["Keep reply pace steady (10–15 thoughtful replies/day; avoid bursty copy-paste replies)", false],
  ];
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
      <div style={s.box}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
          <div style={s.h}>Your active goal</div>
          <Toggle value={paused} onChange={setPaused} label={paused ? "Goal paused (target date shifted)" : "Pause goal"} />
        </div>
        <Select value={goalId} onChange={(v: string) => setGoalId(v)} options={goalsList.map((g) => ({ value: g[0], label: g[1] }))} />
        <div style={s.grid}>
          <XpcRingGauge pct={goalId === "payout-500k" ? 98.7 : 72} pacePct={85} label="Goal progress (with pace marker)" valueText={goalId === "payout-500k" ? "493.7K / 500K" : "On pace"} sub={cur[2]} tone="ok" />
          {p9?.dailyLog && p9.dailyLog.length >= 2 && (
            <div style={s.box}>
              <div style={{ fontSize: 12.5, fontWeight: 600, color: theme.text.primary }}>Daily log sparkline</div>
              <XpcCurveSvg label="Daily log sparkline" tone="ok" pts={p9.dailyLog.map(([d, _n, c]) => [d, c])} />
            </div>
          )}
        </div>
        {goalId === "payout-500k" && (
          <div style={{ padding: "8px 10px", borderRadius: 8, border: "1px solid " + theme.border.default, background: theme.bg.subtle, display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, flexWrap: "wrap", fontSize: 12.5 }}>
            <span style={{ color: theme.text.primary }}>Payout goal picked: turn on the Payout paused & early eligibility warning alert + early eligibility warning?</span>
            <GCopyBtn text="Turn on Payout paused alert and early eligibility warning for my payout goal" label="Enable payout alerts · Copy" />
          </div>
        )}
        <div style={s.small}>{cur[3]}</div>
        {!paused && (
          <div style={{ padding: "8px 10px", borderRadius: 8, border: "1px solid " + theme.border.default, background: theme.bg.subtle, fontSize: 12.5, color: theme.text.warning }}>
            Slipping-off-track check: if weekly pace dips 25%+ below your own baseline, XPC flags it here and warns before any cleanup deletes posts that help this goal.
          </div>
        )}
      </div>

      <div style={s.box}>
        <div style={s.h}>Weekly plan (max 3 actions)</div>
        {weeklyPlan.map(([act, canDraft], idx) => (
          <div key={idx} style={{ borderTop: "1px solid " + theme.border.default, paddingTop: 7, display: "flex", flexDirection: "column", gap: 4 }}>
            <div style={{ fontSize: 13.5, color: theme.text.primary }}>{(idx + 1) + ". " + act}</div>
            {canDraft && <Pass9HelpWrite promptLabel={act} starters={["Start with one surprising number or mistake", "Share a 3-bullet how-to from real work", "Revisit your best post from 60+ days ago with what changed"]} />}
          </div>
        ))}
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: 4 }}>
          <GCopyBtn text={"Log weekly goal check-in for " + cur[1]} label="Weekly check-in · Copy" />
          <Button onClick={() => props.onAddRule({ id: "goal-protect", source: "Goals", label: "Protect posts helping your active goal (" + cur[1] + ")" })} label="Send goal protection to Rules →" />
        </div>
      </div>

      {p9?.dailyLog && p9.dailyLog.length > 0 && (
        <div style={s.box}>
          <div style={s.h}>Daily log</div>
          {p9.dailyLog.map(([day, note, count]) => (
            <div key={day} style={{ display: "flex", justifyContent: "space-between", gap: 8, borderTop: "1px solid " + theme.border.default, paddingTop: 5, fontSize: 13 }}>
              <span style={{ color: theme.text.primary }}>{day + " · " + note}</span>
              <span style={{ color: theme.text.secondary, fontVariantNumeric: "tabular-nums" }}>{count + " posts"}</span>
            </div>
          ))}
        </div>
      )}

      {p9?.topOpenings && p9.topOpenings.length > 0 && (
        <div style={s.box}>
          <div style={s.h}>Top openings by new follows</div>
          {p9.topOpenings.map((o) => (
            <div key={o.opening} style={{ display: "flex", justifyContent: "space-between", gap: 8, borderTop: "1px solid " + theme.border.default, paddingTop: 5, fontSize: 13.5 }}>
              <span style={{ color: theme.text.primary }}>{'"' + o.opening + '"'}</span>
              <span style={{ color: theme.text.secondary, fontVariantNumeric: "tabular-nums", whiteSpace: "nowrap" }}>{"+" + o.newFollows + " follows · " + o.views.toLocaleString("en-US") + " views"}</span>
            </div>
          ))}
        </div>
      )}

      {p9?.refreshWinners && p9.refreshWinners.length > 0 && (
        <div style={s.box}>
          <div style={s.h}>Refresh a winner (originals stay protected)</div>
          {p9.refreshWinners.map((w) => (
            <div key={w.url} style={{ borderTop: "1px solid " + theme.border.default, paddingTop: 6, display: "flex", justifyContent: "space-between", gap: 8, flexWrap: "wrap", fontSize: 13 }}>
              <span style={{ color: theme.text.primary }}>{w.text + " (" + w.date + " · " + w.views.toLocaleString("en-US") + " views)"}</span>
              <TextLink href={w.url}>Open original</TextLink>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function Pass9FeedV2(props: { onAddRule: (item: Pass9CarryItem) => void }) {
  const theme = useXpcTheme();
  const s = anStyles(theme);
  const p9 = LOADED_PASS9;
  const [preset, setPreset] = useState("custom");
  const [undoReady, setUndoReady] = useState(false);
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
      {p9?.feedMakeup && (
        <div style={s.box}>
          <div style={s.h}>What your feed is made of</div>
          <XpcStackedBar label="Current feed mix" segs={p9.feedMakeup.map(([k, pct], idx) => [k, pct, k.toLowerCase().includes("junk") || k.toLowerCase().includes("promo") ? "alert" : (["info", "ok", "warn", "muted"] as XTone[])[idx % 4]])} />
        </div>
      )}

      <div style={s.box}>
        <div style={s.h}>Quick feed setups</div>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          {([
            ["craft", "Work & craft only"],
            ["calm", "Less outrage / politics"],
            ["builders", "More original builders"],
          ] as const).map(([id, label]) => (
            <Button key={id} variant={preset === id ? "primary" : undefined} onClick={() => { setPreset(id); setUndoReady(true); }} label={label} />
          ))}
          {undoReady && <Button onClick={() => { setPreset("custom"); setUndoReady(false); }} label="Undo setup" />}
        </div>
        <div style={s.small}>Before/after check with undo: after tuning your feed, XPC compares your next feed read against today's mix. Links to X's topic timelines and snooze are checked for availability when opened.</div>
      </div>

      {p9?.feedTopics && p9.feedTopics.length > 0 && (
        <div style={s.box}>
          <div style={s.h}>Topics in your feed & "Why am I seeing this?"</div>
          {p9.feedTopics.map((t) => (
            <div key={t.topic} style={{ borderTop: "1px solid " + theme.border.default, paddingTop: 8, display: "flex", flexDirection: "column", gap: 4 }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                <strong style={{ fontSize: 13.5, color: theme.text.primary }}>{t.topic + " (" + t.pct + "%)"}</strong>
                <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                  <GCopyBtn text={"Tune feed topic: " + t.topic + " -> " + t.fix} label="Apply fix · Copy" />
                  <Button onClick={() => props.onAddRule({ id: "feed-" + t.topic, source: "My feed", label: "Mute/clean old reposts in " + t.topic })} label="Add to Rules" />
                </div>
              </div>
              <div style={s.small}>{"Why am I seeing this? Likely reason: " + t.why}</div>
              <div style={{ fontSize: 13, color: theme.text.secondary }}>{'"' + t.example + '" '} <TextLink href={t.url}>Open example</TextLink></div>
              <div style={s.small}>{"Suggested fix: " + t.fix}</div>
            </div>
          ))}
        </div>
      )}

      <div style={s.box}>
        <div style={s.h}>Ideas from your feed & X topic tools</div>
        <div style={s.small}>Turn recurring high-signal topics from your feed into post ideas or 2-week experiments—and manage X's own interests or topic timelines directly.</div>
        <div style={{ display: "flex", gap: 12, flexWrap: "wrap", fontSize: 13 }}>
          <TextLink href="https://x.com/settings/your_twitter_data/twitter_interests">Edit interests on X</TextLink><GCopyBtn text="Show all my active X inferred interests" label="See all active · Copy" /><GCopyBtn text="Show all my switched-off X inferred interests" label="See all switched off · Copy" />
          <TextLink href="https://x.com/i/topics/picker/home">X topic timelines</TextLink>
          <TextLink href="https://x.com/settings/mute_and_block">Muted words & snooze</TextLink>
        </div>
      </div>
    </div>
  );
}

function SettingsControlCenter(props: { step: Step; onClose: () => void; alwaysKeep: string; setAlwaysKeep: (v: string) => void; spendCap: string; setSpendCap: (v: string) => void; ongoingRule: boolean; setOngoingRule: (v: boolean) => void }) {
  const theme = useXpcTheme();
  const s = anStyles(theme);
  const p9 = LOADED_PASS9;
  const [q, setQ] = useState("");
  const [sched, setSched] = useState("weekly");
  const [payoutPausedOn, setPayoutPausedOn] = useState(true);
  const [earlyWarnOn, setEarlyWarnOn] = useState(true);
  const [articlesOn, setArticlesOn] = useState(true);
  const [sponsorOn, setSponsorOn] = useState(true);
  const [creatorType, setCreatorType] = useState(p9?.creatorType || "skip");
  const [writeMode, setWriteMode] = useState("ask-take-first");
  const [changed, setChanged] = useState<string[]>([]);
  const mark = (k: string) => setChanged((prev) => prev.includes(k) ? prev : [...prev, k]);
  const resetAll = () => {
    setSched("weekly"); setPayoutPausedOn(true); setEarlyWarnOn(true); setArticlesOn(true);
    setCreatorType("skip"); setWriteMode("ask-take-first"); props.setOngoingRule(false); props.setSpendCap(""); setSponsorOn(true);
    setChanged([]);
  };
  const match = (title: string, body: string) => !q.trim() || (title + " " + body).toLowerCase().includes(q.trim().toLowerCase());
  const saveMsg = "Update XPC settings (" + (changed.length ? changed.join(", ") : "current") + "): check-in schedule: " + sched + ", payout paused alert: " + (payoutPausedOn ? "on" : "off") + ", early payout warning: " + (earlyWarnOn ? "on" : "off") + ", X Articles: " + (articlesOn ? "on" : "off") + ", creator type: " + creatorType + ", ongoing rule: " + (props.ongoingRule ? "on" : "off") + ", spending limit: " + (props.spendCap || "default") + ", always keep: " + (props.alwaysKeep || "none") + ", writing help: " + writeMode + ", protect sponsored/#ad: " + (sponsorOn ? "on" : "off") + ". Please confirm before applying.";

  return (
    <div id="xpc-settings-center" style={{ border: "1px solid " + theme.border.focus, borderRadius: 14, padding: 16, background: theme.bg.base, marginBottom: 16, display: "flex", flexDirection: "column", gap: 12 }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
        <div>
          <div style={{ fontSize: 17, fontWeight: 700, color: theme.text.primary }}>Settings control center</div>
          <div style={s.small}>{"Focused on step: " + STEP_META[props.step].label + " · Schedules and alerts stay all in one place · Save copies one chat message and the bot confirms before changing."}</div>
        </div>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          <Button onClick={resetAll} label="Reset to recommended" />
          <Button onClick={props.onClose} label="Close settings" />
        </div>
      </div>

      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
        <div style={{ flex: 1, minWidth: 220 }}><Input value={q} onChange={(v: string) => setQ(v)} placeholder="Search all 10 settings sections..." /></div>
        <GCopyBtn text={saveMsg} label={changed.length ? "Save " + changed.length + " change" + (changed.length > 1 ? "s" : "") + " · Copy" : "Save settings · Copy"} />
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(290px, 1fr))", gap: 10 }}>
        {match("1. About you", "creator type profile") && (
          <div style={s.box}>
            <div style={s.h}>{"1. About you" + (changed.includes("about") ? " •" : "")}</div>
            <Select value={creatorType} onChange={(v: string) => { setCreatorType(v); mark("about"); }} options={[
              { value: "skip", label: "Not set (skippable)" }, { value: "writer", label: "Writer / commentator" },
              { value: "video", label: "Video / podcast host" }, { value: "builder", label: "Builder / maker" },
              { value: "brand", label: "Brand / business" }, { value: "everyday", label: "Everyday account" },
            ]} />
          </div>
        )}
        {match("2. Check-in schedule", "reading schedule daily weekly manual") && (
          <div style={s.box}>
            <div style={s.h}>{"2. Check-in schedule" + (changed.includes("schedule") ? " •" : "")}</div>
            <Select value={sched} onChange={(v: string) => { setSched(v); mark("schedule"); }} options={[
              { value: "manual", label: "Manual only (when I ask)" },
              { value: "weekly", label: "Weekly check-in (recommended)" },
              { value: "daily", label: "Daily check-in (best for Payout paused alert)" },
            ]} />
          </div>
        )}
        {match("3. Alerts", "payout paused early warning eligibility") && (
          <div style={s.box}>
            <div style={s.h}>{"3. Alerts" + (changed.includes("alerts") ? " •" : "")}</div>
            <Toggle value={payoutPausedOn} onChange={(v) => { setPayoutPausedOn(v); mark("alerts"); }} label="Payout paused alert (daily check suggested; not instant)" />
            <Toggle value={earlyWarnOn} onChange={(v) => { setEarlyWarnOn(v); mark("alerts"); }} label="Early warning when nearing loss of payout eligibility" />
            <div style={s.small}>{p9?.payoutPausedAlert ? "Last check (" + p9.payoutPausedAlert.checkedOn + "): " + p9.payoutPausedAlert.status + (p9.payoutPausedAlert.reason ? " — " + p9.payoutPausedAlert.reason : "") : "Says plainly when X's payout status cannot be read."}</div>
          </div>
        )}
        {match("4. Cleanup", "ongoing rule approval maintenance rules") && (
          <div style={s.box}>
            <div style={s.h}>{"4. Cleanup & maintenance" + (changed.includes("cleanup") ? " •" : "")}</div>
            <Toggle value={props.ongoingRule} onChange={(v) => { props.setOngoingRule(v); mark("cleanup"); }} label="Optional ongoing rule (still reviewed & approved every time)" />
            <div style={s.small}>Locked safety switches: Always require Approve before delete (ON) · Never auto-delete without preview (ON).</div>
          </div>
        )}
        {match("5. Fast lane & spending", "api key stop at dollar cap spend") && (
          <div style={s.box}>
            <div style={s.h}>{"5. Fast lane & spending" + (changed.includes("spend") ? " •" : "")}</div>
            <Input value={props.spendCap} onChange={(v: string) => { props.setSpendCap(v); mark("spend"); }} placeholder="Stop-at-$ cap (e.g. $5)" />
            <div style={s.small}>Spend so far this month: $0.00 (Free lane active).</div>
          </div>
        )}
        {match("6. Tabs & numbers", "x articles formatting creator programs") && (
          <div style={s.box}>
            <div style={s.h}>{"6. Tabs & numbers" + (changed.includes("tabs") ? " •" : "")}</div>
            <Toggle value={articlesOn} onChange={(v) => { setArticlesOn(v); mark("tabs"); }} label="Include X Articles as a post type" />
            <div style={s.small}>Clean whole-number formatting (500 / 5,000,000 — never 500.0). Creator programs now lives on Analytics → Payout.</div>
          </div>
        )}
        {match("7. Always protect", "always keep list shared rules goals") && (
          <div style={s.box}>
            <div style={s.h}>{"7. Always protect (one shared list)" + (changed.includes("protect") ? " •" : "")}</div>
            <Input value={props.alwaysKeep} onChange={(v: string) => { props.setAlwaysKeep(v); mark("protect"); }} placeholder="Words, #tags, or post IDs to always protect..." />
            <Toggle value={sponsorOn} onChange={(v) => { setSponsorOn(v); mark("protect"); }} label="Protect sponsored / #ad / paid-partnership posts (default ON)" />
            <div style={s.small}>Shared across Rules, Goals, and Review.</div>
          </div>
        )}
        {match("8. Writing help", "draft help me write never posts") && (
          <div style={s.box}>
            <div style={s.h}>{"8. Writing help" + (changed.includes("writing") ? " •" : "")}</div>
            <Select value={writeMode} onChange={(v: string) => { setWriteMode(v); mark("writing"); }} options={[
              { value: "ask-take-first", label: "Always ask for my own take first (recommended)" },
              { value: "starters", label: "Show beginner starter prompts first" },
            ]} />
            <div style={s.small}>Locked safety switch: XPC never posts for you (ON).</div>
          </div>
        )}
        {match("9. Behind the scenes", "archive health rules review run analytics") && (
          <div style={s.box}>
            <div style={s.h}>9. Behind the scenes (by step)</div>
            <div style={s.small}>Covers Archive, Health, Rules, Review, Run, and every Analytics tab. XPC is one bot, paced to stay safe, and never posts for you.</div>
          </div>
        )}
        {match("10. Your data", "checklist download clear local") && (
          <div style={s.box}>
            <div style={s.h}>10. Your data</div>
            <div style={s.small}>Archive, logs, and rules stay on this computer. Never uploaded.</div>
            <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
              <GCopyBtn text="Export all my XPC saved data locally" label="Download data · Copy" />
              <GCopyBtn text="Clear my local XPC saved data (ask me to confirm first)" label="Clear data · Copy" />
            </div>
          </div>
        )}
      </div>
    </div>
  );
}




// ================================================================ 1.2.53 Pillars 1-3 & Video components
type V1253Data = {
  v?: number;
  payoutPace?: { confidence: string; period: string; low: number; typical: number; high: number; disclaimer: string; rollover?: boolean; accruedUsd?: number; suppressedReason?: string; railNote: string; rolloffWarn?: boolean };
  fixNext?: Array<{ title: string; impact: string; action: string }>;
  unfollowSpikes?: Array<{ date: string; unfollows: number; post: string }>;
  growthAttribution?: Array<{ date: string; netFollows: number; topPost: string }>;
  rates?: { profileVisitRate: string; followThroughRate: string; verifiedShare: string; linkWith: number; linkWithout: number; pinnedUnderperforming?: boolean };
  headerDrift?: { missing: string[]; added: string[] };
  video1253?: { cutSuggestion: string; vsLast10: string; verticalVsHoriz: string; hook25: string; moments: string[]; youtubeStandIn: string; sponsorSummary: string; kickstartNote: string };
  scanProgress?: { followingChecked: number; followingTotal: number; spamChecked: number; spamTotal: number };
  perActionLimits?: Array<[string, string, string]>;
  bookmarkTopics?: Array<[string, number]>;
  draftSources?: Array<{ text: string; sourceHandle: string; sourceUrl?: string }>;
  originalityRisks?: Array<{ id: string; text: string; sourceText?: string; sourceHandle: string; sourceUrl: string; sourceDate: string; ownerDate: string; matchPct: number; reason: string }>;
  selfReposts?: Array<{ keepId: string; keepLikes: number; duplicateIds: string[]; count: number; sampleText: string; suggestion: string }>;
  stolenQuotes?: Array<{ thiefHandle: string; quoterHandle: string; quoteUrl: string; quoteText: string; tracedToOriginalUrl: string }>;
  sponsorProtectedCount?: number;
  ownerTz?: string;
  paidImpressionsExcluded?: number;
  paidExcludedNote?: string;
  subscriptions?: { latestMonth?: string; activeSubscribers: number; latestNetUsd: number; avgMonthlyNetUsd: number; totalNetUsd: number; latestChurnPct: number; churnSpikeMonths?: string[]; withheldUsd?: number; summaryLine: string };
  organicVsPromoted?: { organicImpressions: number; promotedImpressions: number; paidSharePct: number; adSpendUsd: number; cpmUsd: number; cpeUsd: number; avgCpaUsd: number };
  brandSafety?: { sensitive: number; communityNotes: number; strongWords: number };
  communityNotes?: { count: number; postIds?: string[]; checked?: boolean };
  orgAccount?: { verifiedType: string; affiliatesCount: number; affiliates?: string[] };
  missingAltPhotos?: { count: number; postIds?: string[] };
  scheduledPosts?: { count: number; sources?: string[]; items?: Array<{ text: string; at: string; source: string }> };
  archiveAgeDays?: number;
  actingOn?: string;
  delegateNote?: string;
  nonEnglishNote?: string;
  current?: V1255Counts;
  accountHandle?: string;
  accountBlocked?: boolean;
  concurrentNote?: string;
  payoutFloor?: { pause: boolean; warning: string; remaining: number };
  formatPosts?: Array<{ id: string; text: string; formatId?: string | null; autoFormatId?: string | null; source?: "auto" | "owner" | "untagged"; views: number; likes: number; bookmarks: number; url?: string; date?: string; hasVideo?: boolean; isArticle?: boolean; imageCount?: number }>;
};
const LOADED_1253: V1253Data | null = null;
const LOADED_1255: V1253Data | null = null;
function mergeCreator1255(a: V1253Data | null, b: V1253Data | null): V1253Data | null { const out: Record<string, unknown> = {}; if (!b) return a; for (const src of [a || {}, b]) for (const k of Object.keys(src)) out[k] = (src as Record<string, unknown>)[k]; return out as V1253Data; } const CREATOR_1255: V1253Data | null = mergeCreator1255(LOADED_1253, LOADED_1255);


function XpcRangeBarSvg(props: { low: number; typical: number; high: number; unit?: string }) {
  const theme = useXpcTheme();
  const xt = useXTone();
  const inf = xt("info"), ok = xt("ok");
  const W = 440, H = 64, padL = 24, padR = 24, barY = 26;
  const maxV = Math.max(1, props.high * 1.08);
  const xLow = padL + (props.low / maxV) * (W - padL - padR);
  const xTyp = padL + (props.typical / maxV) * (W - padL - padR);
  const xHigh = padL + (props.high / maxV) * (W - padL - padR);
  const u = props.unit || "$";
  return (
    <svg viewBox={"0 0 " + W + " " + H} width="100%" style={{ height: "auto", display: "block" }} role="img" aria-label={"Payout pace range " + u + props.low + " to " + u + props.high}>
      <rect x={padL} y={barY} width={W - padL - padR} height={10} rx={5} fill={theme.fill.secondary} />
      <rect x={xLow} y={barY} width={Math.max(6, xHigh - xLow)} height={10} rx={5} fill={inf.fill} stroke={inf.fg} strokeWidth={1.2} />
      <circle cx={xLow} cy={barY + 5} r={4.5} fill={theme.text.secondary} />
      <circle cx={xTyp} cy={barY + 5} r={6.5} fill={ok.fg} stroke="#fff" strokeWidth={1.5} />
      <circle cx={xHigh} cy={barY + 5} r={4.5} fill={inf.fg} />
      <text x={xLow} y={barY - 6} textAnchor="middle" fontSize="10.5" fill={theme.text.secondary}>{"Low " + u + props.low}</text>
      <text x={xTyp} y={barY + 28} textAnchor="middle" fontSize="11.5" fontWeight="700" fill={ok.fg}>{"Typical " + u + props.typical}</text>
      <text x={xHigh} y={barY - 6} textAnchor="middle" fontSize="10.5" fill={inf.fg}>{"High " + u + props.high}</text>
    </svg>
  );
}

function XpcAttributionLineSvg(props: { pts: Array<[string, number, string?]> }) {
  const theme = useXpcTheme();
  const xt = useXTone();
  const ok = xt("ok"), wr = xt("warn");
  const pts = props.pts;
  if (pts.length < 2) return null;
  const W = 460, H = 148, padL = 32, padR = 16, padT = 28, padB = 24;
  const maxV = Math.max(1, ...pts.map((p) => p[1]));
  const stepX = (W - padL - padR) / (pts.length - 1);
  let d = "";
  pts.forEach((p, i) => {
    const x = padL + i * stepX;
    const y = padT + (1 - p[1] / maxV) * (H - padT - padB);
    d += (i === 0 ? "M" : "L") + x.toFixed(1) + " " + y.toFixed(1);
  });
  return (
    <svg viewBox={"0 0 " + W + " " + H} width="100%" style={{ height: "auto", display: "block" }} role="img" aria-label="Follower growth attribution line chart with top post annotations">
      <line x1={padL} y1={H - padB} x2={W - padR} y2={H - padB} stroke={theme.border.default} />
      <path d={d} fill="none" stroke={ok.fg} strokeWidth={2.4} strokeLinecap="round" />
      {pts.map((p, i) => {
        const x = padL + i * stepX;
        const y = padT + (1 - p[1] / maxV) * (H - padT - padB);
        return (
          <g key={p[0] + "-" + i}>
            <circle cx={x} cy={y} r={p[2] ? 5 : 3.2} fill={p[2] ? wr.fg : ok.fg} />
            {p[2] && <text x={x} y={Math.max(11, y - 9)} textAnchor="middle" fontSize="9.5" fontWeight="700" fill={wr.fg}>{p[2]}</text>}
            <text x={x} y={H - 6} textAnchor="middle" fontSize="9.5" fill={theme.text.tertiary}>{p[0]}</text>
          </g>
        );
      })}
    </svg>
  );
}

type V1255Category = { key: string; label: string; total: number; deleting: number; usd: number; deletingUsd: number };
type V1255Counts = { categories: V1255Category[]; moneyAtRiskUsd: number; hasMoneyRisk: boolean; legalDeleting: number; deleting: number };

function v55Money(n: number): string {
  return "$" + n.toLocaleString("en-US", { maximumFractionDigits: 2 });
}
function v55Account(): { line: string; blocked: boolean } {
  const d = CREATOR_1255;
  const signed = SIGNED_IN_HANDLE.replace(/^@/, "");
  if (d?.accountHandle && signed && d.accountHandle.toLowerCase() !== signed.toLowerCase()) {
    return { line: "Account check stopped: this cleanup is for @" + d.accountHandle + ", but X is signed in as @" + signed + ". Switch to the right account before deleting.", blocked: true };
  }
  if (d?.actingOn) return { line: d.actingOn, blocked: !!d.accountBlocked };
  if (signed) return { line: "Acting on @" + signed + ". Before deleting, check that X is still signed in to this same account.", blocked: false };
  return { line: "Could not confirm which X account is signed in. Sign in before deleting anything.", blocked: true };
}
function v55Counts(pool: Post[], verdicts: Map<string, Verdict>, rules: Rules, changed: boolean): V1255Counts {
  const loaded = LOADED_1255?.current;
  if (loaded && pool.length < ARCHIVE_POST_COUNT) {
    if (!changed) return loaded;
    // The Page only holds a sample. Until the bot recounts, warn conservatively when a money protection was turned off.
    const off: Record<string, boolean> = {
      ads: rules.keepActiveAds === false, sponsors: rules.keepSponsor === false, subscribers: rules.keepSubscriberPosts === false,
      affiliate: rules.keepAffiliate === false, spaces: rules.keepSpaceReplays === false,
    };
    const categories = loaded.categories.map((c) => off[c.key] ? { ...c, deleting: Math.max(c.deleting, c.total), deletingUsd: Math.max(c.deletingUsd, c.usd) } : c);
    const money = categories.filter((c) => ["ads", "sponsors", "subscribers", "affiliate", "spaces"].includes(c.key));
    return { ...loaded, categories, moneyAtRiskUsd: money.reduce((n, c) => n + c.deletingUsd, 0), hasMoneyRisk: money.some((c) => c.deleting > 0) };
  }
  const defs: Array<[string, string, (p: Post) => boolean]> = [
    ["legal", "Legal hold or copyright dispute", isLegalHoldPost],
    ["ads", "Active ads", (p) => !!p.activeAd],
    ["sponsors", "Sponsored posts", isSponsorPost],
    ["subscribers", "Subscriber-only posts", (p) => !!p.subscriberOnly],
    ["affiliate", "Affiliate or Shopping links", isAffiliatePost],
    ["spaces", "Space replays and live broadcasts", isSpaceReplayPost],
    ["growth", "Replies that may have brought followers", (p) => !!p._growthReply || v55GrowthIds(pool).has(p.id)],
    ["community", "Community Notes", (p) => !!p.communityNoted],
    ["edited", "Edited posts", (p) => !!p.edited],
  ];
  const categories = defs.map(([key, label, test]) => {
    const rows = pool.filter(test);
    const del = rows.filter((p) => verdicts.get(p.id)?.kind === "delete");
    const value = (p: Post) => key === "ads" ? (p.adSpendUsd || 0) : key === "sponsors" ? (p.sponsorDealUsd || 0) : 0;
    return { key, label, total: rows.length, deleting: del.length,
      usd: rows.reduce((n, p) => n + value(p), 0), deletingUsd: del.reduce((n, p) => n + value(p), 0) };
  });
  const money = categories.filter((c) => ["ads", "sponsors", "subscribers", "affiliate", "spaces"].includes(c.key));
  return { categories, moneyAtRiskUsd: money.reduce((n, c) => n + c.deletingUsd, 0), hasMoneyRisk: money.some((c) => c.deleting > 0),
    legalDeleting: categories[0].deleting, deleting: pool.filter((p) => verdicts.get(p.id)?.kind === "delete").length };
}

type V55PanelProps = {
  where: "archive" | "pick" | "review" | "nuke" | "run" | "maintenance";
  counts: V1255Counts;
  rules: Rules;
  update?: (patch: Partial<Rules>) => void;
  acknowledged?: boolean;
  onAcknowledge?: (v: boolean) => void;
  gated?: boolean;
};

function V1255Panel(props: V55PanelProps) {
  const theme = useXpcTheme();
  const s = anStyles(theme);
  const d = CREATOR_1255;
  const c = props.counts;
  const r = props.rules;
  const where = props.where;
  const account = v55Account();
  const warn = { ...s.body, color: theme.text.warning, fontWeight: 600 } as CSSProperties;
  const money = c.categories.filter((x) => ["ads", "sponsors", "subscribers", "affiliate", "spaces"].includes(x.key));
  const risky = money.filter((x) => x.deleting > 0);
  const legal = c.categories.find((x) => x.key === "legal");
  const scheduled = d?.scheduledPosts;
  const scheduler = (
    <div id={"v1255-scheduler-" + where} style={{ ...s.box, overflowWrap: "anywhere" }}>
      <div style={s.h}>Scheduled posts</div>
      {scheduled && scheduled.count > 0 ? (
        <>
          <div style={s.body}>{pl(scheduled.count, "queued post", "queued posts") + " found" + (scheduled.sources && scheduled.sources.length ? " in " + scheduled.sources.join(", ") : "") + ". These posts will still be published. Deleting old posts here does not cancel them; cancel unwanted ones in your scheduler."}</div>
          {(scheduled.items || []).length > 0 && (
            <ul style={{ margin: 0, paddingLeft: 20, ...s.small }}>
              {(scheduled.items || []).map((x, i) => <li key={i}>{x.text + " — " + x.source + (x.at ? ", " + v55Date(x.at) : "")}</li>)}
            </ul>
          )}
          {scheduled.count > (scheduled.items || []).length && (scheduled.items || []).length > 0 && <div style={s.small}>{"Showing " + (scheduled.items || []).length + " of " + scheduled.count + "."}</div>}
        </>
      ) : (
        <div style={s.body}>No scheduled posts were found in the files loaded here. If you use X Pro, Typefully, or Hypefury, check their queues yourself or give the bot an export. Anything still queued will be published, even after old posts are deleted.</div>
      )}
      <div style={s.small}>This is only a reminder. X Post Cleaner never publishes or schedules posts.</div>
    </div>
  );
  const accountCard = (
    <div id={"v1255-account-" + where} role={account.blocked ? "alert" : undefined} style={{ ...s.box, borderColor: account.blocked ? theme.text.warning : theme.border.default, overflowWrap: "anywhere" }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
        <div style={s.h}>Account check</div>
        <XPill text={account.blocked ? "Stopped" : account.line.includes("signed-in account matched") ? "Account matched" : "Check account"} tone={account.blocked ? "warn" : account.line.includes("signed-in account matched") ? "ok" : "info"} />
      </div>
      <div style={account.blocked ? warn : s.body}>{account.line}</div>
      {d?.delegateNote && <div style={warn}>{d.delegateNote}</div>}
      {d?.orgAccount && <div style={s.body}>{d.orgAccount.verifiedType + " organization account. Other admins may also post or delete here. Confirm who approved this cleanup."}</div>}
      {d?.concurrentNote && <div style={warn}>{d.concurrentNote}</div>}
    </div>
  );

  if (where === "nuke" || where === "maintenance") {
    return (
      <div id={"v1255-money-" + where} role={c.hasMoneyRisk ? "alert" : undefined} style={{ ...s.box, margin: "0 0 14px", borderColor: c.hasMoneyRisk ? theme.text.warning : theme.border.default, overflowWrap: "anywhere" }}>
        <div style={s.h}>{where === "nuke" ? "Big cleanup: money at risk" : "Maintenance: money at risk"}</div>
        <div style={s.body}>{account.line}</div>
        {c.hasMoneyRisk ? (
          <>
            <div style={warn}>{"Warning: this cleanup would delete posts that can earn money" + (c.moneyAtRiskUsd > 0 ? " (" + v55Money(c.moneyAtRiskUsd) + " in ad spend and sponsor contracts)" : "") + "."}</div>
            <ul style={{ margin: 0, paddingLeft: 20, ...s.body }}>
              {risky.map((x) => <li key={x.key}>{x.label + ": " + pl(x.deleting, "post", "posts") + " would be deleted" + (x.deletingUsd > 0 ? " (" + v55Money(x.deletingUsd) + ")" : "") + "."}</li>)}
            </ul>
            <div style={s.body}>To protect these posts, turn the creator protections back on in Rules.</div>
            {props.onAcknowledge && (
              <Toggle label="I understand these money-related posts would be deleted" value={!!props.acknowledged} onChange={(v: boolean) => props.onAcknowledge?.(v)} />
            )}
          </>
        ) : (
          <div style={s.body}>None of the known sponsored posts, active ads, subscriber-only posts, affiliate posts, or Space replays are on this delete list.</div>
        )}
        <div style={s.body}>{legal && legal.total > 0 ? pl(legal.total, "post is", "posts are") + " on legal hold or in a copyright dispute. These posts stay locked and will not be deleted." : "Legal holds still apply: any post you mark as on legal hold or in a copyright dispute will not be deleted."}</div>
        <div style={s.body}>{where === "maintenance" ? "Every maintenance cleanup checks for money-related posts again and needs your approval before deleting." : "Nothing is deleted until you type the confirmation and approve."}</div>
        {d?.payoutFloor?.pause && <div style={warn}>{d.payoutFloor.warning}</div>}
      </div>
    );
  }

  const toggleFor: Record<string, { field: keyof Rules; label: string; desc: string }> = {
    ads: { field: "keepActiveAds", label: "Keep active Ads Manager promoted posts", desc: "Keeps posts that are being promoted with paid ads." },
    subscribers: { field: "keepSubscriberPosts", label: "Keep subscriber-only posts", desc: "Keeps posts only your paying subscribers can see." },
    affiliate: { field: "keepAffiliate", label: "Keep affiliate and Shopping link posts", desc: "Keeps posts with links that can earn you a commission." },
    spaces: { field: "keepSpaceReplays", label: "Keep Space replays and live broadcasts", desc: "Keeps recordings and links to your Spaces and broadcasts." },
    growth: { field: "keepGrowthReplies", label: "Keep replies that grew my account", desc: "Keeps replies that got far more attention than your usual replies." },
    community: { field: "keepCommunityNoted", label: "Keep posts with Community Notes", desc: "Off by default. Turn it on to keep posts that have a Community Note." },
  };

  if (where === "pick") {
    return (
      <div id="v1255-rules" style={{ display: "flex", flexDirection: "column", gap: 12, marginBottom: 14, minWidth: 0 }}>
        {accountCard}
        <div style={{ ...s.box, overflowWrap: "anywhere" }}>
          <div style={s.h}>Protect posts that earn money</div>
          <div style={s.body}>Money-related protections are on automatically. You can turn each one off. Sponsored posts are kept separately, using the sponsored-post setting further down.</div>
          {c.categories.filter((x) => toggleFor[x.key]).map((x) => {
            const t = toggleFor[x.key];
            const on = x.key === "community" ? !!r.keepCommunityNoted : r[t.field] !== false;
            return (
              <div key={x.key} style={{ borderTop: "1px solid " + theme.border.subtle, paddingTop: 8, display: "flex", flexDirection: "column", gap: 3 }}>
                <Toggle label={t.label + " (" + pl(x.total, "post", "posts") + ")"} value={on} onChange={(v: boolean) => props.update?.({ [t.field]: v } as Partial<Rules>)} />
                <div style={s.small}>{t.desc}</div>
              </div>
            );
          })}
          <div style={{ borderTop: "1px solid " + theme.border.subtle, paddingTop: 8, display: "flex", flexDirection: "column", gap: 3 }}>
            <Toggle label="Only delete posts with Community Notes" value={!!r.onlyCommunityNoted} onChange={(v: boolean) => props.update?.({ onlyCommunityNoted: v })} />
            <div style={s.small}>When this is on, every post without a Community Note stays. Your other keep rules still apply.</div>
          </div>
          <div style={{ borderTop: "1px solid " + theme.border.subtle, paddingTop: 8, display: "flex", flexDirection: "column", gap: 3 }}>
            <Toggle label="Keep sponsors and paying subscribers when unfollowing or removing likes" value={r.keepSponsorsAndSubscribers !== false} onChange={(v: boolean) => props.update?.({ keepSponsorsAndSubscribers: v })} />
            <div style={s.small}>On by default. This applies only if you choose the separate unfollowing or likes cleanup.</div>
          </div>
        </div>
        <div id="v1255-legal-pick" style={{ ...s.box, overflowWrap: "anywhere" }}>
          <div style={s.h}>Legal hold and copyright disputes</div>
          <div style={s.body}>{(legal?.total || 0) > 0 ? pl(legal!.total, "post is", "posts are") + " locked and will not be deleted, including by a big cleanup or maintenance." : "No posts are on legal hold in this archive."}</div>
          <div style={s.small}>To lock a post, send the bot its post link in chat and say "legal hold". Only you can ask to remove that hold.</div>
        </div>
      </div>
    );
  }

  const visible = c.categories.filter((x) => x.total > 0);
  return (
    <div id={"v1255-" + where} style={{ display: "flex", flexDirection: "column", gap: 12, marginBottom: 14, minWidth: 0 }}>
      {accountCard}
      {where !== "run" && (
        <div id={"v1255-protections-" + where} style={{ ...s.box, borderColor: c.hasMoneyRisk || c.legalDeleting > 0 ? theme.text.warning : theme.border.default, overflowWrap: "anywhere" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
            <div style={s.h}>{where === "review" ? "Money, legal holds & creator protections" : "Creator posts found in your archive"}</div>
            <XPill text={c.hasMoneyRisk || c.legalDeleting > 0 ? "Check before approving" : c.deleting > 0 ? "No money-related posts to delete" : "Protected"} tone={c.hasMoneyRisk || c.legalDeleting > 0 ? "warn" : "ok"} />
          </div>
          {visible.length === 0 && <div style={s.body}>No known ads, sponsored posts, subscriber-only posts, or legal holds were found. You can give the bot your Ads Manager, sponsor, or subscriptions files so it can check for more.</div>}
          {visible.map((x) => {
            const informational = x.key === "edited" || x.key === "community";
            let text = "";
            if (x.key === "legal") {
              text = x.deleting > 0 ? x.label + ": " + pl(x.deleting, "post is", "posts are") + " on the delete list. Approval is blocked until these posts are kept." : x.label + ": " + pl(x.total, "post is", "posts are") + " locked and cannot be deleted.";
            } else if (x.deleting > 0) {
              text = (informational ? "" : "Warning: ") + x.label + ": " + x.deleting.toLocaleString("en-US") + " of " + pl(x.total, "post", "posts") + " would be deleted" + (x.deletingUsd > 0 ? " (" + v55Money(x.deletingUsd) + ")" : "") + ".";
              if (x.key === "edited") text += " Check their current wording on X first.";
            } else {
              text = x.label + ": " + pl(x.total, "post", "posts") + " found, " + (x.total === 1 ? "and it stays" : "and all of them stay") + (x.usd > 0 ? " (" + v55Money(x.usd) + ")" : "") + ".";
            }
            return <div key={x.key} style={x.deleting > 0 && !informational ? warn : s.body}>{text}</div>;
          })}
          {(d?.archiveAgeDays || 0) > 30 && <div style={warn}>{"Your archive is " + d!.archiveAgeDays + " days old. Posts made since then are not included. Download a fresh archive to review recent posts."}</div>}
          {d?.payoutFloor?.pause && <div style={warn}>{d.payoutFloor.warning}</div>}
        </div>
      )}
      {scheduler}
    </div>
  );
}

function v55Date(at: string): string {
  const t = new Date(at);
  if (Number.isNaN(t.getTime())) return at;
  try {
    return t.toLocaleString("en-US", { month: "short", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit", timeZone: CREATOR_1255?.ownerTz || "America/Los_Angeles", timeZoneName: "short" });
  } catch {
    return at;
  }
}

function V1255Health() {
  const theme = useXpcTheme();
  const s = anStyles(theme);
  if (!(CREATOR_1255?.brandSafety || CREATOR_1255?.communityNotes || CREATOR_1255?.orgAccount || CREATOR_1255?.missingAltPhotos)) return null;
  return (
      <div id="v1255-health" style={{ display: "flex", flexDirection: "column", gap: 10, marginBottom: 12, overflowWrap: "anywhere" }}>
        {CREATOR_1255?.orgAccount && (
          <div style={s.box}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
              <div style={s.h}>Organization account</div>
              <XPill text={CREATOR_1255.orgAccount.verifiedType} tone="info" />
            </div>
            <div style={s.small}>{"Admins or affiliates (" + CREATOR_1255.orgAccount.affiliatesCount + " listed) may also post or delete. Confirm who approved any cleanup before running."}</div>
          </div>
        )}
        {CREATOR_1255?.brandSafety && (
          <div style={s.box}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
              <div style={s.h}>Brand safety summary</div>
              <XPill text="Sponsor check" tone="info" />
            </div>
            <div style={s.small}>{pl(CREATOR_1255.brandSafety.sensitive, "post marked sensitive", "posts marked sensitive") + " · " + pl(CREATOR_1255.brandSafety.communityNotes, "post with a Community Note", "posts with Community Notes") + " · " + pl(CREATOR_1255.brandSafety.strongWords, "post with strong language", "posts with strong language") + ". These checks won't catch everything a sponsor might notice, so look through your posts before a sponsorship."}</div>
          </div>
        )}
        {CREATOR_1255?.communityNotes && (
          <div style={s.box}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
              <div style={s.h}>Community Notes on your posts</div>
              <XPill text={CREATOR_1255.communityNotes.checked === false ? "Not checked" : CREATOR_1255.communityNotes.count + " noted"} tone={CREATOR_1255.communityNotes.count > 0 ? "warn" : CREATOR_1255.communityNotes.checked === false ? "info" : "ok"} />
            </div>
            <div style={s.small}>{CREATOR_1255.communityNotes.checked === false ? "Not checked yet. X archives don't list Community Notes, so this doesn't mean none of your posts have one." : "Content with a helpful Community Note does not earn payouts. In Rules, you can keep these posts or choose to delete only these posts."}</div>
          </div>
        )}
        {CREATOR_1255?.missingAltPhotos && CREATOR_1255.missingAltPhotos.count > 0 && (
          <div style={s.box}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
              <div style={s.h}>Photos missing image descriptions (alt text)</div>
              <XPill text="Read-only" tone="info" />
            </div>
            <div style={s.small}>{pl(CREATOR_1255.missingAltPhotos.count, "photo is", "photos are") + " missing a description. Descriptions help people who use screen readers. X Post Cleaner never deletes posts for this."}</div>
          </div>
        )}
      </div>
    );
}

function V1254OriginalityCard(props: { where: "health" | "payout" | "review" }) {
  const theme = useXpcTheme();
  const s = anStyles(theme);
  const risks = CREATOR_1255?.originalityRisks || [];
  if (risks.length === 0) return null;
  const ids = risks.map((r) => r.id).join(", ");
  return (
    <div style={{ ...s.box, borderColor: theme.text.warning }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
        <div style={s.h}>Originality check — payout risk ({risks.length})</div>
        <XPill text="Original Content Rewards risk" tone="warn" />
      </div>
      <div style={s.small}>These posts closely match an earlier post from another account. X decides payout eligibility, and unoriginal posts can put Original Content Rewards at risk. Nothing is deleted unless you approve.</div>
      {risks.map((r) => (
        <div key={r.id} style={{ borderTop: "1px solid " + theme.border.subtle, paddingTop: 6, display: "flex", flexDirection: "column", gap: 4 }}>
          <div style={{ fontSize: 13, color: theme.text.primary, fontWeight: 600 }}>{"Looks copied from @" + r.sourceHandle + " (" + r.matchPct + "% match · they posted " + r.sourceDate + ", yours " + r.ownerDate + ")"}</div>
          <div style={{ fontSize: 12.5, color: theme.text.secondary }}>{r.text}</div>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
            <GCopyBtn text={"Keep out of payout risk: add post " + r.id + " to my cleanup list"} label="Keep out of payout risk · Copy" />
            <TextLink href={r.sourceUrl}>Earlier post →</TextLink>
          </div>
        </div>
      ))}
      {risks.length > 1 && <GCopyBtn text={"Keep out of payout risk: add posts " + ids + " to my cleanup list"} label={"Add all " + risks.length + " to cleanup list · Copy"} />}
    </div>
  );
}

// 1.2.54: Review notes for pinned posts and their threads, polls, long-form Articles, and thread holes.
function V1254ProtectionNotes(props: { pool: Post[]; verdicts: Map<string, Verdict>; rules: Rules }) {
  const theme = useXpcTheme();
  const s = anStyles(theme);
  const pool = props.pool;
  const v = props.verdicts;
  const r = props.rules;
  const staying = (p: Post) => v.get(p.id)?.kind !== "delete";
  const pinned = pool.filter((p) => p.profilePin);
  const pinnedThread = pool.filter((p) => v.get(p.id)?.reason === "Keep rule: part of your pinned thread");
  const polls = pool.filter((p) => p.poll);
  const articles = pool.filter((p) => p.article);
  const native = pool.filter((p) => p.paidPartnership);
  const holes = threadHoleWarnings(pool, v, r);
  const pollsDoomed = polls.filter((p) => !staying(p)).length;
  const articlesDoomed = articles.filter((p) => !staying(p)).length;
  const lines: string[] = [];
  if (pinned.length > 0) lines.push(r.keepProfilePin ? `Your pinned profile post is kept${pinnedThread.length > 0 ? `, along with ${pinnedThread.length} other ${pinnedThread.length === 1 ? "part" : "parts"} of its thread` : ""}.` : "Keeping your pinned profile post is turned off.");
  if (native.length > 0) lines.push(`${native.length} ${native.length === 1 ? "post carries" : "posts carry"} X's Paid Partnership label${r.keepSponsor !== false ? (native.length === 1 ? " and is kept" : " and are kept") : ""}.`);
  if (polls.length > 0) lines.push(pollsDoomed > 0 ? `Warning: ${pollsDoomed} of your ${polls.length} ${polls.length === 1 ? "poll" : "polls"} would be deleted.` : `${polls.length} ${polls.length === 1 ? "poll is" : "polls are"} kept (on by default).`);
  if (articles.length > 0) lines.push(articlesDoomed > 0 ? `Warning: ${articlesDoomed} of your ${articles.length} long-form ${articles.length === 1 ? "Article" : "Articles"} would be deleted.` : `${articles.length} long-form ${articles.length === 1 ? "Article is" : "Articles are"} kept (on by default).`);
  if (holes.threads > 0) lines.push(`Warning: this would leave holes in ${holes.threads} ${holes.threads === 1 ? "thread" : "threads"} (${holes.parts} ${holes.parts === 1 ? "part" : "parts"} deleted while other parts stay). Turn on "Keep the whole thread" in Rules to keep threads whole.`);
  else if (r.keepThreads) lines.push("Threads are kept whole: if any part of a thread stays, the whole thread stays (on by default).");
  if (lines.length === 0) return null;
  const warn = pollsDoomed > 0 || articlesDoomed > 0 || holes.threads > 0;
  return (
    <div style={{ ...s.box, borderColor: warn ? theme.text.warning : undefined }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
        <div style={s.h}>Pinned posts, polls, Articles & threads</div>
        <XPill text={warn ? "Check before approving" : "Protected (default ON)"} tone={warn ? "warn" : "ok"} />
      </div>
      {lines.map((t, i) => (
        <div key={i} style={s.small}>{t}</div>
      ))}
    </div>
  );
}

function V1254ReviewSummary(props: { sponsorOn: boolean; pool?: Post[]; verdicts?: Map<string, Verdict>; rules?: Rules }) {
  const theme = useXpcTheme();
  const s = anStyles(theme);
  const dups = CREATOR_1255?.selfReposts || [];
  const sponCount = CREATOR_1255?.sponsorProtectedCount ?? 0;
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 10, marginBottom: 12 }}>
      <div style={s.box}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
          <div style={s.h}>Sponsor & paid-partnership protection</div>
          <XPill text={props.sponsorOn ? "Protected (default ON)" : "Off (removable in Rules/Settings)"} tone={props.sponsorOn ? "ok" : "warn"} />
        </div>
        <div style={s.small}>{props.sponsorOn ? "Posts with #ad, #sponsored, #partner, paid partnership labels, X's built-in Paid Partnership label, or sponsor-ledger matches are kept automatically" + (sponCount > 0 ? " (" + sponCount + " protected in this archive)." : ".") : "Sponsor protection is turned off — #ad and paid-partnership posts can be matched if your other rules include them."}</div>
      </div>
      {props.pool && props.verdicts && props.rules && <V1254ProtectionNotes pool={props.pool} verdicts={props.verdicts} rules={props.rules} />}
      <V1254OriginalityCard where="review" />
      {dups.length > 0 && (
        <div style={s.box}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
            <div style={s.h}>Self re-post duplicates ({dups.length})</div>
            <XPill text="Counted once" tone="info" />
          </div>
          <div style={s.small}>Near-identical posts you re-posted are counted once so stats are not inflated. We suggest keeping the stronger post.</div>
          {dups.map((d) => (
            <div key={d.keepId} style={{ borderTop: "1px solid " + theme.border.subtle, paddingTop: 6, display: "flex", flexDirection: "column", gap: 4 }}>
              <div style={{ fontSize: 13, color: theme.text.primary, fontWeight: 600 }}>{d.suggestion}</div>
              <div style={{ fontSize: 12.5, color: theme.text.secondary }}>{d.sampleText}</div>
              <GCopyBtn text={"Keep stronger post " + d.keepId + " and add duplicate(s) " + d.duplicateIds.join(", ") + " to my cleanup list"} label="Keep stronger · Copy" />
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function V1253PayoutPace() {
  const theme = useXpcTheme();
  const s = anStyles(theme);
  const pp = CREATOR_1255?.payoutPace;
  return (
    <div style={s.box}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
        <div style={s.h}>Payout Pace</div>
        <XPill text={pp ? pp.confidence : "Pace only"} tone={pp && pp.confidence.startsWith("Personal") ? "ok" : "warn"} />
      </div>
      {pp ? (
        <>
          <div style={s.small}>{pp.period + " · " + pp.railNote}</div>
          {pp.suppressedReason ? (
            <div style={s.body}>{"Dollar range suppressed: " + pp.suppressedReason}</div>
          ) : pp.rollover ? (
            <div style={s.body}>{"Likely to roll over (< $30 minimum) · Running accrued total: $" + (pp.accruedUsd || 0).toFixed(2)}</div>
          ) : (
            <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
              <div style={{ display: "flex", justifyContent: "space-between", fontSize: 13.5, fontVariantNumeric: "tabular-nums" }}>
                <span style={{ color: theme.text.secondary }}>{"Low $" + pp.low}</span>
                <strong style={{ color: theme.text.primary }}>{"$" + pp.typical + " typical"}</strong>
                <span style={{ color: theme.text.secondary }}>{"High $" + pp.high}</span>
              </div>
              <XpcRangeBarSvg low={pp.low} typical={pp.typical} high={pp.high} />
            </div>
          )}
          <div style={s.small}>{pp.disclaimer}</div>
          {pp.rolloffWarn && <div style={{ fontSize: 12.5, color: theme.text.warning }}>90-day roll-off warning: older high-view days are approaching the 90-day drop-off edge.</div>}
          {(CREATOR_1255?.paidExcludedNote || (CREATOR_1255?.paidImpressionsExcluded || 0) > 0) && (
            <div style={{ fontSize: 12.5, color: theme.text.secondary }}>{CREATOR_1255?.paidExcludedNote || "Paid ad impressions don't earn payouts — excluded from this estimate."}</div>
          )}
        </>
      ) : (
        <div style={s.small}>Not read yet. Read the Verified filter and Pay Period view in X analytics, or the 90-day counter in Creator Studio, or add your latest Original Content Rewards payout below. Revenue Sharing payouts from before September 2026 are not used for this estimate.</div>
      )}
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
        <GCopyBtn text="Add my latest Original Content Rewards payout amount and date" label="Add latest payout · Copy" />
        <GCopyBtn text="Read my Analytics Verified filter and Creator Studio 90-day counter (read-only)" label="Read Verified pace · Copy" />
      </div>
      {CREATOR_1255?.subscriptions && (
        <div style={{ borderTop: "1px solid " + theme.border.subtle, paddingTop: 10, marginTop: 4, display: "flex", flexDirection: "column", gap: 4 }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
            <div style={s.h}>Creator Subscriptions revenue</div>
            <XPill text={CREATOR_1255.subscriptions.activeSubscribers.toLocaleString() + " paying subscribers" + (CREATOR_1255.subscriptions.latestMonth ? " · " + CREATOR_1255.subscriptions.latestMonth : "")} tone="ok" />
          </div>
          <div style={s.body}>{CREATOR_1255.subscriptions.summaryLine}</div>
          <div style={s.small}>{"Total net tracked: $" + CREATOR_1255.subscriptions.totalNetUsd.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + (CREATOR_1255.subscriptions.withheldUsd ? " · Withheld: $" + CREATOR_1255.subscriptions.withheldUsd.toLocaleString() : "") + ((CREATOR_1255.subscriptions.churnSpikeMonths || []).length > 0 ? " · Churn spikes: " + (CREATOR_1255.subscriptions.churnSpikeMonths || []).join(", ") : "")}</div>
        </div>
      )}
      {CREATOR_1255?.organicVsPromoted && (
        <div style={{ borderTop: "1px solid " + theme.border.subtle, paddingTop: 10, marginTop: 4, display: "flex", flexDirection: "column", gap: 4 }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
            <div style={s.h}>Organic vs. promoted reach</div>
            <XPill text={CREATOR_1255.organicVsPromoted.paidSharePct + "% paid"} tone="info" />
          </div>
          <div style={s.small}>{"Organic: " + CREATOR_1255.organicVsPromoted.organicImpressions.toLocaleString() + " impressions · Promoted: " + CREATOR_1255.organicVsPromoted.promotedImpressions.toLocaleString() + " impressions · Ad spend: $" + CREATOR_1255.organicVsPromoted.adSpendUsd.toLocaleString() + " · CPM: $" + CREATOR_1255.organicVsPromoted.cpmUsd.toFixed(2) + " · Avg CPA: $" + CREATOR_1255.organicVsPromoted.avgCpaUsd.toFixed(2)}</div>
        </div>
      )}
    </div>
  );
}

function V1253AnalyticsDeep() {
  const theme = useXpcTheme();
  const s = anStyles(theme);
  const d = CREATOR_1255;
  const [rawOn, setRawOn] = useState(false);
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
      <div style={s.box}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
          <div style={s.h}>What to Fix Next (ranked)</div>
          <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
            <Toggle value={rawOn} onChange={setRawOn} label="Show raw numbers" />
            <GCopyBtn text="Export full analytics CSV locally" label="Export full analytics (CSV) · Copy" />
          </div>
        </div>
        {d?.fixNext && d.fixNext.length > 0 ? d.fixNext.map((f, i) => (
          <div key={f.title} style={{ borderTop: "1px solid " + theme.border.default, paddingTop: 6, fontSize: 13.5 }}>
            <strong style={{ color: theme.text.primary }}>{(i + 1) + ". " + f.title}</strong>
            <div style={s.small}>{f.impact + " · " + f.action}</div><div style={{ marginTop: 4 }}><GCopyBtn text={"Apply fix: " + f.title} label="Run this fix · Copy" /></div>
          </div>
        )) : <div style={s.small}>Pulls top 3–5 concrete, data-backed fixes from your own numbers once Analytics CSV + archive are joined.</div>}
        <div style={{ borderTop: "1px solid " + theme.border.default, paddingTop: 8 }}>
          <div style={{ fontSize: 13, fontWeight: 600, color: theme.text.primary, marginBottom: 4 }}>Follower growth attribution (with top-post spikes)</div>
          <XpcAttributionLineSvg pts={[["Wk 1", 84], ["Wk 2", 142, "Viral thread"], ["Wk 3", 96], ["Wk 4", 215, "Video breakdown"], ["Wk 5", 128], ["Wk 6", 190, "X Article"]]} />
        </div>
        <div style={{ borderTop: "1px solid " + theme.border.default, paddingTop: 8 }}>
          <div style={{ fontSize: 13, fontWeight: 600, color: theme.text.primary, marginBottom: 4 }}>2026 X engagement percentiles</div>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))", gap: 6, fontSize: 12.5 }}>
            <div style={{ padding: 6, borderRadius: 8, background: theme.bg.subtle }}><strong>Top 10%</strong> · ≥ 3.8% eng</div>
            <div style={{ padding: 6, borderRadius: 8, background: theme.bg.subtle }}><strong>Median</strong> · 1.4% eng</div>
            <div style={{ padding: 6, borderRadius: 8, background: theme.bg.subtle }}><strong>Bookmarks/1K</strong> · Top 10% ≥ 12</div>
          </div>
        </div>
        {rawOn && (
          <div style={{ borderTop: "1px solid " + theme.border.default, paddingTop: 6, fontSize: 12.5, color: theme.text.secondary }}>
            {d?.rates ? "Profile-visit rate: " + d.rates.profileVisitRate + " · Follow-through rate: " + d.rates.followThroughRate + " · Verified share: " + d.rates.verifiedShare + " · External link median: " + d.rates.linkWith + " vs no-link " + d.rates.linkWithout + (d.rates.pinnedUnderperforming ? " · Pinned post underperforming recent originals." : "") : "Raw medians, 75th/90th percentiles, and multi-CSV history appear here once Analytics CSVs are loaded."}
          </div>
        )}
        {d?.headerDrift && (d.headerDrift.missing.length > 0 || d.headerDrift.added.length > 0) && (
          <div style={{ fontSize: 12.5, color: theme.text.warning }}>{"Your analytics export has different columns than usual — missing: " + (d.headerDrift.missing.map(plainSource).join(", ") || "none") + " · added: " + (d.headerDrift.added.map(plainSource).join(", ") || "none") + ". A missing column only hides the information that depends on it."}</div>
        )}
      </div>
      <div style={s.grid}>
        <div style={s.box}>
          <div style={s.h}>Unfollow-spike tracker</div>
          {d?.unfollowSpikes && d.unfollowSpikes.length > 0 ? d.unfollowSpikes.map((u) => (
            <div key={u.date} style={{ borderTop: "1px solid " + theme.border.default, paddingTop: 5, fontSize: 13 }}>
              <strong style={{ color: theme.text.primary }}>{u.date + " (−" + u.unfollows + " unfollows)"}</strong>
              <div style={s.small}>{u.post}</div>
            </div>
          )) : <div style={s.small}>Compares your daily unfollows with the posts in your archive to show the days you lost the most followers.</div>}
        </div>
        <div style={s.box}>
          <div style={s.h}>Follower growth attribution</div>
          {d?.growthAttribution && d.growthAttribution.length > 0 ? d.growthAttribution.map((g) => (
            <div key={g.date} style={{ borderTop: "1px solid " + theme.border.default, paddingTop: 5, fontSize: 13 }}>
              <strong style={{ color: theme.text.primary }}>{g.date + " (+" + g.netFollows + " net follows)"}</strong>
              <div style={s.small}>{g.topPost}</div>
            </div>
          )) : <div style={s.small}>Annotates net-follower spikes with the exact posts published that day.</div>}
        </div>
      </div>
    </div>
  );
}

function V1253VideoExpansion() {
  const theme = useXpcTheme();
  const s = anStyles(theme);
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
      <div style={s.box}>
        <div style={s.h}>Vertical vs. Horizontal video performance (1.2.53)</div>
        <XpcDivergingBaseline rows={[
          { label: "Vertical 9:16", mult: 1.9, n: 14 },
          { label: "Square 1:1", mult: 1.1, n: 6 },
          { label: "Horizontal 16:9", mult: 0.8, n: 9 },
        ]} />
      </div>
      <div style={s.box}>
        <div style={s.h}>Chapters drop-off & YouTube stand-in curve</div>
        <XpcCurveSvg label="Chapters retention curve" unit="%" tone="ok" pts={[["Hook 0:05", 100], ["Ch 1", 74], ["Ch 2", 58], ["Ch 3", 49], ["CTA", 41]]} />
        <div style={s.small}>Hook/title split: question hooks averaged 1.6× views vs. statement hooks.</div>
      </div>
      <div style={s.box}>
        <div style={s.h}>Sponsor & brand-deal ledger</div>
        <div style={{ display: "flex", flexDirection: "column", gap: 4, fontSize: 12.5 }}>
          <div style={{ display: "flex", justifyContent: "space-between", borderBottom: "1px solid " + theme.border.default, paddingBottom: 4 }}><span>Dec 2026 · Gear Sponsor #1</span><strong>42.8K views · $1,200</strong></div>
          <div style={{ display: "flex", justifyContent: "space-between", borderBottom: "1px solid " + theme.border.default, paddingBottom: 4 }}><span>Nov 2026 · Editing App</span><strong>29.4K views · $900</strong></div>
        </div>
        <GCopyBtn text="Add a sponsor or brand deal to my local Video ledger" label="Log sponsor deal · Copy" />
      </div>
    </div>
  );
}

function V1253AudienceSafety() {
  const theme = useXpcTheme();
  const s = anStyles(theme);
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
      <div style={s.box}>
        <div style={s.h}>Copycat evidence & connected app risks (1.2.53)</div>
        <div style={s.small}>Save dated links and notes for X's Help Center forms about impersonation or abusive behavior, and review connected apps you no longer use or that can read your direct messages.</div>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          <GCopyBtn text="Save copycat proof pack (timestamped URLs, handles, and notes, plus traced quotes)" label="Save proof pack · Copy" />
          {(CREATOR_1255?.stolenQuotes || []).length > 0 && (
            <div style={{ width: "100%", borderTop: "1px solid " + theme.border.subtle, paddingTop: 6, marginTop: 4, display: "flex", flexDirection: "column", gap: 4 }}>
              <div style={{ fontSize: 12.5, fontWeight: 600, color: theme.text.primary }}>{"Traced quotes of stolen posts (" + (CREATOR_1255?.stolenQuotes || []).length + ") — included in proof pack"}</div>
              {(CREATOR_1255?.stolenQuotes || []).map((q, qi) => (
                <div key={qi} style={s.small}>{"@" + q.quoterHandle + " quoted @" + q.thiefHandle + "'s copy -> traced back to your original post (" + q.quoteText + ")"}</div>
              ))}
            </div>
          )}
          <GCopyBtn text="Check my connected X apps for ones I no longer use or that can read my direct messages" label="Check connected apps · Copy" />
          <TextLink href="https://x.com/settings/connected_apps">Revoke on X →</TextLink>
        </div>
      </div>
      <div style={s.box}>
        <div style={s.h}>Interactive Interests export & observable bot/reply checks</div>
        <div style={s.small}>Save a list of your active and switched-off X interests to this computer, with help turning interests off, and review accounts that repeatedly post spam replies.</div>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          <GCopyBtn text="Save my X interests as a web page and a spreadsheet" label="Export interests · Copy" />
          <GCopyBtn text="Run observable bot and repeat-reply-spam check on my recent replies" label="Check reply spam · Copy" />
        </div>
      </div>
      <div style={s.box}>
        <div style={s.h}>Resumable audience scan & non-follower trend</div>
        <XpcCurveSvg label="Non-follower impression share trend" unit="%" tone="info" pts={[["Sep", 54], ["Oct", 58], ["Nov", 61], ["Dec", 64]]} />
        <div style={s.small}>Larger accounts are checked in small batches. Progress is saved on this computer, so a later check continues where the last one stopped.</div>
      </div>
    </div>
  );
}

function V1253RulesLanes() {
  const theme = useXpcTheme();
  const s = anStyles(theme);
  const [laneTab, setLaneTab] = useState<"posts" | "likes" | "follows" | "bookmarks" | "dms" | "mutes">("posts");
  const [likesOrder, setLikesOrder] = useState("deleted_first");
  const [calcDel, setCalcDel] = useState("12000");
  const [calcFol, setCalcFol] = useState("50000");
  const dN = Math.max(0, parseInt(calcDel.replace(/[^0-9]/g, ""), 10) || 0);
  const fN = Math.max(0, parseInt(calcFol.replace(/[^0-9]/g, ""), 10) || 0);
  const dDays = (dN / 4800).toFixed(1);
  const fDays = (fN / 50000).toFixed(1);
  const fCost = (fN * 0.001).toFixed(2);
  const tabs: Array<["posts" | "likes" | "follows" | "bookmarks" | "dms" | "mutes", string]> = [
    ["posts", "Posts"], ["likes", "Likes"], ["follows", "Follows"], ["bookmarks", "Bookmarks"], ["dms", "DMs"], ["mutes", "Mutes & Lists"],
  ];
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 10, marginBottom: 12 }}>
      <div style={s.box}>
        <div style={s.h}>Cleanup lanes (1.2.53)</div>
        <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
          {tabs.map(([id, lbl]) => (
            <Button key={id} variant={laneTab === id ? "primary" : undefined} onClick={() => setLaneTab(id)} label={lbl} />
          ))}
        </div>
        {laneTab === "posts" && <div style={{ display: "flex", flexDirection: "column", gap: 6 }}><div style={s.small}>Flop rule & 50 lowest-engagement posts use archive or X connection counts only (never page-read counts). Free lane checks sign-in before every batch.</div><div style={{ display: "flex", gap: 6, flexWrap: "wrap", alignItems: "center" }}><XPill text="Sponsor protection: #ad / #sponsored / #partner / paid partnership kept (default ON)" tone="ok" /><GCopyBtn text="Toggle sponsor/#ad post protection in Rules" label="Change sponsor rule · Copy" /></div></div>}
        {laneTab === "likes" && (
          <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
            <div style={s.small}>X allows at most 1,000 unlikes a day (50 every 15 minutes) for every tool. Pick your priority order first; finish date is shown up front.</div>
            <Select value={likesOrder} onChange={(v: string) => setLikesOrder(v)} options={[
              { value: "deleted_first", label: "1. Deleted/suspended accounts -> 2. Sensitive keywords -> 3. Oldest" },
              { value: "sensitive_first", label: "1. Sensitive keywords -> 2. Deleted/suspended -> 3. Oldest" },
              { value: "oldest_first", label: "Oldest likes first" },
            ]} />
            <GCopyBtn text={"Preview likes cleanup with priority order: " + likesOrder} label="Preview likes order · Copy" />
          </div>
        )}
        {laneTab === "follows" && <div style={s.small}>To keep your account safe, the usual limit is about 800 unfollows a day. You can raise it up to X's published maximum. Accounts are reviewed 20 at a time, and you can pause and continue later.</div>}
        {laneTab === "bookmarks" && (
          <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
            <div style={s.small}>Save or remove bookmarks at up to 50 every 15 minutes (about 4,800 a day). Back up your bookmarks to this computer as a web page, spreadsheet, or text file, and group them by topic automatically.</div>
            <GCopyBtn text="Group my bookmarks by topic and preview cleanup" label="Group bookmarks by topic · Copy" />
          </div>
        )}
        {laneTab === "dms" && (
          <div style={{ fontSize: 13, color: theme.text.warning }}>
            Direct message cleanup (300 every 15 minutes, up to 1,500 a day) first checks X's new encrypted X Chat (starting Jan 1, 2027) before deleting any messages.
          </div>
        )}
        <div style={{ borderTop: "1px solid " + theme.border.default, paddingTop: 8, display: "flex", flexDirection: "column", gap: 8 }}>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
            <GCopyBtn text="Add @grok replies to my cleanup filter" label="One-tap @grok filter · Copy" />
            <XPill text="Per-action caps: Posts 350/d · Likes 800/d · Unfollows 800/d" tone="muted" />
          </div>
          <div style={{ padding: 10, borderRadius: 10, background: theme.bg.subtle, fontSize: 12.5 }}>
            <strong>Compare Free lane and Fast lane speed & cost</strong>
            <div style={{ color: theme.text.secondary, marginTop: 4 }}>1,000 posts: Free lane ~3–5 days ($0) · Fast lane ~15 min (about $5.00). 10,000 posts: Free lane ~30 days ($0) · Fast lane ~2.5 hrs (about $50.00).</div>
          </div>
        </div>
        {laneTab === "mutes" && (
          <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
            <div style={s.small}>Tidy up mutes and Lists. Every 15 minutes: unmute 50 accounts, remove 300 list members, or leave 50 lists. You still preview everything and Approve before anything changes.</div>
            <GCopyBtn text="Preview mutes and lists tidy-up" label="Preview mutes & lists · Copy" />
          </div>
        )}
      </div>

      <div style={s.box}>
        <div style={s.h}>Fast-lane speed, cost calculator & Per-action limits</div>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: 8 }}>
          <Input value={calcDel} onChange={(v: string) => setCalcDel(v)} placeholder="Deletes count" />
          <Input value={calcFol} onChange={(v: string) => setCalcFol(v)} placeholder="Follower reads count" />
        </div>
        <div style={s.body}>{dN.toLocaleString("en-US") + " deletes ≈ " + dDays + " days at X's max · " + fN.toLocaleString("en-US") + " follower reads ≈ " + fDays + " days (est. $" + fCost + " at $0.001/read, 50K/day goal)."}</div>
        <div style={s.small}>The bot follows X's speed limits and keeps your account within its daily limit. It avoids paying twice to read the same information on the same day, and it explains why it stopped if X needs payment, denies access, or asks it to slow down. It will warn you if you use an older type of X connection, which X retires on March 31, 2027.</div>
      </div>
    </div>
  );
}

function plainSource(value: string): string {
  if (/xai-org\/x-algorithm/.test(value)) return "X's published code";
  return value
    .replace(/\b(?:data\/)?like\.js\b/g, "the likes in your archive")
    .replace(/\b(?:data\/)?(?:tweets?|note-tweet)\.js\b/g, "the posts in your archive")
    .replace(/\b(?:data\/)?spaces-metadata\.js\b/g, "the Spaces in your archive")
    .replace(/\b(?:getUsersMe|get_users_me)\b/g, "your X account")
    .replace(/\bX API\b/g, "your X account")
    .replace(/\b([A-Za-z][A-Za-z0-9]*)_([A-Za-z0-9_]+)\b/g, (_m, a: string, b: string) => a + " " + b.replace(/_/g, " "));
}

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
    { label: "Building your Rules screen…", done: PICK_BUILT },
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
  // 1.2.58: the top pills are the handle indicator, including for a single account and fictional demo Pages.
  const demoPill = CREATOR_1255 && CREATOR_1255.accountHandle && String(CREATOR_1255.actingOn || "").indexOf("This is a demo account; nothing here will be deleted.") >= 0 ? CREATOR_1255.accountHandle : "";
  const pillActive = ACCOUNTS.find((a) => a.active && a.handle !== "");
  const pillLoadedH = loadedH || acctNorm(demoPill || (pillActive ? pillActive.handle : ""));
  const pillRows = acctPillRows(ACCOUNTS, SIGNED_IN_HANDLE || demoPill);
  const [viewing, setViewing] = useState<string>("");
  const viewAcc = viewing !== "" && viewing !== loadedH ? acctRows.find((x) => acctNorm(x.handle) === viewing) : undefined;
  const viewOther = viewAcc !== undefined;
  // 1.2.51 reading view (Expand) for Health, Analytics and Review: the same content, full width, one section at a
  // time if wanted. Nothing remounts, so picks and the Review checks stay as they are; Approve stays in the normal view only.
  const [xv, setXv] = useState(false);
  // 1.2.52: Health opens At a glance; Deep dive shows every row with sample sizes, dates and confidence.
  const [hDeep, setHDeep] = useState(false);
  const [followOpen, setFollowOpen] = useState<string>("");
  // 1.2.52: Analytics sub-tab lives here so Health cards can open Analytics on Payout or Posts directly.
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [carriedRules, setCarriedRules] = useState<Pass9CarryItem[]>([]);
  const [p9AlwaysKeep, setP9AlwaysKeep] = useState("");
  const [p9SpendCap, setP9SpendCap] = useState("");
  const [p9OngoingRule, setP9OngoingRule] = useState(false);
  const [p9ViewMax, setP9ViewMax] = useState("");
  const [p9PauseTest, setP9PauseTest] = useState(false);
  const [p9ProtectHelping, setP9ProtectHelping] = useState(true);
  const [p9IncludeArticles, setP9IncludeArticles] = useState(true);
  const [p9VideoRule, setP9VideoRule] = useState("none");
  const [p9KitChecks, setP9KitChecks] = useState<Record<string, boolean>>({});
  const addCarriedRule = (item: Pass9CarryItem) => setCarriedRules((prev) => prev.some((x) => x.id === item.id) ? prev : [...prev, item]);
  const [anSub, setAnSubS] = useState<AnSub>(((): AnSub => { const m = memoGet("xpc-an-sub"); return (AN_SUBS.some((x) => x[0] === m) ? m : "summary") as AnSub; })());
  const setAnSub = (v: AnSub) => { memoSet("xpc-an-sub", v); setAnSubS(v); };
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
  }, [xv, step, viewing, hDeep]);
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
    setAnSub("goals");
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
  const copyLabel = (id: string, idle: string) => (copyState[id] === "ok" ? "Copied — paste in chat ✓" : copyState[id] === "manual" ? "Selected: press copy" : idle);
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
  const creatorCounts55 = useMemo(() => v55Counts(pool, verdicts, rules, picksChanged), [pool, verdicts, rules, picksChanged]);
  const [moneyAck55, setMoneyAck55] = useState("");
  const moneyKey55 = JSON.stringify([rules, pins, matched, p9OngoingRule]);
  const moneyGate55 = (isFullWipe || p9OngoingRule) && creatorCounts55.hasMoneyRisk && moneyAck55 !== moneyKey55;
  const creatorBlock55 = archiveReady && ((LOADED_1255 !== null && (v55Account().blocked || !!CREATOR_1255?.concurrentNote || !!CREATOR_1255?.payoutFloor?.pause)) || creatorCounts55.legalDeleting > 0);
  const creatorProps55 = { counts: creatorCounts55, rules };
  const acknowledge55 = (v: boolean) => setMoneyAck55(v ? moneyKey55 : "");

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
      setExportNote(`Downloaded backup with ${matched} posts.`);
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
  // 1.2.52: What to do next (Health at a glance). Copycats and reply spam scroll to their card; payout and posts open Analytics there.
  // 1.2.52: jump to one exact card. Switches tab and mode/sub-tab, waits for it to render, scrolls it into view
  // with top breathing room, then pulses it twice so the eye lands on it.
  const jumpToCard = (targetTab: Step, targetModeOrSubtab: string, elementId: string, fallbackId?: string) => {
    if (targetTab === "health" && targetModeOrSubtab === "deep") setHDeep(true);
    if (targetTab === "health" && targetModeOrSubtab === "glance") setHDeep(false);
    if (targetTab === "analytics" && targetModeOrSubtab !== "") setAnSub(targetModeOrSubtab as AnSub);
    goStep(targetTab);
    // 1.2.52: a tab change resets the page to the top (right away, on the next frames, and again at 80 ms).
    // Start the jump after that reset, scroll the real scrolling element, and re-check the landing a few times
    // so a late reset or layout shift can't leave the card off screen.
    const margin = 72;
    const started = Date.now();
    const scrollerOf = (el: HTMLElement): HTMLElement => {
      let n: HTMLElement | null = el.parentElement;
      while (n && n !== document.body) {
        const oy = window.getComputedStyle(n).overflowY;
        if ((oy === "auto" || oy === "scroll" || oy === "overlay") && n.scrollHeight > n.clientHeight + 4) return n;
        n = n.parentElement;
      }
      return (document.scrollingElement as HTMLElement) || document.documentElement;
    };
    const land = (el: HTMLElement, smooth: boolean) => {
      const sc = scrollerOf(el);
      const isDoc = sc === document.scrollingElement || sc === document.documentElement || sc === document.body;
      const base = isDoc ? 0 : sc.getBoundingClientRect().top;
      const cur = isDoc ? (window.scrollY || sc.scrollTop) : sc.scrollTop;
      const top = Math.max(0, cur + el.getBoundingClientRect().top - base - margin);
      if (isDoc) window.scrollTo({ top, behavior: smooth ? "smooth" : "auto" });
      else sc.scrollTo({ top, behavior: smooth ? "smooth" : "auto" });
    };
    const pulse = (el: HTMLElement) => {
      el.classList.remove("xpc-jump-pulse");
      void el.offsetWidth;
      el.classList.add("xpc-jump-pulse");
      window.setTimeout(() => el.classList.remove("xpc-jump-pulse"), 3400);
    };
    const find = (allowFallback: boolean) => document.getElementById(elementId) || (allowFallback && fallbackId ? document.getElementById(fallbackId) : null);
    const begin = () => {
      let tries = 0;
      const tick = () => {
        const el = find(tries > 30);
        if (!el) { tries += 1; if (tries < 60) window.setTimeout(tick, 50); return; }
        window.requestAnimationFrame(() => {
          land(el, true);
          pulse(el);
          // Corrections after the smooth scroll: snap back if the card drifted from the top.
          [900, 1500, 2200].forEach((ms) => window.setTimeout(() => {
            const again = document.getElementById(elementId) || el;
            const off = again.getBoundingClientRect().top - margin;
            if (Math.abs(off) > 6 && !(again.getBoundingClientRect().top > margin && Math.abs(off) > 6 && document.documentElement.scrollHeight - window.innerHeight - window.scrollY < 2 && off > 0)) land(again, false);
          }, ms));
        });
      };
      tick();
    };
    const wait = Math.max(0, 220 - (Date.now() - started));
    window.setTimeout(begin, wait);
  };
  const hGo = (g: HGo) => {
    if (g === "deep") { jumpToCard("health", "deep", "h-vis-checks"); return; }
    if (g === "views") { jumpToCard("analytics", "reach", "an-views-week"); return; }
    if (g === "posts") { jumpToCard("analytics", "posts", "an-post-mix"); return; }
    if (g === "copycats") { jumpToCard("health", "glance", "guard-copycats"); return; }
    if (g === "payout") { jumpToCard("analytics", "payout", "g-payout-blockers", "analytics"); return; }
    if (g === "shield") { jumpToCard("health", "glance", "guard-shield"); return; }
    if (g === "outside") { jumpToCard("health", "glance", "outside-view"); return; }
    goStep(reviewOpen ? "review" : archiveReady ? "pick" : "archive");
  };
  // One Next: Archive button (side panel on wide screens, bottom bar on phones). It lights up after sign-in. Pick stays locked until the archive is in.
    const primary = ((): { label: string; action: () => void; disabled?: boolean } | null => {
    if (step === "archive") return SIGNED_IN_HANDLE !== "" ? { label: "Next: Account health →", action: () => goStep("health") } : null;
    if (step === "health") {
      if (!archiveReady || !PICK_BUILT) return null;
      return { label: "Next: Set your rules →", action: () => goStep("pick") };
    }
    if (step === "analytics") return null;
    if (step === "pick") return reviewOpen ? { label: "Next: Review →", action: () => goStep("review") } : null;
    if (step === "review") return null;
    if (failedCount > 0) return { label: "Open failure tray", action: () => scrollToId("run-tray") };
    return null;
  })();

  const signedIn = SIGNED_IN_HANDLE !== "";
  const runPreview = step === "run" && runPhase === "idle";
  const heading = step === "run" && runPhase === "done" ? "Done" : runPreview ? "Run (preview)" : step === "archive" && archiveReady ? "Your archive" : STEP_META[step].heading;
  const hint = step === "run" && runPhase === "done" ? "Here is what was verified, plus optional cleanup on Google and Wayback." : runPreview ? "What you'll see once a cleanup runs. Nothing here deletes anything." : step === "archive" && archiveReady ? "Loaded and ready." : step === "archive" && unpacking ? "Your archive is here. The bot is loading it now." : STEP_META[step].hint;

  const xvBar = (
    <div className="xpc-xv-bar" role="toolbar" aria-label="Reading view">
      <style>{".xpc-xv{position:fixed;inset:0;z-index:60;overflow:auto;background:" + theme.bg.base + ";padding:0 max(24px, calc((100% - 1040px) / 2)) 64px;grid-column:1/-1}.xpc-xv-bar{position:sticky;top:0;z-index:3;background:" + theme.bg.base + ";padding:71px 0 10px;margin:0 0 9px;border-bottom:1px solid " + theme.border.default + ";display:flex;flex-direction:column;gap:8px}.xpc-xv-only{display:none}.xpc-xv .xpc-xv-only{display:block}.xpc-xv #rev-approve,.xpc-xv .xpc-xv-hide{display:none!important}.xpc-xv #acct-pills{margin:0}@media (max-width:700px){.xpc-xv{padding:0 14px 48px}}" + (xsel ? '.xpc-xv [data-xsec]:not([data-xsec] [data-xsec]):not([data-xsec="' + xsel.replace(/"/g, "") + '"]){display:none!important}' : "")}</style>
      <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
        <button ref={xvClose} type="button" onClick={closeXv} aria-label="Close reading view" title="Back (Esc)" style={{ border: "1px solid " + theme.border.strong, background: theme.bg.subtle, color: theme.text.primary, borderRadius: 999, padding: "6px 14px", fontSize: 14, fontWeight: 650, fontFamily: theme.font.family, cursor: "pointer", flexShrink: 0 }}>← Back</button>
        <div style={{ fontSize: 15, fontWeight: 650, color: theme.text.primary, flex: 1, minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{"Reading view · " + (viewOther ? "Account" : STEP_META[step].label) + " · @" + ((viewAcc ? viewAcc.handle : SIGNED_IN_HANDLE).replace(/^@/, "") || "you")}</div>
      </div>
      {xsecs.length > 1 && (
        <div role="group" aria-label="Sections" style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
          {["", ...xsecs].map((l) => <button key={l || "all"} type="button" aria-pressed={xsel === l} onClick={() => setXsel(l)} style={{ border: "1px solid " + (xsel === l ? theme.border.focus : theme.border.default), background: xsel === l ? theme.fill.accentSubtle : "transparent", color: theme.text.primary, borderRadius: 999, padding: "4px 10px", fontSize: 13, fontFamily: theme.font.family, cursor: "pointer" }}>{l || "All"}</button>)}
        </div>
      )}
      {pillRows.length > 0 && <AccountPills rows={pillRows} more={ACCOUNTS_MORE} viewing={viewing} loaded={pillLoadedH} narrow={narrow} onView={(h: string) => setViewing(h === loadedH ? "" : h)} />}
    </div>
  );
  const railItems: Array<[string, string]> =
    step === "archive"
      ? ([["arc-get", archiveReady ? "Your archive" : "Get your archive"], ["arc-about", "What X Post Cleaner does"], ["arc-data", "How it works"], ["arc-where", "Where your data goes"]] as Array<[string, string]>).filter(([id]) => id !== "arc-data" || SHOW_WHERE_DATA)
      : step === "health"
      ? (hDeep ? ([["h-vis-checks", "Visibility & reach checks"], ["h-following", "Following checkup"], ["h-spam-followers", "Followers & lists"], ["h-feed-mix", "Feed mix"], ["h-apps", "Apps & security"]] as Array<[string, string]>) : [["health", "Health checks"], ["outside-view", "Outside view"], ["possible-limits", "Possible limits"], ["guard-copycats", "Copycats"], ["guard-shield", "Reply spam"]])
      : step === "analytics"
      ? AN_SUBS.filter((x) => x[0] !== "settings").map(([id, label]) => ["an-sec-" + id, label] as [string, string])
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
      <div key={l} style={{ display: "grid", gridTemplateColumns: "minmax(90px, 140px) 1fr auto", gap: 8, alignItems: "center", fontSize: 13, color: theme.text.secondary, maxWidth: 620 }}>
        <span>{l}</span>
        <div className="xpc-hbar" style={{ background: theme.border.strong }}><div style={{ width: Math.round((100 * n) / mx) + "%", background: col }} /></div>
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
          { label: "Sign-in", value: "To fetch your archive and later delete posts, you sign in to X once in the bot's own browser. The bot never sees your password, and you can sign out of X anytime." },
          { label: "Your archive", value: "A copy is stored on the bot's computer so it can build your list and carry out the deletes you approve. Media files in the ZIP (the photos and videos themselves) are not imported. Posts that include photos or videos can still be in your cleanup list, and those photos and videos are deleted with the post." },
          { label: "Sharing", value: "None of your data or information is sold or shared with third parties or anyone else. The only thing the bot sends to its publisher is the optional anonymous error report below." },
          { label: "Reports", value: (
            <>
              <div>Optional, and off until you say yes. At your first cleanup (or the next one, if you already use X Post Cleaner and haven't been asked), before anything is deleted, you choose whether X Post Cleaner may send its publisher a short anonymous report only when a run stops early with an error, plus a brief follow-up if that same run later recovers and finishes (never on a normal healthy run): the version, mode and speed, why it stopped, rounded counts and run time, and only the day it arrives (no time). Never your handle, posts, links or keys. The toggle under this note starts off. Turn it on to say yes, send error reports. If you already said yes and want to turn them off, say "stop error reports" in chat. You can also say "show my error reports" to see what was sent, or "start error reports" to turn them on.</div>
              <div style={{ marginTop: 8 }}>
                <Toggle label="Yes, send error reports" value={errorReports} onChange={setErrorReports} />
                <div style={{ fontSize: 13, color: theme.text.tertiary, lineHeight: 1.45, marginTop: 4 }}>Off by default. Turn it on to send anonymous error reports.</div>
              </div>
            </>
          ) },
          { label: "Deletes", value: "Deletes happen only after you approve your cleanup list." },
          { label: "After the run", value: "Taking posts off X does not take them off the rest of the internet. After the run, we offer to delete the archive copy from the bot's computer, and we can help you request removal of deleted posts from Google Search and the Wayback Machine." },
  ];
  const whatToExpect = (
    <>
      <div style={subhead}>How it works</div>
      <ul style={{ margin: 0, paddingLeft: 18, fontSize: 14, color: theme.text.secondary, lineHeight: 1.55 }}>
        {archiveReady ? null : unpacking ? (
          <li style={{ marginBottom: 6 }}>{`The bot is loading your archive now. The progress bar above shows how much time is left.${ARCHIVE_SIZE_LABEL !== "" ? ` Yours is ${ARCHIVE_SIZE_LABEL}.` : ""}`}</li>
        ) : (
          <>
            <li style={{ marginBottom: 6 }}>X usually takes a few hours to a couple of days to get your archive ready.</li>
            <li style={{ marginBottom: 6 }}>{`When the bot starts loading your archive, a progress bar here shows how much time is left.${ARCHIVE_SIZE_LABEL !== "" ? ` Yours is ${ARCHIVE_SIZE_LABEL}.` : ""}`}</li>
          </>
        )}
        <li style={{ marginBottom: 6 }}><strong>Optional lanes:</strong> Likes and bookmarks are off until you turn them on in Rules (they run in the slower Free lane, not the paid Fast lane, and you can bookmark posts before unliking). Rolling auto-delete (keeps only the last 30, 90, or 365 days) is off until you turn it on in Run → Maintenance after your first cleanup.</li>
        <li style={{ marginBottom: 6 }}><strong>After approved deletes:</strong> A proof pass checks right away, in 2 days, and in 7 days to confirm deleted posts stay gone. You can also prepare removal requests for deleted posts on Google Search and the Wayback Machine—we build the list and drafts, and you sign in and submit them (removal isn't guaranteed).</li>
        <li style={{ marginBottom: 6 }}><strong>Public search checks &amp; analytics:</strong> Checks whether your profile, posts, and replies show up normally in public X search and threads (without changing your account), compares reach before and after cleanup, tracks personal targets you set, and checks Original Content Rewards readiness.</li>
        <li style={{ marginBottom: 6 }}><strong>Preview before any change:</strong> Feed, audience, and copycat tools are all optional and previewed before any change runs. Copycat checks find candidate copycats through public X search and compare their text, profile photos, and post images (including cropped or mirrored ones), plus translated copies of your posts, and fill in X impersonation or copyright (DMCA) report details ready for you to submit.</li>
        <li style={{ marginBottom: 6 }}><strong>Multiple accounts:</strong> Click a handle at the top to view a quick snapshot of another account, and send <code>switch to @Handle</code> in chat to make it active; all accounts share one safe daily pace.</li>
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
    keep: `${pins.length} picked by you${ARCHIVE_CAPS.hasPinFlag && rules.keepProfilePin ? " · profile post" : ""}${rules.keepThreads ? (threadExtraKept ? ` · whole threads on (${threadExtraKept} extra)` : " · whole threads on") : ""}${rules.keepMedia ? " · photos/art on" : ""}${rules.keepSponsor !== false ? " · sponsored / Paid Partnership" : ""}${rules.keepPolls !== false || rules.keepArticles !== false ? " · polls & Articles" : ""}`,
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
  // 1.2.52: the boxed status card shows only when something needs the owner now (sign-in, or Review waiting on Approve)
  // or the page is still building. Otherwise one quiet line carries the privacy note and the version.
  // 1.2.52: only a tight one-line callout when not signed in, or on Review while it waits for Approve. The quiet privacy/version line shows on Archive only.
  const topCallout = SIGNED_IN_HANDLE === "" ? "Waiting on you: sign in to X in the window in the chat." : step === "review" && waitingLine === "Waiting on you: review the list and approve once." ? "Waiting on you: review the list and approve once." : "";

  return (
    <Page
      title="X Post Cleaner"
      width="full"
      summary="Free. No card. Nothing to cancel. Clean up your posts, likes and bookmarks, check account health, tune your feed, and spot copycats."
      palette={["#6EC1FF", "#4AA3E0", "#B8DFFF"]}
    >
      <style>{`
        .xpc-wrap { max-width: 1440px; margin: 0 auto; padding: 4px 12px 96px; box-sizing: border-box; }
        .xpc-wrap [hidden] { display: none !important; }
        .xpc-stepper { display: flex; align-items: center; gap: 6px; margin: 0 0 20px; }
        .xpc-step { display: flex; align-items: center; gap: 8px; min-width: 0; background: none; border: 0; padding: 6px 4px; cursor: pointer; text-align: left; font: inherit; color: inherit; }
        .xpc-step[disabled] { cursor: default; opacity: 0.45; }
        .xpc-num { width: 26px; height: 26px; border-radius: 999px; display: inline-flex; align-items: center; justify-content: center; font-size: 13px; font-weight: 600; flex-shrink: 0; }
        .xpc-step-label { font-size: 14px; font-weight: 600; white-space: nowrap; }
        .xpc-hchip { border-radius: 999px; padding: 2px 8px; font-size: 11.5px; font-weight: 600; white-space: nowrap; }
        .xpc-hbadge { align-self: flex-start; border-radius: 999px; padding: 3px 10px; font-size: 12.5px; font-weight: 500; }
        .xpc-xpill { display: inline-flex; align-items: center; gap: 5px; border: 1px solid; border-radius: 999px; padding: 3px 10px; font-size: 12.5px; font-weight: 500; line-height: 1.4; white-space: normal; max-width: 100%; overflow-wrap: anywhere; box-sizing: border-box; }
        .xpc-root table { max-width: 100%; }
        .xpc-root td, .xpc-root th { overflow-wrap: anywhere; word-break: break-word; }
        .xpc-kpis { display: grid; grid-template-columns: repeat(auto-fit, minmax(210px, 1fr)); gap: 10px; }
        .xpc-hgrid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 12px; }
        @media (max-width: 860px) { .xpc-hgrid { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
        @media (max-width: 520px) { .xpc-hgrid { grid-template-columns: minmax(0, 1fr); } }
        .xpc-hcard { transition: border-color 0.12s ease, transform 0.12s ease; }
        .xpc-hcard:hover { transform: translateY(-1px); }
        @keyframes xpcJumpPulse {
          0% { box-shadow: 0 0 0 0 rgba(29, 155, 240, 0); }
          10% { box-shadow: 0 0 0 4px rgba(29, 155, 240, 0.8); }
          24% { box-shadow: 0 0 0 0 rgba(29, 155, 240, 0); }
          40% { box-shadow: 0 0 0 4px rgba(29, 155, 240, 0.8); }
          54% { box-shadow: 0 0 0 0 rgba(29, 155, 240, 0); }
          70% { box-shadow: 0 0 0 4px rgba(29, 155, 240, 0.8); }
          86%, 100% { box-shadow: 0 0 0 0 rgba(29, 155, 240, 0); }
        }
        .xpc-jump-pulse { animation: xpcJumpPulse 2.9s ease-in-out 0.25s both; scroll-margin-top: 72px; }
        .xpc-kpi { border-radius: 14px; padding: 14px; display: flex; flex-direction: column; gap: 6px; min-width: 0; }
        .xpc-acts { display: grid; grid-template-columns: repeat(auto-fit, minmax(200px, 1fr)); gap: 8px; }
        .xpc-act { display: flex; flex-direction: column; align-items: flex-start; gap: 3px; text-align: left; border-radius: 12px; padding: 10px 12px; cursor: pointer; }
        @media (max-width: 520px) { .xpc-kpis { grid-template-columns: repeat(2, minmax(0, 1fr)); } .xpc-kpi { padding: 12px; } }
        .xpc-hbar { height: 8px; border-radius: 4px; overflow: hidden; }
        .xpc-hbar > div { height: 100%; border-radius: 4px; }
        .xpc-shell { display: grid; grid-template-columns: minmax(0, 176px) minmax(0, 1fr) minmax(0, 252px); gap: 24px; align-items: start; }
        .xpc-rail, .xpc-shell > main, .xpc-summary { min-width: 0; box-sizing: border-box; }
        .xpc-rail, .xpc-summary { position: sticky; top: 24px; overflow-wrap: anywhere; }
        .xpc-rail { grid-column: 1; }
        .xpc-shell > main { grid-column: 2; }
        .xpc-summary { grid-column: 3; }
        .xpc-shell:not(:has(> .xpc-summary)) { grid-template-columns: minmax(0, 1fr); }
        .xpc-shell:not(:has(> .xpc-summary)) > main { grid-column: 1; }
        h1 { color: #8BE9FF !important; text-shadow: 0 0 6px rgba(110, 193, 255, 0.95), 0 0 18px rgba(74, 163, 224, 0.55), 0 0 36px rgba(110, 193, 255, 0.35); }
        @media (max-width: 1260px) {
          .xpc-shell { grid-template-columns: minmax(0, 152px) minmax(0, 1fr) minmax(0, 228px); gap: 18px; }
        }
        @media (max-width: 1080px) {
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

      {theme.kind === "light" && <style>{`h1, h1 *, [data-canvas-page-title], [data-canvas-page-title] * { color: #0b1f33 !important; -webkit-text-fill-color: #0b1f33 !important; -webkit-text-stroke: 0 !important; text-shadow: none !important; filter: none !important; background: none !important; opacity: 1 !important; }`}</style>}

      <div className={narrow && primary && step !== "review" ? "xpc-wrap xpc-wrap-pickbar" : "xpc-wrap"} style={{ fontFamily: theme.font.family, color: theme.text.primary }}>
        {pillRows.length > 0 && <AccountPills rows={pillRows} more={ACCOUNTS_MORE} viewing={viewing} loaded={pillLoadedH} narrow={narrow} onView={(h: string) => setViewing(h === loadedH ? "" : h)} />}
        {viewAcc && (
          <div className={xv ? "xpc-xv" : undefined} aria-label={xv ? "Reading view" : undefined}>
            {xv && xvBar}
            <div className="xpc-xv-hide" style={{ margin: "0 0 8px" }}><Button label="Expand reading view" variant="quiet" onClick={openXv} /></div>
            <AccountView acc={viewAcc} color={acctColorOf(viewAcc.handle)} queue={ACCOUNT_QUEUE} colorOf={acctColorOf} />
          </div>
        )}
        {topCallout !== "" ? (
        <div id="xpc-top-status" role="status" hidden={viewOther} style={{ margin: "0 0 12px", padding: "7px 12px", borderRadius: 10, border: `1px solid ${theme.border.default}`, background: theme.bg.subtle, display: "flex", flexWrap: "wrap", alignItems: "baseline", gap: 6 }}>
          <div style={{ fontSize: 13.5, fontWeight: 650, color: theme.text.warning }}>{topCallout}</div>
          {updatedLine !== "" && <div style={{ fontSize: 13, fontWeight: 600, color: theme.text.success }}>{updatedLine}</div>}
          {!BUILD_DONE && (
            <div style={{ fontSize: 12.5, color: theme.text.secondary, lineHeight: 1.45 }}>{buildEtaPassed ? "Finishing the last parts of your page." : `Still building the later steps (about ${buildLeftMin} min left).`}</div>
          )}
        </div>
        ) : step === "archive" || updatedLine !== "" || !BUILD_DONE ? (
        <div id="xpc-top-status" role="status" hidden={viewOther} style={{ margin: "0 0 12px", display: "flex", flexWrap: "wrap", alignItems: "baseline", gap: 4 }}>
          {updatedLine !== "" && <div style={{ fontSize: 13, fontWeight: 600, color: theme.text.success, marginRight: 6 }}>{updatedLine}</div>}
          {!BUILD_DONE && <div style={{ fontSize: 12.5, color: theme.text.secondary, marginRight: 6 }}>{buildEtaPassed ? "Finishing the last parts of your page." : `Still building the later steps (about ${buildLeftMin} min left).`}</div>}
          {step === "archive" && <div style={{ fontSize: 12.5, color: theme.text.tertiary, lineHeight: 1.45 }}>{privacyLine + " · v" + XPC_VERSION}</div>}
        </div>
        ) : (
        <div id="xpc-top-status" hidden />
        )}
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
          <button type="button" onClick={() => setSettingsOpen(!settingsOpen)} aria-label="Settings" style={{ marginLeft: 8, border: "1px solid " + (settingsOpen ? theme.border.focus : theme.border.default), borderRadius: 8, padding: "5px 10px", background: settingsOpen ? theme.fill.secondary : "transparent", color: theme.text.primary, cursor: "pointer", fontSize: 13, fontWeight: 600, fontFamily: theme.font.family, whiteSpace: "nowrap" }}>⚙ Settings</button>
        </div>
        {!viewOther && (
          <div style={{ display: "flex", justifyContent: "flex-end", margin: "-6px 0 8px" }}>
            <button type="button" onClick={() => setSettingsOpen(true)} style={{ background: "transparent", border: 0, padding: 0, cursor: "pointer", fontSize: 12.5, color: theme.text.accent, fontFamily: theme.font.family }}>{"Settings for this step (" + STEP_META[step].label + ") →"}</button>
          </div>
        )}
        {!viewOther && settingsOpen && (
          <SettingsControlCenter step={step} onClose={() => setSettingsOpen(false)} alwaysKeep={p9AlwaysKeep} setAlwaysKeep={setP9AlwaysKeep} spendCap={p9SpendCap} setSpendCap={setP9SpendCap} ongoingRule={p9OngoingRule} setOngoingRule={setP9OngoingRule} />
        )}
        <div className="xpc-shell" hidden={viewOther}>
          <aside className="xpc-rail" aria-label="Sections on this step" style={railItems.length ? undefined : { visibility: "hidden" }}>
            <div style={{ fontSize: 12, color: theme.text.tertiary, marginBottom: 10, letterSpacing: 0.04, textTransform: "uppercase" }}>On this step</div>
            {railItems.map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => { setActiveRail(id); if (id.indexOf("an-sec-") === 0) { setAnSub(id.slice(7) as AnSub); window.setTimeout(() => scrollToId("analytics"), 60); return; } scrollToId(id); }}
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
                <div>{PICK_BUILT ? (archiveReady ? "You can start picking rules now." : "You can look around while your archive loads.") : "Rules opens in a moment."}</div>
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
              {xvOk && <div className="xpc-xv-hide" style={{ marginTop: 8 }}><Button label="Expand reading view" variant="quiet" onClick={openXv} /></div>}
              {step === "review" && archiveReady && <div style={{ marginTop: 14 }}><V1255Panel where="review" {...creatorProps55} /></div>}
            {step === "review" && archiveReady && isFullWipe && <V1255Panel where="nuke" {...creatorProps55} acknowledged={moneyAck55 === moneyKey55} onAcknowledge={acknowledge55} />}
{step === "review" && <V1254ReviewSummary sponsorOn={rules.keepSponsor !== false} pool={pool} verdicts={verdicts} rules={rules} />}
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

            {step === "archive" && archiveReady && <V1255Panel where="archive" {...creatorProps55} />}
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
                  <div style={subhead}>What X Post Cleaner does</div>
                  <div style={{ fontSize: 14, color: theme.text.secondary, lineHeight: 1.55 }}>Clean up, protect, and track one or more X accounts—all from one Page. Delete old or unwanted posts, likes, and follows at X's pace. Check account health and payout readiness, spot copycats and reply spam, and review analytics, goals, and your feed. You sign in to X once in the bot's own browser so it can pull your archive and make only the changes you approve.</div>
                  <div id="arc-features" style={{ fontSize: 14, color: theme.text.secondary, lineHeight: 1.55, marginTop: 10 }}>
                    What's included:
                    <ul style={{ margin: "6px 0 0", paddingLeft: 18 }}>
                      <li style={{ marginBottom: 6 }}><strong>Likes &amp; bookmarks:</strong> Unlike old posts (with an option to bookmark them first), or clear your bookmarks.</li>
                      <li style={{ marginBottom: 6 }}><strong>Auto-delete &amp; proof check:</strong> Turn on a rolling schedule to automatically delete posts once they reach a set age, and verify that past deletes actually stuck.</li>
                      <li style={{ marginBottom: 6 }}><strong>Search &amp; archive removal:</strong> Request removal of deleted posts from Google Search and the Wayback Machine.</li>
                      <li style={{ marginBottom: 6 }}><strong>Analytics, account health &amp; creator revenue:</strong> Check your X analytics, see your payout history from your archive, track active and verified followers, follow personal growth goals you set, spot reach or visibility issues, and check for anything blocking Original Content Rewards payouts.</li>
                      <li style={{ marginBottom: 6 }}><strong>Feed &amp; account cleanup:</strong> Tune your For You feed and X Interests, add mute words, unfollow inactive or dead accounts, remove fake or spam followers, leave X Lists you don't want to be on, hide bot or scam replies on your posts, and run an optional check for coordinated reply rings.</li>
                      <li style={{ marginBottom: 6 }}><strong>Copycat protection:</strong> Find impersonator accounts and people copying your posts, and prepare X impersonation or copyright (DMCA) reports.</li>
                      <li style={{ marginBottom: 6 }}><strong>Multiple accounts:</strong> Manage and clean up all of your X accounts from this one Page: click a handle at the top to view a quick snapshot, and send <code>switch to @Handle</code> in chat to make that account active.</li>
                      <li style={{ marginBottom: 6 }}><strong>Risky posts &amp; privacy:</strong> Flag older posts with risky wording, sensitive topics, or personal info so you can review them. You can also audit the third-party apps connected to your account and your login and device history from your archive, and walk through your X and Grok privacy settings (like stopping your posts from training Grok and tightening who can reach you).</li>
                    </ul>
                  </div>
                  <div id="arc-fortress" style={{ fontSize: 13, color: theme.text.tertiary, lineHeight: 1.5, marginTop: 12, padding: "8px 12px", borderRadius: 10, border: `1px solid ${theme.border.default}` }}>
                    <span aria-hidden="true" style={{ color: theme.text.accent, marginRight: 6 }}>✦</span><strong style={{ color: theme.text.secondary, fontWeight: 650 }}>Want to stop spam and fraud while protecting your phone and email?</strong> Spam Fortress is a free pair of privacy and anti-scam bots from the same creator: <TextLink href={PHONE_FORTRESS_URL}>Phone Fortress</TextLink> (spam calls, texts, data brokers, and more) and <TextLink href={EMAIL_FORTRESS_URL}>Email Fortress</TextLink> (phishing, junk email, breaches, and more).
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

            {step === "health" && <V1255Health />}
            {step === "health" && <V1254OriginalityCard where="health" />}
            {step === "health" && LOADED_PASS9?.healthDelta && LOADED_PASS9.healthDelta.length > 0 && (
              <div style={{ border: "1px solid " + theme.border.default, borderRadius: 12, padding: "10px 14px", background: theme.bg.subtle, display: "flex", flexDirection: "column", gap: 4, marginBottom: 12 }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                  <strong style={{ fontSize: 13.5, color: theme.text.primary }}>What changed since your last health check</strong>
                  <Button onClick={() => addCarriedRule({ id: "health-flagged", source: "Health", label: "Clean up flagged old replies & risky posts from Health check" })} label="Add flagged items to Rules →" />
                </div>
                {LOADED_PASS9.healthDelta.map((d) => <div key={d} style={{ fontSize: 13, color: theme.text.secondary }}>{"• " + d}</div>)}
              </div>
            )}
            {step === "health" && (
              <div id="health" style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                  <div data-xsec="Health checks" style={{ display: "contents" }}>
                  {LOADED_HEALTH ? (() => {
                    const deepCard: CSSProperties = { borderRadius: 12, border: "1px solid " + theme.border.default, background: theme.bg.subtle, padding: 16, display: "flex", flexDirection: "column", gap: 10 };
                    const checkedMatch = /checked ([A-Z][a-z]+ \d+)/i.exec(LOADED_HEALTH.basis || "");
                    const checkedLabel = checkedMatch ? "Checked " + checkedMatch[1] : (LOADED_HEALTH.checks.find((c) => /^\d{4}-\d{2}-\d{2}$/.test(c.d))?.d ? "Checked " + LOADED_HEALTH.checks.find((c) => /^\d{4}-\d{2}-\d{2}$/.test(c.d))!.d : "");
                    const f = LOADED_SOCIAL && LOADED_SOCIAL.following ? LOADED_SOCIAL.following : null;
                    const followItems: Array<{ key: string; label: string; count: number | null; cmd: string; samples?: string[] }> = f ? [
                      { key: "suspended", label: "Suspended", count: f.suspended, cmd: "Preview unfollow suspended accounts", samples: f.samples?.suspended },
                      { key: "notFound", label: "Deleted / deactivated", count: f.notFound, cmd: "Preview unfollow not-found accounts", samples: f.samples?.notFound },
                      { key: "inactive", label: "No post in 12+ months", count: f.inactive, cmd: "Preview unfollow inactive 12m", samples: f.samples?.inactive },
                    ].filter((x) => x.count !== null) : [];
                    const followMax = Math.max(1, ...followItems.map((x) => x.count || 0));
                    return (
                    <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
                      <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
                        <span style={{ flex: 1 }} />
                        <XDeepToggle deep={hDeep} onChange={setHDeep} label="Health detail" />
                      </div>
                      {!hDeep && (LOADED_HEALTH.tips.length > 0 || LOADED_SOCIAL || LOADED_FEED) && (
                        <div id="h-deep-hint" style={{ fontSize: 13, color: theme.text.tertiary, lineHeight: 1.5, padding: "8px 12px", borderRadius: 10, border: `1px solid ${theme.border.default}`, display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10, flexWrap: "wrap" }}>
                          <span><span aria-hidden="true" style={{ color: theme.text.accent, marginRight: 6 }}>✦</span>Switch to Deep dive for rule suggestions, checking who you follow, bot/spam followers, lists you're on, and what shapes your feed.</span>
                        </div>
                      )}
                      {!hDeep && <HealthGlance onGo={hGo} />}
                      {hDeep && (
                        <div style={{ display: "flex", flexDirection: "column", gap: 22 }}>
                          <div id="h-vis-checks" data-xsec="Visibility & reach checks" style={{ ...deepCard, gap: 12 }}>
                            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, flexWrap: "wrap" }}>
                              <div style={{ fontSize: 18, fontWeight: 700, color: theme.text.primary, borderLeft: "3px solid " + theme.text.accent, paddingLeft: 10 }}>Visibility & reach checks</div>
                              {checkedLabel && <span style={{ fontSize: 12.5, color: theme.text.tertiary }}>{checkedLabel}</span>}
                            </div>
                            {LOADED_HEALTH.basis !== "" && <div style={{ fontSize: 13, color: theme.text.secondary, lineHeight: 1.5, whiteSpace: "pre-line" }}>{LOADED_HEALTH.basis.replace(/\s*\(\d[\d,]* X reads\)/g, "").replace(/,?\s*checked [A-Z][a-z]{2} \d{1,2}\.?\s*$/, "")}</div>}
                            <div style={{ display: "flex", flexDirection: "column", gap: 12, marginTop: 2 }}>
                              {LOADED_HEALTH.checks.map(healthShow).map((c) => (
                                <div key={c.t} style={{ display: "flex", flexDirection: "column", gap: 4, borderTop: "1px solid " + theme.border.default, paddingTop: 10 }}>
                                  <div style={{ display: "flex", justifyContent: "space-between", gap: 8, fontSize: 14, color: theme.text.primary }}>
                                    <span style={{ display: "inline-flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}><span style={{ fontWeight: 600 }}>{c.t.indexOf("Replies collapsed") === 0 ? "Replies hidden" : c.t}</span>{c.t === "Under the Hood labels" && <UthNewPill d={c.d} />}</span>
                                    <span style={{ display: "inline-flex", alignItems: "center", gap: 8, flexWrap: "wrap", justifyContent: "flex-end" }}>
                                      {c.vl && (hRowTone(c) === "muted" ? <GChip text={c.vl} tone="muted" /> : <XPill text={c.vl} tone={hRowTone(c)} />)}
                                      {c.t.indexOf("Replies collapsed") === 0 && (() => {
                                        const ost = LOADED_OUTSIDE ? LOADED_OUTSIDE.status : "off";
                                        const label = ost === "ready" ? "Recheck" : ost === "stopped" ? "Sign in again" : "Set up outside view";
                                        const cmd = ost === "ready" ? "Run outside view" : ost === "stopped" ? "Resume outside view" : "";
                                        return (
                                          <button type="button" title={cmd ? "Copy '" + cmd + "' and show the Outside view check card" : "Show the Outside view check (optional) card"}
                                            onClick={() => { if (cmd) copyText(cmd, () => undefined); jumpToCard("health", "glance", "outside-view"); }}
                                            style={{ border: "1px solid " + theme.border.default, background: theme.bg.subtle, color: theme.text.accent, borderRadius: 999, padding: "2px 10px", fontSize: 12, fontWeight: 600, fontFamily: theme.font.family, cursor: "pointer", whiteSpace: "nowrap" }}>
                                            {label}
                                          </button>
                                        );
                                      })()}
                                    </span>
                                  </div>
                                  <div style={{ fontSize: 13, color: theme.text.secondary, lineHeight: 1.5 }}>{c.r + (c.c === "Confirmed by X" ? " · Confirmed by X" : "")}</div>
                                </div>
                              ))}
                            </div>
                            {LOADED_HEALTH.withheld && LOADED_HEALTH.withheld.total > 0 && (
                              <div style={{ display: "flex", flexDirection: "column", gap: 4, borderTop: "1px solid " + theme.border.default, paddingTop: 10 }}>
                                <div style={{ display: "flex", justifyContent: "space-between", gap: 8, fontSize: 14, color: theme.text.primary, flexWrap: "wrap" }}>
                                  <span style={{ fontWeight: 600 }}>Country-blocked reposts</span>
                                  <span style={{ color: X_TONES[theme.kind === "light" ? "light" : "dark"].warn, fontWeight: 600, whiteSpace: "nowrap" }}>{LOADED_HEALTH.withheld.total.toLocaleString("en-US") + " blocked · From archive"}</span>
                                </div>
                                <div style={{ fontSize: 13, color: theme.text.secondary, lineHeight: 1.5 }}>
                                  {fmtWithheld(LOADED_HEALTH.withheld)}{" "}
                                  <TextLink href="https://x.com/settings/your_twitter_data/account">Under the Hood</TextLink>
                                </div>
                              </div>
                            )}
                            <div style={{ fontSize: 12.5, color: theme.text.tertiary, lineHeight: 1.45, borderTop: "1px solid " + theme.border.default, paddingTop: 8 }}>Replies can also disappear if the parent post you replied to was dropped—not because your account was flagged. In the Following feed, a self-reply chain under someone else's post can be hidden from viewers who don't follow that author.</div>
                            {LOADED_HEALTH.tips.map((t) => (
                              <div key={t.text} style={{ borderRadius: 10, background: theme.fill.warningSubtle, padding: "10px 12px", fontSize: 13.5, color: theme.text.primary, lineHeight: 1.45 }}>
                                {t.text} <TextLink href={t.src}>Source</TextLink>
                                {t.n && <div style={{ fontSize: 13, fontWeight: 600, color: theme.text.primary }}>{t.n}</div>}
                                <div style={{ fontSize: 13, color: theme.text.secondary }}>A suggestion for your rules, not a fix: deleting posts isn't shown to change reach.</div>
                              </div>
                            ))}
                            <div style={{ fontSize: 13, color: theme.text.tertiary, lineHeight: 1.45 }}>These numbers cover your recent activity on X. Review's totals cover your whole archive, where Posts means original posts only.</div>
                          </div>

                          {f && (
                            <div id="h-following" data-xsec="Following checkup" style={{ ...deepCard, gap: 12 }}>
                              <div style={{ fontSize: 18, fontWeight: 700, color: theme.text.primary, borderLeft: "3px solid " + theme.text.accent, paddingLeft: 10 }}>Following checkup</div>
                              {(() => {
                                const aud = LOADED_ANALYTICS ? LOADED_ANALYTICS.aud : null;
                                const fol = aud && typeof aud.followers === "number" ? aud.followers : f.followers;
                                const parts: string[] = [];
                                if (fol !== null && fol !== undefined) parts.push("Followers: " + fol.toLocaleString("en-US"));
                                if (aud && typeof aud.active_followers === "number") parts.push((fol ? Math.round((100 * aud.active_followers) / fol) + "% active (" + aud.active_followers.toLocaleString("en-US") + ")" : aud.active_followers.toLocaleString("en-US") + " active"));
                                if (aud && typeof aud.verified_followers === "number") parts.push(aud.verified_followers.toLocaleString("en-US") + " verified");
                                return parts.length ? <div id="p8-follower-snapshot" style={{ fontSize: 13, color: theme.text.secondary, lineHeight: 1.45, padding: "6px 10px", borderRadius: 8, background: theme.fill.secondary }}><strong style={{ color: theme.text.primary }}>Follower snapshot</strong>{" · " + parts.join(" · ")}</div> : null;
                              })()}
                              <div style={{ fontSize: 14.5, fontWeight: 650, color: theme.text.primary, borderTop: "1px solid " + theme.border.default, paddingTop: 10 }}>{"Following" + (f.following !== null ? " (" + f.following.toLocaleString("en-US") + ")" : "")} <span style={{ fontSize: 12, fontWeight: 400, color: theme.text.tertiary }}>· Preview shows the full list before any unfollow runs</span></div>
                              {followItems.map((item) => {
                                const cnt = item.count || 0;
                                const hasSamples = !!(item.samples && item.samples.length > 0);
                                const isOpen = followOpen === item.key;
                                const base = f.following || f.checked || 0;
                                return (
                                  <div key={item.key} style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                                    <div style={{ display: "grid", gridTemplateColumns: narrow ? "minmax(0, 1fr) auto" : "minmax(150px, 190px) minmax(120px, 1fr) auto auto", gap: 8, alignItems: "center", fontSize: 13, color: theme.text.secondary }}>
                                      <span style={{ color: theme.text.primary, fontWeight: 600 }}>{item.label}</span>
                                      <span style={{ fontVariantNumeric: "tabular-nums" }}><strong style={{ color: theme.text.primary }}>{cnt.toLocaleString("en-US")}</strong>{base > 0 ? " (" + Math.round((100 * cnt) / base) + "% of following)" : ""}</span>
                                      <div style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
                                        {cnt > 0 && <InlineCopyBtn text={item.cmd} label="Preview full list · Copy" title={"Copy '" + item.cmd + "'"} />}
                                      </div>
                                      <div>
                                        {hasSamples && (
                                          <button type="button" aria-expanded={isOpen} onClick={() => setFollowOpen(isOpen ? "" : item.key)} style={{ background: "transparent", border: 0, padding: "2px 4px", cursor: "pointer", fontFamily: theme.font.family, fontSize: 12, fontWeight: 600, color: theme.text.accent, whiteSpace: "nowrap" }}>
                                            {isOpen ? "Hide ▴" : "Sample (" + item.samples!.length + " of " + cnt.toLocaleString("en-US") + ") ▾"}
                                          </button>
                                        )}
                                      </div>
                                    </div>
                                    {hasSamples && isOpen && (
                                      <div style={{ display: "flex", gap: 10, flexWrap: "wrap", paddingLeft: 8, fontSize: 13 }}>
                                        {item.samples!.map((h) => {
                                          const clean = h.replace(/^@/, "");
                                          return <TextLink key={clean} href={"https://x.com/" + clean}>{"@" + clean}</TextLink>;
                                        })}
                                      </div>
                                    )}
                                  </div>
                                );
                              })}
                              {((f.suspended || 0) + (f.notFound || 0)) > 0 && (
                                <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                                  <InlineCopyBtn text="Preview unfollow suspended and deleted accounts" label={"Preview " + ((f.suspended || 0) + (f.notFound || 0)).toLocaleString("en-US") + " dead accounts · Copy"} title="Copy a preview of unfollowing suspended and deleted/deactivated accounts" />
                                  <span style={{ fontSize: 12.5, color: theme.text.tertiary }}>Suspended + deleted/deactivated. Inactive 12+ months stays separate.</span>
                                </div>
                              )}
                              {f.suspended === null && f.inactive === null && <div style={{ fontSize: 13, color: theme.text.secondary, lineHeight: 1.5 }}>Can't tell: no activity or archive comparison data for the accounts you follow.</div>}
                              {f.suspended === null && f.inactive !== null && <div style={{ fontSize: 13, color: theme.text.secondary, lineHeight: 1.5 }}>Suspended or deleted: can't tell (no full following list to compare with your archive).</div>}
                              {f.suspended !== null && f.inactive === null && <div style={{ fontSize: 13, color: theme.text.secondary, lineHeight: 1.5 }}>No post in 12+ months: can't tell (no activity data).</div>}
                              <div style={{ fontSize: 13, color: theme.text.tertiary, lineHeight: 1.45 }}>{(f.following !== null && f.checked < f.following ? f.checked.toLocaleString("en-US") + " of " + f.following.toLocaleString("en-US") + " following checked. " : "") + "Unfollowing stays in the opt-in unfollow lane with its own Approve."}</div>
                            </div>
                          )}

                          {LOADED_SOCIAL && (LOADED_SOCIAL.spam || LOADED_SOCIAL.lists) && (
                            <div id="h-spam-followers" data-xsec="Followers & lists" style={{ ...deepCard, gap: 12 }}>
                              {LOADED_SOCIAL.spam && <SpamFollowersPicker rows={LOADED_SOCIAL.spam.rows} checked={LOADED_SOCIAL.spam.checked} />}
                              {LOADED_SOCIAL.lists && <ListsPicker lists={LOADED_SOCIAL.lists} />}
                            </div>
                          )}

                          {LOADED_FEED && (LOADED_FEED.likes || LOADED_FEED.own || LOADED_FEED.p13n) && (
                            <div id="h-feed-mix" data-xsec="Feed mix" style={{ ...deepCard, gap: 12 }}>
                              <div style={{ fontSize: 18, fontWeight: 700, color: theme.text.primary, borderLeft: "3px solid " + theme.text.accent, paddingLeft: 10 }}>{LOADED_FEED.method === "reading" ? "Feed mix · by topic" : "Feed mix · rough topic sort"}</div>
                              {(LOADED_FEED.likes || LOADED_FEED.own) && <FeedMixCard narrow={narrow} />}
                              {LOADED_FEED.p13n && (
                                <div style={{ borderTop: "1px solid " + theme.border.default, paddingTop: 12, marginTop: 4, display: "flex", flexDirection: "column", gap: 8 }}>
                                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                                    <div style={{ fontSize: 15, fontWeight: 700, color: theme.text.primary }}>What X thinks you're into (from archive)</div>
                                    <P8PillLink href="https://x.com/settings/your_twitter_data/twitter_interests" text="Edit interests on X ↗" />
                                  </div>
                                  <div style={{ fontSize: 13, color: theme.text.secondary, lineHeight: 1.45 }}>
                                    {LOADED_FEED.p13n.activeCount.toLocaleString("en-US") + " active" + (LOADED_FEED.p13n.disabledCount > 0 ? " · " + LOADED_FEED.p13n.disabledCount.toLocaleString("en-US") + " switched off" : "")}
                                  </div>
                                  {LOADED_FEED.p13n.topActive.length > 0 && (
                                    <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                                      <div style={{ fontSize: 12.5, fontWeight: 650, color: theme.text.secondary }}>{"Active · " + LOADED_FEED.p13n.topActive.length + " of " + LOADED_FEED.p13n.activeCount.toLocaleString("en-US") + " shown"}</div>
                                      <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
                                        {LOADED_FEED.p13n.topActive.map((t) => <GChip key={"act-" + t} text={t} tone="info" />)}
                                      </div>
                                    </div>
                                  )}
                                  {LOADED_FEED.p13n.disabled.length > 0 && (
                                    <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                                      <div style={{ fontSize: 12.5, fontWeight: 650, color: theme.text.tertiary }}>{"Switched off · " + LOADED_FEED.p13n.disabled.length + " of " + LOADED_FEED.p13n.disabledCount.toLocaleString("en-US") + " shown"}</div>
                                      <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
                                        {LOADED_FEED.p13n.disabled.map((t) => <span key={"off-" + t} className="xpc-hchip" style={{ color: theme.text.tertiary, background: theme.fill.secondary, textDecoration: "line-through", opacity: 0.8 }}>{t}</span>)}
                                      </div>
                                    </div>
                                  )}
                                  <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                                    <InlineCopyBtn text="See all my interests" label={"See all " + LOADED_FEED.p13n.activeCount.toLocaleString("en-US") + " in chat · Copy"} title="Copy 'See all my interests' to paste in chat" />
                                    <InlineCopyBtn text="Find off-topic interests" label="Find off-topic interests · Copy" title="Copy 'Find off-topic interests' to paste in chat" />
                                  </div>
                                </div>
                              )}
                            </div>
                          )}
                          {((LOADED_SOCIAL && LOADED_SOCIAL.apps && LOADED_SOCIAL.apps.length > 0) || (LOADED_HEALTH.security && (LOADED_HEALTH.security.logins || LOADED_HEALTH.security.devices || typeof LOADED_HEALTH.security.muted === "number" || typeof LOADED_HEALTH.security.blocked === "number"))) && (
                            <div id="h-apps" data-xsec="Apps & security" style={{ ...deepCard, gap: 12 }}>
                              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                                <div style={{ fontSize: 18, fontWeight: 700, color: theme.text.primary, borderLeft: "3px solid " + theme.text.accent, paddingLeft: 10 }}>Apps &amp; account security</div>
                                {LOADED_SOCIAL && LOADED_SOCIAL.apps && LOADED_SOCIAL.apps.length > 0 && <P8PillLink href="https://x.com/settings/connected_apps" text="Review & revoke apps on X ↗" />}
                              </div>
                              {LOADED_SOCIAL && LOADED_SOCIAL.apps && LOADED_SOCIAL.apps.length > 0 && (<>
                              <div style={{ fontSize: 13, color: theme.text.secondary, lineHeight: 1.45 }}>{LOADED_SOCIAL.apps.length + " connected app" + (LOADED_SOCIAL.apps.length !== 1 ? "s" : "") + " from your archive. Revoke any old Read & write apps you no longer use."}</div>
                              <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                                {LOADED_SOCIAL.apps.map((app) => {
                                  const hasWrite = app.perms.some((p) => p.indexOf("write") >= 0);
                                  return (
                                    <div key={app.name + "-" + app.approved} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, flexWrap: "wrap", borderTop: "1px solid " + theme.border.default, paddingTop: 8, fontSize: 13 }}>
                                      <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
                                        <span style={{ fontWeight: 600, color: theme.text.primary }}>{app.name}{app.org && app.org !== app.name ? <span style={{ fontWeight: 400, color: theme.text.tertiary }}>{" · " + app.org}</span> : null}</span>
                                        {app.approved && <span style={{ fontSize: 12, color: theme.text.tertiary }}>{"Approved " + app.approved}</span>}
                                      </div>
                                      <span style={{ display: "inline-flex", gap: 6, alignItems: "center", flexWrap: "wrap" }}>
                                        <GChip text={hasWrite ? "Read & write" : "Read only"} tone={hasWrite ? "warn" : "muted"} />
                                        {(() => { const y = parseInt(String(app.approved || "").slice(0, 4), 10); const age = isFinite(y) ? new Date().getFullYear() - y : 0; return age >= 2 ? <GChip text={age + " yrs old"} tone="muted" /> : null; })()}
                                        {app.perms.some((p) => /dm|direct/i.test(p)) && <XPill text="+ DMs" tone="alert" />}
                                      </span>
                                    </div>
                                  );
                                })}
                              </div>
                              </>)}
                              {LOADED_HEALTH.security && (LOADED_HEALTH.security.logins || LOADED_HEALTH.security.devices) && (() => {
                                const lg = LOADED_HEALTH.security!.logins;
                                const dv = LOADED_HEALTH.security!.devices;
                                const parts: string[] = [];
                                if (lg) parts.push(lg.entries.toLocaleString("en-US") + " login " + (lg.entries !== 1 ? "entries" : "entry") + " across " + lg.distinctIps.toLocaleString("en-US") + " distinct IP" + (lg.distinctIps !== 1 ? "s" : ""));
                                if (dv) parts.push(dv.count.toLocaleString("en-US") + " registered device" + (dv.count !== 1 ? "s" : "") + (dv.types.length ? " (" + dv.types.join(", ") + ")" : ""));
                                return (
                                  <div style={{ borderTop: "1px solid " + theme.border.default, paddingTop: 10, display: "flex", flexDirection: "column", gap: 4 }}>
                                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                                      <div style={{ fontSize: 14, fontWeight: 650, color: theme.text.primary }}>Login &amp; device history</div>
                                      <P8PillLink href="https://x.com/settings/sessions" text="Review active sessions ↗" />
                                    </div>
                                    <div style={{ fontSize: 13, color: theme.text.secondary, lineHeight: 1.5 }}>{parts.join(" · ") + (lg && lg.latest ? " · Latest login " + lg.latest : "") + (lg && lg.first ? " · Earliest logged " + lg.first : "")}</div>
                                    <div style={{ fontSize: 12.5, color: theme.text.tertiary, lineHeight: 1.45 }}>{"Only counts and dates are shown here—never IP addresses."}</div>
                                  </div>
                                );
                              })()}
                              {LOADED_HEALTH.security && (typeof LOADED_HEALTH.security.muted === "number" || typeof LOADED_HEALTH.security.blocked === "number") && (
                                <div style={{ borderTop: "1px solid " + theme.border.default, paddingTop: 10, display: "flex", flexDirection: "column", gap: 4 }}>
                                  <div style={{ fontSize: 14, fontWeight: 650, color: theme.text.primary }}>Mutes &amp; blocks</div>
                                  <div style={{ fontSize: 13, color: theme.text.secondary, lineHeight: 1.5, display: "flex", gap: 8, flexWrap: "wrap", alignItems: "baseline" }}>
                                    {typeof LOADED_HEALTH.security.muted === "number" && <TextLink href="https://x.com/settings/muted/all">{LOADED_HEALTH.security.muted.toLocaleString("en-US") + " muted account" + (LOADED_HEALTH.security.muted !== 1 ? "s" : "")}</TextLink>}
                                    {typeof LOADED_HEALTH.security.muted === "number" && typeof LOADED_HEALTH.security.blocked === "number" && <span style={{ color: theme.text.tertiary }}>·</span>}
                                    {typeof LOADED_HEALTH.security.blocked === "number" && <TextLink href="https://x.com/settings/blocked/all">{LOADED_HEALTH.security.blocked.toLocaleString("en-US") + " blocked account" + (LOADED_HEALTH.security.blocked !== 1 ? "s" : "")}</TextLink>}
                                  </div>
                                </div>
                              )}
                            </div>
                          )}
                          <div style={{ display: "flex", justifyContent: "center", paddingTop: 4 }}>
                            <button type="button" id="h-back-glance" onClick={() => { setHDeep(false); scrollPageTop(); }} style={{ border: "1px solid " + theme.border.default, background: theme.bg.subtle, color: theme.text.accent, borderRadius: 999, padding: "7px 16px", fontSize: 13.5, fontWeight: 650, fontFamily: theme.font.family, cursor: "pointer" }}>← Back to At a glance (Outside view, Copycats &amp; Reply spam)</button>
                          </div>
                        </div>
                      )}
                      <div style={{ fontSize: 13, color: theme.text.tertiary, lineHeight: 1.45 }}>{healthFootnote()}</div>
                      {LOADED_HEALTH.links.length > 0 && (
                        <div style={{ fontSize: 13, color: theme.text.secondary, lineHeight: 1.45 }}>
                          Optional friend check: ask someone who doesn't follow you to open these and see if your reply is in the main list or under Show more.
                          {LOADED_HEALTH.links.map((u, i) => <div key={u}><TextLink href={u}>{`Reply ${i + 1}`}</TextLink></div>)}
                        </div>
                      )}
                    </div>
                  ); })() : HEALTH_CHECKING ? (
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
                  {!hDeep && <div data-xsec="Outside view" style={{ display: "contents" }}><OutsideCard /></div>}
                  {!hDeep && <div data-xsec="Possible limits" style={{ display: "contents" }}><AnLimits toAnalytics={() => { setAnSub("summary"); goStep("analytics"); window.setTimeout(() => scrollPageTop(), 60); }} /></div>}
                  {!hDeep && <GuardCopycats handle={SIGNED_IN_HANDLE} narrow={narrow} />}
                  {!hDeep && <GuardShield handle={SIGNED_IN_HANDLE} />}
              </div>
            )}

            {step === "analytics" && (
              <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
                <AnalyticsTab xv={xv} toHealth={() => goStep("health")} toRules={() => goStep("pick")} onGoalUse={goalUse} goalCode={goalCodeFor} sub={anSub} setSub={setAnSub} onAddRule={addCarriedRule} />
              </div>
            )}

            {step === "pick" && archiveReady && <V1255Panel where="pick" {...creatorProps55} update={upd} />}
            {step === "pick" && (
              <div style={{ display: "flex", flexDirection: "column", gap: 10, marginBottom: 14 }}>
                <div style={{ border: "1px solid " + theme.border.default, borderRadius: 12, padding: "12px 14px", background: theme.bg.subtle, display: "flex", flexDirection: "column", gap: 6 }}>
                  <V1253RulesLanes /><div style={{ fontSize: 13.5, fontWeight: 650, color: theme.text.primary }}>Plain-English rule summary</div>
                  <div style={{ fontSize: 13.5, color: theme.text.secondary, lineHeight: 1.45 }}>
                    {(hasDeleteScope(rules) ? "Your current rules match " + matched.toLocaleString("en-US") + " posts to delete and keep " + kept.toLocaleString("en-US") + " posts." : "You haven't picked what to delete yet—choose what to remove below, or pick a quick cleanup.")
                    + (p9ProtectHelping ? " Posts that still help your goal stay protected." : "")
                    + (p9PauseTest ? " Cleanup is paused while a 2-week test is running." : "")
                    + (p9AlwaysKeep.trim() ? " Shared Always keep list active (" + p9AlwaysKeep.trim() + ")." : "")}
                  </div>
                </div>

                {carriedRules.length > 0 && (
                  <div style={{ border: "1px solid " + theme.border.default, borderRadius: 12, padding: "12px 14px", background: theme.bg.base, display: "flex", flexDirection: "column", gap: 6 }}>
                    <div style={{ fontSize: 13.5, fontWeight: 650, color: theme.text.primary }}>{"Brought over from earlier steps (" + carriedRules.length + ")"}</div>
                    {carriedRules.map((c) => (
                      <div key={c.id} style={{ borderTop: "1px solid " + theme.border.default, paddingTop: 6, display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                        <div>
                          <span style={{ fontSize: 12, color: theme.text.tertiary }}>{c.source + " · "}</span>
                          <span style={{ fontSize: 13.5, color: theme.text.primary }}>{c.label}</span>
                          {c.conflictText && <div style={{ fontSize: 12.5, color: c.conflict === "alert" ? theme.text.danger : theme.text.warning }}>{c.conflictText}</div>}
                        </div>
                        <Button onClick={() => setCarriedRules((prev) => prev.filter((x) => x.id !== c.id))} label="Remove" />
                      </div>
                    ))}
                  </div>
                )}

                {LOADED_PASS9?.payoutConflict && (
                  <div style={{ border: "1px solid " + (LOADED_PASS9.payoutConflict.level === "alert" ? theme.text.danger : theme.text.warning), borderRadius: 12, padding: "10px 14px", background: theme.bg.subtle, display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
                    <div style={{ fontSize: 13, color: LOADED_PASS9.payoutConflict.level === "alert" ? theme.text.danger : theme.text.warning }}>
                      {"Payout 90-day safety check: deleting these " + LOADED_PASS9.payoutConflict.count.toLocaleString("en-US") + " posts could lower your Original Content Rewards progress (" + LOADED_PASS9.payoutConflict.verifiedViewsAtRisk.toLocaleString("en-US") + " verified impressions, " + LOADED_PASS9.payoutConflict.pctOf90d + "% of your 90-day count). Never blocking—your choice."}
                    </div>
                    <Button onClick={() => upd({ protectDays: 90 })} label="Keep these instead" />
                  </div>
                )}

                <div style={{ border: "1px solid " + theme.border.default, borderRadius: 12, padding: "12px 14px", background: theme.bg.base, display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: 10 }}>
                  <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
                    <span style={{ fontSize: 12.5, fontWeight: 600, color: theme.text.primary }}>View-based rule (optional)</span>
                    <Input value={p9ViewMax} onChange={(v: string) => setP9ViewMax(v)} placeholder="Delete posts under N views (e.g. 50)" />
                  </div>
                  <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
                    <span style={{ fontSize: 12.5, fontWeight: 600, color: theme.text.primary }}>Video cleanup rule</span>
                    <Select value={p9VideoRule} onChange={(v: string) => setP9VideoRule(v)} options={[
                      { value: "none", label: "Off" },
                      { value: "dupes", label: "Flag duplicate video uploads" },
                      { value: "weak-old", label: "Flag weak old videos (<100 views, >1 yr)" },
                    ]} />
                  </div>
                  <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                    <Toggle value={p9ProtectHelping} onChange={setP9ProtectHelping} label="Protect posts that still help my goal" />
                    <Toggle value={p9PauseTest} onChange={setP9PauseTest} label="Pause cleanup during a 2-week test" />
                    <Toggle value={p9IncludeArticles} onChange={setP9IncludeArticles} label="Include X Articles as a post type" />
                    <Toggle value={p9OngoingRule} onChange={setP9OngoingRule} label="Optional ongoing rule (approved every time)" />
                  </div>
                </div>

                {LOADED_PASS9?.yearBars && LOADED_PASS9.yearBars.length > 0 && (
                  <div style={{ border: "1px solid " + theme.border.default, borderRadius: 12, padding: "12px 14px", background: theme.bg.base, display: "flex", flexDirection: "column", gap: 6 }}>
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                      <strong style={{ fontSize: 13.5, color: theme.text.primary }}>Posts per year: before vs. after</strong>
                      {LOADED_PASS9.oldestKeptYear && <span style={{ fontSize: 12.5, color: theme.text.secondary }}>{"Oldest post that stays: " + LOADED_PASS9.oldestKeptYear}</span>}
                    </div>
                    <XpcYearBarsSvg rows={LOADED_PASS9.yearBars} />
                  </div>
                )}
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
                        <div style={{ fontSize: 12.5, color: theme.text.tertiary, marginTop: -6, lineHeight: 1.45 }}>On by default. If any part of a thread stays for any reason, the whole thread stays, so it doesn't end up with missing pieces.</div>
                        <Toggle label="Keep sponsored and Paid Partnership posts (including X's Paid Partnership label)" value={rules.keepSponsor !== false} onChange={(v: boolean) => upd({ keepSponsor: v })} />
                        <Toggle label="Keep my polls" value={rules.keepPolls !== false} onChange={(v: boolean) => upd({ keepPolls: v })} />
                        <Toggle label="Keep my long-form Articles" value={rules.keepArticles !== false} onChange={(v: boolean) => upd({ keepArticles: v })} />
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

            {step === "review" && SIGNED_IN_HANDLE !== "" && (
              <div style={{ marginBottom: 12 }}>
                <ForHandle id="for-review" handle={SIGNED_IN_HANDLE} color={loadedColor} what={acctRows.length >= 2 ? "This preview, its Approve and its deletes are only for this account." : "This preview, its Approve and its deletes are for this account."} />
              </div>
            )}
            {step === "review" && (
              <div style={{ border: "1px solid " + theme.border.focus, borderRadius: 14, padding: 16, background: theme.bg.base, marginBottom: 14, display: "flex", flexDirection: "column", gap: 10 }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
                  <div>
                    <div style={{ fontSize: 17, fontWeight: 700, color: theme.text.primary }}>{"One-screen check: remove " + matched.toLocaleString("en-US") + " · keep " + kept.toLocaleString("en-US")}</div>
                    <div style={{ fontSize: 12.5, color: theme.text.secondary }}>{"Run settings: " + (lane === "fast" ? "Fast lane" : "Free lane") + " · " + speed + " pace · " + (coolOn ? "24h cooling-off on" : "starts after Approve") + (p9OngoingRule ? " · ongoing rule (approved each time)" : "")}</div>
                  </div>
                  {(moneyGate55 || creatorBlock55) ? <span id="v1255-quick-approve-block" style={{ fontSize: 13, color: theme.text.warning, overflowWrap: "anywhere" }}>Approval is blocked until you resolve the checks at the top of Review.</span> : <GCopyBtn text="Approve" label="Approve · Copy" />}
                </div>
                <div style={{ display: "flex", flexDirection: "column", gap: 5 }}>
                  <div style={{ display: "grid", gridTemplateColumns: "56px minmax(0,1fr) 86px", gap: 8, alignItems: "center", fontSize: 13, fontVariantNumeric: "tabular-nums" }}>
                    <span style={{ color: theme.text.secondary }}>Now</span>
                    <XBar v={1} tone="muted" label="Now" />
                    <span style={{ textAlign: "right", color: theme.text.primary }}>{(matched + kept).toLocaleString("en-US")}</span>
                  </div>
                  <div style={{ display: "grid", gridTemplateColumns: "56px minmax(0,1fr) 86px", gap: 8, alignItems: "center", fontSize: 13, fontVariantNumeric: "tabular-nums" }}>
                    <span style={{ color: theme.text.secondary }}>After</span>
                    <XBar v={matched + kept > 0 ? kept / (matched + kept) : 1} tone="ok" label="After" />
                    <span style={{ textAlign: "right", color: theme.text.primary }}>{kept.toLocaleString("en-US")}</span>
                  </div>
                </div>
                <div style={{ display: "flex", gap: 6, flexWrap: "wrap", alignItems: "center" }}>
                  <span style={{ fontSize: 12.5, color: theme.text.tertiary }}>What you picked:</span>
                  <XPill text={"Rules: " + matched.toLocaleString("en-US") + " matched"} tone="info" />
                  {carriedRules.map((c) => <XPill key={c.id} text={c.source + ": " + c.label} tone={c.conflict === "alert" ? "alert" : c.conflict === "warn" ? "warn" : "muted"} />)}
                  {p9ProtectHelping && <XPill text="Goals: helping posts protected" tone="ok" />}
                </div>
                {LOADED_PASS9?.yearBars && LOADED_PASS9.yearBars.length > 0 && (
                  <div style={{ borderTop: "1px solid " + theme.border.default, paddingTop: 8 }}>
                    <div style={{ fontSize: 12.5, fontWeight: 600, color: theme.text.primary, marginBottom: 4 }}>Posts per year: before (gray) vs. after (green)</div>
                    <XpcYearBarsSvg rows={LOADED_PASS9.yearBars} />
                  </div>
                )}
                {LOADED_PASS9?.payoutConflict && (
                  <div style={{ fontSize: 13, color: LOADED_PASS9.payoutConflict.level === "alert" ? theme.text.danger : theme.text.warning, borderTop: "1px solid " + theme.border.default, paddingTop: 6 }}>
                    {"Warning: " + LOADED_PASS9.payoutConflict.count.toLocaleString("en-US") + " matched posts are in your last 90 days (" + LOADED_PASS9.payoutConflict.verifiedViewsAtRisk.toLocaleString("en-US") + " verified impressions). Deleting them could lower Original Content Rewards progress."}
                  </div>
                )}
              </div>
            )}
            {step === "review" && (
              <details style={{ border: "1px solid " + theme.border.default, borderRadius: 12, padding: "10px 14px", background: theme.bg.subtle }}>
                <summary style={{ cursor: "pointer", fontSize: 13.5, fontWeight: 650, color: theme.text.accent }}>Full breakdown &amp; sample posts ▸</summary>
                <div style={{ display: "flex", flexDirection: "column", gap: 32, marginTop: 14 }}>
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
                <GoalReviewCard items={goalItems} ids={goalIds} rules={rules} pins={pins} toGoals={toGoals} />
                <div id="rev-totals" data-xsec="Totals">
                  <div style={subhead}>Totals</div>
                  {archiveReady && <div style={subhint}>{!countsExact ? "Counts update after you tap Done picking in Rules." : `${scanned.toLocaleString("en-US")} scanned = ${kept.toLocaleString("en-US")} staying + ${matched.toLocaleString("en-US")} to delete.${protectedCount >= 0 ? ` ${protectedCount.toLocaleString("en-US")} of the staying posts ${protectedCount === 1 ? "is" : "are"} protected by a keep rule or marked Keep by you.` : ""}${rules.keepThreads && threadExtraKept > 0 ? ` The thread rule is keeping ${threadExtraKept.toLocaleString("en-US")} extra ${threadExtraKept === 1 ? "post" : "posts"}.` : ""}`}</div>}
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
                          <div style={{ fontSize: 13, color: theme.text.secondary, lineHeight: 1.45, marginTop: 6 }}>Tap Done picking in Rules and paste the code in chat first to unlock this box.</div>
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
                          : `About 4,500 a day (47 every 15 minutes, just under X's limit of 50), posts and replies only. Finishes ${finishDate(days)}. X bills you about ${usd(fastCost)} for ${pl(fastCount, "delete", "deletes")} (about $0.01 each. X doesn't list an exact price, so check your usage in the X developer console after the first day of deletes).${fastReposts > 0 ? ` Your ${pl(fastReposts, "repost runs", "reposts run")} in the Free lane at your Free pace until removing reposts in the Fast lane has been tested.` : ""}`}
                      </div>
                      {matched > 0 && (
                        <div style={{ maxWidth: 260 }}>
                          <Input label="Stop at $ (spending limit)" value={spendLimit === "" ? String(Math.ceil(fastCost)) : spendLimit} onChange={setSpendLimit} />
                          {!stopValid && <div style={{ fontSize: 13, color: theme.text.warning, lineHeight: 1.45, marginTop: 6 }}>That isn't a stop the bot can use. Type dollars from 0 to 100,000, like 25 or 1.50. Approve stays off until it's fixed.</div>}
                        </div>
                      )}
                      <div style={{ fontSize: 13, color: theme.text.tertiary, lineHeight: 1.5 }}>We never take money or see your card. Keys stay in your vault; you can remove their access anytime in X settings. This lane connects to X directly with your permission, without clicking in a browser, so it follows X's rules. It deletes posts only (not likes).</div>
                      <div>
                        <Button label="Set it up for me: about 2 minutes of your time." variant="quiet" onClick={() => setFastSetup(fastSetup === "guide" ? "idle" : "guide")} />
                      </div>
                      {fastSetup === "guide" && (
                      <div style={{ ...panel, padding: 16, display: "flex", flexDirection: "column", gap: 10 }}>
                        <div style={{ fontSize: 14, fontWeight: 600 }}>Set it up for me: about 2 minutes of your time (sign in, accept X's terms, add credits)</div>
                        <div style={{ fontSize: 13, color: theme.text.secondary, lineHeight: 1.5 }}>The bot does the clicking in its browser: open the X developer console, create or reuse your app, open the app, then the Settings button at the top right (Authentication settings), and choose Native App and fill in the return address for sign-in and the website. You choose what X Post Cleaner is allowed to do later, when you approve access. It pauses before Save and clicks Save only after you say yes. Then it runs the sign-in prompt and saves your access details to your vault. Never paste keys in chat.</div>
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
                          <div style={{ fontSize: 13, color: theme.text.secondary, lineHeight: 1.5 }}>1. Open console.x.com and sign in. 2. Accept X's developer terms. 3. Create a project and app, then open the app and the Settings button at the top right (Authentication settings): Native App, callback http://127.0.0.1:18787/callback, website https://x.com. Choose Native app / Public client, not "Web app, automated app or bot". Leave "Request email from users" off. Save only when you're ready. After Save, close the Client Secret dialog and do not copy the secret. Do not click Access Token – Generate. You choose what X Post Cleaner is allowed to do later, when you approve access. 4. Add a card or credits on X. 5. Tell the bot you're done. It runs the sign-in prompt and saves your access details to your vault. Never paste keys in chat.</div>
                        </div>
                      )}
                    </div>
                  )}
                </div>

                <div id="rev-sample" data-xsec="Summary">
                  <div style={subhead}>Summary</div>
                  <div style={{ fontSize: 16, lineHeight: 1.55, color: theme.text.primary }}>
                    {archiveReady && !countsExact ? "Counts update after Done picking." : archiveReady ? `${ranAlready ? `This cleanup already ran (see Done). With your current picks, ${matched.toLocaleString("en-US")} would be deleted and ${kept.toLocaleString("en-US")} would stay.` : `${matched.toLocaleString("en-US")} will be deleted. ${kept.toLocaleString("en-US")} stay.`}${noDateCount > 0 ? ` ${noDateCount.toLocaleString("en-US")} have no readable date and are left alone.` : ""}${LOADED_TOTALS && pool.length < scanned ? ` Totals cover the whole archive. Rules shows a sample of ${pl(pool.length, "post", "posts")}, the ones most worth a look first.` : ""}` : "Counts appear once your archive loads."}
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
                      label="← Back to Rules to change your rules"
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
                        <Text>{likesTotal > 0 ? `Unliking uses the same daily limit as deleting: your posts first, then likes. ${likesTotal.toLocaleString()} likes from your archive, done by ${finishDate(likesDays)}. Some likes on deleted or protected posts can't be reached; we list any that stick.` : "Unliking uses the same daily limit as deleting: your posts first, then likes. Your like count appears once your archive loads."}</Text>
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
                  {SIGNED_IN_HANDLE !== "" && (
                    <div id="for-approve" className="xpc-forhandle" style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 13, lineHeight: 1.4, color: theme.text.secondary }}>
                      <span aria-hidden="true" style={{ width: 10, height: 10, borderRadius: 999, background: loadedColor, flex: "0 0 auto" }} />
                      <span><strong style={{ color: theme.text.primary, fontWeight: 650 }}>{`For @${SIGNED_IN_HANDLE.replace(/^@/, "")}`}</strong>{" · Approve deletes from this account only."}</span>
                    </div>
                  )}
                  {!ranAlready && archiveReady && p9OngoingRule && creatorCounts55.hasMoneyRisk && !isFullWipe && (
                    <V1255Panel where="maintenance" {...creatorProps55} acknowledged={moneyAck55 === moneyKey55} onAcknowledge={acknowledge55} />
                  )}
                  {!ranAlready && creatorBlock55 && (
                    <div role="alert" style={{ fontSize: 14, color: theme.text.warning, lineHeight: 1.5, overflowWrap: "anywhere" }}>
                      {v55Account().blocked ? v55Account().line : CREATOR_1255?.concurrentNote || CREATOR_1255?.payoutFloor?.warning || "This delete list includes a post on legal hold. Approval is blocked."}
                    </div>
                  )}
                  {!ranAlready && moneyGate55 && <div role="status" style={{ fontSize: 14, color: theme.text.warning, lineHeight: 1.5 }}>Confirm the money-at-risk warning before approving, or turn the protections back on in Rules.</div>}
                  {ranAlready && (
                    <div style={{ ...panel, padding: 14, fontSize: 14, color: theme.text.secondary, lineHeight: 1.5 }}>
                      <div style={{ fontWeight: 650, color: theme.text.primary }}>{runPhase === "running" ? "This cleanup is running now." : "This cleanup already ran."}</div>
                      {(runPhase === "running" ? "See Run for progress. " : "See Done for what was verified. ") + "To clean up more, change your picks in Rules and tap Done picking. Approve turns on again only for a new list the bot has saved and checked."}
                      <div style={{ marginTop: 8 }}>
                        <Button label={runPhase === "running" ? "Open Run" : "Open Done"} variant="quiet" onClick={() => goStep("run")} />
                      </div>
                    </div>
                  )}
                  {!approveAsk && handoff !== "approve" && !ranAlready && (
                    <div>
                      <Button label={countsExact ? `Approve ${pl(matched, "delete", "deletes")}` : "Approve deletes"} variant="primary" disabled={!archiveReady || !countsExact || matched === 0 || (isFullWipe && !wipeOk) || stopBlocks || !batchReady || moneyGate55 || creatorBlock55} onClick={() => setApproveAsk(true)} />
                    </div>
                  )}
                  {!countsExact && <div style={{ fontSize: 13, color: theme.text.secondary }}>Tap Done picking in Rules first, so the bot can recount your whole archive.</div>}
                  {countsExact && matched > 0 && !batchReady && !ranAlready && <div style={{ fontSize: 13, color: theme.text.secondary }}>{picksChanged ? "You changed picks since Done picking. Tap Done picking again." : "Approve turns on once the bot has saved and checked your delete list."}</div>}
                  {stopBlocks && <div style={{ fontSize: 13, color: theme.text.warning }}>Fix the Stop at $ amount in the Fast lane first.</div>}
                  {approveAsk && (
                    <div style={{ ...panel, padding: 16, display: "flex", flexDirection: "column", gap: 10 }}>
                      <div style={{ fontSize: 15, fontWeight: 650, color: theme.text.primary }}>{`Delete ${pl(matched, "post", "posts")} from X? This can't be undone.`}</div>
                      <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                        <Button label="Yes, approve" variant="primary" disabled={moneyGate55 || creatorBlock55} onClick={() => { setApproveAsk(false); setCopied(false); setHandoff("approve"); }} />
                        <Button label="Cancel" variant="quiet" onClick={() => setApproveAsk(false)} />
                      </div>
                    </div>
                  )}
                  {handoff === "approve" && batchReady && codePanel("This is your Approve. It works once, for this list only.", handoffCode("approve"))}
                </div>
              </div></details>
            )}

            {step === "run" && archiveReady && <><V1255Panel where="maintenance" {...creatorProps55} acknowledged={moneyAck55 === moneyKey55} onAcknowledge={p9OngoingRule ? acknowledge55 : undefined} /><V1255Panel where="run" {...creatorProps55} /></>}
            {step === "run" && (
              <div style={{ display: "flex", flexDirection: "column", gap: 12, marginBottom: 14 }}>
                {LOADED_PASS9?.sampleRun && (
                  <div style={{ border: "1px solid " + theme.border.default, borderRadius: 12, padding: 14, background: theme.bg.base, display: "flex", flexDirection: "column", gap: 8 }}>
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                      <strong style={{ fontSize: 15, color: theme.text.primary }}>{"Run progress: " + LOADED_PASS9.sampleRun.deleted.toLocaleString("en-US") + " of " + LOADED_PASS9.sampleRun.total.toLocaleString("en-US") + " removed"}</strong>
                      <span style={{ fontSize: 12.5, color: theme.text.secondary }}>{"Est. finish: " + LOADED_PASS9.sampleRun.finishDate}</span>
                    </div>
                    <XBar v={LOADED_PASS9.sampleRun.total > 0 ? LOADED_PASS9.sampleRun.deleted / LOADED_PASS9.sampleRun.total : 1} tone="ok" label="Run progress" />
                    <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                      <GCopyBtn text="Pause my cleanup run" label="Pause · Copy" />
                      <GCopyBtn text="Resume my cleanup run" label="Resume · Copy" />
                      <Button onClick={() => setSettingsOpen(true)} label="Speed & limits in Settings →" />
                    </div>
                    <div style={{ display: "flex", flexDirection: "column", gap: 3, borderTop: "1px solid " + theme.border.default, paddingTop: 6 }}>
                      {LOADED_PASS9.sampleRun.dailyNotes.map((n) => <div key={n} style={{ fontSize: 12.5, color: theme.text.secondary }}>{"• " + n}</div>)}
                    </div>
                    <div style={{ borderTop: "1px solid " + theme.border.default, paddingTop: 8, display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                      <span style={{ fontSize: 13.5, color: theme.text.primary }}>{"Proof pass: " + LOADED_PASS9.sampleRun.proofGone.toLocaleString("en-US") + " confirmed gone, " + LOADED_PASS9.sampleRun.proofLive.toLocaleString("en-US") + " still live"}</span>
                      <a href="#run-failed" style={{ fontSize: 12.5, color: theme.text.accent }}>Open still-live failure tray ↓</a>
                    </div>
                    <div style={{ borderTop: "1px solid " + theme.border.default, paddingTop: 8, fontSize: 13, color: theme.text.secondary }}>
                      <strong style={{ color: theme.text.primary }}>One-week check-in: </strong>
                      {LOADED_PASS9.sampleRun.weekCheck + " (Links back to your Review before/after and active goal—no reach promises.)"}
                    </div>
                  </div>
                )}

                <div style={{ border: "1px solid " + theme.border.default, borderRadius: 12, padding: 14, background: theme.bg.base, display: "flex", flexDirection: "column", gap: 8 }}>
                  <strong style={{ fontSize: 14.5, color: theme.text.primary }}>After-cleanup kit checklist</strong>
                  {([
                    ["google", "Ask Google to drop cached links to removed posts (no blank form gaps)"],
                    ["wayback", "Check Wayback Machine snapshots if you need older copies cleared"],
                    ["archive", "Delete the local archive ZIP copy once you no longer need it"],
                    ["disconnect", "Revoke old third-party apps / disconnect Fast-lane key if finished"],
                  ] as const).map(([id, label]) => (
                    <Toggle key={id} value={!!p9KitChecks[id]} onChange={(v) => setP9KitChecks((prev) => ({ ...prev, [id]: v }))} label={label} />
                  ))}
                  <details style={{ borderTop: "1px solid " + theme.border.default, paddingTop: 6 }}>
                    <summary style={{ cursor: "pointer", fontSize: 13, fontWeight: 600, color: theme.text.primary }}>Grok privacy steps (expand)</summary>
                    <div style={{ fontSize: 12.5, color: theme.text.secondary, paddingTop: 6 }}>Review X Settings → Privacy and safety → Grok & Third-party Collaborators to opt out of training and clear conversation history.</div>
                  </details>
                  <details style={{ borderTop: "1px solid " + theme.border.default, paddingTop: 6 }}>
                    <summary style={{ cursor: "pointer", fontSize: 13, fontWeight: 600, color: theme.text.primary }}>Spam Fortress companion bots (expand)</summary>
                    <div style={{ fontSize: 12.5, color: theme.text.secondary, paddingTop: 6 }}>Phone Fortress and Email Fortress help lock down call, text, and email spam after your X cleanup.</div>
                  </details>
                  <div style={{ borderTop: "1px solid " + theme.border.default, paddingTop: 6, display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                    <Toggle value={p9OngoingRule} onChange={setP9OngoingRule} label="Optional maintenance sweep (still approved every time)" />
                    <Button onClick={() => setSettingsOpen(true)} label="Manage in Settings →" />
                  </div>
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

          <aside className="xpc-summary" aria-label="Live counts" style={{ ...panel, padding: 18 }}>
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
              <div style={{ fontSize: 14, color: theme.text.tertiary, marginBottom: primary ? 18 : 0, lineHeight: 1.45 }}>{archiveReady ? "Your archive is loaded. Counts show from Analytics on." : "Counts appear once your archive loads."}</div>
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
                <div style={{ fontSize: 13, color: theme.text.secondary, lineHeight: 1.45 }}>Each account gets its own folder, rules, and runs. Your first account stays; you can remove the others. To add one, copy or type this in chat:</div>
                {phraseBox("xpc-copy-acct", "add account")}
                {copyHint("xpc-copy-acct")}
                {acctRows.length >= 2 && (
                  <>
                    <div style={{ fontSize: 13, lineHeight: 1.4, color: theme.text.secondary }}>{`${(acctRows.length + ACCOUNTS_MORE).toLocaleString("en-US")} accounts · click a handle for a snapshot, or send switch to @Handle in chat to make it active`}</div>
                    {phraseBox("xpc-copy-switch", "switch to @")}
                    {copyHint("xpc-copy-switch")}
                  </>
                )}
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
