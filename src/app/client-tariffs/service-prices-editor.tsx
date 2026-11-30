"use client";

import { Plus, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import type { CalculatorCity } from "@/lib/backend/types";
import { formatNumber, formatPrice } from "@/lib/format";
import { cn } from "@/lib/utils";
import {
  examples,
  parseSteps,
  rowKey,
  stepLabel,
  stepRow,
  type RouteRow,
  type ServicePricesDraft,
  type StepRow,
} from "./service-prices";
import type { ZoneHint } from "./zones";

/**
 * Цены услуги своими шагами: шаги веса по зонам и отдельные цены для пар
 * городов. Для договоров, которые не ложатся на сетку «1–20 кг»: «до 30 кг —
 * одна цена, до 55 — другая», «Ташкент — отдельно».
 */
export function ServicePricesEditor({
  draft,
  onChange,
  serviceName,
  hints,
  cities,
  citiesError,
}: {
  draft: ServicePricesDraft;
  onChange: (draft: ServicePricesDraft) => void;
  serviceName: string;
  hints: Map<number, ZoneHint>;
  cities: CalculatorCity[] | null;
  citiesError: string | null;
}) {
  const update = (patch: Partial<ServicePricesDraft>) => onChange({ ...draft, ...patch });
  const setSame = (same: boolean) => {
    if (same === draft.sameForAllZones) return;
    if (same) {
      const source = draft.zones.find((zone) => zone.enabled)?.steps ?? draft.common;
      update({ sameForAllZones: true, common: copySteps(source) });
    } else {
      update({
        sameForAllZones: false,
        zones: draft.zones.map((zone) => ({ ...zone, enabled: true, steps: copySteps(draft.common) })),
      });
    }
  };
  const updateZone = (zone: number, patch: { enabled?: boolean; steps?: StepRow[] }) =>
    update({ zones: draft.zones.map((item) => (item.zone === zone ? { ...item, ...patch } : item)) });
  const updateRoute = (key: string, patch: Partial<RouteRow>) =>
    update({ routes: draft.routes.map((route) => (route.key === key ? { ...route, ...patch } : route)) });

  return (
    <div className="space-y-4">
      <section className="space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="text-sm font-medium">По зонам</div>
            <p className="text-xs text-muted-foreground">Зона зависит от хабов отправителя и получателя.</p>
          </div>
          <div className="flex gap-1" role="radiogroup" aria-label={`${serviceName}: шаги по зонам`}>
            <Button
              size="sm"
              role="radio"
              aria-checked={draft.sameForAllZones}
              variant={draft.sameForAllZones ? "secondary" : "ghost"}
              onClick={() => setSame(true)}
            >
              Одинаково во всех зонах
            </Button>
            <Button
              size="sm"
              role="radio"
              aria-checked={!draft.sameForAllZones}
              variant={!draft.sameForAllZones ? "secondary" : "ghost"}
              onClick={() => setSame(false)}
            >
              По каждой зоне
            </Button>
          </div>
        </div>

        {draft.sameForAllZones ? (
          <div className="rounded-lg border border-border p-3">
            <StepsEditor label={`${serviceName}, все зоны`} rows={draft.common} onChange={(common) => update({ common })} />
          </div>
        ) : (
          <div className="divide-y divide-border rounded-lg border border-border">
            {draft.zones.map((zone) => (
              <div key={zone.zone} className="space-y-2 p-3">
                <label className="flex items-start gap-2 text-sm">
                  <Checkbox
                    className="mt-0.5"
                    checked={zone.enabled}
                    onCheckedChange={(next) => updateZone(zone.zone, { enabled: next === true })}
                  />
                  <span>
                    <span className="font-medium">Зона {zone.zone}</span>
                    {hints.get(zone.zone) && (
                      <span className="text-xs text-muted-foreground"> — {hints.get(zone.zone)!.title}</span>
                    )}
                    {!zone.enabled && <span className="text-xs text-muted-foreground"> · без цены</span>}
                  </span>
                </label>
                {zone.enabled && (
                  <StepsEditor
                    label={`${serviceName}, зона ${zone.zone}`}
                    rows={zone.steps}
                    onChange={(steps) => updateZone(zone.zone, { steps })}
                  />
                )}
              </div>
            ))}
          </div>
        )}
      </section>

      <section className="space-y-2">
        <div>
          <div className="text-sm font-medium">Отдельно по маршрутам</div>
          <p className="text-xs text-muted-foreground">
            Цена пары городов перекрывает зону. Например, Ташкент → Ташкент отдельно: в зону 0 входит ещё и Ташкент →
            Чирчик.
          </p>
        </div>
        {draft.routes.length > 0 && (
          <div className="divide-y divide-border rounded-lg border border-border">
            {draft.routes.map((route, index) => (
              <div key={route.key} className="space-y-2 p-3">
                <div className="flex flex-wrap items-center gap-2 text-sm">
                  <span className="text-xs text-muted-foreground">Маршрут {index + 1}</span>
                  <CitySelect
                    label={`${serviceName}, маршрут ${index + 1}: откуда`}
                    cities={cities}
                    value={route.fromCityId}
                    onChange={(fromCityId) => updateRoute(route.key, { fromCityId })}
                  />
                  <span aria-hidden>→</span>
                  <CitySelect
                    label={`${serviceName}, маршрут ${index + 1}: куда`}
                    cities={cities}
                    value={route.toCityId}
                    onChange={(toCityId) => updateRoute(route.key, { toCityId })}
                  />
                  <Button
                    size="icon-sm"
                    variant="ghost"
                    aria-label={`${serviceName}: убрать маршрут ${index + 1}`}
                    className="ml-auto"
                    onClick={() => update({ routes: draft.routes.filter((item) => item.key !== route.key) })}
                  >
                    <X className="size-4" />
                  </Button>
                </div>
                <StepsEditor
                  label={`${serviceName}, маршрут ${index + 1}`}
                  rows={route.steps}
                  onChange={(steps) => updateRoute(route.key, { steps })}
                />
              </div>
            ))}
          </div>
        )}
        {citiesError && <p className="text-xs text-destructive">Города не загрузились: {citiesError}</p>}
        <Button
          size="sm"
          variant="outline"
          onClick={() =>
            update({ routes: [...draft.routes, { key: rowKey(), fromCityId: null, toCityId: null, steps: [stepRow(1)] }] })
          }
        >
          <Plus className="size-4" />
          Добавить маршрут
        </Button>
      </section>
    </div>
  );
}

function copySteps(rows: StepRow[]): StepRow[] {
  return rows.map((row) => ({ ...row, key: rowKey() }));
}

/** Шаги веса: «с N кг» — цена — доплата за каждый следующий кг; под ними — как это посчитается. */
function StepsEditor({ label, rows, onChange }: { label: string; rows: StepRow[]; onChange: (rows: StepRow[]) => void }) {
  const parsed = parseSteps(rows);
  const set = (key: string, patch: Partial<StepRow>) =>
    onChange(rows.map((row) => (row.key === key ? { ...row, ...patch } : row)));
  const addStep = () => {
    const last = Number(rows[rows.length - 1]?.weightText);
    onChange([...rows, stepRow(Number.isInteger(last) && last >= 1 ? last + 10 : null, null, 0)]);
  };

  return (
    <div className="space-y-2">
      <div className="grid grid-cols-[5.5rem_1fr_1fr_2rem] items-center gap-x-2 gap-y-1.5 text-xs text-muted-foreground">
        <span>С какого кг</span>
        <span>Цена</span>
        <span>+ за каждый следующий кг</span>
        <span />
        {rows.map((row, index) => (
          <StepFields
            key={row.key}
            label={`${label}, шаг ${index + 1}`}
            row={row}
            first={index === 0}
            onChange={(patch) => set(row.key, patch)}
            onRemove={rows.length > 1 && index > 0 ? () => onChange(rows.filter((item) => item.key !== row.key)) : null}
          />
        ))}
      </div>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <Button size="sm" variant="ghost" className="h-7 px-2 text-xs" onClick={addStep}>
          <Plus className="size-3.5" />
          Шаг веса
        </Button>
        {parsed.error ? (
          rows.some((row) => row.priceText !== "") && <span className="text-xs text-destructive">{parsed.error}</span>
        ) : (
          <span className="text-xs text-muted-foreground tabular-nums">
            {examples(parsed.steps)
              .map((item) => `${formatNumber(item.weight)} кг — ${formatPrice(item.price)}`)
              .join(" · ")}
          </span>
        )}
      </div>
      {!parsed.error && parsed.steps.length > 1 && (
        <ul className="space-y-0.5 text-xs text-muted-foreground">
          {parsed.steps.map((_, index) => (
            <li key={index}>{stepLabel(parsed.steps, index)}</li>
          ))}
        </ul>
      )}
      {!parsed.error && parsed.steps.length === 1 && (
        <p className="text-xs text-muted-foreground">{stepLabel(parsed.steps, 0)}</p>
      )}
    </div>
  );
}

function StepFields({
  label,
  row,
  first,
  onChange,
  onRemove,
}: {
  label: string;
  row: StepRow;
  first: boolean;
  onChange: (patch: Partial<StepRow>) => void;
  onRemove: (() => void) | null;
}) {
  const field = "h-8 text-right text-sm tabular-nums";
  return (
    <>
      <Input
        aria-label={`${label}: с какого кг`}
        inputMode="numeric"
        value={row.weightText}
        disabled={first}
        title={first ? "Первый шаг — всегда с 1 кг: иначе лёгкие заказы останутся без цены" : undefined}
        onChange={(event) => onChange({ weightText: event.target.value.replace(/\D/g, "") })}
        className={field}
      />
      <Input
        aria-label={`${label}: цена`}
        inputMode="decimal"
        value={row.priceText}
        placeholder="40 000"
        onChange={(event) => onChange({ priceText: event.target.value })}
        className={field}
      />
      <Input
        aria-label={`${label}: доплата за каждый следующий кг`}
        inputMode="decimal"
        value={row.extraText}
        placeholder="0"
        onChange={(event) => onChange({ extraText: event.target.value })}
        className={field}
      />
      {onRemove ? (
        <Button size="icon-sm" variant="ghost" aria-label={`${label}: убрать`} onClick={onRemove}>
          <X className="size-4" />
        </Button>
      ) : (
        <span />
      )}
    </>
  );
}

const SELECT_CLASS =
  "h-8 min-w-40 flex-1 rounded-lg border border-input bg-transparent px-2.5 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 dark:bg-input/30";

/** Город калькулятора: хабы сверху — их выбирают чаще всего. */
function CitySelect({
  label,
  cities,
  value,
  onChange,
}: {
  label: string;
  cities: CalculatorCity[] | null | undefined;
  value: number | null;
  onChange: (id: number | null) => void;
}) {
  const hubs = (cities ?? []).filter((city) => city.isHub);
  const others = (cities ?? []).filter((city) => !city.isHub);
  return (
    <select
      aria-label={label}
      value={value ?? ""}
      onChange={(event) => onChange(event.target.value ? Number(event.target.value) : null)}
      className={cn(SELECT_CLASS, value === null && "text-muted-foreground")}
    >
      <option value="">{cities ? "Город…" : "Загружаю города…"}</option>
      {hubs.length > 0 && (
        <optgroup label="Хабы">
          {hubs.map((city) => (
            <option key={city.id} value={city.id}>
              {city.name}
            </option>
          ))}
        </optgroup>
      )}
      {others.length > 0 && (
        <optgroup label="Остальные города">
          {others.map((city) => (
            <option key={city.id} value={city.id}>
              {city.name}
            </option>
          ))}
        </optgroup>
      )}
    </select>
  );
}
