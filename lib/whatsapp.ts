/**
 * Thin wrapper around Meta's WhatsApp Cloud API.
 * Docs: https://developers.facebook.com/docs/whatsapp/cloud-api
 *
 * Setup steps (do these once in Meta for Developers):
 * 1. Create a Meta App -> add "WhatsApp" product.
 * 2. Get a test number (free) or connect your own business number.
 * 3. Generate a permanent access token (System User -> token, whatsapp_business_messaging scope).
 * 4. Copy the Phone Number ID from the API setup page into WHATSAPP_PHONE_NUMBER_ID.
 * 5. Point the webhook (see app/api/webhooks/whatsapp/route.ts) at your deployed URL,
 *    verify token = WHATSAPP_WEBHOOK_VERIFY_TOKEN.
 */

const WHATSAPP_API_VERSION = "v20.0";

function apiUrl(path: string) {
  const phoneNumberId = process.env.WHATSAPP_PHONE_NUMBER_ID;
  return `https://graph.facebook.com/${WHATSAPP_API_VERSION}/${phoneNumberId}${path}`;
}

interface SendResult {
  success: boolean;
  waMessageId?: string;
  error?: string;
}

/**
 * Sends a free-form text message. Note: WhatsApp only allows free-form text
 * within 24h of the customer's last message. Outside that window (e.g. an
 * appointment reminder sent proactively), you MUST use an approved template
 * message instead — see sendTemplateMessage below.
 */
export async function sendTextMessage(
  toPhone: string,
  body: string
): Promise<SendResult> {
  try {
    const res = await fetch(apiUrl("/messages"), {
      method: "POST",
      headers: {
        Authorization: `Bearer ${process.env.WHATSAPP_ACCESS_TOKEN}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        messaging_product: "whatsapp",
        to: toPhone,
        type: "text",
        text: { body },
      }),
    });

    const data = await res.json();
    if (!res.ok) {
      return { success: false, error: JSON.stringify(data) };
    }
    return { success: true, waMessageId: data.messages?.[0]?.id };
  } catch (err) {
    return { success: false, error: (err as Error).message };
  }
}

/**
 * Sends a pre-approved template message. Required for proactive messages
 * like appointment reminders. You must create and get this template approved
 * in Meta Business Manager first (WhatsApp Manager -> Message Templates).
 *
 * Example template "appointment_reminder" (category: UTILITY):
 *   "Hi {{1}}, this is a reminder for your {{2}} appointment at {{3}} on {{4}}.
 *    Reply CONFIRM to confirm or CANCEL to cancel."
 */
export async function sendTemplateMessage(
  toPhone: string,
  templateName: string,
  languageCode: string,
  bodyParams: string[]
): Promise<SendResult> {
  try {
    const res = await fetch(apiUrl("/messages"), {
      method: "POST",
      headers: {
        Authorization: `Bearer ${process.env.WHATSAPP_ACCESS_TOKEN}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        messaging_product: "whatsapp",
        to: toPhone,
        type: "template",
        template: {
          name: templateName,
          language: { code: languageCode },
          components: [
            {
              type: "body",
              parameters: bodyParams.map((text) => ({ type: "text", text })),
            },
          ],
        },
      }),
    });

    const data = await res.json();
    if (!res.ok) {
      return { success: false, error: JSON.stringify(data) };
    }
    return { success: true, waMessageId: data.messages?.[0]?.id };
  } catch (err) {
    return { success: false, error: (err as Error).message };
  }
}
