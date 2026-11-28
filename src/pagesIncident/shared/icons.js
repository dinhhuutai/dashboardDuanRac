// Icon loại sự cố — tên lưu ở sc_Categories.icon. Danh sách cố định, khớp rules.ICONS ở backend
// (import từng icon — không import cả bộ lucide).
import {
  AppWindow, Building2, CircleHelp, Cog, Droplets, Flame, Monitor, Printer, ShieldAlert, Truck, Wifi, Wind, Wrench, Zap,
} from "lucide-react";

export const CATEGORY_ICONS = {
  monitor: Monitor,
  wifi: Wifi,
  app: AppWindow,
  printer: Printer,
  cog: Cog,
  zap: Zap,
  droplets: Droplets,
  wind: Wind,
  building: Building2,
  shield: ShieldAlert,
  truck: Truck,
  flame: Flame,
  wrench: Wrench,
  help: CircleHelp,
};

export const iconOf = (name) => CATEGORY_ICONS[name] || CircleHelp;
