import { useNewPassword } from "../../hooks/useAdmin";
import { toFailure } from "../../lib/api";

export const PASSWORD_WARNING = {
  title: "The password is not saved yet",
  text: "We cannot show this password again. If you leave now, you must make a new one for the founder.",
};

/** A new founder password. Lives above the screens, so an answer always finds its page. */
export function useRenewal(token: string, onRefused: () => void) {
  const { mutate, reset, data, error, isPending } = useNewPassword(token);
  const failure = error && toFailure(error);
  const mayHaveWorked = failure && (failure.status === null || failure.status >= 500);
  return {
    password: data?.founderPassword ?? null,
    pending: isPending,
    problem: mayHaveWorked
      ? `${failure.message} The old password may already have stopped working, so please make a new one again.`
      : failure?.message ?? null,
    start: (certificateId: string) => mutate(certificateId, { onError: (err) => toFailure(err).status === 401 && onRefused() }),
    reset,
  };
}

export type Renewal = ReturnType<typeof useRenewal>;
