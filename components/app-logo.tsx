import { cn } from "@/lib/utils"
import { ReceiptText } from "lucide-react"

/** Set the size with className, for example "h-10 w-10". */
export function AppLogo({ className }: { className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={cn("flex shrink-0 items-center justify-center rounded-lg bg-primary text-primary-foreground", className)}
    >
      <ReceiptText className="h-3/5 w-3/5" />
    </span>
  )
}
