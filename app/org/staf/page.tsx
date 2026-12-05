import { and, eq } from "drizzle-orm";
import { redirect } from "next/navigation";
import {
  createStaffAction,
  removeStaffAction,
} from "@/actions/staff";
import { ResetStaffPasswordForm } from "@/components/org/ResetStaffPasswordForm";
import {
  Alert,
  Button,
  buttonClasses,
  EmptyState,
  Input,
  PageHeader,
} from "@/components/ui";
import { requireOrganizerMember } from "@/lib/auth/guards";
import { getDb } from "@/lib/db/client";
import { organizer_members, users } from "@/lib/db/schema";

const MESSAGES: Record<string, { tone: "ok" | "error"; text: string }> = {
  created: { tone: "ok", text: "Staf berhasil dibuat." },
  removed: { tone: "ok", text: "Staf berhasil dihapus." },
  owner: {
    tone: "error",
    text: "Hanya owner yang boleh mengelola staf.",
  },
  validasi: {
    tone: "error",
    text: "Username, nama, dan password minimal 8 karakter wajib diisi.",
  },
  username: { tone: "error", text: "Username sudah dipakai." },
  gagal: { tone: "error", text: "Aksi staf gagal. Coba lagi." },
};

type PageProps = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

function first(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

export default async function StaffPage({ searchParams }: PageProps) {
  const context = await requireOrganizerMember(undefined, "/org/staf");
  if (context.isSupport || context.membership?.role !== "owner") {
    redirect("/org");
  }

  const query = await searchParams;
  const messageKey = first(query.created)
    ? "created"
    : first(query.removed)
      ? "removed"
      : first(query.error);
  const message = messageKey ? MESSAGES[messageKey] : undefined;

  const db = getDb();
  const staff = await db
    .select({
      userId: users.id,
      username: users.username,
      displayName: users.display_name,
      role: organizer_members.role,
      createdAt: organizer_members.created_at,
    })
    .from(organizer_members)
    .innerJoin(users, eq(organizer_members.user_id, users.id))
    .where(
      and(
        eq(organizer_members.organizer_id, context.organizerId),
        eq(organizer_members.role, "admin"),
      ),
    );

  return (
    <main className="mx-auto max-w-4xl space-y-8 px-6 py-12">
      <PageHeader
        description="Buat akun staf, reset password, atau hapus akses mereka."
        eyebrow="Organizer"
        title="Manajemen staf"
      />

      {message ? (
        <Alert tone={message.tone === "ok" ? "success" : "danger"}>
          {message.text}
        </Alert>
      ) : null}

      <section className="space-y-4 rounded-2xl border border-border bg-surface p-5">
        <h2 className="text-lg font-semibold text-foreground">Tambah staf</h2>
        <form action={createStaffAction} className="grid gap-3 sm:grid-cols-3">
          <label className="space-y-1 text-xs text-muted">
            <span className="block font-medium text-foreground">Username</span>
            <Input
              name="username"
              pattern="[a-z0-9][a-z0-9._-]{2,29}"
              required
            />
          </label>
          <label className="space-y-1 text-xs text-muted">
            <span className="block font-medium text-foreground">Nama</span>
            <Input name="display_name" required />
          </label>
          <label className="space-y-1 text-xs text-muted">
            <span className="block font-medium text-foreground">
              Password awal
            </span>
            <Input minLength={8} name="password" required type="password" />
          </label>
          <div className="sm:col-span-3">
            <Button type="submit">Buat staf</Button>
          </div>
        </form>
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-semibold text-foreground">Daftar staf</h2>
        {staff.length === 0 ? (
          <EmptyState>Belum ada staf.</EmptyState>
        ) : (
          <div className="overflow-hidden rounded-2xl border border-border">
            <table className="w-full text-left text-sm">
              <thead className="bg-surface-2 text-muted">
                <tr>
                  <th className="px-4 py-3 font-medium">Nama</th>
                  <th className="px-4 py-3 font-medium">Username</th>
                  <th className="px-4 py-3 font-medium">Peran</th>
                  <th className="px-4 py-3 font-medium">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {staff.map((member) => (
                  <tr key={member.userId}>
                    <td className="px-4 py-3">{member.displayName}</td>
                    <td className="px-4 py-3 font-mono text-xs text-muted">
                      {member.username}
                    </td>
                    <td className="px-4 py-3 text-muted">{member.role}</td>
                    <td className="space-y-2 px-4 py-3">
                      <ResetStaffPasswordForm userId={member.userId} />
                      <form action={removeStaffAction}>
                        <input
                          name="user_id"
                          type="hidden"
                          value={member.userId}
                        />
                        <button
                          className={buttonClasses({
                            variant: "danger",
                            size: "sm",
                          })}
                          type="submit"
                        >
                          Hapus
                        </button>
                      </form>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </main>
  );
}
