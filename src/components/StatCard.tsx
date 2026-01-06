import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

interface StatCardProps {
  title: string;
  value: string;
  icon: LucideIcon;
  description?: string;
  variant?: "default" | "success" | "destructive";
  className?: string;
}

export function StatCard({ title, value, icon: Icon, description, variant = "default", className }: StatCardProps) {
  return (
    <Card className={cn("shadow-sm", className)}>
      <CardHeader className="flex flex-row items-center justify-between space-y-0 p-3 pb-1 sm:p-6 sm:pb-2">
        <CardTitle className="text-xs font-medium sm:text-sm text-muted-foreground truncate">
          {title}
        </CardTitle>
        <Icon className={cn("h-4 w-4 text-muted-foreground", {
          "text-success": variant === "success",
          "text-destructive": variant === "destructive",
        })} />
      </CardHeader>
      <CardContent className="p-3 pt-0 sm:p-6 sm:pt-0">
        <div className={cn("text-lg sm:text-2xl font-bold truncate tracking-tight", {
          "text-success": variant === "success",
          "text-destructive": variant === "destructive",
        })}>{value}</div>
        {description && (
          <p className="text-[10px] sm:text-xs text-muted-foreground mt-1 truncate">
            {description}
          </p>
        )}
      </CardContent>
    </Card>
  );
}