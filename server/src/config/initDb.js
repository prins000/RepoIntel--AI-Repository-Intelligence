import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { query, testConnection } from './database.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

/**
 * Initialize database by running the schema.sql file.
 */
async function initDatabase() {
  try {
    const connected = await testConnection();
    if (!connected) {
      console.error('❌ Could not establish a database connection. Aborting schema initialization.');
      process.exit(1);
    }

    const schemaPath = path.resolve(__dirname, '../../../database/schema.sql');
    const schema = fs.readFileSync(schemaPath, 'utf-8');

    // Split by semicolons, strip SQL comments, and run each statement
    const statements = schema
      .split(';')
      .map((s) =>
        s
          .split('\n')
          .filter((line) => !line.trim().startsWith('--'))
          .join('\n')
          .trim()
      )
      .filter((s) => s.length > 0);

    for (const statement of statements) {
      try {
        await query(statement + ';');
      } catch (err) {
        // Skip "already exists" errors gracefully
        if (err.code === '42710' || err.code === '42P07') {
          continue;
        }
        console.warn(`⚠️  Statement warning: ${err.message.substring(0, 100)}`);
      }
    }

    console.log('✅ Database schema initialized successfully');
  } catch (err) {
    console.error('❌ Failed to initialize database:', err.message);
    process.exit(1);
  }
}

// Run directly
initDatabase().then(() => process.exit(0));
