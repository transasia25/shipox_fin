"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import type { ColumnDef } from "@tanstack/react-table";
import { BellOff, MessageCircle, Send, TriangleAlert } from "lucide-react";
import { toast } from "sonner";
import { DataTable } from "@/components/data-table/data-table";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { ErrorState } from "@/components/ui-kit/error-state";
import { KpiCard } from "@/components/ui-kit/kpi-card";
import { PageHeader } from "@/components/ui-kit/page-header";
import { SelectField } from "@/components/ui-kit/select-field";
import { useBackend } from "@/hooks/use-backend";
import {
  getNotificationStats,
  getTelegramAccount,
  listNotifications,
  optOutNotifications,
} from "@/lib/backend/client";
import { useSession } from "@/lib/session";
import { TelegramAccountCard } from "./telegram-account";
import type { NotificationMessage, NotificationStatus } from "@/lib/backend/types";
import {
  endOfDayISO,
  formatDateTime,
  formatNumber,
  plural,
  startOfDayISO,
  toDateInputValue,
} from "@/lib/format";

const STATUS_LABEL: Record<NotificationStatus, string> = {
  QUEUED: "в очереди",
  SENT: "ушло",
  FAILED: "не вышло",
  SKIPPED: "пропущено",
};

/** Телефон читаемо: 998901234567 → +998 90 123-45-67. */
function formatPhone(phone: string): string {
  const match = /^998(\d{2})(\d{3})(\d{2})(\d{2})$/.exec(phone);
  return match ? `+998 ${match[1]} ${match[2]}-${match[3]}-${match[4]}` : `+${phone}`;
}

/**
 * Уведомления получателям: что уходит клиентам и что не ушло.
 *
 * Экран нужен раньше самой рассылки. Пока отправка выключена, сообщения только
 * копятся — и по этому списку видно, сколько их в день, какие тексты получит
 * человек и сколько заказов отсеялось без телефона. Включать рассылку вслепую
 * нельзя: в Telegram у неё цена в виде блокировки номера.
 */
/** День в формате поля ввода даты. */
function dayValue(shiftDays = 0): string {
  return toDateInputValue(new Date(Date.now() + shiftDays * 86_400_000).toISOString());
}

/** Быстрые периоды рядом с полями дат: ими пользуются чаще, чем календарём. */
const QUICK = [
  { label: "Сегодня", from: () => dayValue(), to: () => dayValue() },
  { label: "Вчера", from: () => dayValue(-1), to: () => dayValue(-1) },
  { label: "7 дней", from: () => dayValue(-6), to: () => dayValue() },
  { label: "30 дней", from: () => dayValue(-29), to: () => dayValue() },
] as const;

export default function NotificationsPage() {
  // Свой период, а не общий период платформы: тот стоит на отчётном месяце, а
  // очередь живёт сегодняшним днём — на общем периоде экран выглядел пустым.
  const [from, setFrom] = useState(() => dayValue());
  const [to, setTo] = useState(() => dayValue());
  // «Не дошло» — не статус, а отдельный отбор: причина бывает и у снятых.
  const [status, setStatus] = useState<"" | NotificationStatus | "UNDELIVERED">("");
  const [search, setSearch] = useState("");
  const [token, setToken] = useState(0);

  // Пустое поле — граница не задана: «с 1 декабря и до сих пор» должно
  // работать, не заставляя выбирать вторую дату.
  const window = useMemo(
    () => ({
      from: from ? startOfDayISO(from) : undefined,
      to: to ? endOfDayISO(to) : undefined,
    }),
    [from, to],
  );
  const query = useMemo(() => {
    const trimmed = search.trim();
    // Длинная цифровая строка — это номер заказа, короткая — телефон.
    const digits = trimmed.replace(/\D+/g, "");
    if (!trimmed) return {};
    return digits.length >= 11 && trimmed.startsWith("9")
      ? { phone: trimmed }
      : digits.length > 9
        ? { orderNumber: trimmed }
        : { phone: trimmed };
  }, [search]);

  const session = useSession();
  // Аккаунт — доступ к Telegram целиком, поэтому карточку видит только админ.
  const isAdmin = session.status === "signed-in" && session.user.role === "ADMIN";
  const account = useBackend(
    () => (isAdmin ? getTelegramAccount() : Promise.resolve(null)),
    [isAdmin, token],
  );

  const stats = useBackend(
    () => getNotificationStats(window),
    [window.from, window.to, token],
  );
  const messages = useBackend(
    () =>
      listNotifications({
        ...window,
        ...(status === "UNDELIVERED"
          ? { undelivered: true }
          : status
            ? { status }
            : {}),
        ...query,
        limit: 500,
      }),
    [window.from, window.to, status, query.phone, query.orderNumber, token],
  );

  const rows = messages.data ?? [];
  const summary = stats.data;
  // «Не дошло» — это все строки с причиной: и сбой отправки, и скрытый номер,
  // и заказ без телефона. На экране их считают вместе, а разбирают по причине.
  const undelivered = summary?.byFailure.reduce((sum, row) => sum + row.count, 0) ?? 0;
  const optedOutCount =
    summary?.byFailure.find((row) => row.failure === "OPTED_OUT")?.count ?? 0;

  const stopWriting = async (row: NotificationMessage) => {
    try {
      const result = await optOutNotifications({ phone: row.phone, reason: "по просьбе клиента" });
      toast.success(
        result.removed > 0
          ? `${formatPhone(result.phone)} — больше не пишем, снято из очереди ${result.removed}`
          : `${formatPhone(result.phone)} — больше не пишем`,
      );
      setToken((value) => value + 1);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Не удалось записать отказ");
    }
  };

  const columns = useMemo<ColumnDef<NotificationMessage, unknown>[]>(
    () => [
      {
        id: "queuedAt",
        header: "Время",
        accessorFn: (row) => row.queuedAt,
        cell: ({ row }) => (
          <div className="whitespace-nowrap">
            <div>{formatDateTime(row.original.queuedAt)}</div>
            {row.original.sentAt && (
              <div className="text-xs text-muted-foreground">
                ушло {formatDateTime(row.original.sentAt)}
              </div>
            )}
          </div>
        ),
      },
      {
        id: "status",
        header: "Статус",
        accessorFn: (row) => row.status,
        cell: ({ row }) => {
          const { status: value } = row.original;
          return (
            <div className="space-y-0.5">
              <Badge
                variant={
                  value === "SENT"
                    ? "secondary"
                    : value === "FAILED"
                      ? "destructive"
                      : value === "SKIPPED"
                        ? "outline"
                        : "default"
                }
              >
                {STATUS_LABEL[value]}
              </Badge>

            </div>
          );
        },
      },
      {
        id: "failure",
        header: "Причина",
        accessorFn: (row) => row.error ?? "",
        cell: ({ row }) =>
          row.original.error ? (
            <span className="text-sm text-muted-foreground">{row.original.error}</span>
          ) : (
            <span className="text-muted-foreground/50">—</span>
          ),
      },
      {
        id: "recipient",
        header: "Получатель",
        accessorFn: (row) => row.recipientName ?? "",
        cell: ({ row }) => (
          <div className="space-y-0.5">
            <div>{row.original.recipientName ?? "без имени"}</div>
            <div className="text-xs whitespace-nowrap text-muted-foreground tabular-nums">
              {formatPhone(row.original.phone)}
            </div>
          </div>
        ),
      },
      {
        id: "order",
        header: "Заказ",
        accessorFn: (row) => row.orderNumber,
        cell: ({ row }) => (
          <Link
            href={`/orders/${encodeURIComponent(row.original.orderNumber)}`}
            className="tabular-nums underline-offset-2 hover:underline"
          >
            {row.original.orderNumber}
          </Link>
        ),
      },
      {
        id: "text",
        header: "Текст сообщения",
        accessorFn: (row) => row.text,
        cell: ({ row }) => (
          <p className="max-w-xl text-sm whitespace-pre-line text-muted-foreground">
            {row.original.text}
          </p>
        ),
      },
      {
        id: "actions",
        header: "",
        enableSorting: false,
        cell: ({ row }) => (
          <Button
            variant="ghost"
            size="sm"
            title="Больше не писать на этот номер"
            onClick={() => void stopWriting(row.original)}
          >
            <BellOff className="size-4" />
          </Button>
        ),
      },
    ],
    [],
  );

  return (
    <div className="space-y-5">
      <PageHeader
        title="Уведомления клиентам"
        description="Что уходит получателю в Telegram, когда заказ передан курьеру. Сообщение двуязычное, со ссылкой на отслеживание; собирается из истории заказа."
      />

      {isAdmin && (
        <TelegramAccountCard
          state={account.data}
          loading={account.loading}
          onChanged={() => setToken((value) => value + 1)}
        />
      )}

      {summary && !summary.sending && (
        <Card className="flex flex-wrap items-center gap-2 border-amber-500/40 bg-amber-500/5 p-4 text-sm">
          <TriangleAlert className="size-4 text-amber-600 dark:text-amber-400" />
          <span>
            {summary.collecting
              ? "Отправка выключена: сообщения только копятся, никому ничего не уходит."
              : "Сбор и отправка выключены: очередь не пополняется."}
          </span>
          <span className="text-muted-foreground">
            Так и задумано, пока мы смотрим объём и тексты.
          </span>
        </Card>
      )}

      {stats.error ? (
        <ErrorState message={stats.error} onRetry={stats.reload} />
      ) : !summary ? (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {Array.from({ length: 4 }).map((_, index) => (
            <Skeleton key={index} className="h-24" />
          ))}
        </div>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <KpiCard
            label="В очереди"
            value={formatNumber(summary.queued)}
            icon={<MessageCircle className="size-4" />}
            hint="по статусу «передан курьеру», одно сообщение на заказ"
          />
          <KpiCard
            label="Ушло сегодня"
            value={formatNumber(summary.sentToday)}
            icon={<Send className="size-4" />}
            hint={
              summary.waitingRetry
                ? `предел ${formatNumber(summary.dailyLimit)} в сутки · ждут повтора ${formatNumber(summary.waitingRetry)}`
                : `дневной предел ${formatNumber(summary.dailyLimit)} ${plural(summary.dailyLimit, "сообщение", "сообщения", "сообщений")}`
            }
          />
          <KpiCard
            label="Не дошло"
            value={formatNumber(undelivered)}
            tone={undelivered > 0 ? "negative" : undefined}
            icon={<TriangleAlert className="size-4" />}
            hint={
              summary.byFailure.length > 0
                ? summary.byFailure
                    .slice(0, 3)
                    .map((row) => `${row.text.toLocaleLowerCase("ru")} ${formatNumber(row.count)}`)
                    .join(" · ")
                : "все сообщения дошли"
            }
          />
          <KpiCard
            label="Знаем в Telegram"
            value={formatNumber(summary.peers?.resolved ?? 0)}
            icon={<BellOff className="size-4" />}
            hint={
              summary.runtime
                ? `без поиска ушло ${formatNumber(summary.runtime.cached)} · отказались ${formatNumber(optedOutCount)}`
                : `отказались ${formatNumber(optedOutCount)}`
            }
          />
        </div>
      )}

      <Card className="gap-3 p-4">
        <div className="flex flex-wrap items-end gap-x-4 gap-y-3">
          <div className="flex flex-col gap-1.5">
            <Label className="text-xs text-muted-foreground" htmlFor="notify-from">
              С какого дня
            </Label>
            <Input
              id="notify-from"
              type="date"
              value={from}
              max={to || undefined}
              onChange={(event) => setFrom(event.target.value)}
              className="h-8 w-40"
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label className="text-xs text-muted-foreground" htmlFor="notify-to">
              По какой
            </Label>
            <Input
              id="notify-to"
              type="date"
              value={to}
              min={from || undefined}
              onChange={(event) => setTo(event.target.value)}
              className="h-8 w-40"
            />
          </div>
          <div className="flex min-h-8 flex-wrap items-center gap-1.5">
            {QUICK.map((item) => {
              const active = from === item.from() && to === item.to();
              return (
                <Button
                  key={item.label}
                  size="sm"
                  variant={active ? "secondary" : "ghost"}
                  onClick={() => {
                    setFrom(item.from());
                    setTo(item.to());
                  }}
                >
                  {item.label}
                </Button>
              );
            })}
          </div>
          <div className="flex flex-col gap-1.5">
            <Label className="text-xs text-muted-foreground">Статус</Label>
            <SelectField
              value={status}
              onChange={(next) => setStatus(next as "" | NotificationStatus | "UNDELIVERED")}
              className="min-w-52"
              options={[
                { value: "", label: "Все" },
                { value: "UNDELIVERED", label: "Не дошло — все причины" },
                { value: "QUEUED", label: "В очереди" },
                { value: "SENT", label: "Ушло" },
                { value: "FAILED", label: "Не вышло" },
                { value: "SKIPPED", label: "Пропущено" },
              ]}
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label className="text-xs text-muted-foreground">Телефон или номер заказа</Label>
            <Input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="998901234567 или 9944522494920"
              className="h-8 w-64"
            />
          </div>
        </div>
      </Card>

      {messages.error ? (
        <ErrorState message={messages.error} onRetry={messages.reload} />
      ) : messages.loading && rows.length === 0 ? (
        <Skeleton className="h-64" />
      ) : (
        <DataTable
          data={rows}
          columns={columns}
          initialSorting={[{ id: "queuedAt", desc: true }]}
          emptyMessage="За период сообщений нет"
          pageSize={25}
        />
      )}
    </div>
  );
}
