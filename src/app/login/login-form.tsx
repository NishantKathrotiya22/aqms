"use client";

import { useActionState, useState } from "react";
import { Loader2Icon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { login } from "./actions";

const DEMO = [
  ["Top Management", "director@lab.demo"],
  ["Admin – AS9100 QMS", "admin@lab.demo"],
  ["Management Representative", "mr@lab.demo"],
  ["MR Team", "mrteam1@lab.demo"],
  ["Internal Auditor (lead)", "auditor004@lab.demo"],
  ["Division Head – Materials", "dh.mmd@lab.demo"],
  ["Team Head – Stores", "th.mmd-str@lab.demo"],
  ["Auditee", "auditee002@lab.demo"],
] as const;

export function LoginForm() {
  const [state, action, pending] = useActionState(login, undefined);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");

  return (
    <div className="space-y-6">
      <form action={action} className="space-y-4">
        <div className="space-y-2">
          <Label htmlFor="email">Email</Label>
          <Input id="email" name="email" type="email" autoComplete="username" required value={email} onChange={(e) => setEmail(e.target.value)} />
        </div>
        <div className="space-y-2">
          <Label htmlFor="password">Password</Label>
          <Input id="password" name="password" type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} />
        </div>
        {state?.error && <p className="text-sm text-destructive" role="alert">{state.error}</p>}
        <Button type="submit" className="w-full" disabled={pending}>
          {pending && <Loader2Icon className="animate-spin" />}
          Sign in
        </Button>
      </form>

      <div className="space-y-2">
        <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Demo accounts · password Demo@123</p>
        <div className="grid grid-cols-2 gap-2">
          {DEMO.map(([label, mail]) => (
            <button
              key={mail}
              type="button"
              onClick={() => { setEmail(mail); setPassword("Demo@123"); }}
              className="rounded-md border px-3 py-2 text-left text-xs transition-colors hover:border-primary/50 hover:bg-accent"
            >
              <span className="block font-medium">{label}</span>
              <span className="text-muted-foreground">{mail}</span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
