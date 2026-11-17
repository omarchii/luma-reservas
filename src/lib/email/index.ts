import { driverFromEnv, type EmailMessage } from './drivers';

export async function sendEmail(msg: EmailMessage) {
  await driverFromEnv().send(msg);
}
