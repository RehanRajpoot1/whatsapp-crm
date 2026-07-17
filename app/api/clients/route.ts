import { NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

const ClientSchema = z.object({
  name: z.string().min(1),
  phone: z.string().min(8), // expect E.164, e.g. +923001234567
  notes: z.string().optional(),
});

export async function GET() {
  const session = await auth();
  if (!session?.user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const clients = await prisma.client.findMany({
    where: { userId: (session.user as { id: string }).id },
    orderBy: { createdAt: "desc" },
  });

  return NextResponse.json(clients);
}

export async function POST(req: Request) {
  const session = await auth();
  if (!session?.user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const body = await req.json();
  const parsed = ClientSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });
  }

  const userId = (session.user as { id: string }).id;

  const existing = await prisma.client.findUnique({
    where: { userId_phone: { userId, phone: parsed.data.phone } },
  });
  if (existing) {
    return NextResponse.json(
      { error: "A client with this phone number already exists." },
      { status: 409 }
    );
  }

  const client = await prisma.client.create({
    data: { ...parsed.data, userId },
  });

  return NextResponse.json(client, { status: 201 });
}
