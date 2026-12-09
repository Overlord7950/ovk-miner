import { cn } from "@/lib/utils";
import { isVipActive } from "@/lib/donate/catalog";

export function PixelGem({ size = 16, className }: { size?: number; className?: string }) {
  return (
    <svg viewBox="0 0 12 12" width={size} height={size} className={cn("pxi-gem", className)} shapeRendering="crispEdges" aria-hidden>
      <rect x="3" y="1" width="6" height="1" className="g-o" />
      <rect x="2" y="2" width="1" height="1" className="g-o" />
      <rect x="9" y="2" width="1" height="1" className="g-o" />
      <rect x="1" y="3" width="1" height="2" className="g-o" />
      <rect x="10" y="3" width="1" height="2" className="g-o" />
      <rect x="2" y="5" width="1" height="1" className="g-o" />
      <rect x="9" y="5" width="1" height="1" className="g-o" />
      <rect x="3" y="6" width="1" height="1" className="g-o" />
      <rect x="8" y="6" width="1" height="1" className="g-o" />
      <rect x="4" y="7" width="1" height="1" className="g-o" />
      <rect x="7" y="7" width="1" height="1" className="g-o" />
      <rect x="5" y="8" width="2" height="1" className="g-o" />
      <rect x="3" y="2" width="6" height="1" className="g-a" />
      <rect x="2" y="3" width="8" height="2" className="g-b" />
      <rect x="3" y="5" width="6" height="1" className="g-b" />
      <rect x="4" y="6" width="4" height="1" className="g-c" />
      <rect x="5" y="7" width="2" height="1" className="g-c" />
      <rect x="7" y="3" width="3" height="2" className="g-c" />
      <rect x="3" y="3" width="1" height="1" className="g-h" />
    </svg>
  );
}

export function PixelChest({ color = "cyan", className }: { color?: string; className?: string }) {
  const style = {
    "--lb-color": `var(--px-${color})`,
    "--lb-color-dk": `var(--px-${color}-dk)`,
  } as React.CSSProperties;
  return (
    <svg viewBox="0 0 16 16" className={cn("lb-chest", className)} style={style} shapeRendering="crispEdges" aria-hidden>
      <rect x="1" y="3" width="14" height="12" className="c-o" />
      <rect x="2" y="4" width="12" height="4" className="c-lid" />
      <rect x="2" y="9" width="12" height="5" className="c-body" />
      <rect x="2" y="4" width="12" height="1" className="c-hi" />
      <rect x="2" y="8" width="12" height="1" className="c-o" />
      <rect x="7" y="7" width="2" height="4" className="c-gold" />
      <rect x="7" y="9" width="2" height="1" className="c-o" />
      <rect x="2" y="4" width="1" height="10" className="c-gold" />
      <rect x="13" y="4" width="1" height="10" className="c-gold" />
    </svg>
  );
}

export function VipBadge({ vipUntil, className, showOff = false }: { vipUntil: string | null | undefined; className?: string; showOff?: boolean }) {
  const active = isVipActive(vipUntil);
  if (!active && !showOff) return null;
  const title = active ? `VIP до ${new Date(vipUntil as string).toLocaleString("ru-RU")}` : "VIP не активен";
  return (
    <span className={cn("dn-vip", !active && "dn-vip-off", className)} title={title}>
      VIP
    </span>
  );
}
