import type { AiWeight, Chargeable, OrderVolume, Session } from "@/lib/backend/types";

/** Подпись веса по описанию: откуда он взят. */
export function weightLabel(weight: AiWeight): string {
  switch (weight.origin) {
    case "manual":
      return "Вес товара указан вручную";
    case "site":
      return "Вес товара с сайта магазина или из описания";
    case "similar":
      return "Вес по похожим товарам (неточно)";
    default:
      return `Оценка веса ИИ${weight.confidence === "low" ? " (неточно)" : ""}`;
  }
}

/** Вес меняет вторую цену: указывают те, кто отвечает за деньги (как на бэкенде). */
export function canSetWeight(user: Session | null | undefined): boolean {
  return Boolean(user) && ["ADMIN", "ACCOUNTANT", "FINANCIER"].includes(user!.role);
}

/** Откуда вес товара — короткая подпись. */
export function weightSource(weight: AiWeight): string {
  switch (weight.origin) {
    case "manual":
      return "указан вручную";
    case "site":
      return "с сайта магазина или из описания";
    case "similar":
      return "по похожим товарам";
    default:
      return `оценка ИИ${weight.confidence === "low" ? ", неточно" : ""}`;
  }
}

/** Откуда габариты для объёмного веса. */
export const VOLUME_ORIGIN: Record<OrderVolume["origin"], string> = {
  manual: "габариты указаны вручную",
  shipox: "замер Shipox",
  site: "габариты с сайта",
};

/** Что взято в оплачиваемый вес и почему. */
export function chargeableHint(c: Chargeable): string {
  if (c.volumeRejected)
    return "Взят вес товара: габариты не сходятся с весом (объёмный больше в 20+ раз)";
  if (c.missing === "volume") return "Взят вес товара: габаритов нет";
  if (c.missing === "actual") return "Взят объёмный: веса товара нет";
  return c.by === "volume"
    ? `Взят объёмный: больше веса товара (${c.actualKg} кг)`
    : `Взят вес товара: объёмный (${c.volumeKg} кг) не больше`;
}
