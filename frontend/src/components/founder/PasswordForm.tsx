import { FormEvent, useState } from "react";
import { useFounderLogin } from "../../hooks/useFounder";
import { toFailure } from "../../lib/api";
import { Button } from "../ui/Button";
import { Field } from "../ui/Field";
import { Checkbox, Input } from "../ui/Input";
import { Notice } from "../ui/Notice";

/** Used on the login page and, when a login ends, on top of the page the founder is working on. */
export function PasswordForm({ certificateId, onDone }: { certificateId: string; onDone?: () => void }) {
  const [password, setPassword] = useState("");
  const [visible, setVisible] = useState(false);
  const login = useFounderLogin(certificateId);
  const failure = login.isError ? toFailure(login.error) : null;
  const submit = (e: FormEvent) => {
    e.preventDefault();
    login.mutate(password, { onSuccess: onDone });
  };
  return (
    <form onSubmit={submit} className="space-y-4">
      <div>
        <Field
          label="Password"
          hint="Capital letters and dashes do not matter."
          error={failure?.status === 401 ? "This password is wrong. Compare it with the one you received, then try again." : null}
        >
          <Input
            type={visible ? "text" : "password"}
            autoComplete="current-password"
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
          />
        </Field>
        <Checkbox className="mt-1" checked={visible} onChange={(e) => setVisible(e.target.checked)}>
          Show what I type
        </Checkbox>
      </div>
      {failure && failure.status !== 401 && (
        <Notice kind="stop" title="You are not logged in">
          {failure.status === 404 ? "We do not know this certificate. Open the link you received again, or ask for the whole link." : failure.message}
        </Notice>
      )}
      {login.isPaused && <Notice kind="care">You are offline. We log you in as soon as the internet is back.</Notice>}
      <Button type="submit" size="lg" className="w-full" disabled={login.isPending}>
        {login.isPending ? "Checking…" : "Log in"}
      </Button>
    </form>
  );
}
