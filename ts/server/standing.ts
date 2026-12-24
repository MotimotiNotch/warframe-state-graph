// Port of pkg/standing. Current rank (not a one-way toggle — the 6 major
// syndicates have hostile-pair factions and can be demoted to Rank -2) for
// all 20 syndicates (everything except Conclave/Cephalon Simaris). See the
// original Go package doc comment (pkg/standing/model.go) for the full
// research trail (faction hostility mechanics, per-syndicate sourcing) —
// mechanically copied here, not re-derived, per the migration plan's
// "standing data is settled wiki research, don't reinterpret it" guardrail.

import { z } from "zod";
import { AsyncMutex } from "./async-mutex.ts";
import { loadJSON, saveJSON, NotFoundError } from "./persist.ts";

export const Faction = z.enum(["left", "right", "none"]);
export type Faction = z.infer<typeof Faction>;

export const RankSacrificeSchema = z.object({
  items: z.array(z.string()).optional(),
  none: z.boolean().optional(),
  unconfirmed: z.boolean().optional(),
});
export type RankSacrifice = z.infer<typeof RankSacrificeSchema>;

export const SyndicateInfoSchema = z.object({
  name: z.string(),
  faction: Faction,
  ranks: z.array(z.string()),
  sacrifices: z.array(RankSacrificeSchema),
  // Shown on the Standing page in the user's language, so both are required:
  // a note written in only one language fails the type check (#26).
  note: z.object({ ja: z.string(), en: z.string() }).optional(),
  // Quest (WFCD name, a stats.ts GatingQuests entry) that must be marked
  // cleared before this syndicate's name may appear anywhere in the UI.
  gatingQuest: z.string().optional(),
});
export type SyndicateInfo = z.infer<typeof SyndicateInfoSchema>;

/** -2 for the two hostile-pair factions (can be demoted below Neutral), 0 for everything else. */
export function minRank(s: SyndicateInfo): number {
  return s.faction === "left" || s.faction === "right" ? -2 : 0;
}
export function maxRank(s: SyndicateInfo): number {
  return s.ranks.length;
}

function sac(...items: string[]): RankSacrifice {
  return { items };
}
const noSacrifice: RankSacrifice = { none: true };

export const MAJOR_SYNDICATES: SyndicateInfo[] = [
  {
    name: "Steel Meridian",
    faction: "left",
    ranks: ["Brave", "Valiant", "Defender", "Protector", "General"],
    sacrifices: [sac("Morphics×2"), sac("Forma×1"), sac("Orokin Catalyst×1"), sac("Aya×2"), sac("Aya×3")],
  },
  {
    name: "Arbiters of Hexis",
    faction: "left",
    ranks: ["Principled", "Authentic", "Lawful", "Crusader", "Maxim"],
    sacrifices: [sac("Gallium×2"), sac("Forma×1"), sac("Orokin Reactor×1"), sac("Aya×2"), sac("Aya×3")],
  },
  {
    name: "Cephalon Suda",
    faction: "left",
    ranks: ["Competent", "Intriguing", "Intelligent", "Wise", "Genius"],
    sacrifices: [sac("Control Module×2"), sac("Forma×1"), sac("Orokin Catalyst×1"), sac("Aya×2"), sac("Aya×3")],
  },
  {
    name: "Red Veil",
    faction: "right",
    ranks: ["Respected", "Honored", "Esteemed", "Revered", "Exalted"],
    sacrifices: [sac("Gallium×2"), sac("Forma×1"), sac("Orokin Catalyst×1"), sac("Aya×2"), sac("Aya×3")],
  },
  {
    name: "The Perrin Sequence",
    faction: "right",
    ranks: ["Associate", "Senior Associate", "Executive", "Senior Executive", "Partner"],
    sacrifices: [sac("Detonite Ampule×2"), sac("Forma×1"), sac("Orokin Reactor×1"), sac("Aya×2"), sac("Aya×3")],
  },
  {
    name: "New Loka",
    faction: "right",
    ranks: ["Humane", "Bountiful", "Benevolent", "Pure", "Flawless"],
    sacrifices: [sac("Fieldron Sample×2"), sac("Forma×1"), sac("Orokin Reactor×1"), sac("Aya×2"), sac("Aya×3")],
  },
];

export const EXTENDED_SYNDICATES: SyndicateInfo[] = [
  {
    name: "Ostron",
    faction: "none",
    ranks: ["Offworlder", "Visitor", "Trusted", "Surah", "Kin"],
    sacrifices: [
      sac("Nistlepod×25", "Iradite×25", "Grokdrul×25"),
      sac("Tear Azurite×10", "Pyrol×40", "Fish Scales×60"),
      sac("Cetus Wisp×1", "Maprico×5"),
      sac("Maprico×10", "Fersteel Alloy×40", "Murkray Liver×5"),
      sac("Nyth×1", "Sentirum×1", "Norg Brain×1", "Cuthol Tendrils×1"),
    ],
  },
  {
    name: "Solaris United",
    faction: "none",
    ranks: ["Outworlder", "Rapscallion", "Doer", "Cove", "Old Mate"],
    sacrifices: [
      sac("Training Debt-Bond×2"),
      sac("Training Debt-Bond×2", "Shelter Debt-Bond×3"),
      sac("Training Debt-Bond×2", "Shelter Debt-Bond×3", "Medical Debt-Bond×4"),
      sac("Shelter Debt-Bond×3", "Medical Debt-Bond×4", "Advances Debt-Bond×5"),
      sac("Medical Debt-Bond×3", "Advances Debt-Bond×5", "Familial Debt-Bond×5"),
    ],
    note: { ja: "1ランクにつき複数種の負債証書(Debt-Bond)を同時消費する。公式Wiki（wiki.warframe.com/w/Debt-Bond）のランク別テーブルに各証書種別の合計行（Training6/Shelter9/Medical11/Advances10/Familial5）が付記されており、ここに掲載した各ランクの個数を合算するとその合計と一致することを確認済み（2026-08-22、WebFetch調査でその場での新規消費量と確定）", en: "Each rank consumes several kinds of Debt-Bonds at once. The per-rank table on the official wiki (wiki.warframe.com/w/Debt-Bond) gives a total for each bond type (Training 6 / Shelter 9 / Medical 11 / Advances 10 / Familial 5), and the per-rank counts listed here add up to those totals (checked 2026-08-22; they are the amounts newly consumed at each rank)." },
  },
  {
    name: "Vox Solaris",
    faction: "none",
    ranks: ["Operative", "Agent", "Hand", "Instrument", "Shadow"],
    sacrifices: [
      sac("Calda Toroid×1", "Vega Toroid×1", "Sola Toroid×1"),
      sac("Gyromag Systems×1", "Vega Toroid×1"),
      sac("Atmo Systems×1", "Calda Toroid×1"),
      sac("Repeller Systems×1", "Sola Toroid×1"),
      sac("Crisma Toroid×1"),
    ],
  },
  {
    name: "Ventkids",
    faction: "none",
    ranks: ["Glinty", "Whozit", "Proper Felon", "Primo", "Logical"],
    sacrifices: [noSacrifice, noSacrifice, noSacrifice, noSacrifice, noSacrifice],
    note: { ja: "貢献アイテムを消費しない。K-Driveのトリック/レースで稼いだStandingのみで昇格する", en: "Does not consume any sacrifice items. Ranks go up on Standing earned from K-Drive tricks and races alone." },
  },
  {
    name: "Entrati",
    faction: "none",
    ranks: ["Stranger", "Acquaintance", "Associate", "Friend", "Family"],
    sacrifices: [
      sac("Benign Infested Tumor×6", "Ferment Bladder×6"),
      sac("Keratinos Blade Blueprint×1", "Father Token×1", "Daughter Token×1"),
      sac("Sly Vulpaphyla Tag×3", "Vizier Predasite Tag×3", "Mother Token×1", "Son Token×1"),
      sac("Zarim Mutagen Blueprint×1", "Arioli Mutagen Blueprint×1", "Father Token×1", "Son Token×1"),
      sac("Seriglass Shard×1", "Mother Token×1", "Father Token×1"),
    ],
  },
  {
    name: "Necraloid",
    faction: "none",
    ranks: ["Clearance: Agnesis", "Clearance: Modus", "Clearance: Odima"],
    sacrifices: [
      sac("Orokin Orientation Matrix×10", "Void Traces×150", "Zymos Barrel Blueprint×1", "Father Token×20"),
      sac("Orokin Ballistics Matrix×15", "Void Traces×250", "Sepulcrum Barrel Blueprint×1", "Father Token×20"),
      sac("Orokin Animus Matrix×15", "Void Traces×350", "Trumna Barrel Blueprint×1", "Father Token×20"),
    ],
    note: { ja: "Orokinマトリクス自体もStandingを付与する特殊なアイテム", en: "Orokin Matrices are a special item that also grant Standing themselves." },
  },
  {
    name: "Kahl's Garrison",
    faction: "none",
    ranks: ["Shelter", "Encampment", "Fort", "Settlement", "Home"],
    sacrifices: [noSacrifice, noSacrifice, noSacrifice, noSacrifice, noSacrifice],
    note: { ja: "Standingという概念自体を使わない。週次ミッション「Kahl's Break」の完了で自動的にランクが進む（シンジケート端末にも表示されない）", en: "Does not use Standing at all. The rank advances automatically when you complete the weekly mission \"Kahl's Break\" (it does not appear at the syndicate terminals either)." },
  },
  {
    name: "Operational Supply",
    faction: "none",
    ranks: ["Collaborator", "Defender", "Champion"],
    sacrifices: [sac("Grokdrul×10"), sac("Iradite×10"), sac("Nistlepod×10")],
    note: { ja: "Operation: Plague Star開催期間中のみ有効なイベント専用シンジケート", en: "An event-only syndicate, active only while Operation: Plague Star is running." },
  },
  {
    name: "The Holdfasts",
    faction: "none",
    ranks: ["Fallen", "Watcher", "Guardian", "Seraph", "Angel"],
    sacrifices: [
      sac("Voidplume Down×5", "Ferrite×2000", "Alloy Plate×2000"),
      sac("Voidplume Vane×10", "Voidgel Orb×10", "Alloy Plate×5000"),
      sac("Voidplume Crest×10", "Entrati Lanthorn×10", "Ferrite×5000"),
      sac("Voidplume Quill×15", "Thrax Plasm×60", "Voidgel Orb×40"),
      sac("Voidplume Pinion×5", "Thrax Plasm×90", "Entrati Lanthorn×20"),
    ],
  },
  {
    name: "The Quills",
    faction: "none",
    ranks: ["Mote", "Observer", "Adherent", "Instrument", "Architect"],
    sacrifices: [
      sac("Intact Sentient Core×10"),
      sac("Intact Sentient Core×20"),
      sac("Eidolon Shard×10"),
      sac("Eidolon Shard×20"),
      sac("Eidolon Shard×30"),
    ],
  },
  // Cavia / The Hex were missing from the original 16 (Issue #3). Ranks and
  // per-rank offerings taken verbatim from the official wiki's rank tables
  // (wiki.warframe.com/w/Cavia, /w/The_Hex_(Syndicate), read as raw wikitext
  // 2026-09-01 so the numbers are the table's own, not a summary of it);
  // rank titles cross-checked against a second source. Same shape as every
  // other non-hostile syndicate: Rank 0 Neutral, no negative side.
  {
    name: "Cavia",
    faction: "none",
    ranks: ["Assistant", "Researcher", "Colleague", "Scholar", "Illuminate"],
    sacrifices: [
      sac("Shrill Voca×3", "Entrati Obols×300", "Rubedo×1100"),
      sac("Shrill Voca×5", "Voidgel Orb×60", "Necracoil×12", "Stela×8"),
      sac("Bellow Voca×2", "Shrill Voca×8", "Necracoil×15", "Stela×16"),
      sac("Echo Voca×1", "Bellow Voca×10", "Entrati Obols×1500", "Entrati Lanthorn×5"),
      sac("Echo Voca×10", "Necracoil×25", "Entrati Lanthorn×10", "Stela×32"),
    ],
  },
  {
    name: "The Hex",
    faction: "none",
    ranks: ["Leftovers", "Fresh Slice", "2-For-1", "Hot & Fresh", "Pizza Party"],
    sacrifices: [
      sac("Efervon Sample×15", "Höllvanian Pitchweave Fragment×15"),
      sac("Experimental Arc-Relay×5", "Entrati Obols×12", "Höllvanian Pitchweave Fragment×25"),
      sac(
        "The Countessa Comic×1",
        "On-lyne CD×1",
        "Chuggin' Along Sixpack×1",
        "Mood Crystal×1",
        "Cheddar Crowns Cereal×1",
        "35mm Film×1",
      ),
      sac("Techrot Chitin×25", "Necracoil×25", "Efervon Sample×40"),
      sac(
        "Techrot Motherboard×5",
        "The Countessa Comic×1",
        "On-lyne CD×1",
        "Chuggin' Along Sixpack×1",
        "Mood Crystal×1",
        "Cheddar Crowns Cereal×1",
        "35mm Film×1",
      ),
    ],
    note: { ja: "ランク4は素材に加えて、KIMでメンバー6人全員と一定の親密度に達し、該当クエストのフィナーレをクリアしている必要がある", en: "Besides the materials, Rank 4 also requires reaching a certain friendship level with all six members over KIM, and having cleared the finale of the related quest." },
  },
  // Issue #47. Ranks and offerings read 2026-12-24 from the official wiki
  // (wiki.warframe.com/w/Fornax_Alliance, /w/Cleaving_Glaive); items and
  // counts match wikiwiki.jp's tables. Credits are left out, as everywhere
  // else in this file. No negative side for either.
  {
    name: "Fornax Alliance",
    faction: "none",
    gatingQuest: "Tau",
    ranks: ["Curiosity", "Feature", "Headliner", "Celebrity", "Blockbuster"],
    sacrifices: [
      sac("Fornax Alliance Joker Card×1", "Sentient Vitalizer×300", "Chips×10000"),
      sac("Fornax Alliance Jack Card×2", "Lastbloom Signet×40", "Chips×20000"),
      sac("Fornax Alliance Queen Card×3", "Hydraulystic Fluid×60", "Chips×30000"),
      sac("Fornax Alliance King Card×4", "Universal Amniotika×80", "Chips×40000"),
      sac("Fornax Alliance Ace Card×5", "Chimeric Distillate×100", "Hive-Drowned Core×1000", "Chips×50000"),
    ],
  },
  {
    name: "Cleaving Glaive",
    faction: "none",
    gatingQuest: "Tau",
    ranks: ["Ancient Foe", "Distrusted", "Tolerated", "Sump-Killer", "Glaive-Friend"],
    sacrifices: [
      sac("Coleoptera Lashalus×1", "Coprophage Feaster×1"),
      sac("Blattodea Skitter×1", "Distilled Lashali×20"),
      sac("Coprophage Feaster×2", "Blattodea Skitter×1", "Mantodea Imperatrix×1"),
      sac("Mantodea Imperatrix×2", "Apexis Gouger×2", "Vespidae Lashalus×1", "Distilled Lashali×50"),
      sac(
        "Coleoptera Lashalus×1",
        "Coprophage Feaster×1",
        "Blattodea Skitter×1",
        "Mantodea Imperatrix×1",
        "Apexis Gouger×1",
        "Vespidae Lashalus×1",
        "Distilled Lashali×75",
      ),
    ],
  },
];

export const ALL_SYNDICATES: SyndicateInfo[] = [...MAJOR_SYNDICATES, ...EXTENDED_SYNDICATES];

export function findSyndicate(name: string): SyndicateInfo | undefined {
  return ALL_SYNDICATES.find((s) => s.name === name);
}

/** True once the syndicate may be named to the user (see gatingQuest). */
export function isRevealed(s: SyndicateInfo, questsCleared: Record<string, boolean>): boolean {
  return !s.gatingQuest || !!questsCleared[s.gatingQuest];
}

/** Backs /api/reference/syndicates (node-modal name autocomplete, 2026-08-28) — no fetch/cache needed.
 * Syndicates behind an uncleared quest are left out so the suggestions don't spoil them. */
export function syndicateNames(questsCleared: Record<string, boolean>): string[] {
  return ALL_SYNDICATES.filter((s) => isRevealed(s, questsCleared)).map((s) => s.name);
}

/** Items needed to recover from a negative rank back to Neutral (0) — always
 * equal to the Rank-3 sacrifice, per the pattern found in 3 real data points
 * (see pkg/standing's doc comment). Empty for non-hostile syndicates. */
export function recoverySacrifice(syndicateName: string): RankSacrifice {
  const s = findSyndicate(syndicateName);
  if (!s || (s.faction !== "left" && s.faction !== "right") || s.sacrifices.length < 3) {
    return {};
  }
  return s.sacrifices[2]!;
}

export function rankLabel(syndicateName: string, rank: number): string {
  if (rank === 0) return "Neutral (Rank 0)";
  if (rank < 0) return `敵対 (Rank ${rank})`;
  const s = findSyndicate(syndicateName);
  if (s && rank >= 1 && rank <= s.ranks.length) return `${s.ranks[rank - 1]} (Rank ${rank})`;
  return `Rank ${rank}`;
}

export const CURRENT_SCHEMA_VERSION = 1;

export const DataSchema = z.object({
  schemaVersion: z.number().default(CURRENT_SCHEMA_VERSION),
  ranks: z.record(z.string(), z.number()).default({}),
  highestRankReached: z.record(z.string(), z.number()).default({}),
});
export type Data = z.infer<typeof DataSchema>;

export function newData(): Data {
  const d: Data = { schemaVersion: CURRENT_SCHEMA_VERSION, ranks: {}, highestRankReached: {} };
  for (const s of ALL_SYNDICATES) {
    d.ranks[s.name] = 0;
    d.highestRankReached[s.name] = 0;
  }
  return d;
}

export class StandingStore {
  readonly #path: string;
  readonly #mutex = new AsyncMutex();

  constructor(path: string) {
    this.#path = path;
  }

  async load(): Promise<Data> {
    return this.#mutex.run(() => this.#loadLocked());
  }

  async #loadLocked(): Promise<Data> {
    let d: Data;
    try {
      d = await loadJSON(this.#path, DataSchema);
    } catch (err) {
      if (err instanceof NotFoundError) return newData();
      throw err;
    }
    // A syndicate absent from `ranks` (new file, or a syndicate added since
    // this file was written — the 16-syndicate expansion added 10) starts
    // Neutral. A syndicate absent from `highestRankReached` (pre-this-field
    // legacy file, or newly added) migrates its achievement from the
    // current rank, clamped at 0 (a negative rank is not an achievement) —
    // a one-time backfill so upgrading doesn't erase progress.
    for (const s of ALL_SYNDICATES) {
      if (!(s.name in d.ranks)) d.ranks[s.name] = 0;
      if (!(s.name in d.highestRankReached)) {
        d.highestRankReached[s.name] = Math.max(0, d.ranks[s.name] ?? 0);
      }
    }
    return d;
  }

  async #saveLocked(d: Data): Promise<void> {
    d.schemaVersion = CURRENT_SCHEMA_VERSION;
    await saveJSON(this.#path, d);
  }

  /** Sets the current rank for one syndicate (no clamping — the caller/HTTP
   * boundary validates range) and bumps `highestRankReached` up if this is a
   * new high (never down; achievement is one-way). */
  async setRank(syndicateName: string, rank: number): Promise<Data> {
    return this.#mutex.run(async () => {
      const d = await this.#loadLocked();
      d.ranks[syndicateName] = rank;
      if (rank > (d.highestRankReached[syndicateName] ?? 0)) {
        d.highestRankReached[syndicateName] = rank;
      }
      await this.#saveLocked(d);
      return d;
    });
  }

  /** Directly overwrites the achievement value (manual correction — unlike
   * setRank, this can move it down). */
  async setHighestRankReached(syndicateName: string, rank: number): Promise<Data> {
    return this.#mutex.run(async () => {
      const d = await this.#loadLocked();
      d.highestRankReached[syndicateName] = rank;
      await this.#saveLocked(d);
      return d;
    });
  }
}
