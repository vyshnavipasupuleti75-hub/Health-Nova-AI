import mongoose from 'mongoose';
import dns from 'node:dns';

const RETRY_DELAY_MS = 15000;

// Summarises why server selection failed without ever printing the URI or credentials.
function describeFailure(error) {
  const causes = [...(error.reason?.servers?.values() ?? [])].map((server) => server.error).filter(Boolean);
  const text = [error.message, ...causes.map((cause) => `${cause.code ?? ''} ${cause.message ?? ''}`)].join(' ');
  if (/auth|bad auth/i.test(text)) return 'Authentication failed: check the Atlas Database Access user and password in MONGO_URI.';
  if (/TLSV1_ALERT_INTERNAL_ERROR|SSL alert number 80/i.test(text)) return 'Atlas rejected the TLS handshake: this machine\'s public IP is most likely not in Atlas Network Access.';
  if (/ENOTFOUND|ECONNREFUSED|ETIMEOUT|querySrv/i.test(text)) return 'DNS/network problem reaching the Atlas cluster hostname.';
  return 'Check Atlas Network Access, Database Access credentials, DNS connectivity, and MONGO_URI in backend/.env.';
}

function configureDnsFallback() {
  const servers = dns.getServers();
  if (!servers.includes('127.0.0.1')) return;
  dns.setServers(['8.8.8.8', '1.1.1.1']);
  console.warn('Node DNS is configured to use loopback; using the Atlas DNS fallback for SRV/TXT resolution.');
}

function safeErrorMessage(error) {
  return String(error?.message || 'Unknown MongoDB connection error')
    .replace(/mongodb(?:\+srv)?:\/\/[^\s"'<>]+/gi, 'mongodb+srv://[REDACTED]')
    .replace(/[A-Za-z0-9._%+-]+:[^@\s/]+@/g, '[REDACTED]@');
}

export default async function connectDB() {
  try {
    configureDnsFallback();
    await mongoose.connect(process.env.MONGO_URI, { serverSelectionTimeoutMS: 10000 });
    console.log('MongoDB connected');
  } catch (error) {
    console.error('MongoDB connection attempt failed.');
    console.error(`MongoDB error ${error?.name || 'Error'} (${error?.code || 'NO_CODE'}): ${safeErrorMessage(error)}`);
    console.error(describeFailure(error));
    console.error(`Retrying MongoDB connection in ${RETRY_DELAY_MS / 1000}s...`);
    setTimeout(connectDB, RETRY_DELAY_MS);
  }
}
