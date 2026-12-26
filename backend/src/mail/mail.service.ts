import { Injectable, Logger } from '@nestjs/common';
import * as nodemailer from 'nodemailer';

@Injectable()
export class MailService {
  private readonly logger = new Logger(MailService.name);
  private transporter: nodemailer.Transporter | null = null;
  private isEthereal = false;

  private async getTransporter(): Promise<nodemailer.Transporter> {
    if (this.transporter) return this.transporter;

    const host = process.env.SMTP_HOST;
    const port = process.env.SMTP_PORT ? parseInt(process.env.SMTP_PORT, 10) : 587;
    const user = process.env.SMTP_USER;
    const pass = process.env.SMTP_PASS;

    if (host && user && pass) {
      this.transporter = nodemailer.createTransport({
        host,
        port,
        secure: port === 465,
        auth: { user, pass },
      });
      this.isEthereal = false;
      this.logger.log(`Configured SMTP mail transport (${host}:${port})`);
      return this.transporter;
    }

    // Fallback to Ethereal test SMTP account if no real SMTP credentials are configured
    const testAccount = await nodemailer.createTestAccount();
    this.transporter = nodemailer.createTransport({
      host: 'smtp.ethereal.email',
      port: 587,
      secure: false,
      auth: {
        user: testAccount.user,
        pass: testAccount.pass,
      },
    });
    this.isEthereal = true;
    this.logger.warn(
      `No SMTP_HOST/SMTP_USER/SMTP_PASS found in .env. Using Ethereal test inbox (${testAccount.user}).`,
    );
    return this.transporter;
  }

  async sendStudentApprovalEmail(params: {
    to: string;
    fatherName: string;
    studentName: string;
    schoolName: string;
    studentNumber: string;
    studentEmail: string;
    studentPassword: string;
  }): Promise<{ sent: boolean; previewUrl?: string; mode: 'smtp' | 'ethereal' | 'failed'; error?: string }> {
    try {
      const transporter = await this.getTransporter();
      const from = process.env.SMTP_FROM || process.env.SMTP_USER || `"${params.schoolName}" <no-reply@school.local>`;

      const info = await transporter.sendMail({
        from,
        to: params.to,
        subject: `${params.schoolName} — Student Admission Approved (${params.studentName})`,
        text: [
          `Dear ${params.fatherName},`,
          '',
          `We are pleased to inform you that ${params.studentName}'s application to ${params.schoolName} has been approved!`,
          '',
          `Student Portal Credentials:`,
          `- Student ID: ${params.studentNumber}`,
          `- Email: ${params.studentEmail}`,
          `- Password: ${params.studentPassword}`,
          '',
          `You can sign in at: http://localhost:4200/login`,
          '',
          `Best regards,`,
          `${params.schoolName} Admissions`,
        ].join('\n'),
        html: `
          <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; color: #1e293b;">
            <h2 style="color: #0f766e;">Admission Approved — ${params.schoolName}</h2>
            <p>Dear <strong>${params.fatherName}</strong>,</p>
            <p>We are pleased to inform you that <strong>${params.studentName}</strong>'s application has been approved.</p>
            <div style="background: #f8fafc; border: 1px solid #cbd5e1; border-radius: 8px; padding: 16px; margin: 20px 0;">
              <h3 style="margin-top: 0; color: #0f172a;">Student Account Credentials</h3>
              <p style="margin: 6px 0;"><strong>Student ID:</strong> ${params.studentNumber}</p>
              <p style="margin: 6px 0;"><strong>Email:</strong> ${params.studentEmail}</p>
              <p style="margin: 6px 0;"><strong>Temporary Password:</strong> <code>${params.studentPassword}</code></p>
            </div>
            <p>Sign in at <a href="http://localhost:4200/login">http://localhost:4200/login</a>.</p>
            <p style="color: #64748b; font-size: 13px;">Best regards,<br>${params.schoolName} Admissions</p>
          </div>
        `,
      });

      const previewUrl = this.isEthereal ? nodemailer.getTestMessageUrl(info) || undefined : undefined;
      if (previewUrl) {
        this.logger.log(`Approval email sent to ${params.to} (Ethereal preview): ${previewUrl}`);
      } else {
        this.logger.log(`Approval email sent to ${params.to} (MessageId: ${info.messageId})`);
      }

      return {
        sent: true,
        previewUrl,
        mode: this.isEthereal ? 'ethereal' : 'smtp',
      };
    } catch (err: any) {
      this.logger.error(`Failed to send approval email to ${params.to}: ${err.message}`);
      return {
        sent: false,
        mode: 'failed',
        error: err.message,
      };
    }
  }
}
