import { useSyncExternalStore } from "react";

/** Фильтры списка заказов для кнопки «Заказы» на странице заказа. Живут в пределах вкладки. */
const KEY = "orders:list-query";

export function rememberOrdersQuery(query: string): void {
  sessionStorage.setItem(KEY, query);
}

const noop = () => () => {};

/** Адрес списка заказов с последними фильтрами. */
export function useOrdersListHref(): string {
  return useSyncExternalStore(
    noop,
    () => `/orders${sessionStorage.getItem(KEY) ?? ""}`,
    () => "/orders",
  );
}
