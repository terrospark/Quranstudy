import nodemailer from 'nodemailer';

export interface Email {
  to: string;
  subject: string;
  text: string;
}

export interface Mailer {
  send(email: Email): Promise<void>;
}

export class SmtpMailer implements Mailer {
  private readonly transport;
  constructor(
    smtpUrl: string,
    private readonly from: string,
  ) {
    this.transport = nodemailer.createTransport(smtpUrl);
  }
  async send(email: Email): Promise<void> {
    await this.transport.sendMail({ from: this.from, ...email });
  }
}

/** Development only: writes emails to the log instead of sending them. */
export class LogMailer implements Mailer {
  constructor(private readonly log: (msg: string) => void) {}
  async send(email: Email): Promise<void> {
    this.log(`[dev email] to=${email.to} subject="${email.subject}"\n${email.text}`);
  }
}
