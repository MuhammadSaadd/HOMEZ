import {
  Blinds,
  Coffee,
  Headphones,
  Home,
  LucideIcon,
  Package,
  Sparkles,
  Wrench,
  Microwave,
  GlassWater,
  Wind,
  Heater,
} from 'lucide-react';

const icons: Record<string, LucideIcon> = {
  coffee: Coffee,
  kettle: GlassWater,
  microwave: Microwave,
  grill: Heater,
  blender: GlassWater,
  iron: Heater,
  vacuum: Wind,
  dispenser: GlassWater,
  accessories: Package,
  home: Home,
  'small-appliance': Blinds,
  'personal-care': Sparkles,
  tools: Wrench,
  audio: Headphones,
};

interface RetailIconProps {
  name: string;
  className?: string;
  size?: number;
}

export default function RetailIcon({ name, className, size = 40 }: RetailIconProps) {
  const Icon = icons[name] ?? Package;
  return <Icon size={size} className={className} strokeWidth={1.8} />;
}
