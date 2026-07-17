import { NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

const AppointmentSchema = z.object({
  clientId: z.string(),
  staffId: z.string().optional(),
  serviceId: z.string().optional(),
  startsAt: z.string().datetime(),
  endsAt: z.string().datetime(),
  notes: z.string().optional(),
});

export async function GET(req: Request) {
  const session = await auth();
  if (!session?.user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const userId = (session.user as { id: string }).id;
  const { searchParams } = new URL(req.url);
  const from = searchParams.get("from");
  const to = searchParams.get("to");

  const appointments = await prisma.appointment.findMany({
    where: {
      userId,
      ...(from && to
        ? { startsAt: { gte: new Date(from), lte: new Date(to) } }
        : {}),
    },
    include: { client: true, staff: true, service: true },
    orderBy: { startsAt: "asc" },
  });

  return NextResponse.json(appointments);
}

export async function POST(req: Request) {
  const session = await auth();
  if (!session?.user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const userId = (session.user as { id: string }).id;
  const body = await req.json();
  const parsed = AppointmentSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });
  }

  const client = await prisma.client.findUnique({ where: { id: parsed.data.clientId } });
  if (!client || client.userId !== userId) {
    return NextResponse.json({ error: "Invalid client" }, { status: 400 });
  }

  const appointment = await prisma.appointment.create({
    data: {
      userId,
      clientId: parsed.data.clientId,
      staffId: parsed.data.staffId,
      serviceId: parsed.data.serviceId,
      startsAt: new Date(parsed.data.startsAt),
      endsAt: new Date(parsed.data.endsAt),
      notes: parsed.data.notes,
    },
    include: { client: true, staff: true, service: true },
  });

  return NextResponse.json(appointment, { status: 201 });
}
