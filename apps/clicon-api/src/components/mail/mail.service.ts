import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as nodemailer from 'nodemailer';
import { Transporter } from 'nodemailer';

const escapeHtml = (text: string): string => text.replace(/[&<>"']/g, (ele) => `&#${ele.charCodeAt(0)};`);

/**
 * sends with SMTP when MAIL_HOST is set in .env,
 * otherwise (development) prints the mail and its code to the API console.
 */
@Injectable()
export class MailService {
	private readonly logger = new Logger('MailService');
	private readonly transporter: Transporter | null;
	private readonly from: string;

	constructor(private config: ConfigService) {
		const host = this.config.get<string>('MAIL_HOST');
		this.from = this.config.get<string>('MAIL_FROM') ?? 'Clicon <no-reply@clicon.com>';
		this.transporter = host
			? nodemailer.createTransport({
					host: host,
					port: Number(this.config.get<string>('MAIL_PORT') ?? 587),
					secure: Number(this.config.get<string>('MAIL_PORT')) === 465,
					auth: { user: this.config.get<string>('MAIL_USER'), pass: this.config.get<string>('MAIL_PASS') },
				})
			: null;
	}

	public async sendCode(to: string, subject: string, title: string, text: string, code: string): Promise<void> {
		if (!this.transporter) {
			this.logger.warn(`[DEV MAIL] to ${to} | ${subject} | code: ${code}`);
			return;
		}
		try {
			await this.transporter.sendMail({
				from: this.from,
				to: to,
				subject: subject,
				text: `${title}\n\n${text}\n\nYour code: ${code}\n\nIf you did not ask for this, you can ignore this email.`,
				html: this.codeTemplate(title, text, code),
			});
		} catch (err) {
			// the user can press "resend", so a mail problem must not break the request
			this.logger.error(`Mail to ${to} failed: ${err instanceof Error ? err.message : err}`);
		}
	}

	/** price drops and restocks; webPath is a page of the store **/
	public async sendNews(to: string, subject: string, title: string, text: string, webPath: string): Promise<void> {
		const link = (this.config.get<string>('WEB_URL') ?? 'http://localhost:3000').replace(/\/$/, '') + webPath;
		if (!this.transporter) {
			this.logger.warn(`[DEV MAIL] to ${to} | ${subject} | ${title} | ${link}`);
			return;
		}
		try {
			await this.transporter.sendMail({
				from: this.from,
				to: to,
				subject: subject,
				text: `${title}\n\n${text}\n\n${link}`,
				html: this.template(
					title,
					text,
					`<a href="${link}" style="display:inline-block;background:#1F5BFF;color:#fff;text-decoration:none;font-weight:700;padding:12px 24px;border-radius:8px">View product</a>`,
				),
			});
		} catch (err) {
			this.logger.error(`Mail to ${to} failed: ${err instanceof Error ? err.message : err}`);
		}
	}

	private codeTemplate(title: string, text: string, code: string): string {
		return this.template(
			title,
			text,
			`<div style="font-size:32px;letter-spacing:8px;font-weight:700;color:#1F5BFF;margin-bottom:20px">${code}</div>
		<p style="color:#6B7280;font-size:12px;margin:0">The code works for 15 minutes. If you did not ask for this, you can ignore this email.</p>`,
		);
	}

	/** names and product titles are typed by people, so they are escaped before they go into the HTML **/
	private template(title: string, text: string, body: string): string {
		return `
<div style="font-family:Arial,sans-serif;max-width:480px;margin:0 auto;border:1px solid #E5E7EB;border-radius:14px;overflow:hidden">
	<div style="background:#0A0C10;padding:20px 24px;color:#fff;font-size:22px;font-weight:700;letter-spacing:2px">CLICON</div>
	<div style="padding:24px;color:#14171C">
		<h2 style="font-size:20px;margin:0 0 12px">${escapeHtml(title)}</h2>
		<p style="color:#4B5563;line-height:22px;margin:0 0 20px">${escapeHtml(text)}</p>
		${body}
	</div>
</div>`;
	}
}
