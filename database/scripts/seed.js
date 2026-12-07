const fs = require('fs');
const path = require('path');
const { Client } = require('pg');
const dotenv = require('dotenv');

dotenv.config({ path: path.resolve(__dirname, '../.env') });
dotenv.config({ path: path.resolve(__dirname, '../../backend/.env') });

const connectionString = process.env.DATABASE_URL;
if (!connectionString) {
  throw new Error('DATABASE_URL is required. Configure it in database/.env.');
}

async function runSeeds() {
  console.log('🌱 Seeding database...');
  const client = new Client({ connectionString });
  await client.connect();

  try {
    const seedsDir = path.resolve(__dirname, '../seeds');
    const files = fs
      .readdirSync(seedsDir)
      .filter((file) => file.endsWith('.sql'))
      .sort();

    for (const file of files) {
      console.log(`Executing seed: ${file}...`);
      const sql = fs.readFileSync(path.join(seedsDir, file), 'utf8');
      await client.query(sql);
      console.log(`✅ Seeded: ${file}`);
    }

    console.log('🎉 Database seeding completed successfully.');
  } finally {
    await client.end();
  }
}

runSeeds().catch((err) => {
  console.error('Seed error:', err);
  process.exit(1);
});
