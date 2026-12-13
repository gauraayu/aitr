/** Creates the default institution (AITR) and the first Head Admin. Usage: node dist/createAdmin.js <loginId> <password> [name] */
import mongoose from 'mongoose';
import { config } from './config.js';
import { Institution, User } from './models/index.js';
import { hashPassword, PASSWORD_RULE } from './lib/auth.js';

const [loginId, password, name = 'Head Admin'] = process.argv.slice(2);
if (!loginId || !password || !PASSWORD_RULE.test(password)) {
  console.error('Usage: createAdmin <loginId> <password (8+ chars, letters and numbers)> [name]');
  process.exit(1);
}
await mongoose.connect(config.mongoUri);
const inst = await Institution.findOneAndUpdate({ code: 'AITR' }, { $setOnInsert: { name: 'Acropolis Institute of Technology and Research', code: 'AITR', isDefault: true } }, { upsert: true, new: true });
if (await User.exists({ loginId: loginId.toLowerCase() })) {
  console.error('A user with this login ID already exists');
  process.exit(1);
}
await User.create({ institutionId: inst._id, role: 'HEAD_ADMIN', name, loginId: loginId.toLowerCase(), passwordHash: await hashPassword(password), mustChangePassword: true });
console.log(`Head Admin "${loginId}" created for ${inst.name}. Sign in and change the password.`);
await mongoose.disconnect();
