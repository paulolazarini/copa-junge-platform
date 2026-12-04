// Ícones Icons8 "Fluency Systems Regular" (PNG oficial em assets/icons8, usado como máscara
// para herdar currentColor — o formato SVG é pago na CDN da Icons8). Ícones por Icons8 (icons8.com).
export type CjIconName =
  | "home" | "trophy" | "ticket" | "user-male-circle" | "football" | "fantasy" | "checkmark" | "lock" | "clock";

export function CjIcon({ name, size = 20, className = "" }: { name: CjIconName; size?: number; className?: string }) {
  const url = `url(/assets/icons8/${name}.png)`;
  return (
    <span
      aria-hidden="true"
      className={`inline-block shrink-0 bg-current ${className}`}
      style={{ width: size, height: size, WebkitMaskImage: url, maskImage: url, WebkitMaskSize: "contain", maskSize: "contain", WebkitMaskRepeat: "no-repeat", maskRepeat: "no-repeat", WebkitMaskPosition: "center", maskPosition: "center" }}
    />
  );
}
