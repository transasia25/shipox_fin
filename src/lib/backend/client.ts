import type {
  AssignedOrder,
  ClientTariffs,
  NewClientTariffInput,
  NewClientTariffResult,
  CalculatorCity,
  TariffRevision,
  TariffRevisionResult,
  TariffVersionDetail,
  TariffZoneMatrix,
  Carrier,
  CarrierInput,
  FinanceProfit,
  CityRef,
  Courier,
  CourierAdjustment,
  CourierPayout,
  CourierPayoutChange,
  CourierShift,
  CourierPayoutRunResult,
  CourierPayoutStatus,
  CourierPayoutSummary,
  CourierTariff,
  CourierTariffInput,
  CourierImportResult,
  TariffCity,
  CourierInput,
  CustomerRef,
  Receipt,
  ReceiptJournalRow,
  ReceiveResult,
  WarehouseRef,
  ExportDataset,
  ExportKind,
  ExportRun,
  Health,
  OrdersStats,
  Page,
  ShipoxOrderDetail,
  SortingFloor,
  PricingBasis,
  PricingClientOrder,
  PricingProblem,
  PricingRunResult,
  PricingSummary,
  ShipoxOrderRow,
  SyncState,
  NotificationFailure,
  NotificationMessage,
  NotificationStats,
  TelegramAccountState,
  TelegramLoginStep,
  NotificationStatus,
  UnmatchedClient,
  User,
  UserRole,
  DetachedLeg,
  NextRun,
  PendingLeg,
  PendingLegGroup,
  PendingWarehouse,
  ReadyRun,
  ScanJournalRow,
  ScanSummary,
  TransitDirection,
  TransitRunDay,
  TransitRunOrder,
  TransitRunStats,
  TransitLoadResult,
  TransitLoadScan,
  TransitProblem,
  TransitRebuildResult,
  Session,
  TransitRoute,
  TransitScanJournalRow,
  TransitSummary,
  TransitTrip,
  TransitTripDetail,
} from "./types";

/**
 * Доступ к бэкенду.
 *
 * Единственное место во фронтенде, которое знает адреса API. Экраны работают
 * с типизированными функциями и не собирают URL руками.
 */

/**
 * Адрес API. По умолчанию — свой же origin: `/api` проксируется на бэкенд
 * в [next.config.ts](../../next.config.ts).
 *
 * Прямой адрес бэкенда указывать не нужно и вредно: кука сессии тогда
 * становится сторонней, и Safari её не сохраняет — после входа приложение не
 * открывается.
 */
const BASE_URL = (process.env.NEXT_PUBLIC_API_URL ?? "/api").replace(/\/+$/, "");

/** Ошибка запроса с внятным текстом: её показывают прямо на экране. */
export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

/** Параметры строки запроса. Пустые значения в URL не попадают. */
export type Params = Record<string, string | number | boolean | undefined | null>;

function buildUrl(path: string, params?: Params): string {
  // База бывает относительной: на сервере фронт и API отдаёт один адрес, и
  // тогда NEXT_PUBLIC_API_URL равен «/api». `new URL` такую базу не принимает,
  // поэтому строку собираем сами, а не через разбор адреса.
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params ?? {})) {
    if (value === undefined || value === null || value === "") continue;
    search.set(key, String(value));
  }
  const query = search.toString();
  return `${BASE_URL}${path}${query ? `?${query}` : ""}`;
}

async function request<T>(path: string, init?: RequestInit & { params?: Params }): Promise<T> {
  const { params, ...rest } = init ?? {};
  let response: Response;

  try {
    response = await fetch(buildUrl(path, params), {
      ...rest,
      // Сессия живёт в куке бэкенда — без этого каждый запрос был бы гостевым.
      credentials: "include",
      // Для файла заголовок с границей частей проставляет сам браузер.
      headers:
        rest.body instanceof FormData
          ? rest.headers
          : { "Content-Type": "application/json", ...rest.headers },
      cache: "no-store",
    });
  } catch (e) {
    if ((e as Error).name === "AbortError") throw e;
    // Сеть не ответила вовсе — чаще всего бэкенд просто не запущен.
    throw new ApiError(
      `Бэкенд недоступен по адресу ${BASE_URL}. Запустите его: cd backend && npm run start:dev`,
      0,
    );
  }

  if (!response.ok) {
    if (response.status === 401 && typeof window !== "undefined") {
      // Сессия кончилась. Событием, а не прямым вызовом: клиент не должен
      // зависеть от состояния сессии, иначе импорты пойдут по кругу.
      window.dispatchEvent(new CustomEvent("sf:unauthorized"));
    }
    const body = await response.text();
    let message = `${response.status} ${response.statusText}`;
    try {
      const parsed = JSON.parse(body) as { message?: string | string[] };
      if (parsed.message) {
        message = Array.isArray(parsed.message) ? parsed.message.join("; ") : parsed.message;
      }
    } catch {
      if (body) message = body.slice(0, 300);
    }
    throw new ApiError(message, response.status);
  }

  return (await response.json()) as T;
}

// ─────────────────────────────── Заказы ───────────────────────────────

export interface OrdersQuery extends Params {
  from?: string;
  to?: string;
  status?: string;
  customerId?: string;
  city?: string;
  search?: string;
  /** Только заказы без посчитанной стоимости. */
  unpriced?: boolean;
  /** Только заказы без действующей приёмки на складе. */
  unreceived?: boolean;
  /** Только заказы со спорным весом: описание есть, веса по нему нет. */
  disputedWeight?: boolean;
  page?: number;
  size?: number;
}

export function listOrders(query: OrdersQuery = {}): Promise<Page<ShipoxOrderRow>> {
  return request("/orders", { params: query });
}

export function getOrder(id: string): Promise<ShipoxOrderDetail> {
  return request(`/orders/${encodeURIComponent(id)}`);
}

/**
 * Вес товара вручную: ложится на описание — на все заказы с ним, прошлые и
 * будущие. Возвращает обновлённую карточку.
 */
export function setOrderWeight(
  id: string,
  weightKg: number,
  dimsCm?: number[],
): Promise<ShipoxOrderDetail> {
  return request(`/orders/${encodeURIComponent(id)}/weight`, {
    method: "PUT",
    body: JSON.stringify({ weightKg, dimsCm }),
  });
}

/** Убрать ручной вес: снова действует найденный или вес Shipox. */
export function resetOrderWeight(id: string): Promise<ShipoxOrderDetail> {
  return request(`/orders/${encodeURIComponent(id)}/weight`, { method: "DELETE" });
}

export function getOrdersStats(query: OrdersQuery = {}): Promise<OrdersStats> {
  return request("/orders/stats", { params: query });
}

export function listCustomers(query: OrdersQuery = {}): Promise<CustomerRef[]> {
  return request("/orders/customers", { params: query });
}

export function listCities(query: OrdersQuery = {}): Promise<CityRef[]> {
  return request("/orders/cities", { params: query });
}

// ────────────────────────────── Выгрузки ──────────────────────────────

/** Какие разделы платформы можно выгрузить этой роли. */
export function listExportDatasets(): Promise<ExportDataset[]> {
  return request("/exports/data/catalog");
}

export function listExports(
  params: { kind?: ExportKind; limit?: number } = {},
): Promise<ExportRun[]> {
  return request("/exports", { params });
}

export function runExport(body: {
  kind: ExportKind;
  from?: string;
  to?: string;
}): Promise<ExportRun> {
  return request("/exports/run", { method: "POST", body: JSON.stringify(body) });
}

/** Прямая ссылка на файл: скачивание идёт браузером, а не через fetch. */
export function exportDownloadUrl(id: string): string {
  return buildUrl(`/exports/${encodeURIComponent(id)}/download`);
}

// ─────────────────────────── Синхронизация ───────────────────────────

export function getSyncState(): Promise<SyncState> {
  return request("/sync/state");
}

export function getHealth(): Promise<Health> {
  return request("/health");
}

export function refreshStale(body: { olderThanDays?: number; limit?: number } = {}) {
  return request<{ status: string; updated: number; fetched: number; failed: number }>(
    "/sync/refresh-stale",
    { method: "POST", body: JSON.stringify(body) },
  );
}

// ─────────────────────── Стоимость доставки ───────────────────────

export interface PricingPeriod extends Params {
  from?: string;
  to?: string;
}

/** Период плюс отбор заказов: все по дате создания или только доставленные. */
export interface PricingWindow extends PricingPeriod {
  basis?: PricingBasis;
  /** Не считать отменённые заказы. Нет у старого бэкенда — он параметр игнорирует. */
  excludeCancelled?: boolean;
}

/** Производственная прибыль за период: выручка, расходы, прибыль. */
export function getProfit(period: PricingPeriod = {}): Promise<FinanceProfit> {
  return request("/finance/profit", { params: period });
}

/** Ставка за рейс по направлению — по ней считается расход на межгород. */
export function setRouteCost(
  id: string,
  body: { tripCostForward?: number; tripCostReverse?: number },
): Promise<TransitRoute> {
  return request(`/transit/routes/${encodeURIComponent(id)}/cost`, {
    method: "PATCH",
    body: JSON.stringify(body),
  });
}

/** Сколько каждый клиент должен заплатить за период. */
export function getPricingSummary(
  window: PricingWindow = {},
  signal?: AbortSignal,
): Promise<PricingSummary> {
  return request("/pricing/summary", { params: window, signal });
}

/** Заказы одного клиента за период со стоимостью по каждому. */
export function listClientOrders(
  query: PricingWindow & { customerId: string; limit?: number },
): Promise<PricingClientOrder[]> {
  return request("/pricing/client-orders", { params: query });
}

// ─────────────── Уведомления получателям ───────────────

/** Очередь уведомлений: кому, что и чем закончилось. */
export function listNotifications(
  query: PricingPeriod & {
    status?: NotificationStatus;
    failure?: NotificationFailure;
    /** Только те, до кого не дошло, — с любой причиной. */
    undelivered?: boolean;
    phone?: string;
    orderNumber?: string;
    limit?: number;
  } = {},
): Promise<NotificationMessage[]> {
  return request("/notifications", { params: query });
}

/** Сводка по очереди: сколько ушло, ждёт и не вышло. */
export function getNotificationStats(period: PricingPeriod = {}): Promise<NotificationStats> {
  return request("/notifications/stats", { params: period });
}

/** Больше не писать на этот номер; его сообщения из очереди снимаются. */
export function optOutNotifications(body: {
  phone: string;
  reason?: string;
}): Promise<{ phone: string; removed: number }> {
  return request("/notifications/opt-out", { method: "POST", body: JSON.stringify(body) });
}

// ─────────── Аккаунт Telegram для уведомлений ───────────

/** Подключён ли аккаунт, идёт ли отправка и чем закончилась последняя попытка. */
export function getTelegramAccount(): Promise<TelegramAccountState> {
  return request("/notifications/telegram");
}

/** Шаг 1: запросить код на номер аккаунта. */
export function connectTelegram(body: {
  apiId: number;
  apiHash: string;
  phone: string;
}): Promise<{ step: "code" }> {
  return request("/notifications/telegram/connect", {
    method: "POST",
    body: JSON.stringify(body),
  });
}

/** Шаг 2: код из Telegram. Ответ «password» — включена двухэтапная аутентификация. */
export function submitTelegramCode(code: string): Promise<TelegramLoginStep> {
  return request("/notifications/telegram/code", {
    method: "POST",
    body: JSON.stringify({ code }),
  });
}

/** Шаг 3: пароль двухэтапной аутентификации. */
export function submitTelegramPassword(password: string): Promise<TelegramAccountState> {
  return request("/notifications/telegram/password", {
    method: "POST",
    body: JSON.stringify({ password }),
  });
}

/** Включить или остановить отправку. Очередь копится в любом случае. */
export function setTelegramSending(enabled: boolean): Promise<TelegramAccountState> {
  return request("/notifications/telegram/sending", {
    method: "POST",
    body: JSON.stringify({ enabled }),
  });
}

/**
 * Перенести в память знакомых аккаунта.
 *
 * Контакты и переписки Telegram отдаёт без квоты поиска: кому уже писали, тому
 * сообщение уходит сразу.
 */
export function syncTelegramPeers(): Promise<{ known: number; saved: number }> {
  return request("/notifications/telegram/sync-peers", { method: "POST" });
}

/** Отключить аккаунт: строка входа удаляется, отправка останавливается. */
export function disconnectTelegram(): Promise<void> {
  return request("/notifications/telegram", { method: "DELETE" });
}

export function listUnmatchedClients(): Promise<UnmatchedClient[]> {
  return request("/pricing/unmatched");
}

export function listPricingProblems(
  period: PricingPeriod & { limit?: number } = {},
): Promise<PricingProblem[]> {
  return request("/pricing/problems", { params: period });
}

export function runPricing(
  body: { from?: string; to?: string; force?: boolean } = {},
): Promise<PricingRunResult> {
  return request("/pricing/run", { method: "POST", body: JSON.stringify(body) });
}

// ─────────── Тарифы клиентов (калькулятор в Supabase) ───────────

/** По какому плану калькулятора считается каждый клиент Shipox. */
export function listClientTariffs(
  query: { date?: string; refresh?: boolean } = {},
): Promise<ClientTariffs> {
  return request("/client-tariffs", { params: { date: query.date, refresh: query.refresh || undefined } });
}

/** Содержимое версии плана: цены по зонам, по маршрутам и надбавки. */
export function getTariffVersion(versionId: number): Promise<TariffVersionDetail> {
  return request(`/client-tariffs/versions/${versionId}`);
}

/** Матрица зон «хаб → хаб». */
export function getTariffZones(): Promise<TariffZoneMatrix> {
  return request("/client-tariffs/zones");
}

/**
 * Новые цены по зонам с даты. Сервер заводит в калькуляторе новую версию
 * плана; заказы, созданные раньше этой даты, остаются по прежним ценам.
 */
export function reviseTariffPrices(
  versionId: number,
  body: {
    validFrom: string;
    note?: string;
    changes: Array<{ ruleId: number; basePrice?: number; extraPerKg?: number; pricePerUnit?: number }>;
  },
): Promise<TariffRevisionResult> {
  return request(`/client-tariffs/versions/${versionId}/revisions`, {
    method: "POST",
    body: JSON.stringify(body),
  });
}

/**
 * Убрать услугу из плана с даты. У версии, которая ещё не вступила в силу, —
 * на месте; иначе — новая версия плана, прошлые заказы не меняются.
 */
export function removeTariffService(
  versionId: number,
  body: { serviceTypeId: number; validFrom: string; note: string },
): Promise<TariffRevisionResult> {
  return request(`/client-tariffs/versions/${versionId}/remove-service`, {
    method: "POST",
    body: JSON.stringify(body),
  });
}

/** Города калькулятора — для цен по маршрутам. */
export function listCalculatorCities(): Promise<CalculatorCity[]> {
  return request("/client-tariffs/cities");
}

/** Кто, когда и что менял в ценах плана. */
export function listTariffRevisions(planId: number): Promise<TariffRevision[]> {
  return request(`/client-tariffs/plans/${planId}/revisions`);
}

/**
 * Новый тариф клиента с даты: свой план в калькуляторе (копия плана или одна
 * ставка за кг). Клиент калькулятора заводится, если его нет.
 */
export function createClientTariff(body: NewClientTariffInput): Promise<NewClientTariffResult> {
  return request("/client-tariffs/plans", { method: "POST", body: JSON.stringify(body) });
}

/** С какого дня можно ввести новые цены (завтра по времени сервера). */
export function getTariffRevisionRules(): Promise<{ earliestValidFrom: string }> {
  return request("/client-tariffs/revision-rules");
}

// ──────────────────────── Приёмка на складе ────────────────────────

export function listCouriers(
  query: { warehouse?: string; search?: string; active?: boolean } = {},
): Promise<Courier[]> {
  return request("/couriers", { params: query });
}

export function createCourier(body: CourierInput): Promise<Courier> {
  return request("/couriers", { method: "POST", body: JSON.stringify(body) });
}

export function updateCourier(id: string, body: Partial<CourierInput>): Promise<Courier> {
  return request(`/couriers/${encodeURIComponent(id)}`, {
    method: "PATCH",
    body: JSON.stringify(body),
  });
}

/** Загрузка выгрузки водителей Shipox («Driver List for all statuses»). */
export function importCouriers(file: File): Promise<CourierImportResult> {
  const body = new FormData();
  body.append("file", file);
  return request("/couriers/import", { method: "POST", body });
}

// ─────────────────────────── Вход и сотрудники ───────────────────────────

/** Нужна ли первичная настройка: в базе ещё нет ни одного сотрудника. */
export function getAuthState(): Promise<{ needsSetup: boolean }> {
  return request("/auth/state");
}

export function login(body: { login: string; password: string }): Promise<Session> {
  return request("/auth/login", { method: "POST", body: JSON.stringify(body) });
}

/** Первичная настройка: заводит администратора и сразу входит под ним. */
export function setupAdmin(body: {
  login: string;
  name: string;
  password: string;
}): Promise<Session> {
  return request("/auth/setup", { method: "POST", body: JSON.stringify(body) });
}

export function getSession(): Promise<Session> {
  return request("/auth/me");
}

export function logout(): Promise<{ ok: boolean }> {
  return request("/auth/logout", { method: "POST", body: JSON.stringify({}) });
}

export function changeOwnPassword(body: {
  currentPassword: string;
  password: string;
}): Promise<{ ok: boolean }> {
  return request("/auth/password", { method: "POST", body: JSON.stringify(body) });
}

export function listUsers(): Promise<User[]> {
  return request("/users");
}

export function createUser(body: {
  login: string;
  name: string;
  password: string;
  role: UserRole;
  warehouse?: string | null;
  /** Регион сотрудника ПВЗ. */
  hub?: string | null;
}): Promise<User> {
  return request("/users", { method: "POST", body: JSON.stringify(body) });
}

export function updateUser(
  id: string,
  body: {
    name?: string;
    role?: UserRole;
    warehouse?: string | null;
    hub?: string | null;
    active?: boolean;
  },
): Promise<User> {
  return request(`/users/${encodeURIComponent(id)}`, {
    method: "PATCH",
    body: JSON.stringify(body),
  });
}

export function setUserPassword(id: string, password: string): Promise<{ ok: boolean }> {
  return request(`/users/${encodeURIComponent(id)}/password`, {
    method: "POST",
    body: JSON.stringify({ password }),
  });
}

/** Журнал сканов: кто и что пробил на складах. Админ видит всех. */
export function listScans(query: {
  warehouse?: string;
  by?: string;
  search?: string;
  from?: string;
  to?: string;
  includeCancelled?: boolean;
  limit?: number;
}): Promise<ScanJournalRow[]> {
  return request("/warehouse/scans", { params: query });
}

export function getScanSummary(query: {
  warehouse?: string;
  from?: string;
  to?: string;
}): Promise<ScanSummary> {
  return request("/warehouse/scans/summary", { params: query });
}

/** Сортировочный склад: что приняли за день или что лежит сейчас. */
export function getSortingFloor(
  query: {
    date?: string;
    mode?: "day" | "now";
    state?: "here" | "left";
    gap?: "pickup" | "delivery";
    warehouse?: string;
    customerId?: string;
    limit?: number;
  } = {},
): Promise<SortingFloor> {
  return request("/warehouse/sorting", { params: query });
}

export function listWarehouses(): Promise<WarehouseRef[]> {
  return request("/warehouse/warehouses");
}

export function receiveOrder(body: {
  code: string;
  courierId: string;
  /** Кладовщику подставляется его склад; офис указывает нужный. */
  warehouse?: string;
  replace?: boolean;
}): Promise<ReceiveResult> {
  return request("/warehouse/receipts", { method: "POST", body: JSON.stringify(body) });
}

/** Кто отменяет — известно из сессии, тело пустое. */
export function cancelReceipt(id: string): Promise<Receipt> {
  return request(`/warehouse/receipts/${encodeURIComponent(id)}/cancel`, {
    method: "POST",
    body: JSON.stringify({}),
  });
}

export function listReceipts(
  query: {
    warehouse?: string;
    courierId?: string;
    from?: string;
    to?: string;
    includeCancelled?: boolean;
    limit?: number;
  } = {},
): Promise<ReceiptJournalRow[]> {
  return request("/warehouse/receipts", { params: query });
}

// ──────────────────────── Тариф и начисления курьерам ────────────────────────

export function listCourierTariffs(): Promise<CourierTariff[]> {
  return request("/courier-tariffs");
}

export function createCourierTariff(
  body: CourierTariffInput,
): Promise<{ tariff: CourierTariff; recalculation: CourierPayoutRunResult }> {
  return request("/courier-tariffs", { method: "POST", body: JSON.stringify(body) });
}

export function deleteCourierTariff(id: string): Promise<{ deleted: boolean }> {
  return request(`/courier-tariffs/${encodeURIComponent(id)}`, { method: "DELETE" });
}

export function listTariffCities(search?: string): Promise<TariffCity[]> {
  return request("/courier-tariffs/cities", { params: { search } });
}

export function getCourierPayoutSummary(
  query: { from?: string; to?: string; hub?: string; city?: string } = {},
): Promise<CourierPayoutSummary> {
  return request("/courier-payouts/summary", { params: query });
}

export function listCourierPayouts(
  query: {
    from?: string;
    to?: string;
    /** Регион и город начисления — те же, что выбраны в фильтре сводки. */
    hub?: string;
    city?: string;
    courierId?: string;
    shipoxDriverId?: string;
    status?: CourierPayoutStatus;
    limit?: number;
  } = {},
): Promise<CourierPayout[]> {
  return request("/courier-payouts", { params: query });
}

/**
 * Назначенные курьеру заказы за период: сколько дали и что из этого оплачено.
 */
export function listAssignedOrders(
  query: { from?: string; to?: string; courierId?: string; shipoxDriverId?: string } = {},
): Promise<AssignedOrder[]> {
  return request("/courier-payouts/assigned", { params: query });
}

/**
 * Адрес файла, который скачивают ссылкой, а не запросом.
 *
 * Собирается от того же базового адреса, что и остальные вызовы: API живёт на своём
 * origin, поэтому кука сессии уходит с обычной ссылкой.
 */
export function apiFileUrl(path: string, params?: Params): string {
  return buildUrl(path, params);
}

/** Смены курьера за период: день и сколько за него начислено. */
export function listCourierShifts(
  query: { from?: string; to?: string; courierId?: string } = {},
): Promise<CourierShift[]> {
  return request("/courier-payouts/shifts", { params: query });
}

/** Поправить сумму начисления руками. Причина обязательна. */
export function editCourierPayout(
  id: string,
  body: { amount: number; reason: string },
): Promise<CourierPayout> {
  return request(`/courier-payouts/${encodeURIComponent(id)}`, {
    method: "PATCH",
    body: JSON.stringify(body),
  });
}

/** Вернуть сумму, посчитанную тарифом. */
export function resetCourierPayout(id: string): Promise<CourierPayout> {
  return request(`/courier-payouts/${encodeURIComponent(id)}/manual`, { method: "DELETE" });
}

/** Надбавки и удержания за период. */
export function listCourierAdjustments(
  query: { from?: string; to?: string; courierId?: string; shipoxDriverId?: string } = {},
): Promise<CourierAdjustment[]> {
  return request("/courier-payouts/adjustments", { params: query });
}

/** Плюс — надбавка, минус — удержание. К заказам не привязано. */
export function addCourierAdjustment(body: {
  courierId?: string;
  shipoxDriverId?: string;
  courierName?: string;
  amount: number;
  reason: string;
  appliedAt?: string;
}): Promise<CourierAdjustment> {
  return request("/courier-payouts/adjustments", {
    method: "POST",
    body: JSON.stringify(body),
  });
}

export function removeCourierAdjustment(id: string): Promise<{ removed: boolean }> {
  return request(`/courier-payouts/adjustments/${encodeURIComponent(id)}`, { method: "DELETE" });
}

/** Журнал правок по деньгам курьеров. */
export function listCourierPayoutChanges(
  query: { from?: string; to?: string; courierId?: string; limit?: number } = {},
): Promise<CourierPayoutChange[]> {
  return request("/courier-payouts/changes", { params: query });
}

export function runCourierPayouts(
  body: { from?: string; to?: string; force?: boolean } = {},
): Promise<CourierPayoutRunResult> {
  return request("/courier-payouts/run", { method: "POST", body: JSON.stringify(body) });
}

// ──────────────────────── Межгород: перевозчики ────────────────────────

export function listCarriers(
  query: { search?: string; routeId?: string; active?: boolean } = {},
): Promise<Carrier[]> {
  return request("/carriers", { params: query });
}

export function createCarrier(body: CarrierInput): Promise<Carrier> {
  return request("/carriers", { method: "POST", body: JSON.stringify(body) });
}

export function updateCarrier(id: string, body: Partial<CarrierInput>): Promise<Carrier> {
  return request(`/carriers/${encodeURIComponent(id)}`, {
    method: "PATCH",
    body: JSON.stringify(body),
  });
}

/** Состав одного рейса: какие заказы в нём ехали. */
export function listTransitRunOrders(query: {
  from?: string;
  to?: string;
  route: string;
  direction: string;
  day: string;
}): Promise<TransitRunOrder[]> {
  return request("/transit/runs/orders", { params: query });
}

/** Каждый рейс по дням: когда уехал и сколько за него заплачено. */
export function listTransitRunDays(
  period: { from?: string; to?: string } = {},
): Promise<TransitRunDay[]> {
  return request("/transit/runs", { params: period });
}

export function listTransitRoutes(): Promise<TransitRoute[]> {
  return request("/transit/routes");
}

export function saveTransitRoute(body: {
  code: string;
  name: string;
  stops: string[];
  active?: boolean;
}): Promise<{ route: TransitRoute; rebuild: TransitRebuildResult }> {
  return request("/transit/routes", { method: "POST", body: JSON.stringify(body) });
}

export function getTransitSummary(
  period: { from?: string; to?: string } = {},
): Promise<TransitSummary> {
  return request("/transit/summary", { params: period });
}

export function listPendingLegGroups(
  period: { from?: string; to?: string } = {},
): Promise<PendingLegGroup[]> {
  return request("/transit/pending/legs", { params: period });
}

export function listPendingLegs(query: {
  routeId: string;
  direction: TransitDirection;
  /** Склад погрузки: только заказы, которые едут отсюда, и отметки сканера по ним. */
  warehouse?: string;
  scanned?: boolean;
  from?: string;
  to?: string;
  /** Непробитый хвост: только заказы, созданные в этом окне. */
  tailFrom?: string;
  tailTo?: string;
  limit?: number;
}): Promise<PendingLeg[]> {
  return request("/transit/pending", { params: query });
}

/** Где ждёт груз одного рейса: по складам погрузки, в порядке движения. */
export function listPendingWarehouses(query: {
  routeId: string;
  direction: TransitDirection;
}): Promise<PendingWarehouse[]> {
  return request("/transit/pending/warehouses", { params: query });
}

/** Скан коробки, уезжающей с этого склада межгородней машиной. */
export function scanTransitLoad(body: {
  code: string;
  warehouse?: string;
}): Promise<TransitLoadResult> {
  return request("/warehouse/transit-scans", { method: "POST", body: JSON.stringify(body) });
}

export function cancelTransitScan(id: string): Promise<TransitLoadScan> {
  return request(`/warehouse/transit-scans/${encodeURIComponent(id)}/cancel`, {
    method: "POST",
    body: JSON.stringify({}),
  });
}

export function listTransitScans(query: {
  warehouse?: string;
  from?: string;
  to?: string;
  limit?: number;
}): Promise<TransitScanJournalRow[]> {
  return request("/warehouse/transit-scans", { params: query });
}

/** Дневной лист склада: какие машины уходят отсюда и что для них готово. */
export function listReadyRuns(query: {
  warehouse: string;
  from?: string;
  to?: string;
  /** Непробитый хвост: только заказы, созданные в этом окне. */
  tailFrom?: string;
  tailTo?: string;
}): Promise<ReadyRun[]> {
  return request("/transit/ready", { params: query });
}

/** Сколько заказов везёт каждый рейс за период — по дате ухода в транзит. */
export function listTransitRunStats(
  period: { from?: string; to?: string } = {},
): Promise<TransitRunStats> {
  return request("/transit/runs/stats", { params: period });
}

export function listTransitProblems(): Promise<TransitProblem[]> {
  return request("/transit/problems");
}

export function listDetachedLegs(): Promise<DetachedLeg[]> {
  return request("/transit/detached");
}

export function rebuildTransitLegs(): Promise<TransitRebuildResult> {
  return request("/transit/legs/rebuild", { method: "POST", body: JSON.stringify({}) });
}

export function listTransitTrips(
  query: {
    carrierId?: string;
    routeId?: string;
    direction?: TransitDirection;
    from?: string;
    to?: string;
    limit?: number;
  } = {},
): Promise<TransitTrip[]> {
  return request("/transit/trips", { params: query });
}

export function getTransitTrip(id: string): Promise<TransitTripDetail> {
  return request(`/transit/trips/${encodeURIComponent(id)}`);
}

export function createTransitTrip(body: {
  carrierId: string;
  routeId: string;
  direction: TransitDirection;
  departedAt: string;
  driverName?: string;
  vehicleNumber?: string;
  note?: string;
  /** Можно не передавать: рейс заводится заранее и наполняется по пути. */
  legIds?: string[];
}): Promise<TransitTrip & { orders: number; nextRuns: NextRun[] }> {
  return request("/transit/trips", { method: "POST", body: JSON.stringify(body) });
}

/** Отменить рейс целиком: заказы вернутся в список ждущих распределения. */
export function cancelTransitTrip(id: string): Promise<{ cancelled: true; orders: number }> {
  return request(`/transit/trips/${encodeURIComponent(id)}`, { method: "DELETE" });
}

/** Догрузить заказы в уже идущий рейс — им пользуются ПВЗ по дороге. */
export function attachTripLegs(
  tripId: string,
  body: { legIds: string[] },
): Promise<{ orders: number; nextRuns: NextRun[] }> {
  return request(`/transit/trips/${encodeURIComponent(tripId)}/legs`, {
    method: "POST",
    body: JSON.stringify(body),
  });
}

export function detachTripLeg(tripId: string, legId: string): Promise<{ detached: boolean }> {
  return request(`/transit/trips/${encodeURIComponent(tripId)}/legs/${encodeURIComponent(legId)}`, {
    method: "DELETE",
  });
}
