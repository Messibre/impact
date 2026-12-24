import { createHash } from "crypto";
import fs from "fs/promises";
import { uploadedFiles } from "../middlewares/upload.middleware";
import { issueCertificateSchema } from "../schemas/certificate.schema";
import { resetFounderPassword } from "../services/auth.service";
import { detectFileType } from "../services/fileType";
import { adminOverview, continueIssue, IssueView, startIssue, uploadUrl } from "../services/issue.service";
import { ApiError } from "../utils/ApiError";
import { sendResponse } from "../utils/ApiResponse";
import { asyncHandler } from "../utils/asyncHandler";

const MESSAGES: Record<IssueView["status"], string> = {
  draft: "Saved, nothing was sent",
  sent: "Sent, waiting for the network to confirm",
  issued: "Certificate issued",
  failed: "Nothing was issued",
};

const answer = (res: Parameters<typeof sendResponse>[0], issue: IssueView) =>
  sendResponse(res, issue.status === "issued" ? 201 : issue.status === "failed" ? 200 : 202, MESSAGES[issue.status], issue);

export const issueCertificate = asyncHandler(async (req, res) => {
  const request = issueCertificateSchema.parse(req.body);
  const image = uploadedFiles(req).image;
  if (image) {
    const type = await detectFileType(image.path);
    if (type === "heic" || type?.kind !== "photo") throw new ApiError(400, "The photo must be a JPEG, PNG or WebP picture. Nothing was issued.");
  }
  const photo = image && { path: image.path, hash: createHash("sha256").update(await fs.readFile(image.path)).digest("hex") };
  answer(res, await startIssue(request, photo ?? null));
});

export const checkIssue = asyncHandler(async (req, res) => {
  answer(res, await continueIssue(req.params.issueId));
});

// Also how the admin page tests a token before it shows the form. clientAddress
// lets the operator verify TRUST_PROXY_HOPS: it must be their own address.
export const overview = asyncHandler(async (req, res) => {
  sendResponse(res, 200, "Overview", { ...(await adminOverview()), clientAddress: req.ip });
});

export const newPassword = asyncHandler(async (req, res) => {
  const { certificateId } = req.params;
  const founderPassword = await resetFounderPassword(certificateId);
  sendResponse(res, 200, "New password created. The old one no longer works.", {
    certificateId,
    uploadUrl: uploadUrl(certificateId),
    founderPassword,
  });
});
