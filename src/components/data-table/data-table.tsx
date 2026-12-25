"use client";

import { useState, type MouseEvent, type ReactNode } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  flexRender,
  getCoreRowModel,
  getPaginationRowModel,
  getSortedRowModel,
  useReactTable,
  type ColumnDef,
  type SortingState,
} from "@tanstack/react-table";
import { ArrowDown, ArrowUp, ChevronsUpDown } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { formatNumber, plural } from "@/lib/format";
import { cn } from "@/lib/utils";

interface DataTableProps<T> {
  data: T[];
  columns: ColumnDef<T, unknown>[];
  /** Начальная сортировка. */
  initialSorting?: SortingState;
  onRowClick?: (row: T) => void;
  /** Адрес строки: строка становится ссылкой, её можно открыть в новой вкладке. */
  rowHref?: (row: T) => string;
  /** Курсор навели на строку — например, чтобы заранее загрузить то, что откроется по клику. */
  onRowHover?: (row: T) => void;
  emptyMessage?: string;
  /** Строка итогов под таблицей — для сумм по колонкам. */
  footer?: ReactNode;
  pageSize?: number;
  className?: string;
}

/**
 * Таблица для реестров: сортировка, постраничный вывод и подсчёт строк.
 * Все экраны используют её, чтобы поведение таблиц нигде не расходилось.
 */
export function DataTable<T>({
  data,
  columns,
  initialSorting = [],
  onRowClick,
  rowHref,
  onRowHover,
  emptyMessage = "Нет данных за выбранный период",
  footer,
  pageSize = 25,
  className,
}: DataTableProps<T>) {
  const router = useRouter();
  const [sorting, setSorting] = useState<SortingState>(initialSorting);

  const table = useReactTable({
    data,
    columns,
    state: { sorting },
    onSortingChange: setSorting,
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
    getPaginationRowModel: getPaginationRowModel(),
    initialState: { pagination: { pageSize } },
  });

  const pageCount = table.getPageCount();

  // Клик по краю ячейки, мимо ссылки, ведёт туда же, куда ссылка.
  const openHref = (event: MouseEvent, href: string) => {
    if ((event.target as Element).closest("a")) return;
    if (event.metaKey || event.ctrlKey) window.open(href, "_blank");
    else router.push(href);
  };

  return (
    <div className={cn("space-y-3", className)}>
      <div className="overflow-x-auto rounded-lg border border-border">
        <Table>
          <TableHeader>
            {table.getHeaderGroups().map((headerGroup) => (
              <TableRow key={headerGroup.id}>
                {headerGroup.headers.map((header) => {
                  const sortable = header.column.getCanSort();
                  const sorted = header.column.getIsSorted();
                  const meta = header.column.columnDef.meta as
                    | { align?: string; className?: string }
                    | undefined;
                  const align = meta?.align;
                  return (
                    <TableHead
                      key={header.id}
                      className={cn(
                        "whitespace-nowrap",
                        align === "right" && "text-right",
                        align === "center" && "text-center",
                        meta?.className,
                      )}
                    >
                      {header.isPlaceholder ? null : sortable ? (
                        <button
                          type="button"
                          onClick={header.column.getToggleSortingHandler()}
                          className={cn(
                            "inline-flex items-center gap-1 hover:text-foreground",
                            align === "right" && "flex-row-reverse",
                          )}
                        >
                          {flexRender(header.column.columnDef.header, header.getContext())}
                          {sorted === "asc" ? (
                            <ArrowUp className="size-3" />
                          ) : sorted === "desc" ? (
                            <ArrowDown className="size-3" />
                          ) : (
                            <ChevronsUpDown className="size-3 opacity-40" />
                          )}
                        </button>
                      ) : (
                        flexRender(header.column.columnDef.header, header.getContext())
                      )}
                    </TableHead>
                  );
                })}
              </TableRow>
            ))}
          </TableHeader>
          <TableBody>
            {table.getRowModel().rows.length === 0 ? (
              <TableRow>
                <TableCell colSpan={columns.length} className="h-28 text-center text-muted-foreground">
                  {emptyMessage}
                </TableCell>
              </TableRow>
            ) : (
              table.getRowModel().rows.map((row) => {
                const href = rowHref?.(row.original);
                const onClick = href
                  ? (event: MouseEvent) => openHref(event, href)
                  : onRowClick
                    ? () => onRowClick(row.original)
                    : undefined;
                return (
                  <TableRow
                    key={row.id}
                    onClick={onClick}
                    onPointerEnter={onRowHover ? () => onRowHover(row.original) : undefined}
                    className={cn(onClick && "cursor-pointer")}
                  >
                    {row.getVisibleCells().map((cell, index) => {
                      const meta = cell.column.columnDef.meta as
                        | { align?: string; className?: string }
                        | undefined;
                      const align = meta?.align;
                      const content = flexRender(cell.column.columnDef.cell, cell.getContext());
                      return (
                        <TableCell
                          key={cell.id}
                          className={cn(
                            align === "right" && "text-right",
                            align === "center" && "text-center",
                            meta?.className,
                          )}
                        >
                          {href ? (
                            // В Tab попадает только первая ячейка строки.
                            <Link
                              href={href}
                              prefetch={false}
                              tabIndex={index === 0 ? undefined : -1}
                              className="-m-2 block p-2"
                            >
                              {content}
                            </Link>
                          ) : (
                            content
                          )}
                        </TableCell>
                      );
                    })}
                  </TableRow>
                );
              })
            )}
          </TableBody>
        </Table>
      </div>

      {footer}

      <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-muted-foreground">
        <div>
          {formatNumber(data.length)} {plural(data.length, "строка", "строки", "строк")}
        </div>
        {pageCount > 1 && (
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => table.previousPage()}
              disabled={!table.getCanPreviousPage()}
            >
              Назад
            </Button>
            <span className="tabular-nums">
              {table.getState().pagination.pageIndex + 1} / {pageCount}
            </span>
            <Button
              variant="outline"
              size="sm"
              onClick={() => table.nextPage()}
              disabled={!table.getCanNextPage()}
            >
              Вперёд
            </Button>
          </div>
        )}
      </div>
    </div>
  );
}
