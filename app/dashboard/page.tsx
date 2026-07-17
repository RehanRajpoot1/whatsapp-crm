import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { startOfDay, endOfDay, format } from "date-fns";

export default async function DashboardOverview() {
  const session = await auth();
  const userId = (session!.user as { id: string }).id;

  const todayStart = startOfDay(new Date());
  const todayEnd = endOfDay(new Date());

  const todayAppointments = await prisma.appointment.findMany({
    where: { userId, startsAt: { gte: todayStart, lte: todayEnd } },
    include: { client: true, service: true },
    orderBy: { startsAt: "asc" },
  });

  const last30Days = await prisma.appointment.findMany({
    where: {
      userId,
      startsAt: { gte: new Date(Date.now() - 30 * 24 * 60 * 60 * 1000) },
      status: { in: ["COMPLETED", "NO_SHOW"] },
    },
  });
  const noShowCount = last30Days.filter((a) => a.status === "NO_SHOW").length;
  const noShowRate = last30Days.length
    ? Math.round((noShowCount / last30Days.length) * 100)
    : 0;

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-semibold text-gray-900">Overview</h1>
        <p className="text-sm text-gray-500">Welcome back, {session!.user!.name}</p>
      </div>

      <div className="grid grid-cols-3 gap-4">
        <div className="rounded-lg border border-gray-200 bg-white p-5">
          <p className="text-sm text-gray-500">Today&apos;s appointments</p>
          <p className="mt-1 text-3xl font-semibold text-gray-900">{todayAppointments.length}</p>
        </div>
        <div className="rounded-lg border border-gray-200 bg-white p-5">
          <p className="text-sm text-gray-500">No-show rate (30d)</p>
          <p className="mt-1 text-3xl font-semibold text-gray-900">{noShowRate}%</p>
        </div>
        <div className="rounded-lg border border-gray-200 bg-white p-5">
          <p className="text-sm text-gray-500">Completed (30d)</p>
          <p className="mt-1 text-3xl font-semibold text-gray-900">
            {last30Days.filter((a) => a.status === "COMPLETED").length}
          </p>
        </div>
      </div>

      <div>
        <h2 className="mb-3 text-lg font-medium text-gray-900">Today&apos;s schedule</h2>
        {todayAppointments.length === 0 ? (
          <p className="text-sm text-gray-500">No appointments booked for today.</p>
        ) : (
          <div className="overflow-hidden rounded-lg border border-gray-200 bg-white">
            <table className="w-full text-sm">
              <thead className="bg-gray-50 text-left text-gray-500">
                <tr>
                  <th className="px-4 py-2">Time</th>
                  <th className="px-4 py-2">Client</th>
                  <th className="px-4 py-2">Service</th>
                  <th className="px-4 py-2">Status</th>
                </tr>
              </thead>
              <tbody>
                {todayAppointments.map((a) => (
                  <tr key={a.id} className="border-t border-gray-100">
                    <td className="px-4 py-2">{format(a.startsAt, "h:mm a")}</td>
                    <td className="px-4 py-2">{a.client.name}</td>
                    <td className="px-4 py-2">{a.service?.name ?? "—"}</td>
                    <td className="px-4 py-2">
                      <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-xs text-emerald-700">
                        {a.status}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
