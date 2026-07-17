/**
 * Standalone worker process. Run separately from the Next.js app:
 *   npx tsx worker/reminder-worker.ts
 *
 * What it does, every minute:
 * 1. Scans for appointments starting in ~24h that haven't had the 24h
 *    reminder sent yet -> sends it, marks reminder24hSent.
 * 2. Scans for appointments starting in ~1h that haven't had the 1h
 *    reminder sent yet -> sends it, marks reminder1hSent.
 *
 * Uses a simple cron-style repeatable job via BullMQ rather than scheduling
 * one job per appointment, which keeps things simple and self-healing
 * (if the worker was down, it just catches up on the next tick).
 */
import { Queue, Worker } from "bullmq";
import IORedis from "ioredis";
import { prisma } from "../lib/prisma";
import { sendTemplateMessage } from "../lib/whatsapp";
import { format } from "date-fns";

const connection = new IORedis(process.env.REDIS_URL || "redis://localhost:6379", {
  maxRetriesPerRequest: null,
});

const QUEUE_NAME = "appointment-reminders";
const reminderQueue = new Queue(QUEUE_NAME, { connection });

async function scheduleRecurringScan() {
  await reminderQueue.add(
    "scan",
    {},
    {
      repeat: { every: 60_000 }, // every 60 seconds
      removeOnComplete: true,
      removeOnFail: true,
    }
  );
  console.log("Reminder scan scheduled to run every 60s");
}

async function sendReminder(
  appointmentId: string,
  window: "24h" | "1h"
) {
  const appt = await prisma.appointment.findUnique({
    where: { id: appointmentId },
    include: { client: true, service: true, user: true },
  });
  if (!appt) return;

  const timeStr = format(appt.startsAt, "d MMM, h:mm a");
  const serviceName = appt.service?.name ?? "your appointment";

  const result = await sendTemplateMessage(
    appt.client.phone,
    "appointment_reminder", // must match an approved template name in Meta Business Manager
    "en",
    [appt.client.name, serviceName, timeStr, appt.user.businessName]
  );

  await prisma.whatsAppLog.create({
    data: {
      userId: appt.userId,
      appointmentId: appt.id,
      direction: "OUTBOUND",
      toPhone: appt.client.phone,
      body: `[${window} reminder] ${serviceName} at ${timeStr}`,
      status: result.success ? "SENT" : "FAILED",
      waMessageId: result.waMessageId,
      errorMessage: result.error,
    },
  });

  await prisma.appointment.update({
    where: { id: appt.id },
    data:
      window === "24h" ? { reminder24hSent: true } : { reminder1hSent: true },
  });

  console.log(
    `[${window}] reminder ${result.success ? "sent" : "FAILED"} for appt ${appt.id}`
  );
}

new Worker(
  QUEUE_NAME,
  async () => {
    const now = new Date();

    const in24h = new Date(now.getTime() + 24 * 60 * 60 * 1000);
    const in24hWindowEnd = new Date(in24h.getTime() + 60 * 1000); // 1-min window
    const due24h = await prisma.appointment.findMany({
      where: {
        status: { in: ["SCHEDULED", "CONFIRMED"] },
        reminder24hSent: false,
        startsAt: { gte: in24h, lt: in24hWindowEnd },
      },
    });
    for (const appt of due24h) await sendReminder(appt.id, "24h");

    const in1h = new Date(now.getTime() + 60 * 60 * 1000);
    const in1hWindowEnd = new Date(in1h.getTime() + 60 * 1000);
    const due1h = await prisma.appointment.findMany({
      where: {
        status: { in: ["SCHEDULED", "CONFIRMED"] },
        reminder1hSent: false,
        startsAt: { gte: in1h, lt: in1hWindowEnd },
      },
    });
    for (const appt of due1h) await sendReminder(appt.id, "1h");
  },
  { connection }
);

scheduleRecurringScan();
console.log("Reminder worker running...");
