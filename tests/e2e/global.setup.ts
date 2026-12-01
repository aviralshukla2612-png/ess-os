import { test as setup } from "@playwright/test";
import { PrismaClient } from "@prisma/client";
import { execSync } from "child_process";
import bcrypt from "bcryptjs";

setup("prepare isolated E2E test database and seed users", async () => {
  const dbUrl = process.env.DATABASE_URL || "file:./test-e2e.db";
  if (dbUrl.includes("production.db") && process.env.ALLOW_TEST_ON_PROD !== "true") {
    throw new Error(
      "REFUSING TO RUN E2E GLOBAL SETUP AGAINST production.db! Set DATABASE_URL to an isolated test DB (e.g. file:./test-e2e.db)."
    );
  }

  console.log(`--- RUNNING ISOLATED E2E GLOBAL SETUP (${dbUrl}) ---`);

  execSync("npx prisma migrate deploy", {
    stdio: "inherit",
    env: { ...process.env, DATABASE_URL: dbUrl },
  });

  const prisma = new PrismaClient({ datasources: { db: { url: dbUrl } } });

  try {
    const ownerRole = await prisma.role.upsert({
      where: { code: "OWNER" },
      update: {},
      create: { name: "Owner", code: "OWNER" },
    });
    const salesRole = await prisma.role.upsert({
      where: { code: "SALES" },
      update: {},
      create: { name: "Sales", code: "SALES" },
    });
    const employeeRole = await prisma.role.upsert({
      where: { code: "EMPLOYEE" },
      update: {},
      create: { name: "Employee", code: "EMPLOYEE" },
    });
    const clientRole = await prisma.role.upsert({
      where: { code: "CLIENT" },
      update: {},
      create: { name: "Client", code: "CLIENT" },
    });

    const passwordHash = await bcrypt.hash("TestPassword123!", 12);

    const owner = await prisma.user.upsert({
      where: { email: "owner@test.com" },
      update: { passwordHash, isActive: true, activeRole: "OWNER" },
      create: {
        email: "owner@test.com",
        passwordHash,
        name: "Test Owner",
        designation: "CEO",
        department: "Management",
        activeRole: "OWNER",
        userRoles: { create: { roleId: ownerRole.id } },
      },
    });

    await prisma.user.upsert({
      where: { email: "sales@test.com" },
      update: { passwordHash, isActive: true, activeRole: "SALES" },
      create: {
        email: "sales@test.com",
        passwordHash,
        name: "Test Sales",
        designation: "Sales Executive",
        department: "Sales",
        activeRole: "SALES",
        userRoles: { create: { roleId: salesRole.id } },
      },
    });

    await prisma.user.upsert({
      where: { email: "emp@test.com" },
      update: { passwordHash, isActive: true, activeRole: "EMPLOYEE" },
      create: {
        email: "emp@test.com",
        passwordHash,
        name: "Test Employee",
        designation: "Developer",
        department: "Engineering",
        activeRole: "EMPLOYEE",
        userRoles: { create: { roleId: employeeRole.id } },
        employeeProfile: {
          create: {
            employeeIdCode: "EMP-TEST-01",
          },
        },
      },
    });

    await prisma.user.upsert({
      where: { email: "client@test.com" },
      update: { passwordHash, isActive: true, activeRole: "CLIENT" },
      create: {
        email: "client@test.com",
        passwordHash,
        name: "Test Client User",
        designation: "Client",
        department: "External",
        activeRole: "CLIENT",
        userRoles: { create: { roleId: clientRole.id } },
        createdClients: {
          create: {
            clientNumber: "CLT-TEST-01",
            companyName: "Test Client Corp",
            phone: "+1234567890",
            email: "client@test.com",
          },
        },
      },
    });

    const clientDb = await prisma.client.findFirst({ where: { email: "client@test.com" } });
    if (clientDb) {
      const project = await prisma.project.upsert({
        where: { projectNumber: "PRJ-TEST-01" },
        update: {},
        create: {
          projectNumber: "PRJ-TEST-01",
          name: "Test Project",
          clientId: clientDb.id,
          createdById: owner.id,
        },
      });

      await prisma.clientPortalToken.upsert({
        where: { token: "test-portal-token-123" },
        update: { expiresAt: new Date(Date.now() + 86400000), isActive: true },
        create: {
          token: "test-portal-token-123",
          clientId: clientDb.id,
          projectId: project.id,
          expiresAt: new Date(Date.now() + 86400000),
        },
      });
    }
  } finally {
    await prisma.$disconnect();
  }

  console.log("--- ISOLATED E2E GLOBAL SETUP COMPLETE ---");
});
