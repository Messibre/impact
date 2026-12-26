import { useEffect, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, Envelope, Failure, toFailure } from "../lib/api";

export interface IssueView {
  issueId: string;
  /** draft: nothing sent. sent: waiting for the network. failed: certain that nothing exists. */
  status: "draft" | "sent" | "issued" | "failed";
  problem: string | null;
  workshopName: string;
  region: string;
  sdgIndicator: string;
  milestoneDate: string;
  coverageAmount: number | null;
  certificateImageUrl: string | null;
  createdAt: string;
  txHash: string | null;
  certificateId: string | null;
  qrUrl: string | null;
  uploadUrl: string | null;
  /** Only in the one answer that created it. */
  founderPassword: string | null;
}

export interface AdminCertificate {
  certificateId: string;
  workshopName: string;
  region: string;
  milestoneDate: string;
  hasStory: boolean;
  qrUrl: string;
  uploadUrl: string;
}

export interface Overview {
  issuerName: string | null;
  unfinished: IssueView[];
  certificates: AdminCertificate[];
  clientAddress: string;
}

const auth = (token: string) => ({ headers: { Authorization: `Bearer ${token}` } });
const fetchOverview = async (token: string) => (await api.get<Envelope<Overview>>("/admin/overview", auth(token))).data.data;

/** Asks the server whether the token is right, before any form is shown. */
export function useAdminLogin() {
  const queries = useQueryClient();
  return useMutation({
    gcTime: 0,
    mutationFn: fetchOverview,
    onSuccess: (overview) => queries.setQueryData(["admin"], overview),
  });
}

export function useOverview(token: string) {
  return useQuery({ queryKey: ["admin"], queryFn: () => fetchOverview(token) });
}

export interface IssueForm {
  workshopName: string;
  region: string;
  sdgIndicator: string;
  milestoneDate: string;
  coverageAmount: string;
  image: File | null;
}

const CHECK_EVERY_MS = 4_000;
const CHECK_FOR_MS = 5 * 60_000;

/**
 * Issues one certificate. The id is chosen here, once per form, so a double
 * click, a resend or a lost answer always means the same certificate. After
 * that this hook only asks how far it is.
 */
export function useIssue(token: string, resume?: IssueView) {
  const queries = useQueryClient();
  const issueId = useRef(resume?.issueId ?? crypto.randomUUID());
  const [issue, setIssue] = useState<IssueView | null>(resume ?? null);
  const [failure, setFailure] = useState<Failure | null>(null);
  const [sending, setSending] = useState(false);
  const [checkSince, setCheckSince] = useState(() => Date.now());
  const [paused, setPaused] = useState(false);

  function accept(next: IssueView) {
    setFailure(null);
    // The password comes once. A later answer without it must not erase it.
    // A slow "sent" that arrives after "issued" is old news.
    setIssue((now) =>
      now?.status === "issued" && next.status !== "issued" ? now : { ...next, founderPassword: next.founderPassword ?? now?.founderPassword ?? null }
    );
    if (next.status === "issued") void queries.invalidateQueries({ queryKey: ["admin"] });
  }

  async function send(form: IssueForm) {
    if (sending) return;
    setSending(true);
    setFailure(null);
    const body = new FormData();
    body.append("issueId", issueId.current);
    for (const field of ["workshopName", "region", "sdgIndicator", "milestoneDate", "coverageAmount"] as const) {
      body.append(field, form[field].trim());
    }
    if (form.image) body.append("image", form.image);
    try {
      accept((await api.post<Envelope<IssueView>>("/admin/certificates", body, auth(token))).data.data);
      setCheckSince(Date.now());
      setPaused(false);
    } catch (err) {
      const problem = toFailure(err);
      setFailure(problem);
      // No answer, or a server error: it may have been sent. Look before saying anything.
      if (problem.status === null || problem.status >= 500) await check();
    } finally {
      setSending(false);
    }
  }

  async function check() {
    try {
      accept((await api.post<Envelope<IssueView>>(`/admin/issues/${issueId.current}/check`, null, auth(token))).data.data);
    } catch (err) {
      const problem = toFailure(err);
      // 404: the server never saw this form, so nothing was issued and the first error stands.
      if (problem.status !== 404) setFailure(problem);
    }
  }

  // A refused token is not tried again: that would only use up the allowed tries.
  const waiting = issue?.status === "sent" && !paused && failure?.status !== 401;
  useEffect(() => {
    if (!waiting) return;
    const timer = setInterval(() => {
      if (Date.now() - checkSince > CHECK_FOR_MS) setPaused(true);
      else void check();
    }, CHECK_EVERY_MS);
    return () => clearInterval(timer);
  }, [waiting, checkSince, token]);

  return {
    issue,
    failure,
    sending,
    /** True after 5 minutes without a result. The issue is safe and can be continued any time. */
    paused,
    send,
    checkAgain: () => {
      setCheckSince(Date.now());
      setPaused(false);
      return check();
    },
  };
}

export function useNewPassword(token: string) {
  return useMutation({
    gcTime: 0,
    mutationFn: async (certificateId: string) =>
      (
        await api.post<Envelope<{ certificateId: string; uploadUrl: string; founderPassword: string }>>(
          `/admin/certificates/${certificateId}/password`,
          null,
          auth(token)
        )
      ).data.data,
  });
}
