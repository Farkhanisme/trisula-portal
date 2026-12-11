"use client";

import { useMemo, useState } from "react";
import { buttonClasses } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Input } from "@/components/ui/input";
import {
  ShowcaseCard,
  type ShowcaseEvent,
} from "@/components/ui/showcase-card";

const FILTERS = [
  { value: "all", label: "Semua" },
  { value: "published", label: "Dibuka" },
  { value: "registration_closed", label: "Ditutup" },
  { value: "finished", label: "Selesai" },
] as const;

type FilterValue = (typeof FILTERS)[number]["value"];

type EventExplorerProps = {
  events: ShowcaseEvent[];
};

export function EventExplorer({ events }: EventExplorerProps) {
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState<FilterValue>("all");

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();

    return events.filter((event) => {
      if (status !== "all" && event.status !== status) {
        return false;
      }
      if (!needle) {
        return true;
      }
      return [event.name, event.organizerName, event.city, event.venue].some(
        (value) => value?.toLowerCase().includes(needle),
      );
    });
  }, [events, query, status]);

  function reset() {
    setQuery("");
    setStatus("all");
  }

  return (
    <div className="space-y-5">
      <div className="space-y-3">
        <div className="max-w-md space-y-1.5">
          <label
            className="block text-xs font-medium uppercase tracking-wide text-muted"
            htmlFor="event-search"
          >
            Cari event
          </label>
          <Input
            id="event-search"
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Cari event atau penyelenggara"
            type="search"
            value={query}
          />
        </div>

        <div className="flex flex-wrap gap-2" role="group" aria-label="Filter status">
          {FILTERS.map((filter) => {
            const active = status === filter.value;
            return (
              <button
                aria-pressed={active}
                className={buttonClasses({
                  className: "rounded-full",
                  size: "sm",
                  variant: active ? "primary" : "secondary",
                })}
                data-testid={`event-filter-${filter.value}`}
                key={filter.value}
                onClick={() => setStatus(filter.value)}
                type="button"
              >
                {filter.label}
              </button>
            );
          })}
        </div>

        <p
          aria-live="polite"
          className="text-sm text-muted"
          data-testid="event-result-count"
        >
          {filtered.length} event
        </p>
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          action={
            <button
              className={buttonClasses({ variant: "secondary" })}
              onClick={reset}
              type="button"
            >
              Reset filter
            </button>
          }
        >
          Tidak ada event yang cocok dengan filter.
        </EmptyState>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {filtered.map((event) => (
            <ShowcaseCard event={event} key={event.id} />
          ))}
        </div>
      )}
    </div>
  );
}
