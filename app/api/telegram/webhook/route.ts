// FAZA 2: këtu vijnë mesazhet e botit të Telegramit.
// /start <token>  → lidh klientin me porosinë, hap temën në grupin e supportit dhe njofton stafin.
import { NextResponse } from 'next/server';
export async function POST() {
  return NextResponse.json({ error: 'Boti i Telegramit ende nuk është aktivizuar (faza 2).' }, { status: 501 });
}
