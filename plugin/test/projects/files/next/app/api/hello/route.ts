import { NextRequest, NextResponse } from "next/server";

export async function GET(request: NextRequest) {
  return NextResponse.json({ hello: request.nextUrl.searchParams.get("name") ?? "nobody" });
}

export async function POST(request: Request) {
  const body = await request.json();
  return NextResponse.json({ sum: body.numbers.reduce((a: number, b: number) => a + b, 0) }, { status: 201 });
}
