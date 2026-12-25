import { put } from "@vercel/blob";

const MIME_TO_EXT: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/jpg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/avif": "avif",
  "image/gif": "gif",
  "image/svg+xml": "svg",
};

function normalizeBlobSegment(name: string): string {
  return (
    name
      .replace(/\.[^.]+$/, "")
      .toLowerCase()
      .replace(/[^a-z0-9-_]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 48) || "image"
  );
}

export async function uploadBufferToVercelBlob(
  buffer: Buffer,
  filenameHint: string,
  contentType: string,
  folder = "technews_articles"
) {
  if (!process.env.BLOB_READ_WRITE_TOKEN) {
    throw new Error("BLOB_READ_WRITE_TOKEN is not configured");
  }

  const normalizedMime = contentType.split(";")[0].trim().toLowerCase();
  const ext = MIME_TO_EXT[normalizedMime] || "webp";
  const pathname = `${folder}/${normalizeBlobSegment(filenameHint)}-${Date.now()}.${ext}`;

  const blob = await put(pathname, buffer, {
    access: "public",
    contentType: normalizedMime,
    addRandomSuffix: true,
    cacheControlMaxAge: 31536000,
  });

  return {
    url: blob.url,
    pathname: blob.pathname,
    format: ext,
  };
}

export async function uploadBase64ToVercelBlob(
  dataUrl: string,
  prefix: string,
  folder = "technews_articles"
): Promise<string | null> {
  if (!process.env.BLOB_READ_WRITE_TOKEN) {
    console.error("Missing BLOB_READ_WRITE_TOKEN; skipping inline image upload.");
    return null;
  }

  const parsed = dataUrl.match(/^data:(image\/[a-z0-9.+-]+);base64,([\s\S]+)$/i);
  if (!parsed) return null;

  const mimeType = parsed[1].toLowerCase();
  const buffer = Buffer.from(parsed[2].replace(/\s+/g, ""), "base64");
  const uploaded = await uploadBufferToVercelBlob(buffer, prefix, mimeType, folder);
  return uploaded.url;
}
