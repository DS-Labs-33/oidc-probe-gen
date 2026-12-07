import { Client } from 'pg';
import bcrypt from 'bcryptjs';
import { randomUUID } from 'crypto';
import * as readline from 'readline';
import * as dotenv from 'dotenv';
import * as path from 'path';

dotenv.config({ path: path.resolve(__dirname, '../.env') });
dotenv.config({ path: path.resolve(__dirname, '../../backend/.env') });

const rl = readline.createInterface({
  input: process.stdin,
  output: process.stdout,
});

const askQuestion = (query: string): Promise<string> => {
  return new Promise((resolve) => rl.question(query, resolve));
};

async function main() {
  console.log('=== Create Super Admin User ===');

  const databaseUrl = process.env.DATABASE_URL || (await askQuestion('Enter local DATABASE_URL: '));
  if (!databaseUrl) {
    throw new Error('A local DATABASE_URL is required.');
  }

  const client = new Client({ connectionString: databaseUrl });
  await client.connect();

  const rawPhone = await askQuestion('Enter Admin Phone (with country code, e.g. +919876543210): ');
  const password = await askQuestion('Enter Password: ');
  const firstName = (await askQuestion('Enter First Name (default Admin): ')) || 'Admin';
  const lastName = (await askQuestion('Enter Last Name (default User): ')) || 'User';
  const email = await askQuestion('Enter Email (optional): ');

  const phone = rawPhone.trim().startsWith('+') ? rawPhone.trim() : `+${rawPhone.replace(/\D/g, '')}`;
  const passwordHash = bcrypt.hashSync(password, 10);
  const userId = randomUUID();

  const roleRes = await client.query(
    "SELECT id FROM public.admin_roles WHERE name = 'Super Admin' LIMIT 1"
  );

  let roleId = roleRes.rows[0]?.id;
  if (!roleId) {
    const anyRole = await client.query('SELECT id FROM public.admin_roles LIMIT 1');
    roleId = anyRole.rows[0]?.id;
  }

  if (!roleId) {
    console.error('❌ Error: No admin roles exist. Please run migrations/seeds first.');
    await client.end();
    process.exit(1);
  }

  const now = new Date().toISOString();
  await client.query(
    `INSERT INTO public.admins (id, role_id, first_name, last_name, email, phone, password_hash, status, created_at, updated_at)
     VALUES ($1, $2, $3, $4, $5, $6, $7, 'ACTIVE', $8, $8)
     ON CONFLICT (id) DO UPDATE 
     SET phone = $6, password_hash = $7, updated_at = $8`,
    [userId, roleId, firstName, lastName, email || null, phone, passwordHash, now]
  );

  console.log('✅ Super Admin created successfully!');
  console.log(`Phone: ${phone}`);
  console.log(`Email: ${email || 'N/A'}`);

  await client.end();
  process.exit(0);
}

main().catch((err) => {
  console.error('Error creating admin:', err);
  process.exit(1);
});
