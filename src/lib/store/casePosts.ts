// 진행 사례 글(인트라넷 총괄관리자 화면에서 쓰고 게시) — 서버에서 HTML 을 만들어 검색·AI 수집기가 바로 읽게 한다.
// 데이터: Supabase 공개 함수 site_public_posts(p_slug) (게시된 글의 공개 필드만, anon 키로 호출)
// 쓰는 곳: /work/p/[slug] (글 페이지·.md 원문), /work 목록(work-list), sitemap, /sitemap-cases.xml, /llms.txt
//
// 사진 주소는 우리 도메인으로 보낸다(이미지 검색에 parancompany.co.kr 로 잡히게). netlify.toml·next.config 가 Supabase 로 넘김:
//   /media/<path>            원본(webp)              → storage/v1/object/public/site-cases/<path>
//   /media-r/<path>?width=N  크기 줄인 사진(브라우저는 webp, 공유 미리보기 수집기는 jpeg) → storage/v1/render/image/public/site-cases/<path>
import catalog from "./data/catalog.json";

export const SITE_URL = "https://parancompany.co.kr";
export const SLUG = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const SUPABASE_RENDER = "https://aiarnrhftmuffmcninyl.supabase.co/storage/v1/render/image/public/site-cases/";

export type PostFile = { path: string; w?: number | null; h?: number | null; alt?: string };
export type PostBlock =
  | { t: "h"; text?: string }
  | { t: "p"; text?: string }
  | { t: "img"; files?: string[]; caption?: string }
  | { t: "faq"; q?: string; a?: string };
export type QuoteItem = { serviceId: string; options?: Record<string, string>; design?: number; qty?: number; label?: string };
export type CasePost = {
  slug: string;
  title: string;
  client: string;
  date: string;
  venue: string;
  /** 장소 도로명 주소 (인트라넷 장소 주소 칸) */
  venue_address?: string;
  /** 구글 지도 링크 (https) */
  venue_map?: string;
  summary: string;
  cover: string | null;
  cover_alt?: string | null;
  cover_w?: number | null;
  cover_h?: number | null;
  services?: string[];
  overview?: { k?: string; v?: string }[];
  timeline?: { d?: string; t?: string }[];
  team?: string;
  show_price?: boolean;
  published: string | null;
  updated?: string | null;
  draft?: boolean;
  body?: PostBlock[];
  quote?: QuoteItem[];
  files?: Record<string, PostFile>;
  /** 예전 사례(/work/<주소이름>)처럼 글 주소가 /work/p/ 가 아닐 때의 경로 */
  path?: string;
  /** 현장 영상(예전 사례에서 옮겨 온 것) */
  videos?: { src: string; label?: string }[];
};

/** site_public_posts 호출. slug 가 있으면 그 글 하나(본문 포함), 없으면 목록. 실패하면 null */
export async function fetchCasePosts(slug?: string, revalidate = 60): Promise<CasePost[] | null> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) return null;
  if (slug !== undefined && (!SLUG.test(slug) || slug.length > 80)) return [];
  try {
    const res = await fetch(`${url}/rest/v1/rpc/site_public_posts`, {
      method: "POST",
      headers: { apikey: key, Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({ p_slug: slug ?? null }),
      next: { revalidate },
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) throw new Error(`rpc ${res.status}`);
    const items = await res.json();
    return Array.isArray(items) ? items : [];
  } catch (err) {
    console.error("[casePosts]", err instanceof Error ? err.message : err);
    return null;
  }
}

/** 게시 전 미리보기: 주소 이름 + 글마다 정해진 토큰(인트라넷만 앎)이 맞으면 초안도 돌려줌. 캐시 없음 */
export const TOKEN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
export async function fetchPreviewPost(slug: string, token: string): Promise<CasePost | null | undefined> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) return undefined;
  if (!SLUG.test(slug) || slug.length > 80 || !TOKEN.test(token)) return null;
  try {
    const res = await fetch(`${url}/rest/v1/rpc/site_preview_post`, {
      method: "POST",
      headers: { apikey: key, Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({ p_slug: slug, p_token: token }),
      cache: "no-store",
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) throw new Error(`rpc ${res.status}`);
    const items = await res.json();
    return Array.isArray(items) && items[0] ? items[0] : null;
  } catch (err) {
    console.error("[casePosts preview]", err instanceof Error ? err.message : err);
    return undefined;
  }
}

export const postPath = (slug: string) => `/work/p/${slug}`;
export const postUrl = (slug: string) => SITE_URL + postPath(slug);
/** 글의 대표 주소(예전 사례는 /work/<주소이름> 그대로) */
export const pathOf = (post: CasePost) => post.path || postPath(post.slug);
export const urlOf = (post: CasePost) => SITE_URL + pathOf(post);

// ---------- 사진 주소 ----------
const encPath = (path: string) => path.split("/").map(encodeURIComponent).join("/");
/** 원본 사진(상대 주소). DB 경로가 '/'·http 로 시작하면 시험 데이터로 그대로 */
export const mediaPath = (path: string) => (/^(https?:)?\//.test(path) ? path : `/media/${encPath(path)}`);
/** 폭 w 로 줄인 사진(상대 주소). resize=contain 필수: 빼면 Supabase 가 원본 높이를 유지한 채 가로를 잘라냄 */
export const sizedPath = (path: string, w: number) =>
  /^(https?:)?\//.test(path) ? path : `/media-r/${encPath(path)}?width=${w}&resize=contain&quality=80`;
const abs = (p: string) => (/^https?:/.test(p) ? p : SITE_URL + p);
const WIDTHS = [480, 800, 1200, 1600, 2400];
/** srcset: 원본 폭보다 큰 크기는 빼고, 원본 폭(최대 2400)까지 */
function srcset(path: string, w?: number | null) {
  if (/^(https?:)?\//.test(path)) return "";
  const max = Math.min(w || 2400, 2400);
  const ws = WIDTHS.filter((x) => x < max).concat(max);
  return ws.map((x) => `${sizedPath(path, x)} ${x}w`).join(", ");
}
function imgTag(path: string, alt: string, w: number | null | undefined, h: number | null | undefined, sizes: string, eager = false) {
  const ss = srcset(path, w);
  return `<img src="${esc(sizedPath(path, Math.min(w || 1200, 1200)))}"${ss ? ` srcset="${esc(ss)}" sizes="${sizes}"` : ""} alt="${esc(alt)}"${
    w && h ? ` width="${w}" height="${h}"` : ""
  } ${eager ? 'fetchpriority="high"' : 'loading="lazy"'} decoding="async">`;
}

const esc = (v: unknown) =>
  String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c] as string);
const paras = (t?: string) =>
  String(t || "")
    .trim()
    .split(/\n{2,}/)
    .filter(Boolean)
    .map((x) => `<p>${esc(x).replace(/\n/g, "<br>")}</p>`)
    .join("");
const oneLine = (t?: string | null) => String(t || "").replace(/\s+/g, " ").trim();
/** 2026-11-17T… → 2026.11.17 (한국 시각) */
export function ymd(iso?: string | null) {
  if (!iso) return "";
  const d = new Date(new Date(iso).getTime() + 9 * 3600 * 1000);
  return isNaN(d.getTime()) ? "" : `${d.getUTCFullYear()}.${String(d.getUTCMonth() + 1).padStart(2, "0")}.${String(d.getUTCDate()).padStart(2, "0")}`;
}

type Catalog = { id: string; name: string }[];
export const serviceName = (id: string) => (catalog as Catalog).find((p) => p.id === id)?.name ?? "";
const LIVE_SERVICES = new Set(["banner", "booklet", "booth-graphic", "booth-operation", "event-agency", "card-news", "leaflet", "photo-wall", "poster", "ppt"]);

/** 사진 대체 문구: 사진마다 쓴 alt → 묶음 설명 → 제목 + 순번 */
export function altOf(post: CasePost, f: PostFile | undefined, caption: string | undefined, n: number) {
  return oneLine(f?.alt) || oneLine(caption) || `${post.title} 사진 ${n}`;
}

/** 본문 사진을 순서대로(대표 사진 먼저, 중복 없이). url 은 우리 도메인 원본 주소 */
export function postImages(post: CasePost) {
  const files = post.files || {};
  const out: { path: string; url: string; alt: string; caption: string; w?: number | null; h?: number | null }[] = [];
  const seen = new Set<string>();
  let n = 0;
  if (post.cover) {
    const f = Object.values(files).find((x) => x.path === post.cover);
    out.push({ path: post.cover, url: abs(mediaPath(post.cover)), alt: oneLine(post.cover_alt) || oneLine(f?.alt) || `${post.title} 대표 사진`, caption: "", w: f?.w ?? post.cover_w, h: f?.h ?? post.cover_h });
    seen.add(post.cover);
  }
  for (const b of post.body || []) {
    if (b.t !== "img") continue;
    for (const id of b.files || []) {
      const f = files[id];
      n += 1;
      if (!f || seen.has(f.path)) continue;
      seen.add(f.path);
      out.push({ path: f.path, url: abs(mediaPath(f.path)), alt: altOf(post, f, b.caption, n), caption: oneLine(b.caption), w: f.w, h: f.h });
    }
  }
  return out;
}

/** 공유 미리보기 사진: 가로 사진 우선(세로 표지는 미리보기에서 잘림), 1200px jpeg/webp */
export function shareImage(post: CasePost) {
  const imgs = postImages(post);
  const pick = imgs.find((x) => x.w && x.h && x.w >= x.h * 1.2) || imgs[0];
  if (!pick) return null;
  const w = Math.min(pick.w || 1200, 1200);
  const h = pick.w && pick.h ? Math.round((pick.h * w) / pick.w) : null;
  // Supabase 를 직접 가리킴: 우리 도메인(/media-r, Netlify 프록시)을 거치면 수집기에도 webp 가 가서 카카오톡 등에서 안 보일 수 있음.
  // Supabase 는 webp 를 받는다고 밝힌 요청에만 webp, 나머지(공유 미리보기 수집기)엔 jpeg
  const url = /^(https?:)?\//.test(pick.path) ? abs(pick.path) : `${SUPABASE_RENDER}${encPath(pick.path)}?width=${w}&resize=contain&quality=80`;
  return { url, alt: pick.alt, w, h };
}

export function postFaqs(post: CasePost) {
  return (post.body || [])
    .filter((b): b is { t: "faq"; q?: string; a?: string } => b.t === "faq")
    .map((b) => ({ q: oneLine(b.q), a: String(b.a || "").trim() }))
    .filter((x) => x.q && x.a);
}

/** 한눈에 보기 표·진행 일정(빈 줄 뺌) */
export const postOverview = (post: CasePost) =>
  (post.overview || []).map((r) => ({ k: oneLine(r?.k), v: oneLine(r?.v) })).filter((r) => r.k && r.v);
export const postTimeline = (post: CasePost) =>
  (post.timeline || []).map((r) => ({ d: oneLine(r?.d), t: oneLine(r?.t) })).filter((r) => r.d && r.t);
/** '2026.10.30' → '2026-10-30' (time datetime 용, 아니면 빈 값) */
const isoDay = (d: string) => (/^\d{4}[.-]\d{1,2}[.-]\d{1,2}$/.test(d) ? d.split(/[.-]/).map((x, i) => (i ? x.padStart(2, "0") : x)).join("-") : "");

/** 글이 맡은 서비스 id(견적 구성 순서, 중복 없이) */
export function postServiceIds(post: CasePost) {
  return Array.from(new Set(post.services?.length ? post.services : (post.quote || []).map((q) => q.serviceId))).filter((id) => serviceName(id));
}
export const postServices = (post: CasePost) => postServiceIds(post).map(serviceName);

/** 검색 설명: 요약 → 본문 첫 문단. 160자 안 */
export function postDescription(post: CasePost) {
  const first = (post.body || []).find((b) => b.t === "p" && b.text?.trim()) as { text?: string } | undefined;
  const d = oneLine(post.summary) || oneLine(first?.text) || `${post.title} — 파란컴퍼니 진행 사례`;
  return d.length > 160 ? d.slice(0, 157) + "…" : d;
}

/** 글 본문 HTML (화면 스크립트 site-cases_1.0.js 의 postView 와 같은 모양). 견적 구성은 [data-case-quote] 에 스크립트가 채움 */
export function renderPostHtml(post: CasePost) {
  const files = post.files || {};
  const ids = postServiceIds(post);
  const serviceLinks = ids
    .map((id) => (LIVE_SERVICES.has(id) ? `<a href="/services/${id}/">${esc(serviceName(id))}</a>` : esc(serviceName(id))))
    .join(", ");
  // 글 머리에는 발주·일정·장소만 둔다. 서비스 링크와 담당은 「한눈에 보기」 표로 내려 머리를 짧게 유지
  const facts: [string, string, string][] = (
    [
      ["발주처", esc(post.client), "client"],
      // 장소가 없는 디자인 납품 건은 행사가 아니라 작업 기간
      [post.venue?.trim() ? "행사일" : "작업 기간", esc(post.date), "date"],
      ["장소", venueHtml(post), "venue"],
    ] as [string, string, string][]
  ).filter((x) => x[1]);
  const pub = ymd(post.published), upd = ymd(post.updated);
  const dates = pub
    ? `<p class="post-dates"><span>게시 <time datetime="${esc(post.published)}">${pub}</time></span>${
        upd && upd > pub ? `<span>수정 <time datetime="${esc(post.updated)}">${upd}</time></span>` : ""
      }<span>작성 파란컴퍼니</span></p>`
    : "";
  const ovRows = postOverview(post).map((r) => `<tr><th scope="row">${esc(r.k)}</th><td>${esc(r.v)}</td></tr>`);
  if (serviceLinks) ovRows.push(`<tr class="post-ov-svc"><th scope="row">관련 서비스</th><td>${serviceLinks}</td></tr>`);
  if (post.team?.trim()) ovRows.push(`<tr><th scope="row">담당</th><td>${esc(oneLine(post.team))}</td></tr>`);
  const overview = ovRows.length
    ? `<section class="post-overview" aria-labelledby="post-ov-h"><h2 id="post-ov-h">한눈에 보기</h2><table><tbody>${ovRows.join("")}</tbody></table></section>`
    : "";
  const tl = postTimeline(post);
  const timeline = tl.length
    ? `<section class="post-timeline" aria-labelledby="post-tl-h"><h2 id="post-tl-h">진행 일정</h2><ol>${tl
        .map((r) => `<li>${isoDay(r.d) ? `<time datetime="${isoDay(r.d)}">${esc(r.d)}</time>` : `<span class="post-tl-d">${esc(r.d)}</span>`}<p>${esc(r.t)}</p></li>`)
        .join("")}</ol></section>`
    : "";
  let n = 0;
  const faqs: string[] = [];
  const body = (post.body || [])
    .map((b) => {
      if (b.t === "h") return b.text?.trim() ? `<h2>${esc(b.text)}</h2>` : "";
      if (b.t === "p") return paras(b.text);
      if (b.t === "faq") {
        if (b.q?.trim() && b.a?.trim()) faqs.push(`<div class="post-faq-item"><h3>${esc(oneLine(b.q))}</h3>${paras(b.a)}</div>`);
        return "";
      }
      if (b.t === "img") {
        const fs = (b.files || []).map((id) => ({ f: files[id], n: ++n })).filter((x) => x.f);
        if (!fs.length) return "";
        const sizes = fs.length === 1 ? "(min-width: 1000px) 920px, 100vw" : fs.length === 2 ? "(min-width: 1000px) 460px, 50vw" : "(min-width: 1000px) 310px, 50vw";
        return `<figure class="post-photos n${Math.min(fs.length, 3)}">${fs
          .map(({ f, n }) => `<a href="${esc(mediaPath(f.path))}" target="_blank" rel="noopener">${imgTag(f.path, altOf(post, f, b.caption, n), f.w, f.h, sizes)}</a>`)
          .join("")}${b.caption?.trim() ? `<figcaption>${esc(b.caption)}</figcaption>` : ""}</figure>`;
      }
      return "";
    })
    .join("");
  const cover = post.cover ? postImages(post)[0] : null;
  const videos = (post.videos || [])
    .filter((v) => /^https:\/\//.test(v.src))
    .map(
      (v) =>
        `<figure class="post-video"><video controls preload="none" playsinline${cover ? ` poster="${esc(mediaPath(cover.path))}"` : ""} aria-label="${esc(v.label || post.title + " 현장 영상")}"><source src="${esc(v.src)}"></video>${v.label ? `<figcaption>${esc(v.label)}</figcaption>` : ""}</figure>`
    )
    .join("");
  return `<article class="post">
  <header class="wrap post-head"><div class="post-top"><nav class="post-crumbs" aria-label="현재 위치"><a class="text-link back" href="/work/"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M19 12H5m6 6-6-6 6-6"/></svg>진행 사례</a></nav>${dates}</div><h1>${titleHtml(post.title)}</h1>${
    post.summary ? `<p class="post-lead">${esc(post.summary)}</p>` : ""
  }
   ${facts.length ? `<dl class="case-facts">${facts.map(([k, v, c]) => `<div class="is-${c}"><dt>${k}</dt><dd>${v}</dd></div>`).join("")}</dl>` : ""}</header>
  ${cover ? `<div class="wrap case-hero"${cover.w && cover.h ? ` style="--ar:${cover.w}/${cover.h}"` : ""}>${imgTag(cover.path, cover.alt, cover.w, cover.h, "(min-width: 1000px) 720px, 100vw", true)}</div>` : ""}
  <div class="wrap post-body">${overview}${body}${videos ? `<h2>현장 영상</h2>${videos}` : ""}${timeline}${faqs.length ? `<section class="post-faq" aria-labelledby="post-faq-h"><h2 id="post-faq-h">자주 묻는 질문</h2>${faqs.join("")}</section>` : ""}</div></article>
  <div data-case-quote></div>${
    (post.quote || []).length
      ? "" // 견적 담기 칸에 [이 행사처럼 상담하기]가 있으므로 상담 칸을 또 두지 않음
      : `<section class="wrap"><div class="callout"><h2>비슷한 결과물이 필요하신가요?</h2><p>필요한 서비스만 골라 상담하세요. 사양과 수량을 정하면 견적을 안내합니다.</p><a class="button primary" href="/request/?mode=consult">상담 요청하기 <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14m-6-6 6 6-6 6"/></svg></a></div></section>`
  }`;
}

const ORG_ID = `${SITE_URL}/#organization`;

/** 지도 링크(https 만) */
export const venueMap = (post: CasePost) => {
  const m = oneLine(post.venue_map);
  return /^https:\/\//.test(m) ? m : "";
};
/** 구글 지도 주소 속 좌표('@37.5,127.0' · '!3d37.5!4d127.0' · 'q=37.5,127.0'). 짧은 공유 주소엔 없음 */
export function mapGeo(url: string): { lat: number; lng: number } | null {
  const m = url.match(/!3d(-?\d+\.\d+)!4d(-?\d+\.\d+)/) || url.match(/@(-?\d+\.\d+),(-?\d+\.\d+)/) || url.match(/[?&](?:q|query|ll)=(-?\d+\.\d+),\s*(-?\d+\.\d+)/);
  if (!m) return null;
  const lat = Number(m[1]), lng = Number(m[2]);
  return Math.abs(lat) <= 90 && Math.abs(lng) <= 180 ? { lat, lng } : null;
}
/** 도로명 주소 → PostalAddress. '충북 증평군 도안면 원명로 70' → 시·도 / 시·군·구 / 나머지 */
export function postalAddress(addr?: string | null) {
  const a = oneLine(addr);
  const base = { "@type": "PostalAddress", addressCountry: "KR" };
  if (!a) return base;
  const t = a.split(" ");
  return t.length >= 3 && /(시|도|특별시|광역시|특별자치시|특별자치도|서울|부산|대구|인천|광주|대전|울산|세종|경기|강원|충북|충남|전북|전남|경북|경남|제주)$/.test(t[0])
    ? { ...base, addressRegion: t[0], addressLocality: t[1], streetAddress: t.slice(2).join(" ") }
    : { ...base, streetAddress: a };
}
/** 글 머리 제목: 첫 쉼표에서 두 덩어리로 나눠, 넓은 화면에서 행사 이름과 장소가 줄 중간에서 끊기지 않게 */
function titleHtml(title: string) {
  const i = title.indexOf(", ");
  return i > 0 ? `<span>${esc(title.slice(0, i + 1))}</span> <span>${esc(title.slice(i + 2))}</span>` : esc(title);
}
/** 글 머리 「장소」 칸: 장소 이름 · 주소 · 지도 링크 */
function venueHtml(post: CasePost) {
  const v = oneLine(post.venue);
  if (!v) return "";
  const a = oneLine(post.venue_address), m = venueMap(post);
  const sub = `${a ? `<span class="case-venue-addr">${esc(a)}</span>` : ""}${m ? `<a class="case-venue-map" href="${esc(m)}" target="_blank" rel="noopener" aria-label="${esc(v)} 지도 보기 (새 창)">지도 보기<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 17 17 7M9 7h8v8"/></svg></a>` : ""}`;
  return `${esc(v)}${sub ? `<span class="case-venue-sub">${sub}</span>` : ""}`;
}

/** 일정 칸 → 시작·끝 날짜(ISO). '2026.11.06–07' · '2026.11.05' · '2026.11.30~12.02' · '2026.12.30 - 2027.01.02'. 못 읽으면 null */
export function postEventDates(date?: string | null): { start: string; end: string } | null {
  const s = oneLine(date);
  const m = s.match(/^(\d{4})[.-](\d{1,2})[.-](\d{1,2})(?:\s*[–~\-]\s*(?:(\d{4})[.-])?(?:(\d{1,2})[.-])?(\d{1,2}))?/);
  if (!m) return null;
  const p2 = (x: string) => x.padStart(2, "0");
  const start = `${m[1]}-${p2(m[2])}-${p2(m[3])}`;
  if (!m[6]) return { start, end: start };
  const end = `${m[4] || m[1]}-${p2(m[5] || m[2])}-${p2(m[6])}`;
  return { start, end: end >= start ? end : start };
}

/** 구조화 데이터(JSON-LD): 글(Article) + 사진(ImageObject) + 위치(BreadcrumbList) + 자주 묻는 질문(FAQPage). 회사(Organization)는 틀 머리에 있음 */
export function postJsonLd(post: CasePost) {
  const url = urlOf(post);
  const images = postImages(post).map((im) => ({
    "@type": "ImageObject",
    contentUrl: im.url,
    url: im.url,
    name: im.alt,
    description: im.caption || im.alt,
    ...(im.w ? { width: im.w, height: im.h } : {}),
    creator: { "@id": ORG_ID },
    creditText: "파란컴퍼니",
    copyrightNotice: "© 파란컴퍼니",
  }));
  const text = [
    postOverview(post).map((r) => `${r.k}: ${r.v}.`).join(" "),
    ...(post.body || []).filter((b) => b.t === "p" || b.t === "h").map((b) => oneLine((b as { text?: string }).text)),
    postTimeline(post).map((r) => `${r.d} ${r.t}.`).join(" "),
  ]
    .filter(Boolean)
    .join(" ");
  const services = postServiceIds(post);
  const faqs = postFaqs(post);
  // 장소(Place)·행사(Event): 「장소 이름 + 행사」 검색과 AI 답변이 이 글을 그 장소의 사례로 묶게
  const venue = oneLine(post.venue);
  const map = venueMap(post);
  const geo = map ? mapGeo(map) : null;
  const place = venue
    ? {
        "@type": "Place",
        "@id": `${url}#place`,
        name: venue,
        address: postalAddress(post.venue_address),
        ...(geo ? { geo: { "@type": "GeoCoordinates", latitude: geo.lat, longitude: geo.lng } } : {}),
        ...(map ? { hasMap: map } : {}),
      }
    : null;
  const when = postEventDates(post.date);
  const event =
    place && when
      ? {
          "@type": "Event",
          "@id": `${url}#event`,
          name: post.title.slice(0, 110),
          startDate: when.start,
          endDate: when.end,
          eventAttendanceMode: "https://schema.org/OfflineEventAttendanceMode",
          location: { "@id": `${url}#place` },
          ...(post.client ? { organizer: { "@type": "Organization", name: post.client } } : {}),
          contributor: { "@id": ORG_ID },
          ...(images[0] ? { image: images[0].contentUrl } : {}),
        }
      : null;
  const graph: Record<string, unknown>[] = [
    {
      "@type": "Article",
      "@id": `${url}#article`,
      headline: post.title.slice(0, 110),
      description: postDescription(post),
      articleBody: text.slice(0, 5000),
      inLanguage: "ko-KR",
      url,
      mainEntityOfPage: { "@type": "WebPage", "@id": url, url, isPartOf: { "@id": `${SITE_URL}/#website` } },
      image: images,
      ...(post.published ? { datePublished: post.published } : {}),
      ...(post.updated || post.published ? { dateModified: post.updated || post.published } : {}),
      author: { "@id": ORG_ID },
      publisher: { "@id": ORG_ID },
      ...(services.length
        ? { about: services.map((id) => ({ "@type": "Service", name: serviceName(id), provider: { "@id": ORG_ID }, ...(LIVE_SERVICES.has(id) ? { url: `${SITE_URL}/services/${id}` } : {}) })) }
        : {}),
      ...(post.client ? { sourceOrganization: { "@type": "Organization", name: post.client } } : {}),
      ...(place ? { contentLocation: { "@id": `${url}#place` } } : {}),
      ...(event ? { mentions: { "@id": `${url}#event` } } : {}),
      isPartOf: { "@type": "CollectionPage", name: "파란컴퍼니 진행 사례", url: `${SITE_URL}/work` },
    },
    ...(place ? [place] : []),
    ...(event ? [event] : []),
    {
      "@type": "BreadcrumbList",
      itemListElement: [
        { "@type": "ListItem", position: 1, name: "홈", item: SITE_URL },
        { "@type": "ListItem", position: 2, name: "진행 사례", item: `${SITE_URL}/work` },
        { "@type": "ListItem", position: 3, name: post.title, item: url },
      ],
    },
  ];
  if (faqs.length)
    graph.push({
      "@type": "FAQPage",
      "@id": `${url}#faq`,
      mainEntity: faqs.map((f) => ({ "@type": "Question", name: f.q, acceptedAnswer: { "@type": "Answer", text: f.a } })),
    });
  // </script> 로 끝나는 글자가 들어가도 태그가 끝나지 않게
  return JSON.stringify({ "@context": "https://schema.org", "@graph": graph }).replace(/</g, "\\u003c");
}

/** AI 도구용 마크다운 원문 (/work/p/<주소이름>.md) */
export function postMarkdown(post: CasePost) {
  const files = post.files || {};
  const md = (t?: string | null) => String(t || "").replace(/\r/g, "").trim();
  const lines: string[] = [`# ${oneLine(post.title)}`, ""];
  if (post.summary) lines.push(`> ${oneLine(post.summary)}`, "");
  const facts = [
    ["발주", post.client],
    ["일정", post.date],
    ["장소", [oneLine(post.venue), oneLine(post.venue_address)].filter(Boolean).join(" — ")],
    ["지도", venueMap(post)],
    ["맡은 일", postServices(post).join(", ")],
    ["게시", ymd(post.published)],
    ["수정", ymd(post.updated) > ymd(post.published) ? ymd(post.updated) : ""],
    ["담당", oneLine(post.team)],
    ["작성", "파란컴퍼니"],
    ["원문", postUrl(post.slug)],
  ].filter((x) => x[1]);
  lines.push(...facts.map(([k, v]) => `- ${k}: ${v}`), "");
  const ov = postOverview(post);
  if (ov.length) lines.push("## 한눈에 보기", "", "| 항목 | 내용 |", "| --- | --- |", ...ov.map((r) => `| ${r.k.replace(/\|/g, "/")} | ${r.v.replace(/\|/g, "/")} |`), "");
  let n = 0;
  const faqs = postFaqs(post);
  for (const b of post.body || []) {
    if (b.t === "h" && b.text?.trim()) lines.push(`## ${oneLine(b.text)}`, "");
    else if (b.t === "p" && b.text?.trim()) lines.push(md(b.text), "");
    else if (b.t === "img") {
      for (const id of b.files || []) {
        const f = files[id];
        n += 1;
        if (f) lines.push(`![${altOf(post, f, b.caption, n).replace(/[[\]]/g, "")}](${abs(mediaPath(f.path))})`);
      }
      if (b.caption?.trim()) lines.push(`*${oneLine(b.caption)}*`);
      lines.push("");
    }
  }
  const tl = postTimeline(post);
  if (tl.length) lines.push("## 진행 일정", "", ...tl.map((r) => `- ${r.d}: ${r.t}`), "");
  if (faqs.length) {
    lines.push("## 자주 묻는 질문", "");
    for (const f of faqs) lines.push(`### ${f.q}`, "", md(f.a), "");
  }
  const ids = postServiceIds(post).filter((id) => LIVE_SERVICES.has(id));
  if (ids.length) lines.push("## 관련 서비스", "", ...ids.map((id) => `- [${serviceName(id)}](${SITE_URL}/services/${id})`), "");
  lines.push(`문의: 파란컴퍼니 02-6342-2800 · cs@parancompany.co.kr · ${SITE_URL}/request/?mode=consult`, "");
  return lines.join("\n");
}

const setMeta = (html: string, attr: string, name: string, value: string) => {
  const re = new RegExp(`(<meta ${attr}="${name}" content=")[^"]*(")`);
  return re.test(html) ? html.replace(re, `$1${esc(value)}$2`) : html.replace("</head>", `<meta ${attr}="${name}" content="${esc(value)}"></head>`);
};

/** 서비스 사이트 글 틀(public/store/work/p/index.html)에 머리 정보와 본문을 넣는다 */
export function fillTemplate(tpl: string, post: CasePost | null, opts: { preview?: boolean } = {}) {
  if (!post) {
    let html = tpl.replace(/<title>[^<]*<\/title>/, "<title>사례를 찾을 수 없습니다 | 파란컴퍼니</title>");
    html = html.replace(/<meta name="robots" content="[^"]*">/, '<meta name="robots" content="noindex,follow">');
    return html.replace(
      /<div data-case-view>[\s\S]*?<\/noscript>/,
      `<div data-case-view data-ssr="missing"><section class="page-intro wrap"><h1>사례를 찾을 수 없습니다.</h1><p>주소가 바뀌었거나 게시가 내려간 사례입니다.</p><a class="button primary" href="/work/">진행 사례 전체 보기</a></section></div>`
    );
  }
  const url = urlOf(post);
  const title = `${post.title} | 파란컴퍼니 진행 사례`;
  const desc = postDescription(post);
  const share = shareImage(post);
  let html = tpl.replace(/<title>[^<]*<\/title>/, `<title>${esc(title)}</title>`);
  html = html.replace(/<link rel="canonical" href="[^"]*">/, `<link rel="canonical" href="${url}">${post.path ? "" : `<link rel="alternate" type="text/markdown" href="${postPath(post.slug)}.md">`}`);
  html = setMeta(html, "name", "description", desc);
  html = setMeta(html, "property", "og:type", "article");
  html = setMeta(html, "property", "og:title", title);
  html = setMeta(html, "property", "og:description", desc);
  html = setMeta(html, "property", "og:url", url);
  if (share) {
    html = setMeta(html, "property", "og:image", share.url);
    html = setMeta(html, "property", "og:image:alt", share.alt);
    if (share.h) {
      html = setMeta(html, "property", "og:image:width", String(share.w));
      html = setMeta(html, "property", "og:image:height", String(share.h));
    }
  }
  if (post.published) html = setMeta(html, "property", "article:published_time", post.published);
  if (post.updated) html = setMeta(html, "property", "article:modified_time", post.updated);
  if (opts.preview) {
    // 미리보기는 검색에 나오지 않게(noindex). 구조화 데이터는 게시 전 점검용으로 같이 넣는다
    html = html.replace(/<meta name="robots" content="[^"]*">/, '<meta name="robots" content="noindex,nofollow">');
    html = html.replace(/<title>/, "<title>[미리보기] ");
  }
  html = html.replace("</head>", `<script type="application/ld+json">${postJsonLd(post)}</script></head>`);
  // 견적 칸을 그리는 화면 스크립트용 데이터(다시 불러오지 않게, 미리보기 초안도 그릴 수 있게)
  const data = JSON.stringify({ slug: post.slug, quote: post.quote || [], overview: post.overview || [], show_price: !!post.show_price }).replace(/</g, "\\u003c");
  const bar = opts.preview
    ? `<p class="post-preview-bar" role="status"><b>미리보기</b> ${post.draft ? "아직 게시 전인 글입니다." : "게시된 글입니다."} 이 주소는 검색에 나오지 않으며, 인트라넷에서 저장하면 새로고침할 때 바로 바뀝니다.</p>`
    : "";
  return html.replace(
    /<div data-case-view>[\s\S]*?<\/noscript>/,
    `<div data-case-view data-ssr="${esc(post.slug)}">${bar}${(post.quote || []).length ? renderPostHtml(post).replace(/^([\s\S]*?<\/article>)/, `<div class="post-layout">$1<aside class="case-rail" data-rail-empty aria-hidden="true"></aside></div>`) : renderPostHtml(post)}<script type="application/json" id="case-data">${data}</script></div>`
  );
}

/** /work 목록 틀에 게시된 글 카드를 서버에서 넣는다. 카드 모양은 틀의 첫 카드에서 class 를 읽어 같게 만든다.
 *  같은 제목의 예전 사례 카드는 숨김. 목록 구조화 데이터(ItemList)도 넣음 */
export function fillWorkList(tpl: string, posts: CasePost[]) {
  const shown = posts.filter((p) => p.cover);
  const open = tpl.match(/<div class="([^"]+)" data-cases-live="">/);
  if (!open || !shown.length) return tpl;
  const at = (open.index ?? 0) + open[0].length;
  const first = tpl.slice(at, at + 3000);
  const card = first.match(/^<div class="([^"]+)">/)?.[1] ?? "";
  const imgCls = first.match(/<img [^>]*class="([^"]+)"/)?.[1] ?? "";
  const textCls = first.match(/<img [^>]*>\s*<div class="([^"]+)">/)?.[1] ?? "";
  const linkCls = first.match(/<a class="([^"]+)" href=/)?.[1] ?? "";
  const arrow = '<svg aria-hidden="true" viewbox="0 0 24 24"><path d="M5 12h14m-6-6 6 6-6 6"></path></svg>';
  const key = (s: string) => s.replace(/<[^>]+>/g, "").replace(/\s+/g, "");
  const titles = new Set(shown.map((p) => key(p.title)));
  const cards = shown
    .map((p) => {
      const meta = p.client && p.date ? `${p.client} (${p.date})` : p.client || p.date || "";
      return `<div class="${card} is-live"><img alt="${esc(oneLine(p.cover_alt) || p.title + " 사례")}" class="${imgCls}" loading="lazy" src="${esc(sizedPath(p.cover!, 800))}"${
        p.cover_w && p.cover_h ? ` width="${p.cover_w}" height="${p.cover_h}"` : ""
      }/><div class="${textCls}"><span>${esc(meta)}</span><h3>${esc(p.title)} ${arrow}</h3>${p.summary ? `<p>${esc(p.summary)}</p>` : ""}<a class="${linkCls}" href="${postPath(
        p.slug
      )}"><span class="text">사례 자세히 보기</span></a></div></div>`;
    })
    .join("");
  // 같은 제목의 예전 카드 숨김
  let rest = tpl.slice(at).replace(new RegExp(`<div class="${card.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}">([\\s\\S]*?<h3>([\\s\\S]*?)</h3>)`, "g"), (m, inner, h) =>
    titles.has(key(h)) ? `<div class="${card}" hidden>${inner}` : m
  );
  rest = cards + rest;
  let html = tpl.slice(0, at).replace(open[0], `<div class="${open[1]}" data-cases-live="" data-cases-ssr="">`) + rest;
  const list = {
    "@context": "https://schema.org",
    "@type": "ItemList",
    name: "파란컴퍼니 진행 사례",
    itemListElement: shown.map((p, i) => ({ "@type": "ListItem", position: i + 1, url: postUrl(p.slug), name: p.title })),
  };
  html = html.replace("</head>", `<script type="application/ld+json">${JSON.stringify(list).replace(/</g, "\\u003c")}</script></head>`);
  return html;
}
