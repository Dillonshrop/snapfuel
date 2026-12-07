import { Suspense } from "react";
import { LoginForm } from "@/components/LoginForm";

export default function Home(props: PageProps<"/">) {
  return (
    <Suspense fallback={<main className="min-h-dvh bg-ramp-850" />}>
      <LoginForm searchParams={props.searchParams} />
    </Suspense>
  );
}
