import store from "@/lib/store/functions/service-store.js";
import catalog from "@/lib/store/data/catalog.json";

// 담당자가 견적 표에서 골라 넣는 표준 품목.
// 따로 적어 두지 않고, 서비스 사이트 가격표(catalog.json)의 기본 선택값을
// 손님 장바구니와 같은 계산(normalize)에 넣어 만든다. 그래서 사이트 금액과 늘 같다.

export interface StandardItem {
  /** 서비스 id + 의뢰 범위(목록에서 구분하는 값) */
  key: string;
  /** 품목 칸에 들어갈 이름 */
  name: string;
  /** 내용·규격 칸(기본 규격·수량) */
  detail: string;
  qty: number;
  unit: string;
  /** 단가(원, 공급가) */
  unitPrice: number;
  /** 이 줄에 딸린 배송비(원, 부가세 없음) */
  ship: number;
  /** 묶어 보여 줄 때 쓰는 서비스 이름 */
  group: string;
}

interface CatalogOption {
  key: string;
  label?: string;
  values?: string[];
}
interface CatalogProduct {
  id: string;
  name: string;
  options?: CatalogOption[];
  prices?: Record<string, { addon?: boolean }>;
  quote?: { print?: { base?: number; unit?: string }; pages?: { opt?: string } } | null;
}

let cache: StandardItem[] | null = null;

export function standardItems(): StandardItem[] {
  if (cache) return cache;
  const out: StandardItem[] = [];
  for (const p of catalog as unknown as CatalogProduct[]) {
    if (!p.prices || !p.quote) continue;
    const scopes = p.options?.find((o) => o.key === "scope")?.values ?? [];
    for (const scope of scopes) {
      const price = p.prices[scope];
      if (!price) continue;
      // 인쇄·제작이 붙는 범위는 가격표의 기본 수량(예: 리플렛 100부)으로 계산한다
      const qty = price.addon ? p.quote.print?.base ?? 1 : 1;
      try {
        const result = store.normalize({
          id: "00000000-0000-4000-8000-000000000000",
          token: "0".repeat(64),
          consent: true,
          mode: "services",
          customer: { name: "표준", organization: "표준", email: "standard@example.com", phone: "02-0000-0000" },
          event: { title: "표준 품목" },
          items: [{ serviceId: p.id, options: { scope }, qty, design: 1 }],
        });
        const item = result.items[0];
        if (!item?.estimate) continue;
        // 수량 칸에는 실제 수량을 넣는다: 인쇄·제작은 인쇄 수량(100부), 장수로 세는 것은 장수(10장).
        // 단가가 원 단위로 나누어떨어지지 않으면 1식으로 둔다.
        const supply: number = item.estimate.supply;
        const parts: string[] = (item.summary ?? "").split(" · ");
        let count = 1;
        let unit = "식";
        let drop = "";
        if (price.addon && p.quote.print?.base && p.quote.print.unit) {
          count = p.quote.print.base;
          unit = p.quote.print.unit;
        } else if (p.quote.pages?.opt) {
          const option = p.options?.find((o) => o.key === p.quote?.pages?.opt);
          const m = /^(\d+)\s*(\D+)$/.exec(String(item.options?.[option?.key ?? ""] ?? ""));
          if (m && option?.label) {
            count = Number(m[1]);
            unit = m[2].trim();
            drop = `${option.label}: `;
          }
        }
        if (count < 1 || supply % count !== 0) {
          count = 1;
          unit = "식";
          drop = "";
        }
        const counted = count > 1 || unit !== "식";
        out.push({
          key: `${p.id}:${scope}`,
          name: scopes.length > 1 ? `${p.name} · ${scope}` : p.name,
          // 범위는 이름에, 수량은 수량 칸에 있으니 내용에서는 뺀다
          detail: [
            parts.filter((part) => !/^(의뢰|작업) 범위: /.test(part) && !(drop && part.startsWith(drop))).join(" · "),
            !counted && item.counts && item.counts !== "기본 구성" && !(item.summary ?? "").includes(item.counts) ? item.counts : "",
          ]
            .filter(Boolean)
            .join(" · "),
          qty: count,
          unit,
          unitPrice: supply / count,
          ship: item.estimate.ship,
          group: p.name,
        });
      } catch {
        /* 기본값으로 금액이 안 나오는 범위는 목록에서 뺀다 */
      }
    }
  }
  cache = out;
  return out;
}
