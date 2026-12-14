import path from "node:path";
import { KitError } from "./client.mjs";
import { readLocalFile } from "./files.mjs";

export const PNG_SIGNATURE = Buffer.from([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
]);
export const JPEG_SIGNATURE = Buffer.from([0xff, 0xd8, 0xff]);

// `content`, when given, is the file already read and checked by the caller.
export async function uploadFile(client, args, file, purpose, content) {
  if (!file || !args.organizationId)
    throw new KitError(
      "INVALID_INPUT",
      "Use --path (or --credential-file) and --org; store credentials also require --project.",
    );
  const fileName = path.basename(file);
  content ??= await readLocalFile(file, 10 * 1024 * 1024);
  // An image's bytes say what it is, whatever its name says.
  const fileType = content.subarray(0, 8).equals(PNG_SIGNATURE)
    ? "image/png"
    : content.subarray(0, 3).equals(JPEG_SIGNATURE)
      ? "image/jpeg"
      : /\.png$/i.test(fileName)
        ? "image/png"
        : /\.jpe?g$/i.test(fileName)
          ? "image/jpeg"
          : fileName.endsWith(".json")
            ? "application/json"
            : "application/octet-stream";
  const reservation = await client.run("files reserve", {
    organizationId: args.organizationId,
    ...(args.projectId ? { projectId: args.projectId } : {}),
  });
  let uploaded;
  try {
    const response = await fetch(reservation.uploadUrl, {
      method: "POST",
      headers: { "content-type": fileType },
      body: content,
      redirect: "error",
      signal: AbortSignal.timeout(120_000),
    });
    if (!response.ok) throw new Error("upload failed");
    uploaded = await response.json();
  } catch {
    throw new KitError(
      "UPLOAD_FAILED",
      "Storage upload failed. Retry the upload command.",
      { reason: "the storage upload failed" },
    );
  }
  if (typeof uploaded.storageId !== "string")
    throw new KitError("INVALID_RESPONSE", "Storage did not return a file ID.");
  const metadata = {
    organizationId: args.organizationId,
    ...(args.projectId ? { projectId: args.projectId } : {}),
    uploadReservationId: reservation.uploadReservationId,
    storageId: uploaded.storageId,
    fileName,
    fileType,
    fileSize: content.byteLength,
  };
  if (purpose === "android_service_account")
    await client.run("files validate-google", metadata);
  if (purpose === "apple_iap_review_screenshot")
    await client.run("files validate-screenshot", metadata);
  try {
    return await client.run("files save", {
      ...metadata,
      purpose,
      isInternal: true,
      ...(args.description ? { description: args.description } : {}),
    });
  } catch (error) {
    // Only this step records the file; a lost answer may hide a saved one.
    error.savingFile = true;
    throw error;
  }
}
