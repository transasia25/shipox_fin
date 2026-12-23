/**
 * Формы данных бэкенда.
 *
 * Повторяют то, что отдаёт API, — а он, в свою очередь, повторяет выгрузку
 * Shipox один в один. Ничего не выводится и не переименовывается по дороге:
 * если поле называется так в файле, оно так же называется и здесь.
 */

/** Строка списка заказов. */
export interface ShipoxOrderRow {
  id: string;
  shipoxId: string;
  orderNumber: string;
  /** Код статуса Shipox: accepted, in_sorting_facility, order_completed, … */
  status: string;
  /** Подпись статуса как в выгрузке Shipox. */
  statusLabel: string;
  courierType: string | null;
  ruleName: string | null;
  pieceCount: number;
  weight: number;
  volumetricWeight: number;
  chargeableWeight: number;
  createdDate: string;
  deliveredDate: string | null;
  customerName: string | null;
  customerId: string | null;
  senderCity: string | null;
  receiverName: string | null;
  receiverCity: string | null;
  warehouseName: string | null;
  /** «Имя водителя»: текущий водитель, у доставленного — кто доставил. */
  driverName: string | null;
  /** Курьер, который забрал заказ у клиента. В Shipox указан не у всех заказов. */
  pickUpDriverName: string | null;
  pickUpDriverId: string | null;
  demo: boolean;
  price: OrderPrice | null;
  /** Действующие приёмки на складах. Кто забрал — см. pickupReceipt. */
  receipts: ReceiptSummary[];
  pickUpWarehouse: string | null;
  /**
   * «Описание товара / Особые инструкции» из Shipox. Поля `description` и
   * `aiWeight` приходят только у клиентов, для которых включена оценка веса.
   */
  description?: string | null;
  /** Оценка веса по описанию. null — ещё не считалась. */
  aiWeight?: AiWeight | null;
  /**
   * Вес спорный: описание есть, а не нашлось ни веса (вручную, сайты,
   * похожие), ни габаритов. В расчёте остаётся вес Shipox.
   */
  weightDisputed?: boolean;
  /**
   * Товар заведомо лёгкий (до 3 кг цена одна) — почему: «в описании 50 мл»,
   * «вид: сыворотка для лица». Тогда вес не спорный, в расчёте вес Shipox.
   */
  weightLight?: string | null;
  /** Объёмный вес по габаритам: вручную, иначе Shipox, иначе с сайта. */
  volume?: OrderVolume | null;
  /** Оплачиваемый вес по товару — по нему считается цена «по весу ИИ». */
  chargeable?: Chargeable | null;
}

/** Больший из фактического веса товара и объёмного. */
export interface Chargeable {
  weightKg: number;
  by: "actual" | "volume";
  actualKg: number | null;
  volumeKg: number | null;
  /** Чего не нашлось: взято то, что есть. */
  missing: "actual" | "volume" | null;
  /** Габариты были, но объёмный больше веса в 20+ раз — ошибка, не взяты. */
  volumeRejected: boolean;
}

/** Объёмный вес: Д×Ш×В (м) × 200, до целого кг. */
export interface OrderVolume {
  weightKg: number;
  /** Габариты в см, по убыванию. null — у Shipox есть только объёмный вес. */
  dimsCm: [number, number, number] | null;
  origin: "manual" | "shipox" | "site";
  /** Карточка товара, если габариты с сайта. */
  url: string | null;
  /** Замер Shipox другого заказа с тем же описанием. */
  borrowed?: boolean;
}

export interface AiWeight {
  /** null — по описанию вес определить нельзя. */
  weightKg: number | null;
  confidence: "high" | "medium" | "low";
  /** Объяснение модели, откуда взят вес. null — у ранних оценок. */
  basis: string | null;
  /** Страницы из веб-поиска. Пусто — оценка без интернета или ничего не нашлось. */
  sources: string[];
  /** Откуда вес: сайт магазина, похожие товары, сотрудник вручную или ИИ. */
  origin: WeightOrigin;
  /** Когда вес найден или указан (ручной — последний раз). */
  at: string;
}

export type WeightOrigin = "site" | "similar" | "manual" | "ai";

/** Приёмка на складе в ответах по заказам. */
export interface ReceiptSummary {
  id: string;
  warehouse: string;
  receivedAt: string;
  courier: { id: string; name: string; shipoxDriverId: string | null };
}

/** Приёмка в карточке заказа — со всеми подробностями, включая отмену. */
export interface OrderReceipt extends ReceiptSummary {
  receivedBy: string;
  scannedCode: string;
  cancelledAt: string | null;
  cancelledBy: string | null;
}

/** Карточка заказа: всё, что лежит в базе, включая сырой ответ Shipox. */
/** Что поменялось у заказа: статус, курьер или склад. */
export interface OrderEvent {
  id: string;
  kind: "STATUS" | "COURIER" | "WAREHOUSE";
  fromValue: string | null;
  toValue: string;
  toLabel: string | null;
  /** Когда изменение произошло по данным Shipox. */
  changedAt: string;
  /** Когда его заметила выгрузка. */
  noticedAt: string;
  /** Откуда узнали: вебхук приходит мгновенно, выгрузка — досчитывает. */
  source: "WEBHOOK" | "SYNC" | "INITIAL" | "MANUAL";
  /** С каким водителем пришло событие: Shipox присылает его вместе со статусом. */
  courierId: string | null;
  courierName: string | null;
}

export interface ShipoxOrderDetail extends Omit<ShipoxOrderRow, "receipts"> {
  /** Все приёмки, включая отменённые, от ранней к поздней. */
  receipts: OrderReceipt[];
  /** История изменений заказа, от ранних к поздним. */
  events: OrderEvent[];
  /** Начисления курьерам за забор и доставку. */
  courierPayouts: CourierPayout[];
  /** Плечи межгородней перевозки по порядку. */
  transitLegs: OrderTransitLeg[];
  publicId: string | null;
  referenceId: string | null;
  length: number | null;
  width: number | null;
  height: number | null;
  lastStatusDate: string | null;
  shipped: string | null;
  parcelValue: number | null;
  amount: number | null;
  driverId: string | null;
  pickUpDriverId: string | null;
  senderAddress: string | null;
  receiverAddress: string | null;
  receiverPhone: string | null;
  pickUpWarehouse: string | null;
  destinationWarehouse: string | null;
  raw: Record<string, unknown> | null;
  sourceHash: string;
  syncedAt: string;
}

export type PricingStatus = "PRICED" | "NO_TARIFF" | "SKIPPED" | "FAILED";
export type PricingSource = "MATCHED" | "DEFAULT_PLAN" | "MANUAL" | "LOCAL_RULE";

/** Расчёт стоимости доставки для клиента. */
export interface OrderPrice {
  /** В счёт: по весу товара (aiAmount), без него — по весу Shipox. */
  amount: string | null;
  /** Цена по весу Shipox — для сравнения. */
  shipoxAmount?: string | null;
  /** Цена по весу товара; есть — она и в amount. */
  aiAmount?: string | null;
  /** Оплачиваемый вес, с которым посчитана aiAmount. */
  aiWeightUsed?: number | null;
  currency: string;
  status: PricingStatus;
  source: PricingSource;
  error: string | null;
}

/**
 * Какие заказы берёт отчёт по клиентам и по какой дате они попадают в период.
 *
 * `CREATED` — все заказы по дате создания, так же считает расчёт стоимости.
 * `DELIVERED` — только доставленные, по дате доставки: так в дашборде считается
 * выручка. `CREATED_DELIVERED` — созданные в периоде и уже доставленные.
 */
export type PricingBasis = "CREATED" | "DELIVERED" | "CREATED_DELIVERED";

export interface PricingClientRow {
  customerId: string;
  customerName: string;
  orders: number;
  priced: number;
  unpriced: number;
  total: number;
  /** Счёт (total) — по весу товара, без него — по Shipox; это — по весу Shipox. */
  totalShipox: number;
  /** total − totalShipox. */
  diffByItem: number;
  /** Считается по плану по умолчанию — сумма предварительная. */
  provisional: boolean;

  /** Начисления курьерам по заказам клиента, включая доли смен. */
  courierCost: number;
  /** Та часть расхода на курьеров, что пришла из фиксированных смен. */
  courierShiftCost: number;
  /** Доля рейсов межгорода по весу заказов клиента. */
  transitCost: number;
  /** Курьеры плюс межгород. */
  cost: number;
  /** Сколько заказов клиента уезжали в межгород. */
  ordersInTransit: number;
  /** Выручка минус себестоимость. */
  profit: number;
  /** Доля прибыли в выручке, %. */
  margin: number;
}

export interface PricingSummary {
  clients: PricingClientRow[];
  totals: {
    orders: number;
    priced: number;
    unpriced: number;
    amount: number;
    /** По весу Shipox — для сравнения; счёт — amount (по весу товара). */
    amountShipox: number;
    /** amount − amountShipox. */
    diffByItem: number;
    provisionalAmount: number;
    courierCost: number;
    courierShiftCost: number;
    transitCost: number;
    cost: number;
    profit: number;
    margin: number;
    /** Юнит-экономика: те же деньги в расчёте на один заказ периода. */
    perOrderRevenue: number;
    perOrderCost: number;
    perOrderProfit: number;
    /** Смены, которые не на что разнести: курьер вышел, а заказов не было. */
    shiftUnallocated: number;
    shiftUnallocatedDays: number;
  };
}

/**
 * Производственная прибыль за период.
 *
 * Выручка — по дате доставки, расход на курьеров — по дате начисления,
 * межгород — по числу рейсов и ставкам направлений. Топлива, аренды и зарплат
 * в системе нет, поэтому это производственная, а не чистая прибыль.
 */
export interface FinanceProfit {
  totals: {
    revenue: number;
    /** Часть выручки по тарифу по умолчанию — предварительная. */
    revenueProvisional: number;
    pricedOrders: number;
    courierCost: number;
    courierPickups: number;
    courierDeliveries: number;
    courierReturns: number;
    /** Фиксированная оплата за смену: у посменных курьеров это и есть их деньги. */
    shiftCost: number;
    /** Смены, которые не на что разнести по заказам. */
    shiftUnallocated: number;
    /** Надбавки и удержания курьерам, со знаком. */
    adjustments: number;
    transitCost: number;
    transitRuns: number;
    profit: number;
    /** Доля прибыли в выручке, в процентах. */
    margin: number;
  };
  series: Array<{
    bucket: string;
    revenue: number;
    courierCost: number;
    shiftCost: number;
    transitCost: number;
  }>;
  runs: Array<{
    routeId: string;
    routeCode: string;
    routeName: string;
    direction: TransitDirection;
    runs: number;
    rate: number;
    cost: number;
  }>;
  clients: Array<{
    customerId: string;
    customerName: string;
    revenue: number;
    courierCost: number;
    /** Доля рейсов межгорода по весу заказов клиента. */
    transitCost: number;
    profit: number;
    margin: number;
  }>;
  /**
   * По какой дате отчёт берёт заказы.
   *
   * Выручка идёт по созданным заказам без отменённых, а клиентам из этого
   * списка — по доставленным: с ними так договорились. Нет у старого бэкенда.
   */
  billing?: {
    deliveredClients: Array<{ customerId: string; customerName: string | null }>;
  };
}

// ─────────────── Уведомления получателям ───────────────

/** Чем отправлено сообщение: личный аккаунт Telegram или бот. */
export type NotificationChannel = "TELEGRAM_USER" | "TELEGRAM_BOT";

/** Что стало с сообщением. `SKIPPED` — решили не отправлять, причина в `failure`. */
export type NotificationStatus = "QUEUED" | "SENT" | "FAILED" | "SKIPPED";

/**
 * Почему сообщение не дошло.
 *
 * Половина причин — не сбой, а свойство Telegram: у получателя закрыт поиск по
 * номеру или его там нет вовсе. С такими клиентами связываются иначе.
 */
export type NotificationFailure =
  | "NO_PHONE"
  | "OPTED_OUT"
  | "NOT_IN_TELEGRAM"
  | "PRIVACY"
  | "BLOCKED"
  | "RATE_LIMIT"
  | "STALE"
  | "OTHER";

/** Одно сообщение получателю. */
export interface NotificationMessage {
  id: string;
  orderId: string | null;
  orderNumber: string;
  customerId: string | null;
  /** Код события заказа: out_for_delivery, completed, … */
  event: string;
  channel: NotificationChannel;
  phone: string;
  recipientName: string | null;
  text: string;
  status: NotificationStatus;
  attempts: number;
  /** Почему не дошло. `null` — дойти ещё не пыталось. */
  failure: NotificationFailure | null;
  error: string | null;
  queuedAt: string;
  sendAfter: string;
  sentAt: string | null;
}

/** Сводка по очереди уведомлений. */
export interface NotificationStats {
  /** Отправка включена. Выключена — сообщения только копятся. */
  sending: boolean;
  /** Очередь собирается по событиям заказов. */
  collecting: boolean;
  dailyLimit: number;
  sentToday: number;
  queued: number;
  sent: number;
  failed: number;
  skipped: number;
  /** Кому не дошло и почему: по этому списку звонят. */
  byFailure: Array<{ failure: NotificationFailure; text: string; count: number }>;
  /** Ждут следующей попытки: ограничение или обрыв, не отказ. */
  waitingRetry?: number;
  /** Память о найденных: сколько номеров разобрано и с каким итогом. */
  peers?: { resolved: number; notRegistered: number; privacy: number; retryWait: number };
  /** Счётчики текущего запуска: обнуляются при перезапуске сервиса. */
  runtime?: {
    sent: number;
    failed: number;
    /** Отправок без обращения к поиску — ради этого и держим память. */
    cached: number;
    resolved: number;
    absent: number;
    waited: number;
  };
}

/** Состояние аккаунта Telegram, с которого уходят сообщения. */
export interface TelegramAccountState {
  connected: boolean;
  phone: string | null;
  username: string | null;
  /** Идёт ли отправка. Выключена — очередь копится, но никому ничего не уходит. */
  sendingEnabled: boolean;
  /**
   * Паузы раздельные: Telegram ограничивает поиск людей по номеру и отправку
   * сообщений независимо. Кончилась квота поиска — тем, кого уже нашли,
   * сообщения идут по-прежнему.
   */
  sendPausedUntil: string | null;
  sendLastError: string | null;
  resolvePausedUntil: string | null;
  resolveLastError: string | null;
  /**
   * Адресная книга — второй путь поиска, со своей суточной квотой.
   *
   * Показывается отдельно от прямого поиска: когда кончается она, прямой поиск
   * работает, и очередь двигается. Общая строка однажды скрыла обратное.
   */
  importPausedUntil: string | null;
  importLastError: string | null;
  /** Когда в память последний раз переносили знакомых аккаунта. */
  peersSyncedAt: string | null;
  lastSendAt: string | null;
  lastResolveAt: string | null;
  connectedAt: string | null;
  connectedBy: string | null;
}

/** Чем закончился шаг входа: нужен код, нужен пароль или готово. */
export type TelegramLoginStep =
  | { step: "code" }
  | { step: "password" }
  | { step: "done"; state: TelegramAccountState };

export interface UnmatchedClient {
  shipoxCustomerId: string;
  shipoxCustomerName: string;
  orders: number;
}

/**
 * Заказ клиента со стоимостью — строка детализации счёта.
 *
 * `status` пуст у заказа, который ни разу не попал в расчёт; `amount` пуст и
 * тогда, когда калькулятор не нашёл тариф — причина лежит в `error`.
 */
export interface PricingClientOrder {
  orderId: string;
  orderNumber: string;
  createdDate: string;
  /** null — заказ ещё не доставлен. */
  deliveredDate: string | null;
  senderCity: string | null;
  receiverCity: string | null;
  statusLabel: string;
  weightKg: number;
  boxCount: number;
  amount: number | null;
  /** amount и weightKg — по весу товара; иначе по Shipox. */
  byItem: boolean;
  /** Для сравнения: цена и вес по Shipox. */
  shipoxAmount: number | null;
  shipoxWeightKg: number;
  /** amount − shipoxAmount. */
  diffByItem: number | null;
  status: PricingStatus | null;
  /** Посчитан по плану по умолчанию — сумма предварительная. */
  provisional: boolean;
  error: string | null;
  calculatedAt: string | null;

  /** Начисления курьерам по этому заказу: сдельные плюс доля смены. */
  courierCost: number;
  courierPiece: number;
  courierShift: number;
  /** Заказов у курьера в тот день — из чего получилась доля смены. */
  shiftOrders: number;
  /** Плеч «входит в смену»: больше нуля при нулевой доле — смена не начислена. */
  byShiftLegs: number;
  courierLegs: number;
  /** Доля рейсов межгорода по весу заказа. */
  transitCost: number;
  transitRuns: number;
  /** Отправок в транзит: больше нуля при нулевых рейсах — плечи не посчитаны. */
  inTransitDays: number;
  /** Вес всех заказов этих рейсов — знаменатель развесовки. */
  runWeightKg: number;
  /** Доля заказа в рейсе, %. null — не уезжал. */
  sharePct: number | null;
  /** Курьеры плюс межгород. */
  cost: number;
  /** null — цены нет, прибыль считать не от чего. */
  profit: number | null;
  margin: number | null;
}

export interface PricingProblem {
  status: PricingStatus;
  error: string | null;
  calculatedAt: string;
  order: {
    id: string;
    orderNumber: string;
    customerName: string | null;
    senderCity: string | null;
    receiverCity: string | null;
    courierType: string | null;
    chargeableWeight: number;
    createdDate: string;
  };
}

export interface PricingRunResult {
  considered: number;
  priced: number;
  noTariff: number;
  skipped: number;
  failed: number;
  byDefaultPlan: number;
  warnings: string[];
}

export interface Page<T> {
  items: T[];
  total: number;
  page: number;
  size: number;
  hasMore: boolean;
}

export interface OrdersStats {
  total: number;
  delivered: number;
  pieces: number;
  weightKg: number;
  chargeableWeightKg: number;
  byStatus: Array<{ status: string; label: string; count: number }>;
}

export interface CustomerRef {
  id: string;
  name: string;
  orders: number;
}

export interface CityRef {
  name: string;
  orders: number;
}

/** Фильтр, который раздел выгрузки умеет применять. Период есть у всех. */
export type ExportFilter = "basis" | "customer" | "courier" | "hub" | "city" | "warehouse";

/**
 * Раздел выгрузки, как его описывает сервер.
 *
 * Попап строится по этому ответу целиком: чужие роли разделы в него не
 * попадают, поэтому скрывать что-либо на экране не нужно.
 */
export interface ExportDataset {
  id: string;
  title: string;
  hint: string;
  filters: ExportFilter[];
  columns: Array<{ key: string; header: string; optional: boolean }>;
}

export type ExportKind = "DAILY" | "WEEKLY";
export type RunStatus = "IDLE" | "RUNNING" | "SUCCESS" | "FAILED";

/** Запись журнала выгрузок. */
export interface ExportRun {
  id: string;
  kind: ExportKind;
  status: RunStatus;
  /** Файл собран на демо-данных, а не на выгрузке из Shipox. */
  demo: boolean;
  periodFrom: string;
  periodTo: string;
  fileName: string | null;
  filePath: string | null;
  fileSize: number | null;
  rowCount: number;
  ordersFetched: number;
  ordersCreated: number;
  ordersUpdated: number;
  ordersSkipped: number;
  ordersFailed: number;
  syncRunId: string | null;
  startedAt: string;
  finishedAt: string | null;
  error: string | null;
}

export interface SyncRun {
  id: string;
  resource: string;
  status: RunStatus;
  startedAt: string;
  finishedAt: string | null;
  fetched: number;
  created: number;
  updated: number;
  skipped: number;
  failed: number;
  windowFrom: string | null;
  windowTo: string | null;
  error: string | null;
}

export interface SyncState {
  resource: string;
  running: boolean;
  state: {
    resource: string;
    status: RunStatus;
    cursor: string | null;
    lastRunAt: string | null;
    lastSuccessAt: string | null;
    message: string | null;
  } | null;
  lastRuns: SyncRun[];
}

export interface Health {
  status: string;
  database: string;
  shipox: { mode: string; baseUrl: string | null };
  time: string;
}

// ──────────────────────── Приёмка на складе ────────────────────────

export interface Courier {
  id: string;
  /** Тот же id, что у водителя в заказах Shipox. */
  shipoxDriverId: string | null;
  name: string;
  phone: string | null;
  /** Позывной Shipox. */
  referenceId: string | null;
  /** Склад приписки. */
  warehouse: string | null;
  active: boolean;
  /** Начислять ли выплаты. Снят у служебных учёток Shipox. */
  payable: boolean;
  /**
   * Фиксированная оплата за смену. Заполнена — заказы в деньгах не считаются,
   * курьеру платят за день работы, сколько бы заказов он ни привёз.
   */
  shiftRate: string | null;
  /** С какого дня действует ставка: прошлое правка не трогает. */
  shiftRateFrom: string | null;
  /** MANUAL — заведён или исправлен руками, импорт его не перетирает. */
  source: "SHIPOX_IMPORT" | "MANUAL";
  createdAt: string;
  updatedAt: string;
  _count: { receipts: number };
}

export interface CourierInput {
  name: string;
  shipoxDriverId?: string | null;
  phone?: string | null;
  referenceId?: string | null;
  warehouse?: string | null;
  active?: boolean;
  payable?: boolean;
  shiftRate?: number | null;
  shiftRateFrom?: string | null;
}

/** Итог загрузки выгрузки водителей Shipox. */
export interface CourierImportResult {
  total: number;
  created: number;
  updated: number;
  unchanged: number;
  /** Исправлены у нас вручную — импорт их не перезаписал. */
  keptManual: Array<{ shipoxDriverId: string; name: string }>;
  problems: Array<{ line: number; reason: string }>;
}

export interface WarehouseRef {
  name: string;
  orders: number;
}

/** Исход скана. Все четыре — нормальная работа склада, а не ошибка запроса. */
export type ReceiveStatus =
  | "ACCEPTED"
  | "ALREADY_ACCEPTED"
  | "CONFLICT"
  /** Заказ доставлен, выдан или отменён — принимать нечего. */
  | "CLOSED"
  | "NOT_FOUND";

export interface Receipt {
  id: string;
  warehouse: string;
  receivedBy: string;
  receivedAt: string;
  scannedCode: string;
  cancelledAt: string | null;
  cancelledBy: string | null;
  courier: { id: string; name: string; referenceId: string | null; shipoxDriverId: string | null };
}

export interface ReceiptOrder {
  id: string;
  orderNumber: string;
  status: string;
  statusLabel: string;
  customerName: string | null;
  senderCity: string | null;
  receiverCity: string | null;
  pieceCount: number;
  pickUpWarehouse: string | null;
  destinationWarehouse: string | null;
}

export interface ReceiveResult {
  status: ReceiveStatus;
  code: string;
  message: string;
  /** Коробки заказа: принято на складе и всего по Shipox. Многоместный заказ сканируют по коробке. */
  pieces: { accepted: number; total: number } | null;
  order: ReceiptOrder | null;
  /** Созданная приёмка, при повторном скане — уже существующая. */
  receipt: Receipt | null;
  /** При CONFLICT — действующая приёмка другого курьера; при замене — отменённая. */
  previous: Receipt | null;
  warnings: string[];
}

/** Строка журнала приёмок. */
export interface ReceiptJournalRow extends Receipt {
  order: Pick<
    ReceiptOrder,
    | "id"
    | "orderNumber"
    | "customerName"
    | "senderCity"
    | "receiverCity"
    | "pieceCount"
    | "statusLabel"
  >;
}

// ──────────────────────── Тариф и начисления курьерам ────────────────────────

export type CourierLeg = "PICKUP" | "DELIVERY" | "RETURN";
export type CourierRateKind = "CITY" | "DISTRICT" | "HEAVY";
/** Смена курьера: день работы, оплаченный по фиксированной ставке. */
export interface CourierShift {
  id: string;
  shiftDate: string;
  amount: string;
  rate: string;
  /** AUTO — посчитана по работе, MANUAL — поставлена руками. */
  source: "AUTO" | "MANUAL";
}

export type CourierPayoutStatus = "CALCULATED" | "CITY_NOT_FOUND" | "NOT_PAYABLE" | "NO_TARIFF";

/** Версия тарифа курьеров. Деньги приходят строкой — это Decimal. */
export interface CourierTariff {
  id: string;
  validFrom: string;
  cityRate: string;
  districtRate: string;
  heavyRate: string;
  heavyFromKg: number;
  note: string | null;
  createdAt: string;
  /** Действует сегодня. */
  current: boolean;
  _count: { payouts: number };
}

export interface CourierTariffInput {
  /** YYYY-MM-DD по времени компании. */
  validFrom: string;
  cityRate: number;
  districtRate: number;
  heavyRate: number;
  heavyFromKg: number;
  note?: string;
}

/** Город справочника Supabase и ставка по текущему тарифу. */
export interface TariffCity {
  name: string;
  normalized: string;
  isHub: boolean;
  hubName: string | null;
  rate: number | null;
}

export interface CourierPayout {
  id: string;
  orderId: string;
  leg: CourierLeg;
  courierId: string | null;
  shipoxDriverId: string | null;
  courierName: string;
  /** RECEIPT — по приёмке на складе, SHIPOX — по данным Shipox. */
  source: "RECEIPT" | "SHIPOX";
  city: string | null;
  hubName: string | null;
  rateKind: CourierRateKind | null;
  weightKg: number;
  amount: string | null;
  status: CourierPayoutStatus;
  tariffId: string | null;
  earnedAt: string;
  calculatedAt: string;
  /** Что посчитал тариф — рядом с поправленной суммой видно, от чего ушли. */
  calculatedAmount: string | null;
  /** Сумму поправили руками: пересчёт её больше не переписывает. */
  manual: boolean;
  manualReason: string | null;
  manualBy: string | null;
  manualAt: string | null;
  order?: {
    id: string;
    orderNumber: string;
    customerName: string | null;
    senderCity: string | null;
    receiverCity: string | null;
    statusLabel: string;
  };
}

export interface CourierPayoutCounts {
  pickups: number;
  deliveries: number;
  /** Смены у курьеров с фиксированной оплатой и деньги по ним. */
  shifts: number;
  shiftAmount: number;
  heavy: number;
  /** Начислено по заказам, уже с учётом поправленных вручную сумм. */
  amount: number;
  /** Сколько строк поправили руками. */
  manual: number;
  /** Надбавки и удержания за период, со знаком. */
  adjustments: number;
  /** Начислено плюс корректировки — столько курьер получит. */
  payable: number;
  notPayable: number;
  cityNotFound: number;
  noTariff: number;
  /** Возвраты: курьер забрал коробку у получателя и отправил назад. */
  returns: number;
  /** Сколько заказов назначили за период — вместе с уже закрытыми. */
  assigned: number;
  /** Из них висит на курьере сейчас: не начислено и не завершено. */
  inProgress: number;
}

/**
 * Назначенный курьеру заказ — нагрузка, а не деньги.
 *
 * Попадает в период с момента назначения: из истории заказа, а где её нет —
 * по дате заказа.
 */
export interface AssignedOrder {
  orderId: string;
  orderNumber: string;
  customerName: string | null;
  senderCity: string | null;
  receiverCity: string | null;
  status: string;
  statusLabel: string;
  assignedAt: string;
  /** На какое плечо назначен: забор, доставка или оба. */
  legs: CourierLeg[];
  /** За какие плечи уже начислено. */
  paidLegs: CourierLeg[];
  amount: number;
  /** Работа закончена: начислено, либо заказ завершён или отменён. */
  closed: boolean;
}

/** Надбавка или удержание курьеру за период: к заказам не привязано. */
export interface CourierAdjustment {
  id: string;
  courierId: string | null;
  shipoxDriverId: string | null;
  courierName: string;
  /** Плюс — надбавка, минус — удержание. */
  amount: string;
  reason: string;
  appliedAt: string;
  createdBy: string;
  createdAt: string;
}

export type CourierPayoutChangeKind =
  | "PAYOUT_EDITED"
  | "PAYOUT_RESET"
  | "ADJUSTMENT_ADDED"
  | "ADJUSTMENT_REMOVED";

/** Строка журнала правок: кто, когда, что и почему поменял. */
export interface CourierPayoutChange {
  id: string;
  kind: CourierPayoutChangeKind;
  payoutId: string | null;
  orderNumber: string | null;
  adjustmentId: string | null;
  courierId: string | null;
  courierName: string;
  amountBefore: string | null;
  amountAfter: string | null;
  reason: string;
  changedBy: string;
  changedAt: string;
}

export interface CourierPayoutSummaryRow extends CourierPayoutCounts {
  courierId: string | null;
  shipoxDriverId: string | null;
  courierName: string;
}

/** Где за период была работа: город и регион (хаб), к которому он отнесён. */
export interface CourierPayoutPlace {
  hub: string | null;
  city: string;
  payouts: number;
}

export interface CourierPayoutSummary {
  totals: CourierPayoutCounts;
  couriers: CourierPayoutSummaryRow[];
  /** Считается по всему периоду, без учёта выбранных региона и города. */
  places: CourierPayoutPlace[];
}

export interface CourierPayoutRunResult {
  orders: number;
  created: number;
  updated: number;
  unchanged: number;
  removed: number;
  byStatus: Record<string, number>;
}

// ──────────────────────── Межгород: перевозчики ────────────────────────

export type CarrierKind = "COMPANY" | "ENTREPRENEUR";
export type TransitDirection = "FORWARD" | "REVERSE";
/** Почему заказ не разложился на плечи. */
export type TransitProblemStatus = "NO_WAREHOUSE" | "NO_ROUTE";

export interface TransitRouteRef {
  id: string;
  code: string;
  name: string;
}

export interface TransitRoute extends TransitRouteRef {
  /** Склады по порядку следования. */
  stops: string[];
  /** Сколько платим перевозчику за один рейс туда и обратно. */
  tripCostForward: string;
  tripCostReverse: string;
  active: boolean;
  carriers: Array<{ id: string; name: string }>;
  _count: { legs: number; trips: number };
}

export interface Carrier {
  id: string;
  name: string;
  kind: CarrierKind;
  phone: string | null;
  /** Водитель Shipox, если перевозчик заведён и там. Только подсказка. */
  shipoxDriverId: string | null;
  active: boolean;
  note: string | null;
  routes: TransitRouteRef[];
  _count: { trips: number };
  createdAt: string;
  updatedAt: string;
}

export interface CarrierInput {
  name: string;
  kind: CarrierKind;
  phone?: string | null;
  shipoxDriverId?: string | null;
  routeIds?: string[];
  note?: string | null;
  active?: boolean;
}

/** Заказ в списках межгорода. */
export interface TransitOrderBrief {
  id: string;
  orderNumber: string;
  customerName: string | null;
  senderCity: string | null;
  receiverCity: string | null;
  statusLabel: string;
  status: string;
  weight: number;
  pieceCount: number;
  createdDate: string;
  driverId: string | null;
  pickUpWarehouse: string | null;
  destinationWarehouse: string | null;
}

export interface PendingLeg {
  id: string;
  sequence: number;
  fromWarehouse: string;
  toWarehouse: string;
  direction: TransitDirection;
  detachedFromTripId: string | null;
  detachedAt: string | null;
  route: TransitRouteRef;
  order: TransitOrderBrief;
  /** Перевозчик по данным Shipox — подсказка, а не назначение. */
  shipoxCarrier: { id: string; name: string; shipoxDriverId: string | null } | null;
  /** Отметка сканера на складе погрузки. Пусто — коробку не пробивали. */
  scan: OrderScanMark | null;
}

/** Чем подтверждено, что коробка на складе. */
export interface OrderScanMark {
  /** RECEIPT — приёмка от курьера, TRANSIT — скан на отправку в ПВЗ. */
  kind: "RECEIPT" | "TRANSIT";
  at: string;
  by: string;
  courier: { id: string; name: string } | null;
}

/** Строка «где ждёт груз рейса»: склад погрузки в порядке движения. */
export interface PendingWarehouse {
  warehouse: string;
  scanned: number;
  unscanned: number;
}

/** Исход скана коробки на отправку в транзит. */
export type TransitLoadStatus =
  "ACCEPTED" | "ALREADY_SCANNED" | "CLOSED" | "NO_TRANSIT" | "IN_TRIP" | "NOT_FOUND";

export interface TransitLoadLeg {
  id: string;
  fromWarehouse: string;
  toWarehouse: string;
  direction: TransitDirection;
  route: TransitRouteRef;
  trip: { id: string; departedAt: string; carrier: { name: string } } | null;
}

export interface TransitLoadScan {
  id: string;
  warehouse: string;
  scannedBy: string;
  scannedCode: string;
  scannedAt: string;
  cancelledAt: string | null;
  cancelledBy: string | null;
}

export interface TransitLoadResult {
  status: TransitLoadStatus;
  code: string;
  message: string;
  order: ReceiptOrder | null;
  leg: TransitLoadLeg | null;
  scan: TransitLoadScan | null;
  pieces: { accepted: number; total: number } | null;
  warnings: string[];
}

/**
 * Коробка на сортировочном складе.
 *
 * `arrivedAt` — когда её приняли на склад по ленте статусов; пусто у заказов,
 * застигнутых первой выгрузкой. Пустой курьер означает, что заказ лежит и
 * ехать ему пока не с кем.
 */
export interface SortingFloorOrder {
  orderId: string;
  orderNumber: string;
  status: string;
  statusLabel: string;
  createdDate: string;
  arrivedAt: string | null;
  customerId: string | null;
  customerName: string | null;
  senderCity: string | null;
  receiverName: string | null;
  receiverCity: string | null;
  pieceCount: number;
  weightKg: number;
  chargeableWeightKg: number;
  /** Склад, где коробку приняли; пусто — заказ уехал раньше, чем мы записали. */
  warehouse: string | null;
  /** Склад не записан, а выведен по городу отправления. */
  warehouseGuessed: boolean;
  /** К какому складу заказ привязан сейчас: у уехавшего это следующий хаб. */
  currentWarehouse: string | null;
  /** Ещё лежит на складе или уже ушёл дальше. */
  stillHere: boolean;
  destinationWarehouse: string | null;
  pickUpWarehouse: string | null;
  pickUpDriverName: string | null;
  deliveryDriverName: string | null;
  noPickupDriver: boolean;
  noDeliveryDriver: boolean;
}

export interface SortingFloor {
  /** День, за который построен отчёт, YYYY-MM-DD. */
  day: string;
  mode: "day" | "now";
  totals: {
    orders: number;
    pieces: number;
    weightKg: number;
    chargeableWeightKg: number;
    noPickupDriver: number;
    noDeliveryDriver: number;
    clients: number;
    warehouses: number;
    /** Сколько из принятых ещё лежит и сколько уехало дальше. */
    stillHere: number;
    left: number;
    /** У скольких склад приёмки неизвестен: уехали до того, как мы его писали. */
    warehouseUnknown: number;
  };
  byClient: Array<{
    customerId: string | null;
    customerName: string;
    orders: number;
    pieces: number;
    weightKg: number;
    noPickupDriver: number;
    noDeliveryDriver: number;
  }>;
  byWarehouse: Array<{ warehouse: string; orders: number; noDeliveryDriver: number }>;
  orders: SortingFloorOrder[];
}

/** Строка журнала сканов на отправку. */
export interface TransitScanJournalRow extends TransitLoadScan {
  order: {
    id: string;
    orderNumber: string;
    customerName: string | null;
    senderCity: string | null;
    receiverCity: string | null;
    pieceCount: number;
    destinationWarehouse: string | null;
  };
}

/** Рейс, который ещё предстоит отправить: направление целиком в одну сторону. */
/** Остановка внутри рейса: сколько заказов сошло в этом ПВЗ (или село на обратном). */
export interface TransitRunStop {
  warehouse: string;
  orders: number;
  pieces: number;
  weightKg: number;
}

/**
 * Загрузка рейса за период: сколько заказов везла машина.
 *
 * Рейс — ход машины целиком, развозка по ПВЗ лежит внутри. Заказ с пересадкой
 * считается в каждом рейсе, который его вёз, поэтому сумма по строкам больше
 * числа заказов — это работа машин, а не пересчёт заказов.
 */
export interface TransitRunStat {
  route: TransitRouteRef | null;
  direction: TransitDirection;
  fromWarehouse: string;
  toWarehouse: string;
  orders: number;
  pieces: number;
  weightKg: number;
  stops: TransitRunStop[];
}

/**
 * Один рейс межгорода: день, направление и сколько за него заплачено.
 *
 * Рейсом считается день, в который по направлению в эту сторону уехал хотя бы
 * один заказ — отправки машин склады пока не отмечают. Поэтому сумма за рейс
 * равна ставке направления.
 */
export interface TransitRunDay {
  routeCode: string;
  routeName: string;
  direction: TransitDirection;
  day: string;
  orders: number;
  weightKg: number;
  rate: number;
}

/** Заказ в составе одного рейса межгорода и его доля в ставке. */
export interface TransitRunOrder {
  orderNumber: string;
  customerName: string | null;
  senderCity: string | null;
  receiverCity: string | null;
  statusLabel: string;
  weightKg: number;
  cost: number;
}

export interface TransitRunStats {
  /** Сколько всего заказов ушло в транзит за период. */
  orders: number;
  runs: TransitRunStat[];
}

/** Строка дневного листа склада: рейс отсюда и что в нём готово к погрузке. */
export interface ReadyRun {
  route: TransitRouteRef | null;
  direction: TransitDirection;
  fromWarehouse: string;
  toWarehouse: string;
  /** Пробито сканером за выбранный день. */
  scannedInPeriod: number;
  /** Пробито раньше и до сих пор не уехало — лежит на складе. */
  scannedEarlier: number;
  /** Идут через склад по маршруту, но сканером не пробиты. */
  unscanned: number;
}

export interface PendingLegGroup {
  route: TransitRouteRef | null;
  direction: TransitDirection;
  /** Концы хода машины, а не отдельного заказа. */
  fromWarehouse: string;
  toWarehouse: string;
  orders: number;
}

/**
 * Следующее плечо отправленных заказов.
 *
 * Ташкент — Нукус везут две машины: до Бухары одна, дальше другая. Отправка
 * возвращает такие плечи, чтобы перевозчика на них назначили сразу, не дожидаясь,
 * пока коробка доедет.
 */
export interface NextRun {
  route: TransitRouteRef;
  direction: TransitDirection;
  fromWarehouse: string;
  toWarehouse: string;
  orders: number;
}

export interface TransitTrip {
  id: string;
  carrierId: string;
  routeId: string;
  direction: TransitDirection;
  /** Концы хода машины на момент отправки. */
  fromWarehouse: string;
  toWarehouse: string;
  departedAt: string;
  /** Кто за рулём и на какой машине — вписывает кладовщик при отправке. */
  driverName: string | null;
  vehicleNumber: string | null;
  note: string | null;
  createdBy: string | null;
  createdAt: string;
  carrier: { id: string; name: string; kind: CarrierKind };
  route: TransitRouteRef;
  _count: { legs: number };
}

export interface TransitTripDetail extends Omit<TransitTrip, "_count"> {
  legs: Array<{
    id: string;
    sequence: number;
    direction: TransitDirection;
    /** Где заказ сел в машину и где сходит. */
    fromWarehouse: string;
    toWarehouse: string;
    /** Кто поставил заказ в рейс: обратную машину грузят несколько ПВЗ. */
    attachedBy: string | null;
    attachedAt: string | null;
    order: TransitOrderBrief;
  }>;
}

export interface TransitSummary {
  totals: { orders: number; weightKg: number; trips: number; carriers: number };
  carriers: Array<{
    carrierId: string;
    carrierName: string;
    kind: CarrierKind;
    orders: number;
    weightKg: number;
    trips: number;
    routes: Array<{ code: string; name: string; orders: number }>;
  }>;
}

export interface TransitProblem {
  order: TransitOrderBrief;
  status: TransitProblemStatus;
}

export interface DetachedLeg {
  id: string;
  sequence: number;
  fromWarehouse: string;
  toWarehouse: string;
  detachedAt: string | null;
  route: { code: string; name: string };
  order: TransitOrderBrief;
}

export interface TransitRebuildResult {
  orders: number;
  created: number;
  unchanged: number;
  removed: number;
  detached: number;
  byStatus: Record<string, number>;
}

/** Плечо заказа в его карточке. */
export interface OrderTransitLeg {
  id: string;
  sequence: number;
  fromWarehouse: string;
  toWarehouse: string;
  direction: TransitDirection;
  detachedFromTripId: string | null;
  route: TransitRouteRef;
  trip: {
    id: string;
    departedAt: string;
    carrier: { id: string; name: string; kind: CarrierKind };
  } | null;
}

/** Роль сотрудника: от неё зависят доступные экраны и действия. */
export type UserRole =
  | "ADMIN"
  | "DISPATCHER"
  | "STOREKEEPER"
  | "ACCOUNTANT"
  | "VIEWER"
  /** Сотрудник ПВЗ: начисления курьерам своего региона за текущий месяц. */
  | "BRANCH"
  /** Финансист: видит то же, что бухгалтер, и меняет цены в тарифах клиентов. */
  | "FINANCIER";

/** Кто вошёл. Имя подписывает приёмки, сканы и рейсы. */
export interface Session {
  id: string;
  login: string;
  name: string;
  role: UserRole;
  /** Склад кладовщика. У офиса пусто — он работает с любым. */
  warehouse: string | null;
  /** Регион сотрудника ПВЗ: начисления он видит и правит только по нему. */
  hub: string | null;
}

/** Сотрудник в справочнике администратора. */
export interface User extends Session {
  active: boolean;
  lastLoginAt: string | null;
  createdAt: string;
  /** Сколько устройств сейчас с его сессией. */
  _count: { sessions: number };
}

/**
 * Строка истории действий: приёмка от курьера, отправка коробки в транзит или
 * погрузка машины. У скана есть заказ, у погрузки — рейс и число заказов.
 */
export interface ScanJournalRow {
  id: string;
  kind: "RECEIPT" | "TRANSIT" | "TRIP";
  at: string;
  warehouse: string;
  /** Кто пробил — имя из учётной записи. */
  by: string;
  courier: { id: string; name: string } | null;
  cancelledAt: string | null;
  cancelledBy: string | null;
  order: {
    id: string;
    orderNumber: string;
    customerName: string | null;
    receiverCity: string | null;
    statusLabel: string;
    pieceCount: number;
  } | null;
  trip: {
    id: string;
    route: string | null;
    direction: TransitDirection;
    carrier: string;
    driverName: string | null;
    vehicleNumber: string | null;
    fromWarehouse: string;
    toWarehouse: string;
    orders: number;
    /** Догрузка в уже заведённый рейс, а не отправка машины. */
    topUp: boolean;
  } | null;
}

export interface ScanSummary {
  totals: {
    boxes: number;
    orders: number;
    receipts: number;
    transit: number;
    /** Сколько раз грузили машины: отправка и догрузка считаются отдельно. */
    trips: number;
    /** Сколько заказов ушло этими погрузками. */
    shipped: number;
  };
  people: Array<{
    by: string;
    warehouse: string;
    receipts: number;
    transit: number;
    trips: number;
    orders: number;
  }>;
}

// ─────────────── Тарифы клиентов (калькулятор в Supabase, только чтение) ───────────────

/** Как клиент Shipox связан с клиентом калькулятора. */
export type TariffMatchSource = "INN" | "NAME" | "MANUAL" | "DEFAULT";

/** Версия тарифного плана калькулятора. */
export interface TariffPlanRef {
  versionId: number;
  versionName: string | null;
  validFrom: string | null;
  validTo: string | null;
  planId: number | null;
  planName: string;
  isDefault: boolean;
}

/**
 * Цена по имени отправителя: договор вида «заказы от ALIFTECH — 26 785 за заказ».
 *
 * Такое измерение калькулятор не знает, поэтому правило живёт у нас и
 * применяется до обращения к плану клиента. Нет у старого бэкенда.
 */
export interface SenderPriceRule {
  senderName: string;
  price: number;
  /** YYYY-MM-DD */
  validFrom: string;
  /** YYYY-MM-DD; `null` — бессрочно. */
  validTo: string | null;
  note: string | null;
}

export interface ClientTariffRow {
  shipoxCustomerId: string;
  shipoxCustomerName: string;
  orders: number;
  calculatorClient: { id: number; name: string } | null;
  /** `null` — связь ещё не собиралась: соберётся при следующем расчёте. */
  matchedBy: TariffMatchSource | null;
  confirmed: boolean;
  /** Считается по плану по умолчанию — сумма предварительная. */
  provisional: boolean;
  plan: TariffPlanRef | null;
  /** План, назначенный с более поздней даты. Нет у старого бэкенда. */
  upcoming?: UpcomingTariffPlan | null;
  /** Клиент есть только в калькуляторе: свой план назначен, заказов в Shipox Finance нет. */
  calculatorOnly?: boolean;
  /** Цены по имени отправителя: считаются у нас, в плане калькулятора их нет. */
  senderRules?: SenderPriceRule[];
}

/** План клиента, который начнёт действовать позже, — например, заведённый сегодня с завтра. */
export interface UpcomingTariffPlan {
  /** YYYY-MM-DD */
  validFrom: string;
  plan: TariffPlanRef;
}

/** Клиент калькулятора со своим планом, у которого нет заказов в Shipox Finance. */
export interface CalculatorOnlyClient {
  calculatorClient: { id: number; name: string };
  plan: TariffPlanRef | null;
  upcoming?: UpcomingTariffPlan | null;
}

/** Откуда цены одной услуги нового тарифа: как в версии плана или одна ставка за кг. */
export type NewTariffServiceSource =
  | { serviceTypeId: number; kind: "PLAN"; versionId: number; overMaxPerKg?: number; surcharges: boolean }
  | { serviceTypeId: number; kind: "PER_KG"; perKg: number; surchargesFromVersionId?: number }
  | { serviceTypeId: number; kind: "PER_ORDER"; perOrder: number; surchargesFromVersionId?: number }
  | {
      serviceTypeId: number;
      kind: "STEPS";
      /** Шаги веса по зонам; зон, которых нет в списке, у услуги нет. */
      zones: Array<{ zone: number; steps: TariffPriceStep[] }>;
      /** Цены по паре городов — перекрывают зону. */
      routes: Array<{ fromCityId: number; toCityId: number; steps: TariffPriceStep[] }>;
      surchargesFromVersionId?: number;
    };

/** Новый тариф клиента: цены по услугам. Услуг, которых нет в списке, у клиента не будет. */
export interface NewClientTariffInput {
  shipoxCustomerId?: string;
  calculatorClientId?: number;
  inn?: string;
  planName: string;
  validFrom: string;
  services: NewTariffServiceSource[];
  note: string;
  /** Клиент калькулятора общий с другими клиентами Shipox — завести этому отдельного. */
  separateClient?: boolean;
}

export interface NewClientTariffResult {
  calculatorClient: { id: number; name: string; created: boolean };
  /** Общий клиент калькулятора, от которого отделён новый. Нет у старого бэкенда. */
  separatedFrom?: { id: number; name: string } | null;
  planId: number;
  planName: string;
  versionId: number;
  validFrom: string;
  priceRules: number;
  surcharges: number;
  /** Прежний свой план клиента и его последний день. */
  previous: { planId: number; planName: string | null; validTo: string } | null;
}

export interface ClientTariffs {
  date: string;
  defaultPlan: {
    calculatorClientId: number;
    calculatorClientName: string | null;
    plan: TariffPlanRef | null;
  };
  /** Отдельная машина (тип 05): наше правило, одно для всех клиентов. */
  separate: { base: number; perKg: number; maxKg: number };
  clients: ClientTariffRow[];
  /** Нет у старого бэкенда — поэтому необязательное. */
  calculatorOnly?: CalculatorOnlyClient[];
  /** С какого дня в Shipox Finance есть заказы, YYYY-MM-DD. */
  ordersSince?: string | null;
}

export interface TariffPriceCell {
  ruleId: number;
  /** Цена при весе, с которого начинается строка; для цены за место — за одно место. */
  price: number | null;
  perUnit: boolean;
  extraPerKg: number;
  ruleWeightFrom: number;
  priority: number | null;
  /** Два правила с одним приоритетом и порогом — калькулятор выберет любое. */
  ambiguous: boolean;
}

export interface TariffZoneGrid {
  serviceTypeId: number | null;
  zones: number[];
  rows: Array<{ weightFrom: number; weightTo: number | null; cells: Array<TariffPriceCell | null> }>;
}

export interface TariffRouteRule {
  id: number;
  kind: "CITY" | "HUB";
  serviceTypeId: number | null;
  from: string | null;
  to: string | null;
  /** Города пары — у цен по маршруту «город → город». Нет у старого бэкенда. */
  fromCityId?: number | null;
  toCityId?: number | null;
  isLocal: boolean | null;
  weightFrom: number;
  basePrice: number | null;
  extraPerKg: number | null;
  pricePerUnit: number | null;
  priority: number | null;
}

export type TariffSurchargeType = "FIXED" | "PER_KG" | "PER_KG_OVER" | "PER_BOX" | "PERCENT";

export interface TariffSurcharge {
  id: number;
  name: string | null;
  serviceTypeId: number | null;
  fromIsHub: boolean | null;
  toIsHub: boolean | null;
  toCity: string | null;
  weightFrom: number;
  weightTo: number | null;
  amount: number;
  amountType: TariffSurchargeType | string;
  /** Для «за кг сверх»: порог, после которого начисляется надбавка. */
  overKg: number | null;
  priority: number | null;
}

export interface TariffVersionDetail extends TariffPlanRef {
  status: string | null;
  notes: string | null;
  planDescription: string | null;
  assignedClients: Array<{ id: number; name: string; validFrom: string | null; validTo: string | null }>;
  serviceTypes: Array<{ id: number; code: string; name: string }>;
  zoneGrids: TariffZoneGrid[];
  routeRules: TariffRouteRule[];
  surcharges: TariffSurcharge[];
  /** Правила, которые калькулятор не выберет ни для одного заказа. */
  unreachableRules: number;
  priceRuleCount: number;
}

export interface TariffZoneMatrix {
  hubs: Array<{ id: number; name: string }>;
  cells: Array<{ fromHubId: number; toHubId: number; zone: number }>;
}

/** Цены правила до и после правки. */
export interface TariffRevisionPrices {
  basePrice: number | null;
  extraPerKg: number | null;
  pricePerUnit: number | null;
}

/** Из плана убрана услуга — запись журнала вместо списка цен. */
export interface TariffServiceRemoval {
  kind: "REMOVE_SERVICE";
  serviceTypeId: number;
  serviceName: string;
}

/** Цены услуги заданы заново: шаги веса по зонам и маршруты. */
export interface TariffServicePrices {
  kind: "SERVICE_PRICES";
  serviceTypeId: number;
  serviceName: string;
  zones: number[];
  /** «Tashkent → Tashkent». */
  routes: string[];
}

/** Запись журнала: изменённая цена, убранная услуга или цены услуги заново. */
export type TariffRevisionEntry = TariffRevisionChange | TariffServiceRemoval | TariffServicePrices;

/** Шаг веса: с какого кг, цена на этом весе и доплата за каждый следующий кг. */
export interface TariffPriceStep {
  weightFrom: number;
  basePrice: number;
  extraPerKg: number;
}

export interface CalculatorCity {
  id: number;
  name: string;
  isHub: boolean;
}

export interface TariffRevisionChange {
  ruleId: number;
  serviceTypeId: number | null;
  zone: number | null;
  weightFrom: number;
  before: TariffRevisionPrices;
  after: TariffRevisionPrices;
}

/** Правка цен из Shipox Finance: новая версия плана с даты. */
export interface TariffRevision {
  id: string;
  planId: number;
  planName: string;
  previousVersionId: number;
  newVersionId: number;
  /** Первый день новых цен, ISO. */
  validFrom: string;
  changes: TariffRevisionEntry[];
  note: string | null;
  changedBy: string;
  changedAt: string;
}

export interface TariffRevisionResult {
  planId: number;
  newVersionId: number;
  validFrom: string;
  changes: TariffRevisionEntry[];
}
