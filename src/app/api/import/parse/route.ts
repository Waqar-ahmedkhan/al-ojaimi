import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { parseUploadedFile, UploadValidationError } from "@/lib/p6-parser";
import { requireAuth } from "@/lib/api-guard";

const MAX_UPLOAD_BYTES = 25 * 1024 * 1024;
export const maxDuration = 60;

export async function POST(req: NextRequest) {
  const auth = await requireAuth(req, ["ADMIN", "PROJECT_DIRECTOR"]);
  if ("error" in auth) return auth.error;
  try {
    const formData = await req.formData();
    const file = formData.get("file");
    if (!(file instanceof File)) {
      return NextResponse.json(
        {
          code: "NO_FILE",
          title: "No file selected",
          error: "Please choose a Primavera P6 (.xer, .xml, .zip) or spreadsheet (.xlsx, .xls, .csv) file to upload.",
          hint: "Drag and drop a file onto the upload box or click the Browse button.",
        },
        { status: 400 }
      );
    }
    if (file.size > MAX_UPLOAD_BYTES) {
      const sizeMb = (file.size / (1024 * 1024)).toFixed(1);
      return NextResponse.json(
        {
          code: "FILE_TOO_LARGE",
          title: "File is too large to upload",
          error: `This file is ${sizeMb} MB, which exceeds the 25 MB upload limit.`,
          hint: "Compress your .xml or .xer schedule into a .zip file (usually 80–90% smaller) and upload the .zip instead.",
        },
        { status: 413 }
      );
    }

    const buf = Buffer.from(await file.arrayBuffer());
    const parsed = await parseUploadedFile(buf, file.name);

    const existingDuplicate = await prisma.syncRun.findFirst({
      where: { fileSha256: parsed.fileSha256 },
      orderBy: { createdAt: "desc" },
    });

    if (parsed.kind === "P6_PROJECT") {
      const matchedProject = await prisma.project.findFirst({
        where: { contractNo: parsed.contractNo, archivedAt: null },
        select: {
          id: true,
          name: true,
          contractNo: true,
          dataDate: true,
          overallProgressPct: true,
          floatTotal: true,
          budgetBac: true,
          actualCost: true,
          programId: true,
        },
      });

      const delta = matchedProject
        ? {
            previousDataDate: matchedProject.dataDate,
            previousProgressPct: matchedProject.overallProgressPct,
            progressDeltaPct: Number((parsed.overallProgressPct - matchedProject.overallProgressPct).toFixed(2)),
            previousFloatDays: matchedProject.floatTotal,
          }
        : null;

      return NextResponse.json({
        parsed,
        matchedProject,
        delta,
        isDuplicateSha: Boolean(existingDuplicate),
        duplicateRunDate: existingDuplicate?.createdAt ?? null,
      });
    }

    return NextResponse.json({
      parsed,
      matchedProject: null,
      delta: null,
      isDuplicateSha: Boolean(existingDuplicate),
      duplicateRunDate: existingDuplicate?.createdAt ?? null,
    });
  } catch (err) {
    if (err instanceof UploadValidationError) {
      return NextResponse.json(
        {
          code: err.code,
          title: err.title,
          error: err.message,
          hint: err.hint,
        },
        { status: 422 }
      );
    }
    return NextResponse.json(
      {
        code: "PARSE_ERROR",
        title: "Could not read this file",
        error: "We ran into an unexpected problem while reading this file.",
        hint: "Check that the file is not damaged or open in another program, then re-export and try again.",
      },
      { status: 422 }
    );
  }
}
