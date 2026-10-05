/**
 * WhatsApp Click-to-Chat Link Generator and Template Parser
 * Complies with official WhatsApp URL scheme: https://wa.me/<number>?text=<encoded>
 */

export interface WhatsAppReminderParams {
  customerName: string;
  phoneNumber: string; // E.164 or national format (e.g. "+91 98765 43210" or "9876543210")
  vehicleRegistration?: string | null;
  imei: string;
  expiryDateStr: string;
  planName?: string | null;
  renewalAmountInr?: number | null;
  companyName: string;
  supportPhone: string;
  paymentLink?: string | null;
}

/**
 * Normalizes phone number into WhatsApp international format without leading '+' or special chars.
 * Assumes India (+91) if 10 digits provided.
 */
export function normalizeWhatsAppNumber(phone: string): string {
  let cleaned = phone.replace(/[^\d+]/g, '');
  if (cleaned.startsWith('+')) {
    cleaned = cleaned.substring(1);
  }
  // If 10 digits (standard Indian mobile), prepend 91
  if (cleaned.length === 10 && /^[6-9]/.test(cleaned)) {
    cleaned = '91' + cleaned;
  }
  return cleaned;
}

/**
 * Masks IMEI preserving first 6 and last 3 digits (e.g. 860123******012).
 */
export function maskImei(imei: string): string {
  if (!imei || imei.length < 10) return imei;
  return imei.substring(0, 6) + '******' + imei.substring(imei.length - 3);
}

export const DEFAULT_WHATSAPP_REMINDER_TEMPLATE = 
`Dear {customerName},
Your VLTD / GPS device ({vehicleOrDevice}) subscription is due for renewal on {expiryDate}.

To ensure continuous GPS tracking and avoid regulatory suspension under AIS-140 compliance, please renew your subscription.

Renewal Amount: Rs. {renewalAmount}
{paymentLinkSection}
For assistance, contact {companyName} at {supportPhone}.
Thank you!`;

/**
 * Generates the full WhatsApp click-to-chat URL with resolved placeholders.
 */
export function generateWhatsAppReminderUrl(params: WhatsAppReminderParams, customTemplate?: string): { url: string; message: string; formattedPhone: string } {
  const formattedPhone = normalizeWhatsAppNumber(params.phoneNumber);
  const template = customTemplate || DEFAULT_WHATSAPP_REMINDER_TEMPLATE;

  const vehicleOrDevice = params.vehicleRegistration 
    ? `Vehicle: ${params.vehicleRegistration}` 
    : `Device IMEI: ${maskImei(params.imei)}`;

  const paymentLinkSection = params.paymentLink 
    ? `Online Payment Link: ${params.paymentLink}` 
    : '';

  const message = template
    .replace(/\{customerName\}/g, params.customerName || 'Valued Customer')
    .replace(/\{vehicleOrDevice\}/g, vehicleOrDevice)
    .replace(/\{expiryDate\}/g, params.expiryDateStr)
    .replace(/\{renewalAmount\}/g, params.renewalAmountInr ? params.renewalAmountInr.toString() : '999')
    .replace(/\{paymentLinkSection\}/g, paymentLinkSection)
    .replace(/\{companyName\}/g, params.companyName)
    .replace(/\{supportPhone\}/g, params.supportPhone);

  const encodedMessage = encodeURIComponent(message.trim());
  const url = `https://wa.me/${formattedPhone}?text=${encodedMessage}`;

  return { url, message: message.trim(), formattedPhone };
}
