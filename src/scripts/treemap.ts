import { hierarchy, treemap } from "d3-hierarchy";
import { scaleOrdinal, scaleLog } from "d3-scale";
import { schemeTableau10 } from "d3-scale-chromatic";

export interface Repo {
  name: string;
  full_name: string;
  description: string | null;
  language: string | null;
  topics: string[];
  stargazers_count: number;
  html_url: string;
  starred_at: string | null;
}

export interface StarredData {
  user: string;
  fetchedAt: string;
  count: number;
  repos: Repo[];
}

export interface LayoutRect {
  repo: Repo;
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

export interface ActiveFilters {
  languages: Set<string>;
  topics: Set<string>;
  search: string;
}

const COLOR_PALETTE: ReadonlyArray<string> = [
  ...schemeTableau10,
  "#9c7556",
  "#bab0ac",
  // schemeTableau10 exhausted; keep palette short to avoid visual noise.
];

function makeColorScale(): (lang: string | null) => string {
  const known = new Set<string>();
  const ordinal = scaleOrdinal<string, string>().domain([]).range(COLOR_PALETTE as string[]);
  return (lang) => {
    const key = lang ?? "Unknown";
    if (!known.has(key)) {
      known.add(key);
      ordinal.domain(Array.from(known));
    }
    return ordinal(key);
  };
}

export function computeLayout(
  data: StarredData,
  width: number,
  height: number
): LayoutRect[] {
  if (data.repos.length === 0 || width <= 0 || height <= 0) return [];

  const root = hierarchy<Repo>({ name: "root" } as unknown as Repo)
    .sum(() => 0)
    .sort((a, b) => (b.data?.stargazers_count ?? 0) - (a.data?.stargazers_count ?? 0));

  const valueByName = new Map<string, number>();
  for (const r of data.repos) {
    valueByName.set(r.full_name, Math.log10(Math.max(1, r.stargazers_count)) + 1);
  }
  root
    .sum((d) => (d === (root.data as unknown as Repo) ? 0 : valueByName.get(d.full_name) ?? 0))
    .sort((a, b) => (b.value ?? 0) - (a.value ?? 0));

  const tm = treemap<Repo>().size([width, height]).paddingInner(2).round(true);
  tm(root);

  const out: LayoutRect[] = [];
  root.leaves().forEach((leaf) => {
    const repo = leaf.data;
    out.push({
      repo,
      x0: leaf.x0,
      y0: leaf.y0,
      x1: leaf.x1,
      y1: leaf.y1,
    });
  });
  return out;
}

export function applyFilters(
  rects: LayoutRect[],
  filters: ActiveFilters
): { visible: Set<string>; dimmed: boolean } {
  if (
    filters.languages.size === 0 &&
    filters.topics.size === 0 &&
    filters.search.trim() === ""
  ) {
    return { visible: new Set(rects.map((r) => r.repo.full_name)), dimmed: false };
  }
  const q = filters.search.trim().toLowerCase();
  const visible = new Set<string>();
  for (const r of rects) {
    const repo = r.repo;
    const lang = repo.language ?? "Unknown";
    const langMatch = filters.languages.size === 0 || filters.languages.has(lang);
    const topicMatch =
      filters.topics.size === 0 || repo.topics.some((t) => filters.topics.has(t));
    const searchMatch =
      q === "" ||
      repo.full_name.toLowerCase().includes(q) ||
      (repo.description?.toLowerCase().includes(q) ?? false) ||
      repo.topics.some((t) => t.toLowerCase().includes(q));
    if (langMatch && topicMatch && searchMatch) visible.add(repo.full_name);
  }
  return { visible, dimmed: true };
}

export function uniqueLanguages(data: StarredData): { lang: string; count: number }[] {
  const counts = new Map<string, number>();
  for (const r of data.repos) {
    const k = r.language ?? "Unknown";
    counts.set(k, (counts.get(k) ?? 0) + 1);
  }
  return Array.from(counts.entries())
    .map(([lang, count]) => ({ lang, count }))
    .sort((a, b) => b.count - a.count);
}

export function topTopics(data: StarredData, limit = 30): { topic: string; count: number }[] {
  const counts = new Map<string, number>();
  for (const r of data.repos) {
    for (const t of r.topics) counts.set(t, (counts.get(t) ?? 0) + 1);
  }
  return Array.from(counts.entries())
    .map(([topic, count]) => ({ topic, count }))
    .sort((a, b) => b.count - a.count)
    .slice(0, limit);
}

export { makeColorScale };
