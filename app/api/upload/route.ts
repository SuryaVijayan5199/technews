import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { isStaff } from "@/lib/permissions";
import { uploadBufferToVercelBlob } from "@/lib/blob";

const MAX_FILE_SIZE = 500 * 1024; // 500 KB limit for input files

export async function POST(req: Request) {
  // Auth check — require staff session
  const session = await auth();
  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (!isStaff(session.user.role)) {
    return NextResponse.json({ error: "Staff access required" }, { status: 403 });
  }

  if (!process.env.BLOB_READ_WRITE_TOKEN) {
    return NextResponse.json(
      { error: "Image upload is not configured. Please contact the administrator." },
      { status: 503 }
    );
  }

  try {
    const formData = await req.formData();
    const file = formData.get("file") as File;

    if (!file) {
      return NextResponse.json({ error: "No file provided" }, { status: 400 });
    }

    // 500 KB size limit check
    if (file.size > MAX_FILE_SIZE) {
      return NextResponse.json(
        {
          error: `File too large. Maximum allowed size is 500 KB. Your file is ${(file.size / 1024).toFixed(1)} KB.`,
        },
        { status: 400 }
      );
    }

    // Must be image mime type
    if (!file.type.startsWith("image/")) {
      return NextResponse.json(
        { error: "Only image files (JPEG, PNG, WEBP, GIF, SVG) are allowed." },
        { status: 400 }
      );
    }

    const bytes = await file.arrayBuffer();
    const buffer = Buffer.from(bytes);

    const uploaded = await uploadBufferToVercelBlob(
      buffer,
      file.name || "article-image",
      file.type,
      "technews_articles"
    );

    return NextResponse.json({
      url: uploaded.url,
      publicId: uploaded.pathname,
      format: uploaded.format,
      provider: "vercel-blob",
    });
  } catch (error) {
    console.error("Upload error:", error);
    return NextResponse.json(
      { error: "Failed to process uploaded image. Please try another image file." },
      { status: 500 }
    );
  }
}
