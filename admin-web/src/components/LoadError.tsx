"use client";
import { CloudOff, RefreshCw } from "lucide-react";
import { Button } from "@/components/Button";
import { EmptyState } from "@/components/EmptyState";

export function LoadError({ what, error, onRetry }: { what: string; error: string; onRetry: () => void }) {
  return (
    <div className="card" role="alert">
      <EmptyState
        icon={<CloudOff />}
        title={`Couldn’t load ${what}`}
        description={error}
        action={
          <Button variant="secondary" style={{ marginTop: 14 }} onClick={onRetry}>
            <RefreshCw />
            Try again
          </Button>
        }
      />
    </div>
  );
}
