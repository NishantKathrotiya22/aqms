import { redirect } from "next/navigation";
import { ShieldCheckIcon } from "lucide-react";
import { getCurrentUser } from "@/lib/auth";
import { LoginForm } from "./login-form";

export const metadata = { title: "Sign in" };

export default async function LoginPage() {
  if (await getCurrentUser()) redirect("/dashboard");
  return (
    <main className="grid min-h-screen lg:grid-cols-2">
      <section className="hidden flex-col justify-between bg-primary p-10 text-primary-foreground lg:flex">
        <div className="flex items-center gap-2 text-lg font-semibold">
          <ShieldCheckIcon className="size-6" /> AQMS
        </div>
        <div className="space-y-4">
          <h1 className="text-4xl font-semibold leading-tight">Aerospace Quality Management System</h1>
          <p className="max-w-md text-primary-foreground/80">
            Digitised AS9100D internal audit lifecycle — clause-level planning, scheduling, observations, NC tracking, root cause analysis and corrective action closure.
          </p>
        </div>
        <p className="text-sm text-primary-foreground/70">AS9100 Rev D · Internal Audit (9.2) · Nonconformity & Corrective Action (10.2)</p>
      </section>
      <section className="flex items-center justify-center p-6">
        <div className="w-full max-w-md space-y-6">
          <div className="space-y-1">
            <h2 className="text-2xl font-semibold">Sign in</h2>
            <p className="text-sm text-muted-foreground">Use your lab credentials to continue.</p>
          </div>
          <LoginForm />
        </div>
      </section>
    </main>
  );
}
