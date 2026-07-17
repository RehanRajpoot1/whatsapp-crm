import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

// Step 1: Meta calls GET to verify the webhook when you first configure it
// in the Meta App Dashboard (WhatsApp -> Configuration -> Webhook).
export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const mode = searchParams.get("hub.mode");
  const token = searchParams.get("hub.verify_token");
  const challenge = searchParams.get("hub.challenge");

  if (mode === "subscribe" && token === process.env.WHATSAPP_WEBHOOK_VERIFY_TOKEN) {
    return new Response(challenge, { status: 200 });
  }

  return NextResponse.json({ error: "Verification failed" }, { status: 403 });
}

// Step 2: Meta POSTs here for every incoming message and every status update
// (sent/delivered/read/failed) for messages you sent out.
export async function POST(req: Request) {
  const payload = await req.json();

  try {
    const entry = payload?.entry?.[0];
    const change = entry?.changes?.[0]?.value;

    // Incoming message from a client (e.g. replying "CONFIRM" or "CANCEL")
    const messages = change?.messages;
    if (messages?.length) {
      for (const msg of messages) {
        const fromPhone = msg.from as string;
        const text = msg.text?.body ?? "";

        // Find which business this belongs to via the client's phone number.
        // NOTE: since Client.phone is not globally unique across users, this
        // simple lookup assumes one WhatsApp number is used per deployment.
        // If you run multiple businesses on one number, resolve userId via
        // change.metadata.phone_number_id -> a User/BusinessNumber mapping instead.
        const client = await prisma.client.findFirst({ where: { phone: fromPhone } });

        if (client) {
          await prisma.whatsAppLog.create({
            data: {
              userId: client.userId,
              direction: "INBOUND",
              toPhone: change.metadata?.display_phone_number ?? "",
              fromPhone,
              body: text,
              status: "DELIVERED",
              waMessageId: msg.id,
            },
          });

          // Simple auto-handling of confirm/cancel replies against their
          // most recent upcoming appointment.
          const normalized = text.trim().toUpperCase();
          if (normalized === "CONFIRM" || normalized === "CANCEL") {
            const upcoming = await prisma.appointment.findFirst({
              where: {
                clientId: client.id,
                startsAt: { gte: new Date() },
                status: { in: ["SCHEDULED", "CONFIRMED"] },
              },
              orderBy: { startsAt: "asc" },
            });

            if (upcoming) {
              await prisma.appointment.update({
                where: { id: upcoming.id },
                data: { status: normalized === "CONFIRM" ? "CONFIRMED" : "CANCELLED" },
              });
            }
          }
        }
      }
    }

    // Status updates for messages we sent (sent/delivered/read/failed)
    const statuses = change?.statuses;
    if (statuses?.length) {
      for (const s of statuses) {
        await prisma.whatsAppLog.updateMany({
          where: { waMessageId: s.id },
          data: { status: s.status?.toUpperCase() ?? "SENT" },
        });
      }
    }
  } catch (err) {
    console.error("WhatsApp webhook processing error:", err);
    // Still return 200 so Meta doesn't retry-storm us; log for manual follow-up.
  }

  return NextResponse.json({ received: true });
}
