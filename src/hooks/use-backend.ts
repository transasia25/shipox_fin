"use client";

import { useCallback, useEffect, useState } from "react";
import { ApiError } from "@/lib/backend/client";

interface Loaded<T> {
  /** Ключ запроса, которому соответствуют данные. */
  key: string;
  data: T | null;
  error: string | null;
}

/**
 * Загрузка данных из бэкенда.
 *
 * Ошибка не глотается: если API недоступен или ответил отказом, экран
 * показывает причину, а не пустую таблицу — иначе «заказов нет» и «бэкенд не
 * запущен» выглядели бы одинаково.
 *
 * Состояние загрузки выводится из того, совпадает ли ключ уже полученных
 * данных с текущим, а не переключается вручную в начале эффекта: так нет
 * лишнего рендера на каждый запрос.
 */
export function useBackend<T>(load: (signal: AbortSignal) => Promise<T>, deps: unknown[]) {
  const [reloadToken, setReloadToken] = useState(0);
  const key = `${JSON.stringify(deps)}#${reloadToken}`;
  const [loaded, setLoaded] = useState<Loaded<T>>({ key: "", data: null, error: null });

  useEffect(() => {
    let cancelled = false;
    const controller = new AbortController();

    load(controller.signal)
      .then((data) => {
        if (!cancelled) setLoaded({ key, data, error: null });
      })
      .catch((error: unknown) => {
        if (cancelled) return;
        if ((error as Error)?.name === "AbortError") return;
        const message =
          error instanceof ApiError
            ? error.message
            : ((error as Error)?.message ?? "Неизвестная ошибка");
        setLoaded({ key, data: null, error: message });
      });

    return () => {
      controller.abort();
      cancelled = true;
    };
    // `load` — новая функция на каждый рендер, поэтому в зависимости не идёт:
    // перезапрос определяется явным списком deps и кнопкой «повторить».
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  const reload = useCallback(() => setReloadToken((value) => value + 1), []);

  return {
    data: loaded.key === key ? loaded.data : null,
    error: loaded.key === key ? loaded.error : null,
    loading: loaded.key !== key,
    reload,
  };
}
