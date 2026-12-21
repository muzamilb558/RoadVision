import { HugeiconsIcon } from "@hugeicons/react";
import { Road01Icon } from "@hugeicons/core-free-icons";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

export function App() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-background p-6">
      <Card className="w-full max-w-md">
        <CardHeader>
          <div className="mb-2 flex size-10 items-center justify-center rounded-lg bg-primary/15 text-primary">
            <HugeiconsIcon icon={Road01Icon} size={22} />
          </div>
          <CardTitle>RoadVision</CardTitle>
          <CardDescription>
            AI-Powered Road Damage Detection &amp; Severity Prioritization
          </CardDescription>
        </CardHeader>
        <CardContent className="text-sm text-muted-foreground">
          Frontend workspace initialized with Vite, React, TypeScript, Tailwind CSS, Hugeicons, and
          the Astrix-inspired dark charcoal theme tokens.
        </CardContent>
      </Card>
    </div>
  );
}
