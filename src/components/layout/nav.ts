import {
  Download,
  LayoutDashboard,
  MessageCircle,
  Package,
  PackageCheck,
  PackageSearch,
  Coins,
  Route,
  ScanBarcode,
  ScanSearch,
  Tags,
  Truck,
  TruckElectric,
  Wallet,
  UserCog,
  Users,
  type LucideIcon,
} from "lucide-react";
import type { UserRole } from "@/lib/backend/types";

/**
 * Пункты меню — только экраны с реальными данными.
 *
 * Дебиторка, реестры выплат и плечи заказа остаются в коде (ветка `/demo`), но
 * не выведены в меню: под них у бэкенда пока нет данных, и показывать
 * вымышленные цифры рядом с настоящими нельзя.
 */
/**
 * «Отправка машин» (`/transit/dispatch`) в меню намеренно нет: водителей пока
 * не назначают. Экран рабочий и открывается по прямой ссылке — `canOpen` в
 * отсутствие своего пункта берёт ближайший общий, то есть «Межгород».
 */
/** Кто видит пункт меню. Пустой список — видят все вошедшие. */
export interface NavItem {
  href: string;
  label: string;
  icon: LucideIcon;
  roles?: UserRole[];
}

const OFFICE: UserRole[] = ["ADMIN", "ACCOUNTANT", "FINANCIER", "VIEWER"];
/** Начисления курьерам: офис плюс сотрудник ПВЗ по своему региону. */
const PAYOUTS: UserRole[] = [...OFFICE, "BRANCH"];
const TRANSIT: UserRole[] = ["ADMIN", "DISPATCHER", "VIEWER"];
const WAREHOUSE: UserRole[] = ["ADMIN", "DISPATCHER", "STOREKEEPER"];

export const NAV: NavItem[] = [
  // На дашборде состояние выгрузок и последние файлы — это работа офиса.
  {
    href: "/dashboard",
    label: "Дашборд",
    icon: LayoutDashboard,
    roles: ["ADMIN", "ACCOUNTANT", "FINANCIER", "DISPATCHER", "VIEWER"],
  },
  // Сотруднику ПВЗ заказы не показываем: в карточке видны цены клиентов.
  {
    href: "/orders",
    label: "Заказы",
    icon: Package,
    roles: ["ADMIN", "ACCOUNTANT", "FINANCIER", "DISPATCHER", "STOREKEEPER", "VIEWER"],
  },
  { href: "/warehouse/receive", label: "Приёмка на складе", icon: ScanBarcode, roles: WAREHOUSE },
  { href: "/warehouse/transit", label: "Отправка в транзит", icon: PackageCheck, roles: WAREHOUSE },
  { href: "/warehouse/scans", label: "История действий", icon: ScanSearch, roles: WAREHOUSE },
  // Что лежит на сортировке — нужно и складу, и диспетчеру, и офису.
  {
    href: "/warehouse/sorting",
    label: "Склад: что лежит",
    icon: PackageSearch,
    roles: ["ADMIN", "DISPATCHER", "STOREKEEPER", "ACCOUNTANT", "FINANCIER", "VIEWER"],
  },
  {
    href: "/couriers",
    label: "Курьеры",
    icon: Truck,
    roles: ["ADMIN", "ACCOUNTANT", "FINANCIER", "DISPATCHER", "STOREKEEPER", "VIEWER"],
  },
  { href: "/courier-payouts", label: "Начисления курьерам", icon: Wallet, roles: PAYOUTS },
  { href: "/courier-tariffs", label: "Тарифы курьеров", icon: Coins, roles: OFFICE },
  { href: "/transit", label: "Межгород", icon: Route, roles: TRANSIT },
  { href: "/carriers", label: "Перевозчики", icon: TruckElectric, roles: TRANSIT },
  { href: "/clients", label: "Клиенты и расчёты", icon: Users, roles: OFFICE },
  // Цены клиентов: только офису, как и расчёты с клиентами.
  { href: "/client-tariffs", label: "Тарифы клиентов", icon: Tags, roles: OFFICE },
  // Уведомления получателям: тексты видит офис, а диспетчер — потому что по
  // ним звонят, когда курьер «уже везёт», а клиента нет на месте.
  {
    href: "/notifications",
    label: "Уведомления",
    icon: MessageCircle,
    roles: ["ADMIN", "ACCOUNTANT", "FINANCIER", "DISPATCHER", "VIEWER"],
  },
  { href: "/exports", label: "Выгрузки", icon: Download, roles: OFFICE },
  { href: "/users", label: "Пользователи", icon: UserCog, roles: ["ADMIN"] },
];

/** Пункты, доступные роли: меню и проверка прямых ссылок берут их отсюда. */
export function navFor(role: UserRole | null | undefined): NavItem[] {
  if (!role) return [];
  return NAV.filter((item) => !item.roles || item.roles.includes(role));
}

/** Экран, с которого роль начинает рабочий день. */
const HOME: Partial<Record<UserRole, string>> = {
  STOREKEEPER: "/warehouse/receive",
  // Машины пока не назначают, диспетчер начинает со статистики межгорода.
  DISPATCHER: "/transit",
};

/** Куда вести после входа: рабочий экран роли, иначе первый доступный. */
export function homeFor(role: UserRole | null | undefined): string {
  if (!role) return "/login";
  return HOME[role] ?? navFor(role)[0]?.href ?? "/login";
}

/** Открыт ли экран этой роли — по тому же списку, что и меню. */
export function canOpen(pathname: string, role: UserRole | null | undefined): boolean {
  const item = [...NAV]
    .sort((a, b) => b.href.length - a.href.length)
    .find((entry) => isNavActive(pathname, entry.href));
  if (!item) return true;
  return navFor(role).includes(item);
}

export function isNavActive(pathname: string, href: string): boolean {
  const matches = (item: string) => pathname === item || pathname.startsWith(`${item}/`);
  if (!matches(href)) return false;
  // Побеждает более точный пункт: на `/transit/dispatch` подсвечивается
  // «Отправка машин», а не «Межгород».
  return !NAV.some(
    (item) => item.href !== href && item.href.length > href.length && matches(item.href),
  );
}
