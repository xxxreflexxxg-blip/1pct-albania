// Faqja e pagesës pyet këtu nëse klienti është i kyçur dhe cilat kanale dorëzimi janë aktive.
import { NextResponse } from 'next/server';
import { getCustomer } from '@/lib/customer-session';
import { telegramDeliveryAvailable } from '@/lib/accounts';
import { emailEnabled } from '@/lib/terms-notify';

export const dynamic = 'force-dynamic';

export async function GET() {
  const c = await getCustomer();
  const channels = { email: emailEnabled(), telegram: await telegramDeliveryAvailable() };
  return NextResponse.json(c ? { signedIn: true, name: c.name, email: c.email, channels } : { signedIn: false, channels }, { headers: { 'Cache-Control': 'no-store' } });
}
