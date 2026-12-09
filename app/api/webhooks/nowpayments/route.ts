// FAZA 2: këtu NOWPayments do të njoftojë kur paguhet një porosi me kripto.
// Kodi do të kontrollojë nënshkrimin x-nowpayments-sig (HMAC sha512) dhe do ta shënojë porosinë "Paguar".
import { NextResponse } from 'next/server';
export async function POST() {
  return NextResponse.json({ error: 'Lidhja me NOWPayments ende nuk është aktivizuar (faza 2).' }, { status: 501 });
}
