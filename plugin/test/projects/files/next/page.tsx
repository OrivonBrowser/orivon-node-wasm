import { Suspense } from "react";

async function Name({ params }: { params: Promise<{ name: string }> }) {
  const { name } = await params;
  return <b>{name.toUpperCase()}</b>;
}

export default function Page({ params }: { params: Promise<{ name: string }> }) {
  return <main>Rendered on the server for <Suspense fallback="..."><Name params={params} /></Suspense></main>;
}
