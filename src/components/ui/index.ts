/**
 * Exportação unificada dos componentes canônicos de UI do Design System da Copa Junge.
 */

// Colecionáveis e Galeria 3D (Fluxos 1 e 6)
export {
  EmblemCatalog,
  type EmblemCatalogProps,
  type CatalogFilter,
  ORDERED_CANONICAL_EMBLEM_IDS,
  EMBLEM_CONTEXTUAL_TAGS,
} from "./emblem-catalog";

export {
  UserBadgeItem,
  UserBadgeItem as UserBadge,
  BadgeShowcase,
  BadgeInspectionModal,
  type UserBadgeItemProps,
  type UserBadgeItemProps as UserBadgeProps,
  type BadgeShowcaseProps,
  type BadgeInspectionModalProps,
} from "./user-badge";

// Playoffs e Chaveamento Valve (Fluxo 2)
export {
  PlayoffBracket,
  type PlayoffBracketProps,
} from "./playoff-bracket";

// Telemetria e Cobertura de Estatísticas HUD (Fluxo 3 / CJ7 Stats)
export {
  HudCoverageCard,
  type HudCoverageCardProps,
  formatIsoTimestamp,
  parseCoverageString,
} from "./hud-coverage-card";

// Primitivos e Utilitários Canônicos (shadcn/ui)
export { Badge, badgeVariants } from "./badge";
export { Button, buttonVariants } from "./button";
export {
  Card,
  CardHeader,
  CardFooter,
  CardTitle,
  CardDescription,
  CardContent,
} from "./card";
export {
  Dialog,
  DialogTrigger,
  DialogContent,
  DialogHeader,
  DialogFooter,
  DialogTitle,
  DialogDescription,
} from "./dialog";
export { Input } from "./input";
export { Label } from "./label";
export {
  Select,
  SelectGroup,
  SelectValue,
  SelectTrigger,
  SelectContent,
  SelectLabel,
  SelectItem,
  SelectSeparator,
} from "./select";
export {
  Table,
  TableHeader,
  TableBody,
  TableFooter,
  TableHead,
  TableRow,
  TableCell,
  TableCaption,
} from "./table";
export { Tabs, TabsList, TabsTrigger, TabsContent } from "./tabs";
export {
  Tooltip,
  TooltipTrigger,
  TooltipContent,
  TooltipProvider,
} from "./tooltip";
export {
  Sheet,
  SheetTrigger,
  SheetClose,
  SheetContent,
  SheetHeader,
  SheetFooter,
  SheetTitle,
  SheetDescription,
} from "./sheet";
export { Separator } from "./separator";
export { Skeleton } from "./skeleton";
export {
  Empty,
  EmptyHeader,
  EmptyTitle,
  EmptyDescription,
  EmptyContent,
  EmptyMedia,
} from "./empty";
