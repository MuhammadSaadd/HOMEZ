import { Bean, Coffee, HeartPulse, Sparkles, UtensilsCrossed, Wrench, type LucideIcon } from 'lucide-react';

/** One icon per department slug (shared by the homepage strip and the categories page). */
export const DEPARTMENT_ICONS: Record<string, LucideIcon> = {
  'small-appliances': Sparkles,
  coffee: Bean,
  'coffee-machines': Coffee,
  'kitchen-appliances': UtensilsCrossed,
  'personal-care': HeartPulse,
  'health-care': HeartPulse,
  'spare-parts': Wrench,
};

export function departmentIcon(slug: string): LucideIcon {
  return DEPARTMENT_ICONS[slug] ?? Sparkles;
}
