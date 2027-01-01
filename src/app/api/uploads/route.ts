import { NextResponse } from "next/server";
import { requireApiUser } from "@/lib/auth/session";
import { saveUploadedFile } from "@/lib/providers/storage";

export async function POST(req: Request) {
  const auth = await requireApiUser(req);
  if ("response" in auth) return auth.response;

  try {
    const formData = await req.formData();
    const file = formData.get("file");
    const purposeRaw = String(formData.get("purpose") || "material");
    const purpose = (
      ["qualification", "photo", "material", "practice_submission"].includes(purposeRaw)
        ? purposeRaw
        : "material"
    ) as "qualification" | "photo" | "material" | "practice_submission";

    if (!(file instanceof File)) {
      return NextResponse.json({ error: "No file provided" }, { status: 400 });
    }

    const saved = await saveUploadedFile({
      file,
      ownerId: auth.user.id,
      purpose,
      isPrivate: purpose !== "photo",
    });

    return NextResponse.json({
      file: {
        ...saved,
        downloadUrl: `/api/uploads/${saved.id}`,
      },
    }, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Upload failed" },
      { status: 400 }
    );
  }
}
