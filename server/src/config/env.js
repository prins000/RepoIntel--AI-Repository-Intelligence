import dotenv from 'dotenv';
dotenv.config();

const env = {
  port: parseInt(process.env.PORT || '3001', 10),
  clientUrl: process.env.CLIENT_URL || 'http://localhost:5173',
  databaseUrl: process.env.DATABASE_URL,
  githubToken: process.env.GITHUB_TOKEN,
  geminiApiKey: process.env.GEMINI_API_KEY,
  groqApiKey: process.env.GROQ_API_KEY,

  validate() {
    const required = ['databaseUrl', 'githubToken', 'geminiApiKey', 'groqApiKey'];
    const missing = required.filter((key) => !this[key]);
    if (missing.length > 0) {
      console.error(`❌ Missing required environment variables: ${missing.join(', ')}`);
      console.error('   Copy .env.example to .env and fill in your values.');
      process.exit(1);
    }
    return this;
  },
};

export default env.validate();
