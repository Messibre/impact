import { FormEvent, useState } from "react";
import { useFounderLogin } from "../../hooks/useFounder";
import { toFailure } from "../../lib/api";
import { Alert } from "../ui/Alert";
import { Button } from "../ui/Button";
import { Field } from "../ui/Field";
import { Input } from "../ui/Input";

/** Used on the login page and, when a login ends, on top of the page the founder is working on. */
export function LoginForm({ certificateId, onDone }: { certificateId: string; onDone?: () => void }) {
  const [password, setPassword] = useState("");
  const login = useFounderLogin(certificateId);
  const submit = (e: FormEvent) => {
    e.preventDefault();
    login.mutate(password, { onSuccess: onDone });
  };
  return (
    <form onSubmit={submit} className="space-y-4">
      <Field label="Password" hint="Capital letters and dashes do not matter.">
        <Input type="password" autoComplete="current-password" autoCapitalize="none" value={password} onChange={(e) => setPassword(e.target.value)} required />
      </Field>
      {login.isError && <Alert variant="destructive">{toFailure(login.error).message}</Alert>}
      <Button type="submit" size="lg" className="w-full" disabled={login.isPending}>
        {login.isPending ? "Checking…" : "Log in"}
      </Button>
    </form>
  );
}
