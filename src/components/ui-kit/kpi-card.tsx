import type { ReactNode } from "react";
import { Card } from "@/components/ui/card";
import { cn } from "@/lib/utils";

export function KpiCard({
  label,
  value,
  hint,
  tone = "default",
  icon,
}: {
  label: string;
  value: string;
  hint?: string;
  tone?: "default" | "positive" | "negative" | "warning";
  icon?: ReactNode;
}) {
  const toneClass = {
    default: "text-foreground",
    positive: "text-emerald-600 dark:text-emerald-400",
    negative: "text-destructive",
    warning: "text-amber-600 dark:text-amber-400",
  }[tone];

  return (
    <Card className="gap-2 p-4">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
          {label}
        </span>
        {icon && <span className="text-muted-foreground">{icon}</span>}
      </div>
      {/* Длинные суммы показываются целиком: «12 437 500 сум» в четверти ширины
          не помещается крупным кеглем, поэтому он на ступень мельче. Обрезать
          или сокращать нельзя — цифры и есть смысл плитки. */}
      <div
        className={cn(
          "font-semibold tabular-nums",
          value.length > 13 ? "text-xl" : "text-2xl",
          toneClass,
        )}
      >
        {value}
      </div>
      {hint && <div className="text-xs text-muted-foreground">{hint}</div>}
    </Card>
  );
}
