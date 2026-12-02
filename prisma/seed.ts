import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";
import crypto from "crypto";

const prisma = new PrismaClient();

function getTodayIstDateKey(): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

async function main() {
  if (process.env.NODE_ENV === "production" && process.env.ALLOW_PROD_SEED !== "true") {
    throw new Error(
      "REFUSING TO RUN DESTRUCTIVE SEED IN PRODUCTION. Set ALLOW_PROD_SEED=true explicitly if you truly intend to reset production data."
    );
  }

  console.log("🌱 Seeding ESS OS database with realistic company data...");

  // Clean existing records for fresh dev/test seed
  await prisma.activityEvent.deleteMany();
  await prisma.notification.deleteMany();
  await prisma.clientApproval.deleteMany();
  await prisma.clientUpdate.deleteMany();
  await prisma.clientPortalToken.deleteMany();
  await prisma.quote.deleteMany();
  await prisma.invoice.deleteMany();
  await prisma.paymentMilestone.deleteMany();
  await prisma.clientNote.deleteMany();
  await prisma.clientWebsite.deleteMany();
  await prisma.employeeKyc.deleteMany();
  await prisma.leaveRequest.deleteMany();
  await prisma.companyHoliday.deleteMany();
  await prisma.systemSetting.deleteMany();

  await prisma.workSession.deleteMany();
  await prisma.employeeStatusEvent.deleteMany();
  await prisma.attendance.deleteMany();
  await prisma.changeRequest.deleteMany();
  await prisma.clientDiscussion.deleteMany();
  await prisma.projectNote.deleteMany();
  await prisma.documentVersion.deleteMany();
  await prisma.projectDocument.deleteMany();
  await prisma.task.deleteMany();
  await prisma.projectChecklist.deleteMany();
  await prisma.projectStage.deleteMany();
  await prisma.projectMembership.deleteMany();
  await prisma.project.deleteMany();
  await prisma.projectType.deleteMany();
  await prisma.clientContact.deleteMany();
  await prisma.client.deleteMany();
  await prisma.leadActivity.deleteMany();
  await prisma.leadFollowup.deleteMany();
  await prisma.lead.deleteMany();
  await prisma.employee.deleteMany();
  await prisma.userRole.deleteMany();
  await prisma.user.deleteMany();
  await prisma.role.deleteMany();

  // 1. Roles
  const ownerRole = await prisma.role.upsert({
    where: { code: "OWNER" },
    update: {},
    create: { code: "OWNER", name: "Owner / Super Admin", description: "Full operational & financial control" },
  });

  const salesRole = await prisma.role.upsert({
    where: { code: "SALES" },
    update: {},
    create: { code: "SALES", name: "Sales Executive", description: "Lead pipeline & client onboarding" },
  });

  const employeeRole = await prisma.role.upsert({
    where: { code: "EMPLOYEE" },
    update: {},
    create: { code: "EMPLOYEE", name: "Employee / Team Member", description: "Internal workforce" },
  });

  const clientRole = await prisma.role.upsert({
    where: { code: "CLIENT" },
    update: {},
    create: { code: "CLIENT", name: "Client Portal User", description: "External safe portal access" },
  });

  const seedPassword = process.env.SEED_DEFAULT_PASSWORD || "EssDemo@2026!";
  const defaultPasswordHash = await bcrypt.hash(seedPassword, 12);

  // 2. Users
  const ownerUser = await prisma.user.upsert({
    where: { email: "owner@esscompany.com" },
    update: {},
    create: {
      email: "owner@esscompany.com",
      passwordHash: defaultPasswordHash,
      name: "Rahul ESS",
      designation: "Founder & CEO",
      department: "Management",
      activeRole: "OWNER",
      avatarUrl: "https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150",
    },
  });

  const salesUser = await prisma.user.upsert({
    where: { email: "karan.sales@esscompany.com" },
    update: {},
    create: {
      email: "karan.sales@esscompany.com",
      passwordHash: defaultPasswordHash,
      name: "Karan Verma",
      designation: "Head of Sales",
      department: "Sales",
      activeRole: "SALES",
      avatarUrl: "https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=150",
    },
  });

  const tmUser = await prisma.user.upsert({
    where: { email: "meet.lead@esscompany.com" },
    update: {},
    create: {
      email: "meet.lead@esscompany.com",
      passwordHash: defaultPasswordHash,
      name: "Meet Shah",
      designation: "Senior Tech Lead",
      department: "Engineering",
      activeRole: "EMPLOYEE",
      avatarUrl: "https://images.unsplash.com/photo-1500648767791-00dcc994a43e?w=150",
    },
  });

  const devUser = await prisma.user.upsert({
    where: { email: "dev.patel@esscompany.com" },
    update: {},
    create: {
      email: "dev.patel@esscompany.com",
      passwordHash: defaultPasswordHash,
      name: "Dev Patel",
      designation: "Full-Stack Developer",
      department: "Engineering",
      activeRole: "EMPLOYEE",
      avatarUrl: "https://images.unsplash.com/photo-1472099645785-5658abf4ff4e?w=150",
    },
  });

  const designerUser = await prisma.user.upsert({
    where: { email: "priya.ux@esscompany.com" },
    update: {},
    create: {
      email: "priya.ux@esscompany.com",
      passwordHash: defaultPasswordHash,
      name: "Priya Desai",
      designation: "Lead UI/UX Designer",
      department: "Design",
      activeRole: "EMPLOYEE",
      avatarUrl: "https://images.unsplash.com/photo-1494790108377-be9c29b29330?w=150",
    },
  });

  const qaUser = await prisma.user.upsert({
    where: { email: "jay.qa@esscompany.com" },
    update: {},
    create: {
      email: "jay.qa@esscompany.com",
      passwordHash: defaultPasswordHash,
      name: "Jay Shah",
      designation: "QA Lead",
      department: "Quality Assurance",
      activeRole: "EMPLOYEE",
      avatarUrl: "https://images.unsplash.com/photo-1519085360753-af0119f7cbe7?w=150",
    },
  });

  const clientUser = await prisma.user.upsert({
    where: { email: "rajesh@abcretailers.com" },
    update: {},
    create: {
      email: "rajesh@abcretailers.com",
      passwordHash: defaultPasswordHash,
      name: "Rajesh Mehta",
      designation: "CEO",
      department: "Client",
      activeRole: "CLIENT",
      avatarUrl: "https://images.unsplash.com/photo-1560250097-0b93528c311a?w=150",
    },
  });

  // Assign Roles
  const roleAssignments = [
    { userId: ownerUser.id, roleId: ownerRole.id },
    { userId: salesUser.id, roleId: salesRole.id },
    { userId: tmUser.id, roleId: employeeRole.id },
    { userId: devUser.id, roleId: employeeRole.id },
    { userId: designerUser.id, roleId: employeeRole.id },
    { userId: qaUser.id, roleId: employeeRole.id },
    { userId: clientUser.id, roleId: clientRole.id },
  ];

  for (const assign of roleAssignments) {
    await prisma.userRole.upsert({
      where: { userId_roleId: { userId: assign.userId, roleId: assign.roleId } },
      update: {},
      create: assign,
    });
  }

  // Employee Profiles
  const empOwner = await prisma.employee.upsert({
    where: { userId: ownerUser.id },
    update: {},
    create: {
      userId: ownerUser.id,
      employeeIdCode: "EMP-OWNER",
      salaryMonthly: 500000,
      skillsJson: JSON.stringify(["Management", "Strategy", "Operations"]),
    },
  });

  const empSales = await prisma.employee.upsert({
    where: { userId: salesUser.id },
    update: {},
    create: {
      userId: salesUser.id,
      employeeIdCode: "EMP-SALES",
      salaryMonthly: 150000,
      skillsJson: JSON.stringify(["Sales", "Negotiation", "CRM"]),
    },
  });

  const empMeet = await prisma.employee.upsert({
    where: { userId: tmUser.id },
    update: {},
    create: {
      userId: tmUser.id,
      employeeIdCode: "EMP-001",
      salaryMonthly: 125000,
      skillsJson: JSON.stringify(["Node.js", "React", "Architecture", "PostgreSQL"]),
    },
  });

  const empDev = await prisma.employee.upsert({
    where: { userId: devUser.id },
    update: {},
    create: {
      userId: devUser.id,
      employeeIdCode: "EMP-002",
      salaryMonthly: 85000,
      skillsJson: JSON.stringify(["Next.js", "TypeScript", "Tailwind CSS", "Prisma"]),
    },
  });

  const empPriya = await prisma.employee.upsert({
    where: { userId: designerUser.id },
    update: {},
    create: {
      userId: designerUser.id,
      employeeIdCode: "EMP-003",
      salaryMonthly: 90000,
      skillsJson: JSON.stringify(["Figma", "UI/UX", "Design Systems", "Prototyping"]),
    },
  });

  const empJay = await prisma.employee.upsert({
    where: { userId: qaUser.id },
    update: {},
    create: {
      userId: qaUser.id,
      employeeIdCode: "EMP-004",
      salaryMonthly: 75000,
      skillsJson: JSON.stringify(["Automated Testing", "Playwright", "API Testing"]),
    },
  });

  // 3. Leads (Sales CRM)
  const lead1 = await prisma.lead.create({
    data: {
      leadNumber: "LEAD-2026-001",
      contactPerson: "Rajesh Mehta",
      companyName: "ABC Retailers Pvt Ltd",
      mobile: "+91 98765 43210",
      whatsapp: "+91 98765 43210",
      email: "rajesh@abcretailers.com",
      source: "REFERRAL",
      interestedService: "E-Commerce Website & Mobile App",
      description: "Needs full multi-vendor e-commerce platform with Razorpay and WhatsApp integration.",
      estimatedBudget: 350000,
      expectedValue: 400000,
      priority: "HOT",
      status: "WON",
      assignedSalespersonId: salesUser.id,
      createdById: salesUser.id,
      remarks: "Converted to project on 01 Aug 2026.",
    },
  });

  const lead2 = await prisma.lead.create({
    data: {
      leadNumber: "LEAD-2026-002",
      contactPerson: "Suresh Shah",
      companyName: "Apex SaaS Solutions",
      mobile: "+91 98989 12345",
      whatsapp: "+91 98989 12345",
      email: "suresh@apexsaas.io",
      source: "WEBSITE",
      interestedService: "Custom SaaS Web Application",
      description: "Cloud-based inventory management dashboard with multi-tenant API backend.",
      estimatedBudget: 600000,
      expectedValue: 650000,
      priority: "HIGH",
      status: "NEGOTIATION",
      assignedSalespersonId: salesUser.id,
      createdById: salesUser.id,
      nextFollowupAt: new Date(Date.now() + 86400000), // Tomorrow
      remarks: "Sent revised proposal with payment milestone options.",
    },
  });

  const lead3 = await prisma.lead.create({
    data: {
      leadNumber: "LEAD-2026-003",
      contactPerson: "Anita Sharma",
      companyName: "Zenith Tech Labs",
      mobile: "+91 97123 45678",
      whatsapp: "+91 97123 45678",
      email: "anita@zenithlabs.com",
      source: "DIRECT",
      interestedService: "AI Workflow Automation",
      description: "Automated WhatsApp lead responder and document processing bot.",
      estimatedBudget: 200000,
      expectedValue: 220000,
      priority: "MEDIUM",
      status: "MEETING",
      assignedSalespersonId: salesUser.id,
      createdById: salesUser.id,
      nextFollowupAt: new Date(Date.now() - 3600000 * 3), // Overdue by 3 hours
      remarks: "Demo meeting scheduled for today.",
    },
  });

  // Follow-ups
  await prisma.leadFollowup.create({
    data: {
      leadId: lead2.id,
      salespersonId: salesUser.id,
      scheduledAt: new Date(),
      communicationType: "CALL",
      notes: "Discussed custom SLA terms with Suresh. Agreed to 4 payment milestones.",
      result: "PROPOSAL_REVISED",
      nextAction: "Send final agreement",
      status: "COMPLETED",
    },
  });

  // 4. Clients
  const clientABC = await prisma.client.create({
    data: {
      clientNumber: "CLT-001",
      companyName: "ABC Retailers Pvt Ltd",
      billingAddress: "Suite 402, Trade Tower, CG Road, Ahmedabad 380009",
      taxId: "24AAACA12341Z5",
      phone: "+91 98765 43210",
      email: "rajesh@abcretailers.com",
      notes: "VIP Client. High priority for e-commerce launch before festive season.",
      totalBusiness: 236000,
      outstandingBalance: 118000,
      createdById: ownerUser.id,
      contacts: {
        create: [
          {
            name: "Rajesh Mehta",
            designation: "CEO & Founder",
            email: "rajesh@abcretailers.com",
            phone: "+91 98765 43210",
            isPrimary: true,
          },
          {
            name: "Priya Shah",
            designation: "Accounts Manager",
            email: "accounts@abcretailers.com",
            phone: "+91 98765 43211",
            isPrimary: false,
          },
        ],
      },
    },
  });

  // 5. Project Types
  const typeEcom = await prisma.projectType.create({
    data: {
      name: "E-Commerce Website",
      code: "ECOM_WEB",
      description: "Standard E-Commerce Playbook with Payment & Logistics Integration",
    },
  });

  // 6. Project
  const projectABC = await prisma.project.create({
    data: {
      projectNumber: "PRJ-2026-001",
      name: "ABC E-Commerce Storefront & Mobile API",
      clientId: clientABC.id,
      projectTypeId: typeEcom.id,
      description: "Modern headless e-commerce store with custom product builder, Razorpay checkout, and WhatsApp order tracking.",
      scopeText: "1. Responsive Homepage & Catalog\n2. Guest & User Auth\n3. Cart & Razorpay Payment\n4. Admin Order Dashboard\n5. WhatsApp Notification Webhook",
      contractValue: 400000,
      startDate: new Date("2026-07-01"),
      targetDeadline: new Date("2026-09-15"),
      status: "IN_PROGRESS",
      priority: "HIGH",
      progressPercentage: 72,
      liveUrl: "https://staging.abcretailers.com",
      stagingUrl: "https://abc-staging.esscompany.com",
      designUrl: "https://figma.com/file/abc-ecommerce-design",
      createdById: ownerUser.id,
    },
  });

  // 7. Project Memberships (Including Historical Retention!)
  // Meet Shah is TM
  await prisma.projectMembership.create({
    data: {
      projectId: projectABC.id,
      employeeId: empMeet.id,
      roleInProject: "TM",
      assignedById: ownerUser.id,
    },
  });

  // Dev Patel is Member
  await prisma.projectMembership.create({
    data: {
      projectId: projectABC.id,
      employeeId: empDev.id,
      roleInProject: "MEMBER",
      assignedById: ownerUser.id,
    },
  });

  // Priya Desai was assigned, but removed later (Historical Audit Demo)
  await prisma.projectMembership.create({
    data: {
      projectId: projectABC.id,
      employeeId: empPriya.id,
      roleInProject: "MEMBER",
      assignedAt: new Date("2026-07-01"),
      removedAt: new Date("2026-07-20"),
      assignedById: ownerUser.id,
      removedById: ownerUser.id,
      removalReason: "Design Phase completed successfully. Reassigned to Apex SaaS project.",
      isActive: false,
    },
  });

  // 8. Stages & Checklists
  const stage1 = await prisma.projectStage.create({
    data: {
      projectId: projectABC.id,
      name: "1. Planning & Scope Approval",
      orderIndex: 1,
      weight: 10,
      progressPercentage: 100,
      status: "COMPLETED",
    },
  });

  const stage2 = await prisma.projectStage.create({
    data: {
      projectId: projectABC.id,
      name: "2. UI/UX Design System",
      orderIndex: 2,
      weight: 20,
      progressPercentage: 100,
      status: "COMPLETED",
      requiresClientSignOff: true,
      signOffStatus: "READY_FOR_REVIEW",
    },
  });

  const stage3 = await prisma.projectStage.create({
    data: {
      projectId: projectABC.id,
      name: "3. Full-Stack Development",
      orderIndex: 3,
      weight: 40,
      progressPercentage: 68,
      status: "IN_PROGRESS",
    },
  });

  const stage4 = await prisma.projectStage.create({
    data: {
      projectId: projectABC.id,
      name: "4. Testing & QA",
      orderIndex: 4,
      weight: 15,
      progressPercentage: 20,
      status: "PENDING",
    },
  });

  // Checklists in Development Stage
  await prisma.projectChecklist.createMany({
    data: [
      {
        stageId: stage3.id,
        title: "Product Catalog & Filtering API",
        status: "COMPLETED",
        assignedToId: devUser.id,
        completedById: devUser.id,
        completedAt: new Date("2026-07-25"),
        weight: 1,
      },
      {
        stageId: stage3.id,
        title: "Razorpay Webhook Payment Integration",
        status: "IN_PROGRESS",
        assignedToId: devUser.id,
        weight: 1.5,
        notes: "Waiting for production credentials verification from client.",
      },
      {
        stageId: stage3.id,
        title: "Guest Checkout & Cart Validation",
        status: "COMPLETED",
        assignedToId: devUser.id,
        completedById: devUser.id,
        completedAt: new Date("2026-07-29"),
        weight: 1,
      },
      {
        stageId: stage3.id,
        title: "WhatsApp Order Confirmation Webhook",
        status: "PENDING",
        assignedToId: tmUser.id,
        weight: 1,
      },
    ],
  });

  // 9. Tasks
  await prisma.task.create({
    data: {
      projectId: projectABC.id,
      stageId: stage3.id,
      title: "Fix Razorpay Signature Verification Flake",
      description: "Ensure HMAC SHA256 checksum comparison is constant-time to prevent timing attacks.",
      assignedToId: devUser.id,
      createdById: tmUser.id,
      priority: "HIGH",
      status: "IN_PROGRESS",
      startDate: new Date(),
      deadline: new Date(Date.now() + 86400000 * 2),
      estimatedHours: 6,
      actualHours: 4,
    },
  });

  // 10. Documents & Version History (Includes Client-Visible Baseline SOW for Digital Sign-Off)
  const doc1 = await prisma.projectDocument.create({
    data: {
      projectId: projectABC.id,
      title: "Baseline Scope of Work (SOW) & Deliverables Agreement",
      category: "SCOPE_OF_WORK",
      visibility: "CLIENT_VISIBLE",
      approvalStatus: "PENDING_APPROVAL",
      content: `# Baseline Scope of Work (SOW) — ABC E-Commerce Storefront\n\n## 1. In-Scope Deliverables\n- Responsive Storefront (Homepage, Category Catalog, Product Details, Search)\n- Guest Checkout & Customer Account Management\n- Razorpay Payment Gateway Integration (UPI, Cards, NetBanking)\n- Admin Order & Inventory Management Panel\n- Automated WhatsApp Order Confirmation Notifications\n\n## 2. Explicit Out-of-Scope / Exclusions\n- Native iOS/Android mobile applications (quoted separately)\n- ERP / Tally accounting sync beyond CSV order export\n- Third-party SMS/WhatsApp gateway charges, domain, and cloud hosting fees\n- Unlimited design iterations after Design System Sign-Off\n\n## 3. Client Responsibilities & Review SLA\n- Provide finalized product catalog CSV, brand assets, and live Razorpay KYC keys prior to Stage 3.\n- Review and respond to milestone sign-off requests within 3 business days; delays shift target launch dates day-for-day.\n\n## 4. Change Request Policy\nAny feature addition or workflow modification beyond Section 1 will be scoped as a formal Change Request (CR) with explicit cost and timeline approval prior to development.`,
      version: 2,
      createdById: ownerUser.id,
      updatedById: tmUser.id,
    },
  });

  await prisma.documentVersion.create({
    data: {
      documentId: doc1.id,
      version: 1,
      content: "# Baseline Scope of Work (SOW)\n\nInitial draft with Stripe integration.",
      changeReason: "Client requested Razorpay instead of Stripe for local INR processing.",
      updatedById: tmUser.id,
    },
  });

  await prisma.projectDocument.create({
    data: {
      projectId: projectABC.id,
      title: "Internal Technical Architecture & Webhook Runbook",
      category: "ARCHITECTURE",
      visibility: "INTERNAL",
      approvalStatus: "DRAFT",
      content: "# Internal Architecture Notes\n\n- Next.js App Router + Prisma\n- Webhook endpoint: /api/webhooks/razorpay\n- Staging credentials managed in vault.",
      version: 1,
      createdById: tmUser.id,
      updatedById: tmUser.id,
    },
  });

  // 11. Notes & Client Discussions
  await prisma.projectNote.create({
    data: {
      projectId: projectABC.id,
      authorId: devUser.id,
      content: "Webhook test environment passed with 100% test coverage. Staging URL updated.",
      visibility: "INTERNAL",
    },
  });

  const contactPrimary = await prisma.clientContact.findFirst({ where: { clientId: clientABC.id } });
  await prisma.clientDiscussion.create({
    data: {
      projectId: projectABC.id,
      clientContactId: contactPrimary?.id,
      summary: "Weekly Progress Call with Rajesh Mehta",
      discussionText: "Discussed guest checkout flows and Razorpay integration timeline. Client requested guest checkout without forced registration.",
      decisionsText: "✓ Guest checkout approved\n✓ WhatsApp confirmation approved",
      actionItemsText: "Dev: Finalize Razorpay webhook\nClient: Send production API credentials",
      createdById: tmUser.id,
    },
  });

  // 12. Change Requests
  await prisma.changeRequest.create({
    data: {
      requestNumber: "CR-2026-001",
      projectId: projectABC.id,
      requestedBy: "Rajesh Mehta (Client)",
      source: "CLIENT",
      originalRequirement: "Standard single-address checkout flow.",
      requestedChange: "Add multi-address shipping & gift messaging options during checkout.",
      reason: "Holiday season promotional campaigns demand gift ordering capability.",
      technicalImpact: "Requires schema update for ShippingAddress array and message payload.",
      timelineImpactDays: 4,
      costImpactAmount: 25000,
      estimatedHours: 16,
      status: "APPROVED",
      approvedById: ownerUser.id,
      approvedAt: new Date("2026-07-28"),
      clientRespondedByName: "Rajesh Mehta",
      clientRespondedAt: new Date("2026-07-28"),
      clientDecisionNote: "Approved for festive launch.",
    },
  });

  await prisma.changeRequest.create({
    data: {
      requestNumber: "CR-2026-002",
      projectId: projectABC.id,
      requestedBy: "Rajesh Mehta (Client)",
      source: "CLIENT",
      originalRequirement: "Standard flat-rate shipping calculator across India.",
      requestedChange: "Integrate Shiprocket live pincode serviceability & real-time courier rate calculation on checkout.",
      reason: "Reduce shipping margin leakage on heavy festive orders.",
      technicalImpact: "Adds Shiprocket OAuth token manager, pincode caching, and dynamic rate breakdown.",
      timelineImpactDays: 3,
      costImpactAmount: 18500,
      estimatedHours: 12,
      status: "PENDING_CLIENT_APPROVAL",
    },
  });

  // 13. Attendance & Work Sessions
  await prisma.attendance.create({
    data: {
      employeeId: empDev.id,
      dateKey: getTodayIstDateKey(),
      punchIn: new Date(Date.now() - 3600000 * 5), // Punched in 5 hours ago
      status: "PRESENT",
      totalMinutes: 300,
    },
  });

  await prisma.employeeStatusEvent.create({
    data: {
      employeeId: empDev.id,
      statusType: "WORKING",
      startedAt: new Date(Date.now() - 3600000 * 2),
      notes: "Working on Razorpay webhook signature testing",
    },
  });

  await prisma.workSession.create({
    data: {
      employeeId: empDev.id,
      projectId: projectABC.id,
      statusType: "WORKING",
      startedAt: new Date(Date.now() - 3600000 * 2),
      durationMinutes: 120,
      notes: "Testing Razorpay HMAC webhook verification",
    },
  });



  // 15. Financial Milestones & Invoices
  await prisma.paymentMilestone.createMany({
    data: [
      {
        projectId: projectABC.id,
        title: "Milestone 1: Project Advance",
        amount: 100000,
        dueDate: new Date("2026-07-05"),
        status: "PAID",
        paidAmount: 100000,
        paidAt: new Date("2026-07-06"),
        paymentMethod: "NEFT",
        transactionReference: "NEFT202607060012",
        invoiceNumber: "INV-2026-001",
      },
      {
        projectId: projectABC.id,
        title: "Milestone 2: Design Approval & Development Start",
        amount: 100000,
        dueDate: new Date("2026-07-25"),
        status: "OVERDUE",
        paidAmount: 15000,
        notes: "Client requested 3 days extension for accounts processing.",
        invoiceNumber: "INV-2026-002",
      },
      {
        projectId: projectABC.id,
        title: "Milestone 3: QA & UAT Signoff",
        amount: 100000,
        dueDate: new Date("2026-08-25"),
        status: "UPCOMING",
      },
      {
        projectId: projectABC.id,
        title: "Milestone 4: Production Launch & Handover",
        amount: 100000,
        dueDate: new Date("2026-09-15"),
        status: "UPCOMING",
      },
    ],
  });

  await prisma.invoice.create({
    data: {
      invoiceNumber: "INV-2026-001",
      projectId: projectABC.id,
      clientId: clientABC.id,
      issueDate: new Date("2026-07-05"),
      dueDate: new Date("2026-07-10"),
      totalAmount: 100000,
      taxRate: 18,
      taxAmount: 18000,
      grandTotal: 118000,
      paidAmount: 118000,
      paidAt: new Date("2026-07-06"),
      paymentMethod: "NEFT",
      transactionReference: "NEFT202607060012",
      status: "PAID",
      itemsJson: JSON.stringify([
        { description: "Milestone 1: Project Advance & Architecture Kickoff", amount: 100000 },
      ]),
    },
  });

  await prisma.invoice.create({
    data: {
      invoiceNumber: "INV-2026-002",
      projectId: projectABC.id,
      clientId: clientABC.id,
      issueDate: new Date("2026-07-25"),
      dueDate: new Date("2026-07-30"),
      totalAmount: 100000,
      taxRate: 18,
      taxAmount: 18000,
      grandTotal: 118000,
      paidAmount: 0,
      status: "OVERDUE",
      itemsJson: JSON.stringify([
        { description: "Milestone 2: UI/UX Design Approval & Full-Stack Core Development", amount: 100000 },
      ]),
    },
  });

  // 16. Client Portal Token (CSPRNG or test override)
  const portalTokenValue = process.env.SEED_PORTAL_TOKEN || crypto.randomBytes(24).toString("hex");
  await prisma.clientPortalToken.create({
    data: {
      clientId: clientABC.id,
      projectId: projectABC.id,
      token: portalTokenValue,
      label: "Primary Client Access — Rajesh Mehta",
      expiresAt: new Date(Date.now() + 86400000 * 30), // 30 days
      isActive: true,
    },
  });

  // 17. Published Client Update + Internal Team Update (for visibility isolation)
  await prisma.clientUpdate.create({
    data: {
      projectId: projectABC.id,
      title: "Development Sprint 2 Completed - Staging Environment Updated",
      content: "We have finalized product catalog APIs and guest checkout flows. You can test live on the staging URL.",
      blockers: "Awaiting live Razorpay merchant keys to begin production webhook verification.",
      healthStatus: "WAITING_ON_CLIENT",
      visibility: "CLIENT_VISIBLE",
      authorId: tmUser.id,
    },
  });

  await prisma.clientUpdate.create({
    data: {
      projectId: projectABC.id,
      title: "Internal Dev Log — Razorpay HMAC refactor",
      content: "Refactored constant-time signature validation internally. Needs peer code review before staging deploy.",
      healthStatus: "ON_TRACK",
      visibility: "INTERNAL",
      authorId: devUser.id,
    },
  });

  // 18. Seed Quote, Client Note & System Settings
  await prisma.quote.create({
    data: {
      quoteNumber: "QT-2026-001",
      title: "Apex SaaS Multi-Tenant Platform Proposal",
      leadId: lead2.id,
      clientId: clientABC.id,
      clientName: "Apex SaaS Solutions",
      itemsJson: JSON.stringify([
        { description: "Multi-Tenant Core Architecture & Auth", quantity: 1, unitPrice: 350000 },
        { description: "Inventory & Billing Analytics Module", quantity: 1, unitPrice: 250000 },
      ]),
      subtotal: 600000,
      taxRate: 18,
      taxAmount: 108000,
      grandTotal: 708000,
      status: "SENT",
      validUntil: new Date(Date.now() + 86400000 * 21),
      notes: "Includes 60 days post-launch SLA support.",
      createdById: salesUser.id,
    },
  });

  await prisma.clientNote.create({
    data: {
      clientId: clientABC.id,
      authorId: ownerUser.id,
      content: "Kickoff alignment completed. Client prefers Friday evening milestone demos.",
    },
  });

  await prisma.systemSetting.createMany({
    data: [
      { key: "companyName", value: "Emperor Smart Solutions (ESS)" },
      { key: "workStartTime", value: "10:00" },
      { key: "workEndTime", value: "19:00" },
      { key: "graceMinutes", value: "15" },
      { key: "defaultCurrency", value: "INR" },
    ],
  });

  console.log("✅ Database seeded successfully! Portal token:", portalTokenValue);
}

main()
  .catch((e) => {
    console.error("❌ Error seeding database:", e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
