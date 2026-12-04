"use client";

import { useState } from "react";
import { CheckCircle2, LogOut, Send, TriangleAlert, Users } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Skeleton } from "@/components/ui/skeleton";
import {
  connectTelegram,
  disconnectTelegram,
  setTelegramSending,
  submitTelegramCode,
  submitTelegramPassword,
  syncTelegramPeers,
} from "@/lib/backend/client";
import type { TelegramAccountState } from "@/lib/backend/types";
import { formatDateTime } from "@/lib/format";

/** На каком шаге вход: ключи и номер → код → пароль. */
type Step = "form" | "code" | "password";

/**
 * Аккаунт Telegram, с которого уходят сообщения.
 *
 * Подключение сделано экраном, а не настройкой сервера, по простой причине:
 * вход требует кода, который Telegram присылает в момент подключения, и живёт
 * он считаные минуты. Значит, человек должен ввести его сам — и тогда же
 * увидеть, подключилось или нет.
 *
 * Ни код, ни пароль нигде не сохраняются: они нужны один раз. Строка входа
 * ложится в базу на сервере и наружу не возвращается — экран знает только, что
 * аккаунт подключён.
 */
export function TelegramAccountCard({
  state,
  loading,
  onChanged,
}: {
  state: TelegramAccountState | null;
  loading: boolean;
  /** Состояние поменялось — страница перечитывает сводку и очередь. */
  onChanged: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [syncing, setSyncing] = useState(false);

  if (loading && !state) return <Skeleton className="h-24" />;
  if (!state) return null;

  // Две независимые остановки: отправка и поиск людей по номеру. Кончилась
  // квота поиска — тем, кого уже нашли, сообщения идут по-прежнему, и путать
  // это с «всё встало» нельзя.
  const paused = (until: string | null) => (until ? new Date(until) > new Date() : false);
  const sendPaused = paused(state.sendPausedUntil);
  const resolvePaused = paused(state.resolvePausedUntil);
  // Путей поиска два, и ограничивают их раздельно: пока открыт хотя бы один,
  // очередь двигается. Одна общая строка однажды скрыла, что встало всё.
  const bookPaused = paused(state.importPausedUntil);

  return (
    <>
      <Card className="gap-3 p-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-base font-medium">Аккаунт Telegram</span>
              {state.connected ? (
                <Badge variant="secondary">
                  <CheckCircle2 className="size-3.5" />
                  {state.username ? `@${state.username}` : (state.phone ?? "подключён")}
                </Badge>
              ) : (
                <Badge variant="outline">не подключён</Badge>
              )}
              {state.connected && state.sendingEnabled && !sendPaused && (
                <Badge>
                  <Send className="size-3.5" />
                  отправляет
                </Badge>
              )}
              {sendPaused && <Badge variant="destructive">отправка остановлена</Badge>}
              {resolvePaused && !sendPaused && (
                <Badge variant="outline">прямой поиск по номеру на паузе</Badge>
              )}
              {bookPaused && !sendPaused && (
                <Badge variant="outline">адресная книга исчерпана</Badge>
              )}
            </div>
            <p className="text-sm text-muted-foreground">
              {state.connected
                ? `Подключён ${state.connectedAt ? formatDateTime(state.connectedAt) : ""}${
                    state.connectedBy ? ` · ${state.connectedBy}` : ""
                  }`
                : "С этого аккаунта уходят сообщения получателям. Нужен отдельный корпоративный номер и двухэтапная аутентификация."}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {state.connected && (
              <label className="flex cursor-pointer items-center gap-2 text-sm">
                <Switch
                  checked={state.sendingEnabled}
                  onCheckedChange={async (checked) => {
                    try {
                      await setTelegramSending(checked === true);
                      toast.success(checked ? "Отправка включена" : "Отправка остановлена");
                      onChanged();
                    } catch (error) {
                      toast.error(
                        error instanceof Error ? error.message : "Не удалось переключить отправку",
                      );
                    }
                  }}
                />
                Отправлять сообщения
              </label>
            )}
            {state.connected && (
              <Button
                variant="outline"
                disabled={syncing}
                title="Перенести в память тех, кого аккаунт уже знает: контакты и переписки. Квота поиска не тратится."
                onClick={async () => {
                  setSyncing(true);
                  try {
                    const result = await syncTelegramPeers();
                    toast.success(
                      `В памяти знакомых: ${result.saved}. Им сообщения уходят без поиска по номеру.`,
                    );
                    onChanged();
                  } catch (error) {
                    toast.error(
                      error instanceof Error ? error.message : "Не удалось прочитать контакты",
                    );
                  } finally {
                    setSyncing(false);
                  }
                }}
              >
                <Users className="size-4" />
                Знакомые
              </Button>
            )}
            <Button variant={state.connected ? "outline" : "default"} onClick={() => setOpen(true)}>
              {state.connected ? "Подключить заново" : "Подключить аккаунт"}
            </Button>
            {state.connected && (
              <Button
                variant="ghost"
                size="icon-sm"
                title="Отключить аккаунт"
                onClick={async () => {
                  try {
                    await disconnectTelegram();
                    toast.success("Аккаунт отключён");
                    onChanged();
                  } catch (error) {
                    toast.error(
                      error instanceof Error ? error.message : "Не удалось отключить аккаунт",
                    );
                  }
                }}
              >
                <LogOut className="size-4" />
              </Button>
            )}
          </div>
        </div>

        {state.sendLastError && (
          <div className="flex items-start gap-2 rounded-lg border border-destructive/40 bg-destructive/5 px-3 py-2 text-sm">
            <TriangleAlert className="mt-0.5 size-4 shrink-0 text-destructive" />
            <div>
              <div>{state.sendLastError}</div>
              {sendPaused && state.sendPausedUntil && (
                <div className="text-muted-foreground">
                  Отправка молчит до {formatDateTime(state.sendPausedUntil)}. Сообщения из очереди
                  не потеряны.
                </div>
              )}
            </div>
          </div>
        )}

        {state.resolveLastError && (
          <div className="flex items-start gap-2 rounded-lg border border-border bg-muted/40 px-3 py-2 text-sm">
            <TriangleAlert className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
            <div>
              <div>Прямой поиск по номеру: {state.resolveLastError}</div>
              <div className="text-muted-foreground">
                {resolvePaused && state.resolvePausedUntil
                  ? `Не ищем до ${formatDateTime(state.resolvePausedUntil)}. Тем, кого уже знаем, сообщения уходят по-прежнему.`
                  : "Прямой поиск работает."}
              </div>
            </div>
          </div>
        )}

        {state.importLastError && (
          <div className="flex items-start gap-2 rounded-lg border border-border bg-muted/40 px-3 py-2 text-sm">
            <TriangleAlert className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
            <div>
              <div>Адресная книга: {state.importLastError}</div>
              <div className="text-muted-foreground">
                {bookPaused && state.importPausedUntil
                  ? `Второй путь поиска закрыт до ${formatDateTime(state.importPausedUntil)}. Прямой поиск по номеру при этом продолжает работать.`
                  : "Второй путь поиска доступен."}
              </div>
            </div>
          </div>
        )}

        {state.peersSyncedAt && (
          <p className="text-xs text-muted-foreground">
            Знакомые аккаунта перенесены в память {formatDateTime(state.peersSyncedAt)} — им
            сообщения уходят без обращения к поиску.
          </p>
        )}
      </Card>

      <ConnectDialog
        open={open}
        onOpenChange={setOpen}
        onConnected={() => {
          setOpen(false);
          onChanged();
        }}
      />
    </>
  );
}

/** Три шага входа в одном окне: ключи и номер, код, пароль. */
function ConnectDialog({
  open,
  onOpenChange,
  onConnected,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onConnected: () => void;
}) {
  const [step, setStep] = useState<Step>("form");
  const [busy, setBusy] = useState(false);
  const [apiId, setApiId] = useState("");
  const [apiHash, setApiHash] = useState("");
  const [phone, setPhone] = useState("");
  const [code, setCode] = useState("");
  const [password, setPassword] = useState("");

  const fail = (error: unknown) =>
    toast.error(error instanceof Error ? error.message : "Не удалось продолжить");

  const requestCode = async () => {
    setBusy(true);
    try {
      await connectTelegram({ apiId: Number(apiId), apiHash: apiHash.trim(), phone: phone.trim() });
      setStep("code");
      toast.success("Код отправлен — он придёт в Telegram на этот номер");
    } catch (error) {
      fail(error);
    } finally {
      setBusy(false);
    }
  };

  const sendCode = async () => {
    setBusy(true);
    try {
      const result = await submitTelegramCode(code.trim());
      if (result.step === "password") {
        setStep("password");
        toast.info("Нужен пароль двухэтапной аутентификации");
        return;
      }
      toast.success("Аккаунт подключён");
      onConnected();
    } catch (error) {
      fail(error);
    } finally {
      setBusy(false);
    }
  };

  const sendPassword = async () => {
    setBusy(true);
    try {
      await submitTelegramPassword(password);
      toast.success("Аккаунт подключён");
      onConnected();
    } catch (error) {
      fail(error);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        onOpenChange(next);
        if (!next) {
          // Код и пароль в состоянии не держим дольше нужного.
          setStep("form");
          setCode("");
          setPassword("");
        }
      }}
    >
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Подключение аккаунта Telegram</DialogTitle>
          <DialogDescription>
            {step === "form" &&
              "Ключи приложения берутся на my.telegram.org под этим же номером: API development tools → создать приложение."}
            {step === "code" &&
              "Код пришёл в приложение Telegram на этом номере, а если оно нигде не открыто — по SMS. Он живёт несколько минут."}
            {step === "password" &&
              "На аккаунте включена двухэтапная аутентификация — введите её пароль. Нигде не сохраняется."}
          </DialogDescription>
        </DialogHeader>

        {step === "form" && (
          <div className="space-y-3">
            <div className="space-y-1.5">
              <Label htmlFor="tg-api-id">api_id</Label>
              <Input
                id="tg-api-id"
                inputMode="numeric"
                value={apiId}
                onChange={(event) => setApiId(event.target.value)}
                placeholder="1234567"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="tg-api-hash">api_hash</Label>
              <Input
                id="tg-api-hash"
                value={apiHash}
                onChange={(event) => setApiHash(event.target.value)}
                placeholder="32 символа"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="tg-phone">Номер аккаунта</Label>
              <Input
                id="tg-phone"
                value={phone}
                onChange={(event) => setPhone(event.target.value)}
                placeholder="+998 90 123-45-67"
              />
            </div>
          </div>
        )}

        {step === "code" && (
          <div className="space-y-1.5">
            <Label htmlFor="tg-code">Код из Telegram</Label>
            <Input
              id="tg-code"
              inputMode="numeric"
              autoComplete="one-time-code"
              value={code}
              onChange={(event) => setCode(event.target.value)}
              placeholder="12345"
            />
          </div>
        )}

        {step === "password" && (
          <div className="space-y-1.5">
            <Label htmlFor="tg-password">Пароль двухэтапной аутентификации</Label>
            <Input
              id="tg-password"
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
            />
          </div>
        )}

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={busy}>
            Отмена
          </Button>
          {step === "form" && (
            <Button
              onClick={() => void requestCode()}
              disabled={busy || !apiId.trim() || !apiHash.trim() || !phone.trim()}
            >
              Запросить код
            </Button>
          )}
          {step === "code" && (
            <Button onClick={() => void sendCode()} disabled={busy || code.trim().length < 4}>
              Войти
            </Button>
          )}
          {step === "password" && (
            <Button onClick={() => void sendPassword()} disabled={busy || password.length < 1}>
              Подтвердить
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
