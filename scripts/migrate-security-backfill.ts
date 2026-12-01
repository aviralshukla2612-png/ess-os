import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";
import { encryptPii, isEncryptedPii } from "../src/lib/crypto";
import { getISTDateString } from "../src/lib/attendance/dateUtils";

const prisma = new PrismaClient();

async function main() {
  console.log("Running idempotent ESS OS security & schema backfill...");

  // 1. Hash any legacy plaintext user passwords with bcrypt cost 12
  const users = await prisma.user.findMany({
    select: { id: true, email: true, passwordHash: true },
  });
  let hashedCount = 0;
  for (const user of users) {
    if (!user.passwordHash.startsWith("$2")) {
      const hash = await bcrypt.hash(user.passwordHash, 12);
      await prisma.user.update({
        where: { id: user.id },
        data: { passwordHash: hash, tokenVersion: { increment: 1 } },
      });
      hashedCount++;
    }
  }
  console.log(`[1/3] Legacy plaintext passwords hashed: ${hashedCount}`);

  // 2. Encrypt legacy plaintext EmployeeKyc PII fields with AES-256-GCM
  const kycs = await prisma.employeeKyc.findMany();
  let encryptedCount = 0;
  for (const kyc of kycs) {
    const needsUpdate =
      (kyc.aadharNumber && !isEncryptedPii(kyc.aadharNumber)) ||
      (kyc.panNumber && !isEncryptedPii(kyc.panNumber)) ||
      (kyc.accountNumber && !isEncryptedPii(kyc.accountNumber)) ||
      (kyc.ifscCode && !isEncryptedPii(kyc.ifscCode));

    if (needsUpdate) {
      await prisma.employeeKyc.update({
        where: { id: kyc.id },
        data: {
          aadharNumber: encryptPii(kyc.aadharNumber),
          panNumber: encryptPii(kyc.panNumber),
          accountNumber: encryptPii(kyc.accountNumber),
          ifscCode: encryptPii(kyc.ifscCode),
        },
      });
      encryptedCount++;
    }
  }
  console.log(`[2/3] EmployeeKyc records encrypted: ${encryptedCount}`);

  // 3. Backfill Attendance.dateKey (IST YYYY-MM-DD), deduplicating same-day collisions safely
  const attendances = await prisma.attendance.findMany({
    where: { dateKey: null },
    orderBy: [{ employeeId: "asc" }, { punchIn: "asc" }],
  });
  const seen = new Set<string>();
  const existingKeys = await prisma.attendance.findMany({
    where: { dateKey: { not: null } },
    select: { employeeId: true, dateKey: true },
  });
  for (const row of existingKeys) {
    seen.add(`${row.employeeId}:${row.dateKey}`);
  }

  let backfilledCount = 0;
  let duplicateSuffixCount = 0;
  for (const att of attendances) {
    const baseKey = getISTDateString(att.punchIn || att.date);
    let key = baseKey;
    if (seen.has(`${att.employeeId}:${key}`)) {
      // Preserve historical row without data loss by tagging duplicate sequence
      key = `${baseKey}#dup-${att.id.slice(0, 6)}`;
      duplicateSuffixCount++;
    }
    seen.add(`${att.employeeId}:${key}`);
    await prisma.attendance.update({
      where: { id: att.id },
      data: { dateKey: key },
    });
    backfilledCount++;
  }
  console.log(
    `[3/3] Attendance.dateKey backfilled: ${backfilledCount} (historical duplicates preserved: ${duplicateSuffixCount})`
  );
}

main()
  .catch((err) => {
    console.error("Backfill failed:", err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
