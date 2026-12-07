import { NextResponse } from 'next/server';

export async function GET() {
  return new NextResponse('{"version":3,"sources":[],"mappings":""}', {
    status: 200,
    headers: { 'Content-Type': 'application/json' },
  });
}
