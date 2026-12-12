export function normalizePhone(value: string): string {
  return value.trim().replace(/[\s().-]/g, "");
}

export function isValidPhone(value: string): boolean {
  const phone = normalizePhone(value);
  return /^(?:\+62|62|0)8\d{7,12}$/.test(phone);
}

export function assertPhone(value: string): string {
  const phone = value.trim();
  if (!isValidPhone(phone)) {
    throw new Error("Nomor HP/WhatsApp tidak valid");
  }
  return phone;
}
