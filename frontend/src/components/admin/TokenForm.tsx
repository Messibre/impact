import { FormEvent, useState } from "react";
import { useAdminLogin } from "../../hooks/useAdmin";
import { toFailure } from "../../lib/api";
import { Button } from "../ui/Button";
import { Field } from "../ui/Field";
import { Input } from "../ui/Input";
import { Notice } from "../ui/Notice";

/** The server checks the token before anything else is shown. */
export function TokenForm({ onToken }: { onToken: (token: string) => void }) {
  const [typed, setTyped] = useState("");
  const login = useAdminLogin();
  const failure = login.isError ? toFailure(login.error) : null;
  const wrong = failure?.status === 401;
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const token = typed.trim();
    login.mutate(token, { onSuccess: () => onToken(token) });
  };
  return (
    <form onSubmit={submit} className="space-y-4">
      <Field
        label="Admin token"
        hint="This page forgets it when you close, reload or leave it."
        error={wrong ? "This admin token is not correct. Please check it and type it again." : null}
      >
        <Input type="password" autoComplete="off" required value={typed} onChange={(e) => setTyped(e.target.value)} />
      </Field>
      {failure && !wrong && <Notice kind="stop">{failure.message}</Notice>}
      <Button type="submit" size="lg" className="w-full sm:w-auto" disabled={login.isPending}>
        {login.isPending ? "Checking…" : "Continue"}
      </Button>
    </form>
  );
}
