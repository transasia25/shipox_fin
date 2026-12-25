"use client";

import { use, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Code2 } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Separator } from "@/components/ui/separator";
import { Skeleton } from "@/components/ui/skeleton";
import { ErrorState } from "@/components/ui-kit/error-state";
import { Money } from "@/components/ui-kit/money";
import { NumberField } from "@/components/ui-kit/number-field";
import { PageHeader } from "@/components/ui-kit/page-header";
import { useBackend } from "@/hooks/use-backend";
import { getOrder, resetOrderWeight, setOrderWeight } from "@/lib/backend/client";
import type { OrderEvent, ShipoxOrderDetail } from "@/lib/backend/types";
import { useSession } from "@/lib/session";
import { canSetWeight, chargeableHint, VOLUME_ORIGIN, weightSource } from "@/lib/weight";
import { formatDate, formatDateTime, formatNumber, formatAiWeight, formatWeight, plural } from "@/lib/format";
import { legLabel } from "@/lib/transit";
import {
  LEG_LABEL,
  PAYOUT_SOURCE_LABEL,
  PAYOUT_STATUS_LABEL,
  RATE_KIND_LABEL,
  payoutCityLabel,
  pickupReceipt,
} from "@/lib/courier-payouts";
import { useOrdersListHref } from "@/lib/orders-list";
import { cn } from "@/lib/utils";

/** Подписи видов изменений в ленте заказа. */
const EVENT_LABEL: Record<OrderEvent["kind"], string> = {
  STATUS: "статус",
  COURIER: "курьер",
  WAREHOUSE: "склад",
};

export default function OrderDetailPage({ params }: PageProps<"/orders/[id]">) {
  const { id } = use(params);
  const { data: order, loading, error, reload } = useBackend(() => getOrder(id), [id]);
  const [showRaw, setShowRaw] = useState(false);
  const session = useSession();
  const user = session.status === "signed-in" ? session.user : null;
  const listHref = useOrdersListHref();

  const back = (
    <Button variant="ghost" size="sm" className="-ml-2 mb-2" render={<Link href={listHref} />}>
      <ArrowLeft className="size-4" />
      Заказы
    </Button>
  );

  if (error) {
    return (
      <div className="space-y-4">
        {back}
        <ErrorState message={error} onRetry={reload} />
      </div>
    );
  }

  if (loading || !order) {
    return (
      <div className="space-y-4">
        {back}
        <Skeleton className="h-96" />
      </div>
    );
  }

  const dimensions =
    order.length && order.width && order.height
      ? `${order.length} × ${order.width} × ${order.height} см`
      : null;
  // Сторона 1 см и меньше — заглушка Shipox, а не замер (как на бэкенде).
  const notMeasured =
    dimensions !== null && Math.min(order.length!, order.width!, order.height!) <= 1;
  const shipoxDims = dimensions ? `${dimensions}${notMeasured ? " (заглушка)" : ""}` : "нет";
  // Вес по описанию ведётся только для выбранных клиентов и периода.
  const tracked = order.description !== undefined;

  // Кто забрал у клиента — по тому же правилу, что в начислениях: приёмка на
  // складе забора, иначе самая ранняя. Без приёмок остаётся отметка Shipox.
  const pickUpReceipt = pickupReceipt(order.receipts, order.pickUpWarehouse);
  const shipoxDisagrees =
    pickUpReceipt?.courier.shipoxDriverId &&
    order.pickUpDriverId &&
    pickUpReceipt.courier.shipoxDriverId !== order.pickUpDriverId;
  const pickUpHint = pickUpReceipt
    ? shipoxDisagrees
      ? `по приёмке на складе; в Shipox указан ${order.pickUpDriverName}`
      : `по приёмке: ${pickUpReceipt.warehouse}`
    : order.pickUpDriverName
      ? "по данным Shipox, на складе не принимали"
      : undefined;

  return (
    <div className="space-y-5">
      <div>
        {back}
        <PageHeader
          title={`Заказ ${order.orderNumber}`}
          description={`Shipox #${order.shipoxId} · создан ${formatDateTime(order.createdDate)}`}
          actions={
            <Button variant="outline" onClick={() => setShowRaw((v) => !v)}>
              <Code2 className="size-4" />
              {showRaw ? "Скрыть ответ Shipox" : "Показать ответ Shipox"}
            </Button>
          }
        />
      </div>

      {order.demo && (
        <div className="rounded-lg border border-amber-500/40 bg-amber-50 px-4 py-2.5 text-sm text-amber-900 dark:bg-amber-950/40 dark:text-amber-200">
          Это демо-заказ из заглушки. В Shipox его не существует.
        </div>
      )}

      <div className="grid gap-5 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Заказ</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-sm">
            <Row label="Статус" value={<Badge variant="secondary">{order.statusLabel}</Badge>} />
            <Row label="Код статуса" value={order.status} muted />
            <Row label="Клиент" value={order.customerName ?? "—"} />
            <Row label="Идентификатор клиента" value={order.customerId ?? "—"} muted />
            <Separator />
            <Row label="Тип услуги" value={order.courierType ?? "—"} />
            <Row label="Тариф Shipox" value={order.ruleName ?? "—"} />
            <Separator />
            <Row label="Создан" value={formatDateTime(order.createdDate)} />
            <Row
              label="Доставлен"
              value={order.deliveredDate ? formatDateTime(order.deliveredDate) : "—"}
            />
            <Row
              label="Последняя смена статуса"
              value={order.lastStatusDate ? formatDateTime(order.lastStatusDate) : "—"}
              muted
            />
            <Row label="Обновлён из Shipox" value={formatDateTime(order.syncedAt)} muted />
            <Separator />
            <Row
              label="Забрал у клиента"
              value={pickUpReceipt?.courier.name ?? order.pickUpDriverName ?? "не указан"}
              muted={!pickUpReceipt && !order.pickUpDriverName}
              hint={pickUpHint}
            />
            <Row
              label={order.deliveredDate ? "Доставил" : "Везёт сейчас"}
              value={order.driverName ?? "не назначен"}
              muted={!order.driverName}
            />
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Груз</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-sm">
            <Row
              label="Мест"
              value={`${order.pieceCount} ${plural(order.pieceCount, "место", "места", "мест")}`}
            />
            {tracked && (
              <div className="space-y-1">
                <div className="text-muted-foreground">Описание товара / Особые инструкции</div>
                <div className="whitespace-pre-wrap break-words">{order.description ?? "—"}</div>
              </div>
            )}
            {tracked ? (
              <>
                {order.weightDisputed && (
                  <div className="rounded-md border border-amber-500/40 bg-amber-50 px-3 py-2 text-amber-900 dark:bg-amber-950/40 dark:text-amber-200">
                    Вес спорный: не нашлось ни веса товара, ни габаритов. В расчёте вес
                    Shipox.
                  </div>
                )}
                <Row
                  label="Вес товара"
                  value={
                    order.aiWeight && order.aiWeight.weightKg !== null
                      ? formatAiWeight(order.aiWeight.weightKg)
                      : order.weightLight
                        ? "не нужен"
                        : "не найден"
                  }
                  hint={withShipox(
                    order.aiWeight && order.aiWeight.weightKg !== null
                      ? weightSource(order.aiWeight)
                      : order.weightLight
                        ? `лёгкий товар (${order.weightLight}), до 3 кг цена одна`
                        : null,
                    formatWeight(order.weight),
                  )}
                />
                {order.description && canSetWeight(user) && (
                  <ManualWeight order={order} onSaved={reload} />
                )}
                <Row
                  label="Габариты"
                  value={order.volume?.dimsCm ? `${order.volume.dimsCm.join(" × ")} см` : "—"}
                  hint={withShipox(
                    order.volume
                      ? order.volume.borrowed
                        ? "замер по похожим"
                        : VOLUME_ORIGIN[order.volume.origin]
                      : null,
                    shipoxDims,
                  )}
                  muted
                />
                <Row
                  label="Объёмный вес"
                  value={order.volume ? `${order.volume.weightKg} кг` : "—"}
                  hint={withShipox(null, formatWeight(order.volumetricWeight))}
                  muted
                />
                <Row
                  label="Оплачиваемый вес"
                  value={order.chargeable ? formatAiWeight(order.chargeable.weightKg) : "—"}
                  hint={withShipox(
                    order.chargeable ? chargeableHint(order.chargeable) : null,
                    formatWeight(order.chargeableWeight),
                  )}
                  strong
                />
              </>
            ) : (
              <>
                <Row label="Вес" value={formatWeight(order.weight)} />
                <Row label="Габариты" value={shipoxDims} muted />
                <Row label="Объёмный вес" value={formatWeight(order.volumetricWeight)} muted />
                <Row label="Оплачиваемый вес" value={formatWeight(order.chargeableWeight)} strong />
              </>
            )}
            <Separator />
            <Row
              label="Цена посылки"
              value={order.parcelValue === null ? "—" : formatNumber(order.parcelValue)}
              muted
            />
            {order.price?.aiAmount != null &&
            order.price.status === "PRICED" &&
            order.price.amount !== null ? (
              <Row
                label="К оплате"
                strong
                value={<Money value={Number(order.price.amount)} withCurrency />}
                hint={(() => {
                  const shipox = Number(order.price.shipoxAmount ?? order.price.amount);
                  const diff = Number(order.price.amount) - shipox;
                  const pct = shipox > 0 ? (diff / shipox) * 100 : null;
                  const sign = diff > 0 ? "+" : diff < 0 ? "−" : "";
                  return (
                    `по весу товара; по весу Shipox: ${formatNumber(Math.round(shipox))} сум, ` +
                    `разница ${sign}${formatNumber(Math.abs(Math.round(diff)))} сум` +
                    (pct === null ? "" : ` (${sign}${formatNumber(Math.abs(Math.round(pct * 10) / 10))}%)`)
                  );
                })()}
              />
            ) : (
              <Row
                label="К оплате"
                strong
                value={
                  order.price?.status === "PRICED" && order.price.amount !== null ? (
                    <Money value={Number(order.price.amount)} withCurrency />
                  ) : (
                    "нет цены"
                  )
                }
                hint={
                  order.price?.status === "PRICED"
                    ? order.price.source === "DEFAULT_PLAN"
                      ? "Предварительно: клиента ещё нет в калькуляторе"
                      : order.price.source === "LOCAL_RULE"
                        ? "Отдельная машина: цена по нашему правилу"
                        : "Считает наш тарификатор"
                    : (order.price?.error ?? "Стоимость ещё не рассчитана")
                }
              />
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Маршрут</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-sm">
            <Row label="Откуда, город" value={order.senderCity ?? "—"} />
            <Row label="Адрес отправителя" value={order.senderAddress ?? "—"} muted />
            <Separator />
            <Row label="Куда, город" value={order.receiverCity ?? "—"} />
            <Row label="Адрес получателя" value={order.receiverAddress ?? "—"} muted />
            <Row label="Получатель" value={order.receiverName ?? "—"} />
            <Row label="Телефон" value={order.receiverPhone ?? "—"} muted />
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Сортировочные центры</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-sm">
            <Row label="Откуда" value={order.pickUpWarehouse ?? "—"} />
            <Row label="Куда" value={order.destinationWarehouse ?? "—"} />
            <Row label="Сейчас на складе" value={order.warehouseName ?? "—"} muted />
            <Separator />
            <Row label="Отправлено" value={order.shipped ?? "не отдаётся API"} muted />
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Начисления курьерам</CardTitle>
          <p className="text-sm text-muted-foreground">
            За забор — по городу отправителя, за доставку — по городу получателя; тяжёлый заказ — по
            фактическому весу.
          </p>
        </CardHeader>
        <CardContent>
          {order.courierPayouts.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              Начислять пока не за что: заказ не принимали на складе, в Shipox не отмечен курьер забора, и
              он ещё не доставлен.
            </p>
          ) : (
            <ul className="divide-y divide-border text-sm">
              {order.courierPayouts.map((payout) => (
                <li key={payout.id} className="flex flex-wrap items-start justify-between gap-x-4 gap-y-1 py-2">
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex flex-wrap items-baseline gap-2">
                      <Badge variant="secondary">{LEG_LABEL[payout.leg]}</Badge>
                      <span className="font-medium">{payout.courierName}</span>
                    </div>
                    <div className="text-xs text-muted-foreground">
                      {[
                        payoutCityLabel(payout),
                        formatWeight(payout.weightKg),
                        PAYOUT_SOURCE_LABEL[payout.source],
                        formatDateTime(payout.earnedAt),
                      ].join(" · ")}
                    </div>
                  </div>
                  <div className="text-right">
                    {payout.status === "CALCULATED" && payout.amount !== null ? (
                      <>
                        <div className="font-medium tabular-nums">{formatNumber(Number(payout.amount))} сум</div>
                        {payout.rateKind && (
                          <div className="text-xs text-muted-foreground">
                            ставка: {RATE_KIND_LABEL[payout.rateKind]}
                          </div>
                        )}
                      </>
                    ) : (
                      <span className="text-xs text-amber-700 dark:text-amber-400">
                        {PAYOUT_STATUS_LABEL[payout.status]}
                      </span>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Межгород</CardTitle>
          <p className="text-sm text-muted-foreground">
            Плечи между городами и перевозчики, которым они отданы. Плечи считаются по направлениям,
            распределение — на экране «Межгород».
          </p>
        </CardHeader>
        <CardContent>
          {order.transitLegs.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              Межгородней перевозки нет: заказ едет внутри города либо у него не заполнены склады.
            </p>
          ) : (
            <ul className="divide-y divide-border text-sm">
              {order.transitLegs.map((leg) => (
                <li key={leg.id} className="flex flex-wrap items-start justify-between gap-x-4 gap-y-1 py-2">
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex flex-wrap items-baseline gap-2">
                      <Badge variant="secondary">{leg.sequence}. {leg.route.code}</Badge>
                      <span className="font-medium" title={`${leg.fromWarehouse} → ${leg.toWarehouse}`}>
                        {legLabel(leg.fromWarehouse, leg.toWarehouse)}
                      </span>
                    </div>
                    <div className="text-xs text-muted-foreground">{leg.route.name}</div>
                  </div>
                  <div className="text-right">
                    {leg.trip ? (
                      <>
                        <div className="font-medium">{leg.trip.carrier.name}</div>
                        <div className="text-xs text-muted-foreground">
                          рейс от {formatDate(leg.trip.departedAt)}
                        </div>
                      </>
                    ) : (
                      <span className="text-xs text-amber-700 dark:text-amber-400">
                        {leg.detachedFromTripId ? "слетел с рейса — распределите заново" : "не распределено"}
                      </span>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">История заказа</CardTitle>
          <p className="text-sm text-muted-foreground">
            Как менялись статус, курьер и склад. Shipox отдаёт только текущее состояние, поэтому
            лента собирается выгрузкой: время — то, которое вернул Shipox.
          </p>
        </CardHeader>
        <CardContent>
          {order.events.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              Изменений пока не было — заказ в том же состоянии, в каком попал в базу.
            </p>
          ) : (
            <ul className="space-y-0 text-sm">
              {order.events.map((event) => (
                <li key={event.id} className="flex gap-3 py-2">
                  <div className="w-36 shrink-0 text-xs text-muted-foreground tabular-nums">
                    {formatDateTime(event.changedAt)}
                  </div>
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex flex-wrap items-baseline gap-2">
                      <Badge variant="secondary">{EVENT_LABEL[event.kind]}</Badge>
                      <span className="font-medium">{event.toLabel ?? event.toValue}</span>
                      {/* Водителя Shipox присылает вместе со статусом — по нему
                          и видно, кто вёз возврат или доставку. У события про
                          курьера он и так в значении, второй раз не пишем. */}
                      {event.kind !== "COURIER" && event.courierName && (
                        <span className="text-xs">
                          курьер:{" "}
                          <span className="font-medium">{event.courierName}</span>
                        </span>
                      )}
                      {event.fromValue && (
                        <span className="text-xs text-muted-foreground">
                          было: {event.fromValue}
                        </span>
                      )}
                    </div>
                    <div className="text-xs text-muted-foreground">
                      {event.source === "INITIAL"
                        ? "состояние на момент первой выгрузки"
                        : event.source === "WEBHOOK"
                          ? "пришло сразу из Shipox"
                          : event.source === "SYNC"
                            ? "замечено выгрузкой"
                            : "поставлено руками"}
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Приёмка на складах</CardTitle>
          <p className="text-sm text-muted-foreground">
            Кто из курьеров привёз заказ на склад — отмечается кладовщиком при скане. Отменённые
            приёмки остаются в истории.
          </p>
        </CardHeader>
        <CardContent>
          {order.receipts.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              Заказ ещё не принимали ни на одном складе.
            </p>
          ) : (
            <ul className="divide-y divide-border text-sm">
              {order.receipts.map((receipt) => (
                <li
                  key={receipt.id}
                  className={cn(
                    "flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 py-2",
                    receipt.cancelledAt && "text-muted-foreground",
                  )}
                >
                  <div className="min-w-0 space-y-0.5">
                    <div className={cn("font-medium", receipt.cancelledAt && "line-through")}>
                      {receipt.courier.name}
                    </div>
                    <div className="text-xs text-muted-foreground">
                      {receipt.warehouse} · принял {receipt.receivedBy} · код «{receipt.scannedCode}»
                    </div>
                    {receipt.cancelledAt && (
                      <div className="text-xs">
                        отменена {formatDateTime(receipt.cancelledAt)}
                        {receipt.cancelledBy ? `, ${receipt.cancelledBy}` : ""}
                      </div>
                    )}
                  </div>
                  <span className="text-xs whitespace-nowrap tabular-nums">
                    {formatDateTime(receipt.receivedAt)}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>

      {showRaw && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Ответ Shipox целиком</CardTitle>
            <p className="text-sm text-muted-foreground">
              Сохраняется при каждой выгрузке. По нему можно достать любое поле, которого нет в
              колонках, не обращаясь к API заново.
            </p>
          </CardHeader>
          <CardContent>
            <pre className="max-h-[32rem] overflow-auto rounded-lg border border-border bg-muted/40 p-3 text-xs">
              {JSON.stringify(order.raw, null, 2)}
            </pre>
          </CardContent>
        </Card>
      )}
    </div>
  );
}

/**
 * Вес товара вручную: ложится на описание — на все заказы с этим товаром
 * любого цвета, прошлые и будущие, и важнее найденного на сайтах.
 */
function ManualWeight({ order, onSaved }: { order: ShipoxOrderDetail; onSaved: () => void }) {
  const manual = order.aiWeight?.origin === "manual" ? order.aiWeight : null;
  const [open, setOpen] = useState(false);
  const [weight, setWeight] = useState<number | undefined>(undefined);
  const [dims, setDims] = useState<Array<number | undefined>>([undefined, undefined, undefined]);
  const [saving, setSaving] = useState(false);
  const filled = dims.every((v) => v !== undefined && v > 0) ? (dims as number[]) : undefined;
  const partial = !filled && dims.some((v) => v !== undefined);

  const run = async (action: () => Promise<unknown>, done: string) => {
    setSaving(true);
    try {
      await action();
      toast.success(done);
      setOpen(false);
      onSaved();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Не удалось сохранить вес");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="flex flex-wrap justify-end gap-2">
      <Button
        variant="outline"
        size="sm"
        onClick={() => {
          setWeight(manual?.weightKg ?? undefined);
          setDims(
            order.volume?.origin === "manual" && order.volume.dimsCm
              ? [...order.volume.dimsCm]
              : [undefined, undefined, undefined],
          );
          setOpen(true);
        }}
      >
        {manual ? "Изменить вес" : "Указать вес вручную"}
      </Button>
      {manual && (
        <Button
          variant="ghost"
          size="sm"
          disabled={saving}
          onClick={() =>
            run(() => resetOrderWeight(order.id), "Ручной вес убран — цена пересчитается")
          }
        >
          Убрать ручной вес
        </Button>
      )}
      {open && (
        <Dialog open onOpenChange={(value) => !value && setOpen(false)}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Вес товара</DialogTitle>
              <DialogDescription>
                Вес ляжет на все заказы с этим товаром, прошлые и будущие, в любом цвете, и
                будет важнее найденного на сайтах. Цена в счёте пересчитается сама.
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-3 text-sm">
              <div className="whitespace-pre-wrap break-words text-muted-foreground">
                {order.description}
              </div>
              <NumberField
                label="Вес"
                suffix="кг"
                value={weight}
                onChange={setWeight}
                optional
                min={0.01}
                step={0.1}
                placeholder={`в Shipox ${formatWeight(order.weight)}`}
              />
              <div className="grid grid-cols-3 gap-2">
                {(["Длина", "Ширина", "Высота"] as const).map((label, i) => (
                  <NumberField
                    key={label}
                    label={label}
                    suffix="см"
                    value={dims[i]}
                    onChange={(value) =>
                      setDims((prev) => prev.map((v, j) => (j === i ? value : v)))
                    }
                    optional
                    min={1}
                    step={1}
                  />
                ))}
              </div>
              <div className="text-xs text-muted-foreground">
                {filled
                  ? `Объёмный вес: ${Math.ceil((filled[0] * filled[1] * filled[2]) / 5000 - 1e-9)} кг — в цену идёт, если больше фактического`
                  : partial
                    ? "Габариты: заполните все три или оставьте пустыми"
                    : "Габариты необязательны: по ним считается объёмный вес — в цену идёт, если больше фактического"}
              </div>
            </div>
            <DialogFooter>
              <DialogClose render={<Button variant="outline">Отмена</Button>} />
              <Button
                disabled={saving || weight === undefined || weight <= 0 || partial}
                onClick={() =>
                  run(
                    () => setOrderWeight(order.id, weight!, filled),
                    "Вес сохранён — цена пересчитается",
                  )
                }
              >
                {saving ? "Сохраняю…" : "Сохранить"}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )}
    </div>
  );
}

/** Подсказка: наш источник и значение из Shipox для сравнения. */
function withShipox(ours: string | null, shipox: string): string {
  return [ours, `в Shipox: ${shipox}`].filter(Boolean).join(" · ");
}

function Row({
  label,
  value,
  muted,
  strong,
  hint,
}: {
  label: string;
  value: React.ReactNode;
  muted?: boolean;
  strong?: boolean;
  hint?: string;
}) {
  return (
    <div className="flex items-start justify-between gap-4">
      <span className="shrink-0 text-muted-foreground">{label}</span>
      <span className="text-right">
        <span
          className={[
            "tabular-nums",
            strong ? "font-medium" : "",
            muted ? "text-muted-foreground" : "",
          ]
            .filter(Boolean)
            .join(" ")}
        >
          {value}
        </span>
        {hint && <span className="block text-xs text-muted-foreground">{hint}</span>}
      </span>
    </div>
  );
}
