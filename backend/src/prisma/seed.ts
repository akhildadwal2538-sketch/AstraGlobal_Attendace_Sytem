import { PrismaClient, Role } from '@prisma/client';
import bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

async function main() {
  console.log('🌱 Seeding database...');

  // Clear existing data — delete in correct order (respecting foreign keys)
  await prisma.auditLog.deleteMany();
  await prisma.editRequest.deleteMany();
  await prisma.attendanceUploadRequest.deleteMany();
  await prisma.anomaly.deleteMany();
  await prisma.attendance.deleteMany();
  await prisma.rawLog.deleteMany();
  await prisma.user.deleteMany();

  const hash = await bcrypt.hash('password123', 10);

  // Create Director
  const director = await prisma.user.create({
    data: {
      employeeId: 'EMP001',
      name: 'Rajesh Kumar',
      email: 'director@company.com',
      passwordHash: hash,
      role: Role.DIRECTOR,
    },
  });

  // Create Managers
  const manager1 = await prisma.user.create({
    data: {
      employeeId: 'EMP010',
      name: 'Priya Sharma',
      email: 'manager1@company.com',
      passwordHash: hash,
      role: Role.MANAGER,
      supervisorId: director.id,
    },
  });

  const manager2 = await prisma.user.create({
    data: {
      employeeId: 'EMP011',
      name: 'Amit Patel',
      email: 'manager2@company.com',
      passwordHash: hash,
      role: Role.MANAGER,
      supervisorId: director.id,
    },
  });

  // Create Supervisors
  const sup1 = await prisma.user.create({
    data: {
      employeeId: 'EMP020',
      name: 'Sneha Gupta',
      email: 'supervisor1@company.com',
      passwordHash: hash,
      role: Role.SUPERVISOR,
      supervisorId: manager1.id,
    },
  });

  const sup2 = await prisma.user.create({
    data: {
      employeeId: 'EMP021',
      name: 'Vikram Singh',
      email: 'supervisor2@company.com',
      passwordHash: hash,
      role: Role.SUPERVISOR,
      supervisorId: manager2.id,
    },
  });

  // Create Agents
  const agents = await Promise.all([
    prisma.user.create({
      data: { employeeId: 'EMP100', name: 'Ananya Reddy', email: 'agent1@company.com', passwordHash: hash, role: Role.AGENT, supervisorId: sup1.id },
    }),
    prisma.user.create({
      data: { employeeId: 'EMP101', name: 'Rohan Mehta', email: 'agent2@company.com', passwordHash: hash, role: Role.AGENT, supervisorId: sup1.id },
    }),
    prisma.user.create({
      data: { employeeId: 'EMP102', name: 'Kavita Joshi', email: 'agent3@company.com', passwordHash: hash, role: Role.AGENT, supervisorId: sup2.id },
    }),
    prisma.user.create({
      data: { employeeId: 'EMP103', name: 'Deepak Nair', email: 'agent4@company.com', passwordHash: hash, role: Role.AGENT, supervisorId: sup2.id },
    }),
  ]);

  // Generate sample raw logs & attendance for the past 15 days
  const allUsers = [director, manager1, manager2, sup1, sup2, ...agents];
  const locations = ['Ground Floor', 'First Floor', 'Basement', 'Second Floor'];

  for (let dayOffset = 14; dayOffset >= 0; dayOffset--) {
    const date = new Date();
    date.setDate(date.getDate() - dayOffset);
    date.setHours(0, 0, 0, 0);

    // Skip weekends
    if (date.getDay() === 0 || date.getDay() === 6) continue;

    for (const user of allUsers) {
      const isAbsent = Math.random() < 0.08;
      if (isAbsent) {
        await prisma.attendance.create({
          data: { userId: user.id, date, status: 'ABSENT', totalMinutes: 0 },
        });
        continue;
      }

      // Random IN time between 8:30 and 10:00
      const inHour = 8 + Math.floor(Math.random() * 2);
      const inMin = Math.floor(Math.random() * 60);
      const firstIn = new Date(date);
      firstIn.setHours(inHour, inMin, Math.floor(Math.random() * 60));

      // Random OUT time between 17:00 and 19:30
      const hasMissingOut = Math.random() < 0.06;
      const outHour = 17 + Math.floor(Math.random() * 3);
      const outMin = Math.floor(Math.random() * 60);
      const lastOut = hasMissingOut ? null : new Date(date);
      if (lastOut) lastOut.setHours(outHour, outMin, Math.floor(Math.random() * 60));

      const totalMinutes = lastOut
        ? Math.floor((lastOut.getTime() - firstIn.getTime()) / 60000)
        : null;

      let status: 'PRESENT' | 'HALF_DAY' | 'INCOMPLETE' = 'PRESENT';
      if (!lastOut) status = 'INCOMPLETE';
      else if (totalMinutes! < 240) status = 'HALF_DAY';

      // Create raw logs
      const loc = locations[Math.floor(Math.random() * locations.length)];

      await prisma.rawLog.create({
        data: { userId: user.id, employeeId: user.employeeId, timestamp: firstIn, direction: 'IN', location: loc },
      });

      // Mid-day punches
      if (Math.random() > 0.4) {
        const midOut = new Date(firstIn);
        midOut.setHours(12, Math.floor(Math.random() * 60));
        await prisma.rawLog.create({
          data: { userId: user.id, employeeId: user.employeeId, timestamp: midOut, direction: 'OUT', location: 'Ground Floor' },
        });
        const midIn = new Date(midOut);
        midIn.setMinutes(midIn.getMinutes() + 30 + Math.floor(Math.random() * 30));
        await prisma.rawLog.create({
          data: { userId: user.id, employeeId: user.employeeId, timestamp: midIn, direction: 'IN', location: 'Ground Floor' },
        });
      }

      if (lastOut) {
        await prisma.rawLog.create({
          data: { userId: user.id, employeeId: user.employeeId, timestamp: lastOut, direction: 'OUT', location: loc },
        });
      }

      const attendance = await prisma.attendance.create({
        data: { userId: user.id, date, firstIn, lastOut, totalMinutes, status },
      });

      // Create anomalies
      if (hasMissingOut) {
        await prisma.anomaly.create({
          data: { attendanceId: attendance.id, type: 'MISSING_OUT', description: 'No OUT punch recorded for the day' },
        });
      }
    }
  }

  console.log('✅ Seeding complete!');
  console.log('\n📋 Demo Credentials (all passwords: password123):');
  console.log('  Director:   director@company.com');
  console.log('  Manager:    manager1@company.com');
  console.log('  Supervisor: supervisor1@company.com');
  console.log('  Agent:      agent1@company.com');
}

main()
  .catch(console.error)
  .finally(() => prisma.$disconnect());
