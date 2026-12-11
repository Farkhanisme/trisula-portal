import Link from "next/link";
import { Suspense } from "react";
import type { Metadata } from "next";
import { buttonClasses, EmptyState, PageContainer } from "@/components/ui";
import { EventExplorer } from "@/components/event/EventExplorer";
import { EventListSkeleton } from "@/components/event/EventListSkeleton";
import { listPublicEvents } from "@/lib/public-events";

export const revalidate = 120;

export const metadata: Metadata = {
  title: "Event | Trisula Navatara",
  description:
    "Daftar event tanding dan seni yang menerima pendaftaran melalui Trisula Navatara.",
};

async function EventList() {
  const events = await listPublicEvents();

  if (events.length === 0) {
    return (
      <EmptyState
        action={
          <Link className={buttonClasses()} href="/cara-daftar">
            Lihat cara daftar
          </Link>
        }
      >
        Belum ada event publik. Silakan kembali lagi nanti.
      </EmptyState>
    );
  }

  return <EventExplorer events={events} />;
}

export default function PublicEventListPage() {
  return (
    <PageContainer className="space-y-8" size="xwide">
      <div className="space-y-3">
        <p className="text-sm font-medium uppercase tracking-[0.2em] text-primary-text">
          Event publik
        </p>
        <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">
          Event Trisula Navatara
        </h1>
        <p className="max-w-2xl text-muted">
          Temukan kejuaraan yang sedang membuka pendaftaran. Pilih event untuk
          melihat kategori, kuota, dan informasi pelaksanaan.
        </p>
      </div>

      <Suspense fallback={<EventListSkeleton />}>
        <EventList />
      </Suspense>
    </PageContainer>
  );
}
