import { PrismaClient } from '@prisma/client';
import * as bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

const PERMISSIONS = [
  'users:manage',
  'parties:read',
  'parties:write',
  'currencies:read',
  'currencies:write',
  'transfers:read',
  'transfers:create',
  'transfers:cancel',
  'payments:read',
  'payments:create',
  'settlements:read',
  'settlements:create',
  'ledger:read',
  'audit:read',
  'sync:execute',
];

async function main() {
  console.log('Seeding Waseel Financial System...');

  // 1. Permissions
  for (const code of PERMISSIONS) {
    await prisma.permission.upsert({
      where: { code },
      update: {},
      create: { code },
    });
  }
  const allPerms = await prisma.permission.findMany();

  // 2. Roles (ADMIN gets all permissions; OPERATOR gets day-to-day operational permissions)
  const adminRole = await prisma.role.upsert({
    where: { name: 'ADMIN' },
    update: {},
    create: { name: 'ADMIN', description: 'Full system administrator' },
  });

  const operatorRole = await prisma.role.upsert({
    where: { name: 'OPERATOR' },
    update: {},
    create: {
      name: 'OPERATOR',
      description: 'Branch operator for transfers & payments',
    },
  });

  for (const perm of allPerms) {
    await prisma.rolePermission.upsert({
      where: {
        roleId_permissionId: { roleId: adminRole.id, permissionId: perm.id },
      },
      update: {},
      create: { roleId: adminRole.id, permissionId: perm.id },
    });
  }

  const operatorCodes = new Set([
    'parties:read',
    'parties:write',
    'currencies:read',
    'transfers:read',
    'transfers:create',
    'payments:read',
    'payments:create',
    'ledger:read',
    'sync:execute',
  ]);

  for (const perm of allPerms.filter((p) => operatorCodes.has(p.code))) {
    await prisma.rolePermission.upsert({
      where: {
        roleId_permissionId: { roleId: operatorRole.id, permissionId: perm.id },
      },
      update: {},
      create: { roleId: operatorRole.id, permissionId: perm.id },
    });
  }

  // 3. Initial Admin User
  const passwordHash = await bcrypt.hash('Admin@123456', 10);
  await prisma.user.upsert({
    where: { email: 'admin@waseel.local' },
    update: {},
    create: {
      fullName: 'System Administrator',
      email: 'admin@waseel.local',
      passwordHash,
      roleId: adminRole.id,
    },
  });

  // 4. Base & Common Currencies
  const currencies = [
    {
      code: 'USD',
      name: 'US Dollar',
      symbol: '$',
      decimalPlaces: 2,
      isBase: true,
    },
    {
      code: 'SYP',
      name: 'Syrian Pound',
      symbol: 'SYP',
      decimalPlaces: 0,
      isBase: false,
    },
    { code: 'EUR', name: 'Euro', symbol: '€', decimalPlaces: 2, isBase: false },
    {
      code: 'TRY',
      name: 'Turkish Lira',
      symbol: '₺',
      decimalPlaces: 2,
      isBase: false,
    },
  ];

  for (const c of currencies) {
    await prisma.currency.upsert({
      where: { code: c.code },
      update: {},
      create: c,
    });
  }

  console.log('Seed completed. Admin login: admin@waseel.local / Admin@123456');
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
