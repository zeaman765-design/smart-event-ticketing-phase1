import bcrypt from "bcryptjs";
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

async function main() {
  const passwordHash = await bcrypt.hash("password123", 10);

  const users = [
    {
      fullName: "System Admin",
      email: "admin@evently.local",
      passwordHash,
      role: "ADMIN",
      organizerStatus: "NOT_APPLICABLE",
    },
    {
      fullName: "Campus Tech Club (Organizer)",
      email: "organizer@evently.local",
      passwordHash,
      role: "ORGANIZER",
      organizerStatus: "APPROVED",
    },
    {
      fullName: "Jane Attendee",
      email: "attendee@evently.local",
      passwordHash,
      role: "ATTENDEE",
      organizerStatus: "NOT_APPLICABLE",
    },
    {
      fullName: "Main Gate Staff",
      email: "staff@evently.local",
      passwordHash,
      role: "GATE_STAFF",
      organizerStatus: "NOT_APPLICABLE",
    },
  ];

  for (const u of users) {
    await prisma.user.upsert({
      where: { email: u.email },
      update: { passwordHash: u.passwordHash },
      create: u,
    });
  }

  console.log("Seeded default development accounts (password: password123).");
}

main()
  .catch((e) => {
    console.error("Seed error:", e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
